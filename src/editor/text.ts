import antonUrl from "@fontsource/anton/files/anton-latin-400-normal.woff?url";
import serifUrl from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff?url";
import interUrl from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import monoUrl from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url";
import groteskUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url";
import type { Font } from "opentype.js";

import { isOutlineProperty } from "#/doc/animatable";
import { newId } from "#/doc/ids";
import { makeGroup, newShape } from "#/doc/makers";
import { moveOrigin } from "#/doc/operations";
import type { TPaint, TShape, TText } from "#/doc/schema";
import { filledShapeFromPathData } from "#/doc/svgPath";
import { keepOnHotReload } from "#/lib/hot";
import type { TVec } from "#/lib/math";

import { editor, NO_SELECTION, selectedShapes, shapeById } from "./store";
import { notify } from "./toasts";
import { textSpot } from "./tools/text";

/**
 * Text: a shape that remembers its words (`shape.text`), so they can be retyped, set in
 * another font or resized for as long as it stays text. Its points and edges are the letters'
 * outlines, drawn again here whenever the words or their setting change; everything else
 * about it (fill, stroke, glow, transform, effects, keyframes) is a shape's. Converting it to
 * shapes gives the letters as shapes of their own, with points to edit.
 */

export interface IFontChoice {
	id: string;
	label: string;
}

/** The fonts that come with the app. */
const BUILT_IN: (IFontChoice & { url: string })[] = [
	{ id: "inter", label: "Inter Bold", url: interUrl },
	{ id: "grotesk", label: "Space Grotesk Bold", url: groteskUrl },
	{ id: "serif", label: "DM Serif Display", url: serifUrl },
	{ id: "anton", label: "Anton", url: antonUrl },
	{ id: "mono", label: "JetBrains Mono Bold", url: monoUrl },
];

const fonts = keepOnHotReload("fonts", () => ({
	loading: new Map<string, Promise<Font>>(),
	/** The fonts read so far, to set text without waiting. */
	ready: new Map<string, Font>(),
	/** Fonts brought in from files, for as long as the page is open. */
	own: [] as IFontChoice[],
}));

export const fontChoices = (): IFontChoice[] => [
	...BUILT_IN.map(({ id, label }) => ({ id, label })),
	...fonts.own,
];

export const DEFAULT_FONT_ID = BUILT_IN[0].id;

const parseFont = async (data: ArrayBuffer) => {
	// The font reader is only fetched when text is first used.
	const { parse } = await import("opentype.js");
	return parse(data);
};

/** Whether a font can be had: one of the app's own, or one brought in while the page has been open. */
export const hasFont = (id: string) =>
	BUILT_IN.some((font) => font.id === id) || fonts.loading.has(id);

/** A font already read, or null while it's still on its way (`loadFont` fetches it). */
export const fontNow = (id: string): Font | null => fonts.ready.get(id) ?? null;

/** Reads a font. One that can't be had (a file from an earlier visit) gives the first of the app's own. */
export const loadFont = (id: string): Promise<Font> => {
	const known = fonts.loading.get(id);
	if (known) {
		return known;
	}
	const builtIn = BUILT_IN.find((font) => font.id === id) ?? BUILT_IN[0];
	if (builtIn.id !== id) {
		return loadFont(builtIn.id).then((font) => {
			fonts.ready.set(id, font);
			return font;
		});
	}
	const loading = fetch(builtIn.url)
		.then((response) => response.arrayBuffer())
		.then(parseFont)
		.then((font) => {
			fonts.ready.set(id, font);
			return font;
		});
	fonts.loading.set(id, loading);
	// A failed load is tried again the next time it's asked for.
	loading.catch(() => fonts.loading.delete(id));
	return loading;
};

/** A font from a file (TTF, OTF or WOFF) as a choice of its own. Null when it can't be read. */
export const addFontFile = async (file: File): Promise<IFontChoice | null> => {
	try {
		const font = await parseFont(await file.arrayBuffer());
		const choice = {
			id: `own:${file.name}`,
			label: file.name.replace(/\.[^.]+$/, ""),
		};
		fonts.loading.set(choice.id, Promise.resolve(font));
		fonts.ready.set(choice.id, font);
		if (!fonts.own.some((own) => own.id === choice.id)) {
			fonts.own.push(choice);
		}
		return choice;
	} catch {
		notify(
			`Couldn't read ${file.name}`,
			"Use a TTF, OTF or WOFF file. WOFF2 isn't supported yet.",
			"error",
		);
		return null;
	}
};

export interface ITextOptions {
	text: string;
	/** The height of the font's em box, in document units. */
	size: number;
	/** Added between letters, as a share of the size. */
	letterSpacing: number;
	/** From one line's baseline to the next, as a multiple of the size. */
	lineHeight: number;
	/** Which side of x = 0 the lines are set from; centred on it when left out. */
	align?: TText["align"];
}

export interface ILetter {
	character: string;
	/** Its outline as path data, where it sits in the text. */
	d: string;
}

export interface ITextLayout {
	letters: ILetter[];
	/** The box around all of it. */
	x: number;
	y: number;
	width: number;
	height: number;
	/** Characters the font has no letter for. */
	missing: string[];
}

/** Where every letter of the text goes: each line set from x = 0 by its alignment, the first baseline at y = 0. */
export const layoutText = (font: Font, options: ITextOptions): ITextLayout => {
	const scale = options.size / font.unitsPerEm;
	const letters: ILetter[] = [];
	const missing: string[] = [];
	let minX = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	const align = options.align ?? "center";
	const lines = options.text.split("\n");
	lines.forEach((line, lineIndex) => {
		const glyphs = font.stringToGlyphs(line);
		const characters = [...line];
		// Where each letter starts, before the line is centred.
		const starts: number[] = [];
		let x = 0;
		glyphs.forEach((glyph, i) => {
			starts.push(x);
			const next = glyphs[i + 1];
			const kerning = next ? font.getKerningValue(glyph, next) : 0;
			x += ((glyph.advanceWidth ?? 0) + kerning) * scale;
			if (next) {
				x += options.letterSpacing * options.size;
			}
		});
		const baseline = lineIndex * options.size * options.lineHeight;
		const left = align === "left" ? 0 : align === "right" ? -x : -x / 2;
		glyphs.forEach((glyph, i) => {
			const character = characters[i] ?? "";
			if (glyph.index === 0 && character.trim() !== "") {
				missing.push(character);
				return;
			}
			const d = glyph.getPath(starts[i] + left, baseline, options.size).toPathData(3);
			if (d !== "") {
				letters.push({ character, d });
			}
		});
		minX = Math.min(minX, left);
		maxX = Math.max(maxX, left + x);
	});
	const top = -font.ascender * scale;
	const bottom = (lines.length - 1) * options.size * options.lineHeight - font.descender * scale;
	return { letters, x: minX, y: top, width: maxX - minX, height: bottom - top, missing };
};

const titleOf = (content: string) => content.replace(/\s+/g, " ").trim().slice(0, 32) || "Text";

const optionsOf = (text: TText): ITextOptions => ({
	text: text.content,
	size: text.size,
	letterSpacing: text.letterSpacing,
	lineHeight: text.lineHeight,
	align: text.align,
});

/** Any paint will do to find which surfaces of an outline are holes. */
const INK: TPaint = { kind: "solid", color: "#000000" };

/** The points, edges and holes that the words draw, in the shape's own space. */
const outlineOf = (font: Font, text: TText) => {
	const layout = layoutText(font, optionsOf(text));
	const d = layout.letters.map((letter) => letter.d).join(" ");
	const made = d === "" ? null : filledShapeFromPathData(d, "", INK);
	return {
		layout,
		points: made?.points ?? [],
		edges: made?.edges ?? [],
		surfaces: made?.surfaces ?? {},
	};
};

const middleOf = (layout: ITextLayout): TVec => [
	layout.x + layout.width / 2,
	layout.y + layout.height / 2,
];

interface IPlaceTextOptions extends TText {
	color: string;
}

/** Puts text in the document as a shape of its own, and selects it. */
export const placeText = async ({ color, ...text }: IPlaceTextOptions) => {
	const font = await loadFont(text.fontId);
	const { layout, points, edges, surfaces } = outlineOf(font, text);
	if (edges.length === 0) {
		notify("Nothing to place", "The font has no glyphs for this text.", "error");
		return null;
	}
	const state = editor();
	const at = textSpot() ?? [state.doc.width / 2, state.doc.height / 2];
	const middle = middleOf(layout);
	const shape = newShape({
		name: titleOf(text.content),
		text,
		points,
		edges,
		surfaces,
		fill: { kind: "solid", color },
		origin: middle,
		// The middle of the text's box goes where it was asked for.
		transform: { x: at[0] - middle[0], y: at[1] - middle[1], rotation: 0, scaleX: 1, scaleY: 1 },
	});
	shape.stroke.enabled = false;
	state.commit((doc) => {
		doc.shapes.push(shape);
	});
	state.setTool("select");
	state.select({ ...NO_SELECTION, shapeIds: [shape.id] });
	if (layout.missing.length > 0) {
		notify(
			"Some characters were left out",
			`Not in the font: ${[...new Set(layout.missing)].join(" ")}`,
		);
	}
	return shape.id;
};

/** Which change of a text is the latest asked for, so an earlier one still waiting for its font gives way. */
const asked = new Map<string, number>();

const setText = (shapeId: string, text: TText, font: Font) => {
	const state = editor();
	const before = shapeById(state.doc, shapeId);
	if (!before?.text) {
		return;
	}
	const { layout, points, edges, surfaces } = outlineOf(font, text);
	// A change of alignment alone leaves the words where they are: only the side they grow
	// from changes. So the shape is moved back by as far as its outline moved over.
	const fontBefore = fontNow(before.text.fontId);
	const slide =
		text.align !== before.text.align && fontBefore
			? middleOf(layoutText(fontBefore, optionsOf(before.text)))[0] -
				middleOf(layoutText(fontBefore, optionsOf({ ...before.text, align: text.align })))[0]
			: 0;
	state.commit(
		(doc) => {
			const shape = doc.shapes.find((candidate) => candidate.id === shapeId);
			if (!shape?.text) {
				return;
			}
			if (shape.name === titleOf(shape.text.content)) {
				shape.name = titleOf(text.content);
			}
			shape.text = text;
			shape.points = points;
			shape.edges = edges;
			shape.surfaces = surfaces;
			if (slide !== 0) {
				const turn = (shape.transform.rotation * Math.PI) / 180;
				const along = slide * shape.transform.scaleX;
				shape.transform.x += along * Math.cos(turn);
				shape.transform.y += along * Math.sin(turn);
			}
			if (layout.width > 0 && layout.height > 0) {
				// Around its new middle, without the words moving on the page.
				moveOrigin(shape, middleOf(layout));
			}
			// Keyframes of points are of an outline that's gone.
			doc.animation.tracks = doc.animation.tracks.filter(
				(track) => !(track.shapeId === shapeId && isOutlineProperty(track.property)),
			);
		},
		{ coalesce: `text-${shapeId}` },
	);
};

/**
 * Changes a text shape's words or how they're set, and draws its outline again. At once when
 * the font is at hand (so typing stays in step), else as soon as it has been read.
 */
export const changeText = (shapeId: string, changes: Partial<TText>) => {
	const shape = shapeById(editor().doc, shapeId);
	if (!shape?.text) {
		return;
	}
	const text = { ...shape.text, ...changes };
	const turn = (asked.get(shapeId) ?? 0) + 1;
	asked.set(shapeId, turn);
	const font = fontNow(text.fontId);
	if (font) {
		setText(shapeId, text, font);
		return;
	}
	void loadFont(text.fontId).then((loaded) => {
		if (asked.get(shapeId) === turn) {
			setText(shapeId, text, loaded);
		}
	});
};

/** The letters of a text shape as shapes of their own, looking as the text did. */
const lettersOf = (shape: TShape, text: TText, font: Font, groupId: string) =>
	layoutText(font, optionsOf(text)).letters.flatMap((letter) => {
		const made = filledShapeFromPathData(letter.d, letter.character, INK);
		if (!made) {
			return [];
		}
		const one: TShape = {
			...structuredClone(shape),
			id: newId(),
			name: letter.character,
			text: null,
			groupId,
			points: made.points,
			edges: made.edges,
			surfaces: made.surfaces,
		};
		// Each turns and resizes around its own middle from here on.
		moveOrigin(one, made.origin);
		return [one];
	});

/**
 * Turns the selected text into plain shapes, one for each letter, kept together in a group.
 * Their points can then be edited; the words can't be retyped any more.
 */
export const convertTextToShapes = async () => {
	const texts = selectedShapes(editor()).filter((shape) => shape.text && !shape.isLocked);
	if (texts.length === 0) {
		return;
	}
	const fontsById = new Map<string, Font>();
	for (const shape of texts) {
		const id = shape.text?.fontId ?? DEFAULT_FONT_ID;
		if (hasFont(id) && !fontsById.has(id)) {
			fontsById.set(id, await loadFont(id));
		}
	}
	const state = editor();
	const madeIds: string[] = [];
	state.commit((doc) => {
		for (const source of texts) {
			const { id } = source;
			const at = doc.shapes.findIndex((shape) => shape.id === id);
			const shape = doc.shapes[at];
			const font = source.text ? fontsById.get(source.text.fontId) : undefined;
			if (!shape?.text || !source.text) {
				continue;
			}
			if (!font) {
				// Its font is no longer at hand: the outline it has is kept, as one shape.
				shape.text = null;
				madeIds.push(shape.id);
				continue;
			}
			// A group of the letters, inside whatever group the text was in.
			const group = makeGroup(titleOf(source.text.content), { parentId: source.groupId });
			// Made from the shape as it was before this change began: a plain copy, not a draft.
			const letters = lettersOf(source, source.text, font, group.id);
			if (letters.length < 2) {
				shape.text = null;
				madeIds.push(shape.id);
				continue;
			}
			doc.groups.push(group);
			doc.shapes.splice(at, 1, ...letters);
			doc.animation.tracks = doc.animation.tracks.filter((track) => track.shapeId !== id);
			madeIds.push(...letters.map((letter) => letter.id));
		}
	});
	state.select({ ...NO_SELECTION, shapeIds: madeIds });
	notify("Converted to shapes", "The letters are shapes now. Their points can be edited.");
};
