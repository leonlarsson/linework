import { newId } from "#/doc/ids";
import { rectShape } from "#/doc/makers";
import { mainColorOf } from "#/doc/paint";
import { repairDoc } from "#/doc/repair";
import type { TShape } from "#/doc/schema";

import { shapesFromSvg } from "./importSvg";
import { FILE_ENDING, replaceDoc } from "./persistence";
import { editor, NO_SELECTION } from "./store";
import { notify } from "./toasts";
import { toolOf } from "./tools";

/**
 * Bringing files in: an SVG becomes shapes that can be edited and animated, a picture (PNG,
 * JPEG, WebP, GIF) becomes one shape that can be moved, resized, faded and traced over, and
 * a document file is opened.
 */

/** Pictures larger than this on a side are made smaller, so documents stay light enough to keep. */
const LONGEST_PICTURE_SIDE = 1600;
/** Pictures within this many bytes are kept as they are; others are packed again. */
const LIGHT_PICTURE_BYTES = 400_000;

/** Adds shapes on top; with a name, and more than one of them, as a group of that name. */
const addShapes = (shapes: TShape[], groupName?: string) => {
	const state = editor();
	toolOf(state.tool).onCancel?.();
	const group = groupName && shapes.length > 1 ? { id: newId(), name: groupName } : null;
	state.commit((doc) => {
		if (group) {
			doc.groups.push(group);
		}
		doc.shapes.push(...shapes.map((shape) => ({ ...shape, groupId: group?.id ?? null })));
	});
	state.setTool("select");
	state.select({ ...NO_SELECTION, shapeIds: shapes.map((shape) => shape.id) });
};

const nameOfFile = (file: File) => file.name.replace(/\.[^.]+$/, "") || "Picture";

const importSvg = async (file: File) => {
	const state = editor();
	const imported = shapesFromSvg(await file.text(), {
		width: state.doc.width,
		height: state.doc.height,
		currentColor: mainColorOf(state.brush.stroke.paint),
	});
	if (!imported) {
		notify(`${file.name} couldn't be read as an SVG`, "Nothing was changed.", "error");
		return;
	}
	const left =
		imported.skippedCount === 1
			? " One element that isn't made of lines (text, a picture) was left out."
			: imported.skippedCount > 1
				? ` ${imported.skippedCount} elements that aren't made of lines (text, pictures) were left out.`
				: "";
	if (imported.shapes.length === 0) {
		notify(`Nothing to draw in ${file.name}`, `It has no paths or shapes.${left}`, "error");
		return;
	}
	addShapes(imported.shapes, nameOfFile(file));
	const count = imported.shapes.length;
	notify(
		`Imported ${count} shape${count === 1 ? "" : "s"} from ${file.name}`,
		`Each is a shape of its own, with points to edit and everything to animate${count > 1 ? ", kept together in a group" : ""}.${left}`,
		"success",
	);
};

const readAsDataUrl = (file: Blob) =>
	new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});

const loadImage = (source: string) =>
	new Promise<HTMLImageElement>((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error("unreadable picture"));
		image.src = source;
	});

const importPicture = async (file: File) => {
	let source: string;
	let image: HTMLImageElement;
	try {
		source = await readAsDataUrl(file);
		image = await loadImage(source);
	} catch {
		notify(`${file.name} couldn't be read as a picture`, "Nothing was changed.", "error");
		return;
	}
	let width = image.naturalWidth;
	let height = image.naturalHeight;
	if (width === 0 || height === 0) {
		notify(`${file.name} couldn't be read as a picture`, "Nothing was changed.", "error");
		return;
	}
	const longest = Math.max(width, height);
	if (longest > LONGEST_PICTURE_SIDE || file.size > LIGHT_PICTURE_BYTES) {
		// Packed again, smaller: the document carries its pictures, and is kept in this browser.
		const shrink = Math.min(LONGEST_PICTURE_SIDE / longest, 1);
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(Math.round(width * shrink), 1);
		canvas.height = Math.max(Math.round(height * shrink), 1);
		const ctx = canvas.getContext("2d");
		if (ctx) {
			ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
			const packed = canvas.toDataURL("image/webp", 0.85);
			if (packed.length < source.length) {
				source = packed;
				width = canvas.width;
				height = canvas.height;
			}
		}
	}
	const { doc } = editor();
	// At its own size when it fits, else as large as the artboard has room for.
	const fit = Math.min((doc.width * 0.9) / width, (doc.height * 0.9) / height, 1);
	const shape = rectShape(
		(doc.width - width * fit) / 2,
		(doc.height - height * fit) / 2,
		width * fit,
		height * fit,
		{ name: nameOfFile(file), picture: { source, width, height }, fill: null },
	);
	shape.stroke.enabled = false;
	shape.glow.enabled = false;
	shape.dots.enabled = false;
	addShapes([shape]);
	notify(
		`Imported ${file.name}`,
		"Move and resize it like any shape. To trace over it, lower its opacity and lock it in the layers.",
		"success",
	);
};

const openDocFile = async (file: File) => {
	let doc = null;
	try {
		doc = repairDoc(JSON.parse(await file.text()));
	} catch {
		doc = null;
	}
	if (!doc) {
		notify(`${file.name} isn't a document`, "Nothing was changed.", "error");
		return;
	}
	const opened = doc;
	replaceDoc(opened, () => notify(`Opened ${opened.name}`));
};

/** Brings files in, each by what it is. */
export const importFiles = async (files: File[]) => {
	for (const file of files) {
		const name = file.name.toLowerCase();
		if (file.type === "image/svg+xml" || name.endsWith(".svg")) {
			await importSvg(file);
		} else if (file.type.startsWith("image/")) {
			await importPicture(file);
		} else if (name.endsWith(FILE_ENDING) || name.endsWith(".json")) {
			await openDocFile(file);
		} else {
			notify(
				`${file.name} can't be imported`,
				"SVGs and pictures (PNG, JPEG, WebP, GIF) can.",
				"error",
			);
		}
	}
};

/** Asks for SVGs and pictures and brings them in. */
export const pickFilesToImport = () => {
	const input = document.createElement("input");
	input.type = "file";
	input.multiple = true;
	input.accept = ".svg,image/svg+xml,image/png,image/jpeg,image/webp,image/gif";
	input.addEventListener("change", () => {
		void importFiles([...(input.files ?? [])]);
	});
	input.click();
};
