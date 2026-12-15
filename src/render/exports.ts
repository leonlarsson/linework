import { applyPalette, GIFEncoder, quantize } from "gifenc";

import { buildDisplayList } from "#/doc/displayList";
import type { TDoc } from "#/doc/schema";
import { displayListToSvg, framesToAnimatedSvg } from "#/doc/svg";

import { renderToCanvas } from "./drawCanvas";
import { loadPictures } from "./pictures";

/**
 * Pictures and animations out of a document. Every one of them draws the same display list
 * the editor shows, so what comes out is what was on screen.
 */

export type TExportFormat = "png" | "svg" | "gif" | "animatedSvg" | "spriteSheet";

export interface IExportFormat {
	id: TExportFormat;
	label: string;
	description: string;
	extension: string;
	isAnimated: boolean;
	/** Vector formats have no pixels to scale. */
	hasScale: boolean;
}

export const EXPORT_FORMATS: IExportFormat[] = [
	{
		id: "png",
		label: "PNG",
		description: "The frame at the playhead, as a picture.",
		extension: "png",
		isAnimated: false,
		hasScale: true,
	},
	{
		id: "svg",
		label: "SVG",
		description: "The frame at the playhead, as vectors: sharp at any size, editable elsewhere.",
		extension: "svg",
		isAnimated: false,
		hasScale: false,
	},
	{
		id: "gif",
		label: "GIF",
		description: "The whole loop, as an animated picture that plays anywhere.",
		extension: "gif",
		isAnimated: true,
		hasScale: true,
	},
	{
		id: "animatedSvg",
		label: "Animated SVG",
		description:
			"The whole loop as vectors that play by themselves in a browser. Large for long loops.",
		extension: "svg",
		isAnimated: true,
		hasScale: false,
	},
	{
		id: "spriteSheet",
		label: "Sprite sheet",
		description: "Every frame of the loop side by side in one PNG, for game engines.",
		extension: "png",
		isAnimated: true,
		hasScale: true,
	},
];

export interface IExportOptions {
	format: TExportFormat;
	/** Pixels per document unit, for the formats made of pixels. */
	scale: number;
	/** The moment to draw, for the formats that are one frame. */
	time: number;
	onProgress?: (share: number) => void;
}

/** How many frames one loop has. */
export const frameCountOf = (doc: TDoc) =>
	Math.max(Math.round(doc.animation.duration * doc.animation.framesPerSecond), 1);

const timeOfFrame = (doc: TDoc, frame: number) => frame / doc.animation.framesPerSecond;

/** Lets the page breathe between frames, so the progress bar moves and the tab doesn't freeze. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const canvasToBlob = (canvas: HTMLCanvasElement) =>
	new Promise<Blob>((resolve, reject) => {
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/png");
	});

const pixelsOf = (doc: TDoc, frame: number, scale: number) => {
	const canvas = renderToCanvas(buildDisplayList(doc, timeOfFrame(doc, frame)), scale);
	const ctx = canvas.getContext("2d");
	return ctx?.getImageData(0, 0, canvas.width, canvas.height) ?? null;
};

const exportGif = async (doc: TDoc, { scale, onProgress }: IExportOptions) => {
	const count = frameCountOf(doc);
	const seeThrough = doc.background.isTransparent;
	const format = seeThrough ? "rgba4444" : "rgb565";
	// One palette for the whole loop, from a sample of every frame: a palette per frame makes
	// still areas shimmer.
	const first = pixelsOf(doc, 0, scale);
	if (!first) {
		throw new Error("no canvas");
	}
	const { width, height } = first;
	const perFrame = Math.max(Math.floor(400_000 / count), 2_000);
	const stride = Math.max(Math.floor((width * height) / perFrame), 1);
	const sampleSize = Math.ceil((width * height) / stride);
	const sample = new Uint8ClampedArray(sampleSize * count * 4);
	for (let frame = 0; frame < count; frame++) {
		const pixels = frame === 0 ? first : pixelsOf(doc, frame, scale);
		if (!pixels) {
			continue;
		}
		let to = frame * sampleSize * 4;
		for (let i = 0; i < width * height; i += stride) {
			sample.set(pixels.data.subarray(i * 4, i * 4 + 4), to);
			to += 4;
		}
		onProgress?.((frame + 1) / count / 2);
		await breathe();
	}
	const palette = quantize(sample, 256, { format, oneBitAlpha: seeThrough });
	const clearIndex = seeThrough ? palette.findIndex((color) => color[3] === 0) : -1;
	const gif = GIFEncoder();
	const delay = 1000 / doc.animation.framesPerSecond;
	for (let frame = 0; frame < count; frame++) {
		const pixels = pixelsOf(doc, frame, scale);
		if (!pixels) {
			continue;
		}
		gif.writeFrame(applyPalette(pixels.data, palette, format), width, height, {
			palette: frame === 0 ? palette : undefined,
			delay,
			repeat: 0,
			transparent: clearIndex >= 0,
			transparentIndex: Math.max(clearIndex, 0),
			// A see-through frame must be wiped before the next, or frames pile up.
			dispose: clearIndex >= 0 ? 2 : 0,
		});
		onProgress?.(0.5 + (frame + 1) / count / 2);
		await breathe();
	}
	gif.finish();
	return new Blob([gif.bytes().slice()], { type: "image/gif" });
};

/** How a sprite sheet is laid out: frames left to right, top to bottom. */
export const sheetLayoutOf = (doc: TDoc) => {
	const count = frameCountOf(doc);
	const columns = Math.ceil(Math.sqrt(count));
	return { count, columns, rows: Math.ceil(count / columns) };
};

const exportSpriteSheet = async (doc: TDoc, { scale, onProgress }: IExportOptions) => {
	const { count, columns, rows } = sheetLayoutOf(doc);
	const cellWidth = Math.max(Math.round(doc.width * scale), 1);
	const cellHeight = Math.max(Math.round(doc.height * scale), 1);
	const sheet = document.createElement("canvas");
	sheet.width = cellWidth * columns;
	sheet.height = cellHeight * rows;
	const ctx = sheet.getContext("2d");
	if (!ctx) {
		throw new Error("no canvas");
	}
	for (let frame = 0; frame < count; frame++) {
		const cell = renderToCanvas(buildDisplayList(doc, timeOfFrame(doc, frame)), scale);
		ctx.drawImage(cell, (frame % columns) * cellWidth, Math.floor(frame / columns) * cellHeight);
		onProgress?.((frame + 1) / count);
		await breathe();
	}
	return canvasToBlob(sheet);
};

/** The document in a format, as a file's contents. */
export const exportDoc = async (doc: TDoc, options: IExportOptions): Promise<Blob> => {
	await loadPictures(doc);
	switch (options.format) {
		case "png":
			return canvasToBlob(renderToCanvas(buildDisplayList(doc, options.time), options.scale));
		case "svg":
			return new Blob(
				[displayListToSvg(buildDisplayList(doc, options.time), { title: doc.name })],
				{
					type: "image/svg+xml",
				},
			);
		case "animatedSvg": {
			const count = frameCountOf(doc);
			const frames = [];
			for (let frame = 0; frame < count; frame++) {
				frames.push(buildDisplayList(doc, timeOfFrame(doc, frame)));
			}
			return new Blob([framesToAnimatedSvg(frames, doc.animation.duration, { title: doc.name })], {
				type: "image/svg+xml",
			});
		}
		case "gif":
			return exportGif(doc, options);
		case "spriteSheet":
			return exportSpriteSheet(doc, options);
	}
};
