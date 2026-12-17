import antonUrl from "@fontsource/anton/files/anton-latin-400-normal.woff?url";
import serifUrl from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff?url";
import interUrl from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import monoUrl from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url";
import groteskUrl from "@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url";
import type { Font } from "opentype.js";

import { isOutlineProperty } from "#/doc/animatable";
import { flattenCurve, type TCurve } from "#/doc/bezier";
import { bakeCorners } from "#/doc/corners";
import { chainsOf } from "#/doc/displayList";
import { newId } from "#/doc/ids";
import { makeGroup, newShape } from "#/doc/makers";
import { moveOrigin } from "#/doc/operations";
import type { TDoc, TPaint, TShape, TText } from "#/doc/schema";
import { filledShapeFromPathData } from "#/doc/svgPath";
import { indexShape } from "#/doc/topology";
import { keepOnHotReload } from "#/lib/hot";
import { distance, type TVec } from "#/lib/math";

import { keepFont, keptFont, keptFontNames } from "./fontStore";
import { editor, NO_SELECTION, selectedShapes, setDocFollower, shapeById } from "./store";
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
	/** Fonts brought in from files, on this visit or an earlier one. */
	own: [] as IFontChoice[],
}));

/** The fonts kept in this browser from earlier visits become choices again; their files are read when used. */
export const restoreFonts = () =>
	keptFontNames().then(
		(kept) => {
			for (const choice of kept) {
				if (!fonts.own.some((own) => own.id === choice.id)) {
					fonts.own.push(choice);
				}
			}
		},
		() => undefined,
	);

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
	BUILT_IN.some((font) => font.id === id) ||
	fonts.loading.has(id) ||
	fonts.own.some((own) => own.id === id);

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
		// One of the user's own: kept in this browser, or else gone, and the first built-in stands in.
		const loading = keptFont(id)
			.then((kept) => (kept ? parseFont(kept.data) : loadFont(builtIn.id)))
			.catch(() => loadFont(builtIn.id))
			.then((font) => {
				fonts.ready.set(id, font);
				return font;
			});
		fonts.loading.set(id, loading);
		loading.catch(() => fonts.loading.delete(id));
		return loading;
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
		const data = await file.arrayBuffer();
		const font = await parseFont(data);
		const choice = {
			id: `own:${file.name}`,
			label: file.name.replace(/\.[^.]+$/, ""),
		};
		// Kept for later visits; without room for it, it lasts as long as the page.
		keepFont({ ...choice, data }).catch(() => undefined);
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
	/** Lines longer than this are broken between words. */
	boxWidth?: number | null;
	/** A line the letters follow, on one row. */
	onPath?: TText["onPath"];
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

/** How wide a run of text is set. */
const widthOf = (font: Font, text: string, options: ITextOptions) => {
	const scale = options.size / font.unitsPerEm;
	const glyphs = font.stringToGlyphs(text);
	let width = 0;
	glyphs.forEach((glyph, i) => {
		const next = glyphs[i + 1];
		width += ((glyph.advanceWidth ?? 0) + (next ? font.getKerningValue(glyph, next) : 0)) * scale;
		if (next) {
			width += options.letterSpacing * options.size;
		}
	});
	return width;
};

/** A typed line as the lines that fit the box: broken between words, never inside one. */
const wrapLine = (font: Font, line: string, options: ITextOptions, width: number) => {
	const lines: string[] = [];
	let current = "";
	for (const word of line.split(" ")) {
		const longer = current === "" ? word : `${current} ${word}`;
		if (current !== "" && widthOf(font, longer, options) > width) {
			lines.push(current);
			current = word;
		} else {
			current = longer;
		}
	}
	lines.push(current);
	return lines;
};

/** A line to set letters along: its length, and the place and direction at a distance along it. */
const measurePath = (onPath: NonNullable<TText["onPath"]>) => {
	const spots: TVec[] = [];
	for (const curve of onPath.curves) {
		const flat = flattenCurve(curve as TCurve, 24);
		spots.push(...(spots.length > 0 ? flat.slice(1) : flat));
	}
	const lengths = [0];
	for (let i = 1; i < spots.length; i++) {
		lengths.push(lengths[i - 1] + distance(spots[i - 1], spots[i]));
	}
	const total = lengths[lengths.length - 1];
	const at = (along: number) => {
		const s = onPath.isClosed && total > 0 ? ((along % total) + total) % total : along;
		// Past either end, the line runs on straight.
		let i = 1;
		while (i < spots.length - 1 && lengths[i] < s) {
			i += 1;
		}
		const from = spots[i - 1];
		const to = spots[i];
		const span = lengths[i] - lengths[i - 1] || 1;
		const t = (s - lengths[i - 1]) / span;
		return {
			spot: [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t] as TVec,
			angle: Math.atan2(to[1] - from[1], to[0] - from[0]),
		};
	};
	return { total, at, spots };
};

const tidy = (value: number) => Math.round(value * 1000) / 1000;

/** The letters of one row, each turned to follow the line under it. */
const layoutOnPath = (font: Font, options: ITextOptions): ITextLayout => {
	const onPath = options.onPath as NonNullable<TText["onPath"]>;
	const scale = options.size / font.unitsPerEm;
	const path = measurePath(onPath);
	const line = options.text.replace(/\s*\n\s*/g, " ");
	const glyphs = font.stringToGlyphs(line);
	const characters = [...line];
	const width = widthOf(font, line, options);
	const align = options.align ?? "center";
	const start =
		(align === "left" ? 0 : align === "right" ? path.total - width : (path.total - width) / 2) +
		onPath.offset * path.total;
	const letters: ILetter[] = [];
	const missing: string[] = [];
	let x = 0;
	glyphs.forEach((glyph, i) => {
		const advance = (glyph.advanceWidth ?? 0) * scale;
		const next = glyphs[i + 1];
		const character = characters[i] ?? "";
		const { spot, angle } = path.at(start + x + advance / 2);
		x += advance + (next ? font.getKerningValue(glyph, next) * scale : 0);
		if (next) {
			x += options.letterSpacing * options.size;
		}
		if (glyph.index === 0 && character.trim() !== "") {
			missing.push(character);
			return;
		}
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		const place = (px: number, py: number) =>
			`${tidy(spot[0] + px * cos - py * sin)} ${tidy(spot[1] + px * sin + py * cos)}`;
		// Drawn around the middle of its own width, then turned and put on the line.
		const d = glyph
			.getPath(-advance / 2, 0, options.size)
			.commands.map((command) => {
				switch (command.type) {
					case "M":
					case "L":
						return `${command.type}${place(command.x, command.y)}`;
					case "C":
						return `C${place(command.x1, command.y1)} ${place(command.x2, command.y2)} ${place(command.x, command.y)}`;
					case "Q":
						return `Q${place(command.x1, command.y1)} ${place(command.x, command.y)}`;
					default:
						return "Z";
				}
			})
			.join("");
		if (d !== "") {
			letters.push({ character, d });
		}
	});
	const xs = path.spots.map((spot) => spot[0]);
	const ys = path.spots.map((spot) => spot[1]);
	const left = Math.min(...xs) - options.size;
	const top = Math.min(...ys) - options.size;
	return {
		letters,
		x: left,
		y: top,
		width: Math.max(...xs) + options.size - left,
		height: Math.max(...ys) + options.size - top,
		missing,
	};
};

/** Where every letter of the text goes: each line set from x = 0 by its alignment, the first baseline at y = 0. */
export const layoutText = (font: Font, options: ITextOptions): ITextLayout => {
	if (options.onPath) {
		return layoutOnPath(font, options);
	}
	const scale = options.size / font.unitsPerEm;
	const letters: ILetter[] = [];
	const missing: string[] = [];
	let minX = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	const align = options.align ?? "center";
	const { boxWidth } = options;
	const lines = options.text
		.split("\n")
		.flatMap((line) => (boxWidth ? wrapLine(font, line, options, boxWidth) : [line]));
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
	boxWidth: text.boxWidth,
	onPath: text.onPath,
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
			if (layout.width > 0 && layout.height > 0 && !text.onPath) {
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

/** The text and the line of a selection that is one of each, for putting the one on the other. */
export const textAndLineOf = (shapes: TShape[]) => {
	const [text, ...moreText] = shapes.filter((shape) => shape.text);
	const [line, ...moreLines] = shapes.filter(
		(shape) => !shape.text && !shape.picture && shape.edges.length > 0,
	);
	return text && line && moreText.length === 0 && moreLines.length === 0 && shapes.length === 2
		? { text, line }
		: null;
};

/** The line a shape draws for text to follow: its longest, with its corners as they're drawn. */
const lineOf = (shape: TShape) => {
	const baked = structuredClone(shape);
	bakeCorners(baked);
	const [chain] = chainsOf(baked.edges, indexShape(baked)).sort(
		(a, b) => b.curves.length - a.curves.length,
	);
	return chain ?? null;
};

/**
 * Keeps every text that follows a line on that line: after a change to the line (its points,
 * its place, its turn or size) or to the text's own place, the text is laid along the line as
 * it is now. A text whose line is gone keeps the line as it last was.
 */
const textsOnTheirLines = (before: TDoc, next: TDoc): TDoc => {
	if (next.shapes === before.shapes) {
		return next;
	}
	const beforeById = new Map(before.shapes.map((shape) => [shape.id, shape]));
	const nextById = new Map(next.shapes.map((shape) => [shape.id, shape]));
	const changes = new Map<string, TShape>();
	for (const shape of next.shapes) {
		const onPath = shape.text?.onPath;
		if (!shape.text || !onPath?.lineId) {
			continue;
		}
		const line = nextById.get(onPath.lineId);
		if (!line || line.text) {
			changes.set(shape.id, {
				...shape,
				text: { ...shape.text, onPath: { ...onPath, lineId: null } },
			});
			continue;
		}
		// Neither has changed: nothing to do (unchanged shapes are the very same objects).
		if (beforeById.get(line.id) === line && beforeById.get(shape.id) === shape) {
			continue;
		}
		const textBefore = beforeById.get(shape.id);
		const placeOf = (one: TShape) => JSON.stringify([one.transform, one.origin]);
		if (
			beforeById.get(line.id) === line &&
			textBefore?.text?.onPath?.lineId === line.id &&
			placeOf(textBefore) !== placeOf(shape)
		) {
			// The text itself was moved, turned or resized: its line goes with it.
			changes.set(line.id, {
				...line,
				transform: { ...shape.transform },
				origin: [...shape.origin] as TVec,
			});
			continue;
		}
		const chain = lineOf(line);
		if (!chain) {
			continue;
		}
		const isSame =
			JSON.stringify(chain.curves) === JSON.stringify(onPath.curves) &&
			chain.isClosed === onPath.isClosed &&
			JSON.stringify([line.transform, line.origin]) ===
				JSON.stringify([shape.transform, shape.origin]);
		if (isSame) {
			continue;
		}
		const text = {
			...shape.text,
			onPath: { ...onPath, curves: chain.curves, isClosed: chain.isClosed },
		};
		const font = fontNow(text.fontId);
		const placed = {
			...shape,
			text,
			transform: { ...line.transform },
			origin: [...line.origin] as TVec,
		};
		if (!font) {
			// Its font isn't read yet: the letters are set again as soon as it is.
			changes.set(shape.id, placed);
			void loadFont(text.fontId).then(() => changeText(shape.id, {}));
			continue;
		}
		const { points, edges, surfaces } = outlineOf(font, text);
		changes.set(shape.id, { ...placed, points, edges, surfaces });
	}
	return changes.size === 0
		? next
		: { ...next, shapes: next.shapes.map((shape) => changes.get(shape.id) ?? shape) };
};

setDocFollower(textsOnTheirLines);

/**
 * Sets the selected text along the selected line. The line stays a shape of its own, to
 * change, hide or delete: the text follows it for as long as it's there.
 */
export const putTextOnPath = () => {
	const state = editor();
	const pair = textAndLineOf(selectedShapes(state));
	if (!pair?.text.text || pair.text.isLocked) {
		notify("Select a text and a line", "The text is set along the line.");
		return;
	}
	const chain = lineOf(pair.line);
	if (!chain) {
		return;
	}
	const { id } = pair.text;
	// The text takes the line's place, turn and size, so the line's own space is the text's.
	state.commit(
		(doc) => {
			const shape = doc.shapes.find((candidate) => candidate.id === id);
			if (shape) {
				shape.transform = { ...pair.line.transform };
				shape.origin = [...pair.line.origin];
				doc.animation.tracks = doc.animation.tracks.filter(
					(track) =>
						!(
							track.shapeId === id &&
							["x", "y", "rotation", "scaleX", "scaleY"].includes(track.property)
						),
				);
			}
		},
		{ coalesce: `text-${id}` },
	);
	changeText(id, {
		onPath: { lineId: pair.line.id, curves: chain.curves, isClosed: chain.isClosed, offset: 0 },
		boxWidth: null,
	});
	state.endCoalescing();
	state.select({ ...NO_SELECTION, shapeIds: [id] });
};

/** Sets a text that follows a line in rows again, where it is. */
export const releaseTextFromPath = () => {
	for (const shape of selectedShapes(editor())) {
		if (shape.text?.onPath && !shape.isLocked) {
			changeText(shape.id, { onPath: null });
		}
	}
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
