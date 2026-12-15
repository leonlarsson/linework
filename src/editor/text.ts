import antonUrl from "@fontsource/anton/files/anton-latin-400-normal.woff?url";
import serifUrl from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff?url";
import interUrl from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import monoUrl from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url";
import groteskUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url";
import type { Font } from "opentype.js";

import type { TShape } from "#/doc/schema";
import { filledShapeFromPathData } from "#/doc/svgPath";
import { keepOnHotReload } from "#/lib/hot";
import type { TVec } from "#/lib/math";

import { editor, NO_SELECTION } from "./store";
import { notify } from "./toasts";
import { toolOf } from "./tools";
import { textSpot } from "./tools/text";

/**
 * Text: what's typed becomes shapes, one per letter (or one for all of it), made from the
 * font's own outlines. From then on they're shapes like any other: points to edit, surfaces to
 * fill, everything to animate. The words can't be retyped afterwards.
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

export const loadFont = (id: string): Promise<Font> => {
	const known = fonts.loading.get(id);
	if (known) {
		return known;
	}
	const builtIn = BUILT_IN.find((font) => font.id === id) ?? BUILT_IN[0];
	const loading = fetch(builtIn.url)
		.then((response) => response.arrayBuffer())
		.then(parseFont);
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
		if (!fonts.own.some((own) => own.id === choice.id)) {
			fonts.own.push(choice);
		}
		return choice;
	} catch {
		notify(
			`${file.name} couldn't be read as a font`,
			"TTF, OTF and WOFF files can. WOFF2 can't yet.",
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

/** Where every letter of the text goes, each line centred on x = 0, the first baseline at y = 0. */
export const layoutText = (font: Font, options: ITextOptions): ITextLayout => {
	const scale = options.size / font.unitsPerEm;
	const letters: ILetter[] = [];
	const missing: string[] = [];
	let minX = 0;
	let maxX = 0;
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
		glyphs.forEach((glyph, i) => {
			const character = characters[i] ?? "";
			if (glyph.index === 0 && character.trim() !== "") {
				missing.push(character);
				return;
			}
			const d = glyph.getPath(starts[i] - x / 2, baseline, options.size).toPathData(3);
			if (d !== "") {
				letters.push({ character, d });
			}
		});
		minX = Math.min(minX, -x / 2);
		maxX = Math.max(maxX, x / 2);
	});
	const top = -font.ascender * scale;
	const bottom = (lines.length - 1) * options.size * options.lineHeight - font.descender * scale;
	return { letters, x: minX, y: top, width: maxX - minX, height: bottom - top, missing };
};

const moveShape = (shape: TShape, by: TVec) => {
	for (const point of shape.points) {
		point.x += by[0];
		point.y += by[1];
	}
	shape.origin = [shape.origin[0] + by[0], shape.origin[1] + by[1]];
};

interface IPlaceTextOptions extends ITextOptions {
	fontId: string;
	color: string;
	/** One shape for every letter, or one for all of them. */
	isPerLetter: boolean;
}

/** Puts the text in the document as shapes, and selects them. Returns how many shapes it made. */
export const placeText = async (options: IPlaceTextOptions) => {
	const font = await loadFont(options.fontId);
	const layout = layoutText(font, options);
	const fill = { kind: "solid" as const, color: options.color };
	const title = options.text.replace(/\s+/g, " ").trim().slice(0, 32) || "Text";
	const shapes = options.isPerLetter
		? layout.letters.flatMap(
				(letter) => filledShapeFromPathData(letter.d, letter.character, fill) ?? [],
			)
		: [
				filledShapeFromPathData(layout.letters.map((letter) => letter.d).join(" "), title, fill),
			].flatMap((shape) => shape ?? []);
	if (shapes.length === 0) {
		notify("Nothing to place", "Type something the font has letters for.", "error");
		return 0;
	}
	const state = editor();
	const at = textSpot() ?? [state.doc.width / 2, state.doc.height / 2];
	// The middle of the text's box goes where it was asked for.
	const by: TVec = [at[0] - (layout.x + layout.width / 2), at[1] - (layout.y + layout.height / 2)];
	for (const shape of shapes) {
		moveShape(shape, by);
	}
	toolOf(state.tool).onCancel?.();
	state.commit((doc) => {
		doc.shapes.push(...shapes);
	});
	state.setTool("select");
	state.select({ ...NO_SELECTION, shapeIds: shapes.map((shape) => shape.id) });
	const left =
		layout.missing.length > 0
			? ` The font has no letter for ${[...new Set(layout.missing)].join(" ")}, so ${layout.missing.length === 1 ? "it was" : "those were"} left out.`
			: "";
	notify(
		options.isPerLetter ? `Placed ${shapes.length} letters` : "Placed the text as one shape",
		`They're shapes now: fill, edit and animate them like any other.${left}`,
		"success",
	);
	return shapes.length;
};
