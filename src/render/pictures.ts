import type { TDoc } from "#/doc/schema";
import { requestRedraw } from "#/editor/toolOverlay";
import { keepOnHotReload } from "#/lib/hot";

/**
 * The pictures documents carry, ready to draw. A picture is decoded the first time it's asked
 * for; until then there's nothing to draw, and the canvas is redrawn when it's ready.
 */

interface IEntry {
	image: HTMLImageElement;
	isReady: boolean;
	ready: Promise<void>;
}

const cache = keepOnHotReload("pictures", () => new Map<string, IEntry>());

const entryOf = (source: string): IEntry => {
	let entry = cache.get(source);
	if (!entry) {
		const image = new Image();
		const created: IEntry = {
			image,
			isReady: false,
			ready: new Promise<void>((resolve) => {
				image.onload = () => {
					created.isReady = true;
					requestRedraw();
					resolve();
				};
				// A picture that can't be read is left out rather than holding everything up.
				image.onerror = () => resolve();
			}),
		};
		image.src = source;
		cache.set(source, created);
		entry = created;
	}
	return entry;
};

/** The picture to draw, or null while it's still being decoded. */
export const pictureOf = (source: string): HTMLImageElement | null => {
	const entry = entryOf(source);
	return entry.isReady ? entry.image : null;
};

/** Resolves once every picture of the document can be drawn: exports wait for this. */
export const loadPictures = async (doc: TDoc) => {
	await Promise.all(
		doc.shapes.flatMap((shape) => (shape.picture ? [entryOf(shape.picture.source).ready] : [])),
	);
};
