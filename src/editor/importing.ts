import { makeGroup, rectShape } from "#/doc/makers";
import { mainColorOf } from "#/doc/paint";
import { pdfToSvg } from "#/doc/pdf";
import type { TGroup, TShape } from "#/doc/schema";
import { svgInText } from "#/doc/svgText";

import { isOwnCopy, noteOutsidePaste } from "./commands";
import type { IFileHandle } from "./fileHandles";
import { shapesFromSvg } from "./importSvg";
import { FILE_ENDING, openDocFile } from "./persistence";
import { editor, NO_SELECTION } from "./store";
import { notify } from "./toasts";
import { toolOf } from "./tools";

/**
 * Bringing files in: an SVG becomes shapes that can be edited and animated (and so does a PDF's
 * first page, or an .ai file's, which holds its artwork as a PDF), a picture (PNG,
 * JPEG, WebP, GIF) becomes one shape that can be moved, resized, faded and traced over, and
 * a document file is opened.
 */

/** Pictures larger than this on a side are made smaller, so documents stay light enough to keep. */
const LONGEST_PICTURE_SIDE = 1600;
/** Pictures within this many bytes are kept as they are; others are packed again. */
const LIGHT_PICTURE_BYTES = 400_000;

/**
 * Adds shapes on top; with a name, and more than one of them, as a group of that name. The
 * groups the shapes came with (`inner`) go inside it.
 */
const addShapes = (shapes: TShape[], groupName?: string, inner: TGroup[] = []) => {
	const state = editor();
	toolOf(state.tool).onCancel?.();
	const group = groupName && shapes.length > 1 ? makeGroup(groupName) : null;
	state.commit((doc) => {
		if (group) {
			doc.groups.push(group);
		}
		doc.groups.push(
			...inner.map((own) => ({ ...own, parentId: own.parentId ?? group?.id ?? null })),
		);
		doc.shapes.push(
			...shapes.map((shape) => ({ ...shape, groupId: shape.groupId ?? group?.id ?? null })),
		);
	});
	state.setTool("select");
	state.select({ ...NO_SELECTION, shapeIds: shapes.map((shape) => shape.id) });
};

const nameOfFile = (file: File) => file.name.replace(/\.[^.]+$/, "") || "Picture";

/**
 * Brings SVG code in as shapes. `from` is what to call where it came from: a file's name, or
 * "the pasted SVG". Returns whether anything was added.
 */
export const importSvgText = (
	text: string,
	from: string,
	groupName: string,
	/** What was left out before the SVG was made (a PDF's text and pictures). */
	skippedBefore = 0,
) => {
	const state = editor();
	const svg = svgInText(text);
	const imported =
		svg === null
			? null
			: shapesFromSvg(svg, {
					width: state.doc.width,
					height: state.doc.height,
					currentColor: mainColorOf(state.brush.stroke.paint),
				});
	if (!imported) {
		notify(`Couldn't read ${from}`, "Nothing was changed.", "error");
		return false;
	}
	const skipped = imported.skippedCount + skippedBefore;
	const left =
		skipped === 1
			? " Skipped 1 unsupported element (text or image)."
			: skipped > 1
				? ` Skipped ${skipped} unsupported elements (text or images).`
				: "";
	if (imported.shapes.length === 0) {
		notify(`Nothing to import from ${from}`, `It has no paths or shapes.${left}`, "error");
		return false;
	}
	addShapes(imported.shapes, groupName, imported.groups);
	const count = imported.shapes.length;
	notify(
		`Imported ${count} shape${count === 1 ? "" : "s"} from ${from}`,
		`${count > 1 ? "Added as one group." : ""}${left}`.trim() || undefined,
		"success",
	);
	return true;
};

const importSvg = async (file: File) =>
	importSvgText(await file.text(), file.name, nameOfFile(file));

const importPdf = async (file: File) => {
	const artwork = await pdfToSvg(new Uint8Array(await file.arrayBuffer()));
	if (!artwork) {
		notify(
			`Couldn't read ${file.name}`,
			file.name.toLowerCase().endsWith(".ai")
				? "Only .ai files saved with PDF content can be read."
				: "Nothing was changed.",
			"error",
		);
		return;
	}
	importSvgText(artwork.svg, file.name, nameOfFile(file), artwork.skippedCount);
};

const isPdfFile = (file: File) => file.type === "application/pdf" || /\.(pdf|ai)$/i.test(file.name);

/**
 * Takes what a paste brought from outside: copied files (SVGs, pictures, a screenshot) or SVG
 * code as text, alone or inside HTML. Returns whether there was anything of that kind, so the
 * caller knows not to paste the editor's own copied shapes as well.
 */
export const importFromPaste = (data: DataTransfer | null) => {
	if (!data) {
		return false;
	}
	const files = [...data.files];
	if (files.length > 0) {
		void importFiles(files);
		return true;
	}
	const text = data.getData("text/plain");
	if (text !== "" && isOwnCopy(text)) {
		// What Copy here put on the clipboard: pasted as the shapes themselves, keyframes and all.
		return false;
	}
	for (const candidate of [text, data.getData("text/html")]) {
		if (svgInText(candidate) !== null) {
			noteOutsidePaste(text);
			importSvgText(candidate, "the pasted SVG", "Pasted SVG");
			return true;
		}
	}
	return false;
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
		notify(`Couldn't read ${file.name}`, "Nothing was changed.", "error");
		return;
	}
	let width = image.naturalWidth;
	let height = image.naturalHeight;
	if (width === 0 || height === 0) {
		notify(`Couldn't read ${file.name}`, "Nothing was changed.", "error");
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
	notify(`Imported ${file.name}`, "To trace over it, lower its opacity and lock it.", "success");
};

/** Brings files in, each by what it is. */
export const importFiles = async (files: File[], handles: (IFileHandle | null)[] = []) => {
	for (const [at, file] of files.entries()) {
		const name = file.name.toLowerCase();
		if (file.type === "image/svg+xml" || name.endsWith(".svg")) {
			await importSvg(file);
		} else if (isPdfFile(file)) {
			await importPdf(file);
		} else if (file.type.startsWith("image/")) {
			await importPicture(file);
		} else if (name.endsWith(FILE_ENDING) || name.endsWith(".json")) {
			await openDocFile(file, handles[at] ?? null);
		} else {
			notify(
				`Can't import ${file.name}`,
				name.endsWith(".eps")
					? "EPS can't be read. Save it as SVG or PDF instead."
					: "Supported files: SVG, PDF, AI, PNG, JPEG, WebP, GIF.",
				"error",
			);
		}
	}
};

/** Asks for SVGs, PDFs and pictures and brings them in. */
export const pickFilesToImport = () => {
	const input = document.createElement("input");
	input.type = "file";
	input.multiple = true;
	input.accept =
		".svg,image/svg+xml,.pdf,application/pdf,.ai,image/png,image/jpeg,image/webp,image/gif";
	input.addEventListener("change", () => {
		void importFiles([...(input.files ?? [])]);
	});
	input.click();
};
