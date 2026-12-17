import { applyPalette, GIFEncoder, quantize } from "gifenc";

import { buildDisplayList } from "#/doc/displayList";
import { retimeDoc } from "#/doc/retime";
import type { TDoc } from "#/doc/schema";
import { displayListToSvg, framesToAnimatedSvg } from "#/doc/svg";

import { renderToCanvas } from "./drawCanvas";
import { loadPictures } from "./pictures";

/**
 * Pictures and animations out of a document. Every one of them draws the same display list
 * the editor shows, so what comes out is what was on screen.
 */

export type TExportFormat = "png" | "svg" | "gif" | "video" | "animatedSvg" | "spriteSheet";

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
		description: "The frame at the playhead as an image.",
		extension: "png",
		isAnimated: false,
		hasScale: true,
	},
	{
		id: "svg",
		label: "SVG",
		description: "The frame at the playhead as vectors. Scales to any size.",
		extension: "svg",
		isAnimated: false,
		hasScale: false,
	},
	{
		id: "gif",
		label: "GIF",
		description: "The whole loop as an animated image.",
		extension: "gif",
		isAnimated: true,
		hasScale: true,
	},
	{
		id: "video",
		label: "Video",
		description: "The whole loop as MP4 or WebM, up to 60 fps.",
		extension: "mp4",
		isAnimated: true,
		hasScale: true,
	},
	{
		id: "animatedSvg",
		label: "Animated SVG",
		description: "The whole loop as vectors that play in a browser. Long loops make large files.",
		extension: "svg",
		isAnimated: true,
		hasScale: false,
	},
	{
		id: "spriteSheet",
		label: "Sprite sheet",
		description: "Every frame of the loop in one PNG, for game engines.",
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
	/** How many frames a second, for the formats that offer a choice; else the document's own. */
	framesPerSecond?: number;
	/** How fast the loop plays, for the formats that move: 0.5 is half speed, and twice as long. */
	speed?: number;
	onProgress?: (share: number) => void;
}

/** A GIF times its frames in hundredths of a second, so these are the only rates it can hold. */
const GIF_FRAME_RATES = [10, 12.5, 20, 25, 100 / 3, 50];
const VIDEO_FRAME_RATES = [24, 30, 60];

/** The frame rates a format can be made at. Empty for the formats that use the document's own. */
export const frameRatesOf = (format: TExportFormat, doc: TDoc): number[] => {
	if (format === "gif") {
		return GIF_FRAME_RATES;
	}
	if (format === "video") {
		const own = doc.animation.framesPerSecond;
		return [...new Set([...VIDEO_FRAME_RATES, own])].sort((a, b) => a - b);
	}
	return [];
};

/** The rate a format starts on: the nearest to the document's for a GIF, the smoothest for video. */
export const defaultFrameRateOf = (format: TExportFormat, doc: TDoc) => {
	const own = doc.animation.framesPerSecond;
	if (format === "gif") {
		return GIF_FRAME_RATES.reduce((best, rate) =>
			Math.abs(rate - own) < Math.abs(best - own) ? rate : best,
		);
	}
	return format === "video" ? Math.max(...VIDEO_FRAME_RATES, own) : own;
};

/** How many frames one loop has. */
export const frameCountOf = (doc: TDoc, framesPerSecond = doc.animation.framesPerSecond) =>
	Math.max(Math.round(doc.animation.duration * framesPerSecond), 1);

/** Frames are spread evenly over the loop, so it closes on itself whatever the rate. */
const timeOfFrame = (doc: TDoc, frame: number, count: number) =>
	(frame / count) * doc.animation.duration;

/** Whether this browser can make video at all. */
export const canExportVideo = () => typeof VideoEncoder !== "undefined";

/** What to end the file's name with: video comes out as MP4 or WebM, whichever the browser makes. */
export const fileExtensionOf = (format: IExportFormat, blob: Blob) =>
	blob.type === "video/webm" ? "webm" : format.extension;

/** Lets the page breathe between frames, so the progress bar moves and the tab doesn't freeze. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const canvasToBlob = (canvas: HTMLCanvasElement) =>
	new Promise<Blob>((resolve, reject) => {
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/png");
	});

const pixelsOf = (doc: TDoc, frame: number, count: number, scale: number) => {
	const canvas = renderToCanvas(buildDisplayList(doc, timeOfFrame(doc, frame, count)), scale);
	const ctx = canvas.getContext("2d");
	return ctx?.getImageData(0, 0, canvas.width, canvas.height) ?? null;
};

const exportGif = async (doc: TDoc, { scale, onProgress, framesPerSecond }: IExportOptions) => {
	// Each frame stays up a whole number of hundredths of a second.
	const hundredths = Math.max(
		Math.round(100 / (framesPerSecond ?? defaultFrameRateOf("gif", doc))),
		2,
	);
	const count = frameCountOf(doc, 100 / hundredths);
	const seeThrough = doc.background.isTransparent;
	const format = seeThrough ? "rgba4444" : "rgb565";
	// One palette for the whole loop, from a sample of every frame: a palette per frame makes
	// still areas shimmer.
	const first = pixelsOf(doc, 0, count, scale);
	if (!first) {
		throw new Error("no canvas");
	}
	const { width, height } = first;
	const perFrame = Math.max(Math.floor(400_000 / count), 2_000);
	const stride = Math.max(Math.floor((width * height) / perFrame), 1);
	const sampleSize = Math.ceil((width * height) / stride);
	const sample = new Uint8ClampedArray(sampleSize * count * 4);
	for (let frame = 0; frame < count; frame++) {
		const pixels = frame === 0 ? first : pixelsOf(doc, frame, count, scale);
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
	const delay = hundredths * 10;
	for (let frame = 0; frame < count; frame++) {
		const pixels = pixelsOf(doc, frame, count, scale);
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

/**
 * The loop as a film. The browser's own encoder makes it: MP4 where it can (it plays anywhere),
 * WebM where it can't.
 */
const exportVideo = async (doc: TDoc, { scale, onProgress, framesPerSecond }: IExportOptions) => {
	if (!canExportVideo()) {
		throw new Error("no video encoder");
	}
	const {
		BufferTarget,
		CanvasSource,
		getFirstEncodableVideoCodec,
		Mp4OutputFormat,
		Output,
		QUALITY_VERY_HIGH,
		WebMOutputFormat,
	} = await import("mediabunny");
	const rate = framesPerSecond ?? defaultFrameRateOf("video", doc);
	const count = frameCountOf(doc, rate);
	// Encoders want even sizes.
	const width = Math.max(Math.round((doc.width * scale) / 2) * 2, 2);
	const height = Math.max(Math.round((doc.height * scale) / 2) * 2, 2);
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		throw new Error("no canvas");
	}
	const choices = [
		{ format: new Mp4OutputFormat(), codecs: ["avc"] as const },
		{ format: new WebMOutputFormat(), codecs: ["vp9", "vp8", "av1"] as const },
	];
	for (const { format, codecs } of choices) {
		const codec = await getFirstEncodableVideoCodec([...codecs], { width, height });
		if (!codec) {
			continue;
		}
		const target = new BufferTarget();
		const output = new Output({ format, target });
		const source = new CanvasSource(canvas, { codec, quality: QUALITY_VERY_HIGH });
		output.addVideoTrack(source, { frameRate: rate });
		await output.start();
		const frameLength = doc.animation.duration / count;
		for (let frame = 0; frame < count; frame++) {
			const list = buildDisplayList(doc, timeOfFrame(doc, frame, count));
			// Film has no see-through: the background's colour is under everything.
			ctx.fillStyle = doc.background.color.slice(0, 7);
			ctx.fillRect(0, 0, width, height);
			ctx.drawImage(renderToCanvas(list, scale), 0, 0, width, height);
			await source.add(frame * frameLength, frameLength);
			onProgress?.((frame + 1) / count);
			await breathe();
		}
		await output.finalize();
		if (!target.buffer) {
			throw new Error("no video");
		}
		return new Blob([target.buffer], { type: format.mimeType.split(";")[0] });
	}
	throw new Error("no video codec");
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
		const cell = renderToCanvas(buildDisplayList(doc, timeOfFrame(doc, frame, count)), scale);
		ctx.drawImage(cell, (frame % columns) * cellWidth, Math.floor(frame / columns) * cellHeight);
		onProgress?.((frame + 1) / count);
		await breathe();
	}
	return canvasToBlob(sheet);
};

/** The document in a format, as a file's contents. */
export const exportDoc = async (whole: TDoc, options: IExportOptions): Promise<Blob> => {
	await loadPictures(whole);
	// A slower or faster loop is the same document with its loop that much longer or shorter.
	const isAnimated = EXPORT_FORMATS.some((each) => each.id === options.format && each.isAnimated);
	const doc = isAnimated ? retimeDoc(whole, 1 / (options.speed ?? 1)) : whole;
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
				frames.push(buildDisplayList(doc, timeOfFrame(doc, frame, count)));
			}
			return new Blob([framesToAnimatedSvg(frames, doc.animation.duration, { title: doc.name })], {
				type: "image/svg+xml",
			});
		}
		case "gif":
			return exportGif(doc, options);
		case "video":
			return exportVideo(doc, options);
		case "spriteSheet":
			return exportSpriteSheet(doc, options);
	}
};
