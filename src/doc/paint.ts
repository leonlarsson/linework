import { rotateHue } from "#/lib/color";
import { centerOf, degToRad, type IBounds, lerp, type TVec } from "#/lib/math";

import type { TPath } from "./path";
import type { TGradientStop, TPaint, TPaintSpan } from "./schema";

/** A paint worked out for one place: a colour, or a gradient with its real coordinates. */
export type TResolvedPaint =
	| { kind: "solid"; color: string }
	| { kind: "linear"; x1: number; y1: number; x2: number; y2: number; stops: TGradientStop[] }
	| { kind: "radial"; cx: number; cy: number; r: number; stops: TGradientStop[] }
	| {
			kind: "grain";
			color: string;
			backgroundColor: string | null;
			/** One speck's size on the page: the tile is drawn this many times its own size. */
			size: number;
			strength: number;
			seed: number;
	  };

export const tint = (color: string, hueShift: number) =>
	hueShift === 0 ? color : rotateHue(color, hueShift);

const tintStops = (stops: TGradientStop[], hueShift: number) =>
	hueShift === 0 ? stops : stops.map((stop) => ({ ...stop, color: tint(stop.color, hueShift) }));

/**
 * What a paint is laid across: a surface by itself or the whole shape. A colour and grain
 * don't depend on a box, so they're the same either way and are drawn as one across the shape.
 */
export const spanOfPaint = (paint: TPaint): TPaintSpan => ("span" in paint ? paint.span : "shape");

/** A colour, or a gradient laid across `box`. Patterns give their main colour (see `patternOf`). */
export const resolvePaint = (paint: TPaint, box: IBounds, hueShift: number): TResolvedPaint => {
	const width = box.maxX - box.minX;
	const height = box.maxY - box.minY;
	const [cx, cy] = centerOf(box);
	switch (paint.kind) {
		case "linear": {
			if (paint.gradientLine) {
				const [[x1, y1], [x2, y2]] = paint.gradientLine;
				return {
					kind: "linear",
					x1: box.minX + width * x1,
					y1: box.minY + height * y1,
					x2: box.minX + width * x2,
					y2: box.minY + height * y2,
					stops: tintStops(paint.stops, hueShift),
				};
			}
			const angle = degToRad(paint.gradientAngle);
			const dx = Math.cos(angle);
			const dy = Math.sin(angle);
			// Far enough each way that the box's corners get the first and last colours.
			const reach = (Math.abs(dx) * width + Math.abs(dy) * height) / 2;
			return {
				kind: "linear",
				x1: cx - dx * reach,
				y1: cy - dy * reach,
				x2: cx + dx * reach,
				y2: cy + dy * reach,
				stops: tintStops(paint.stops, hueShift),
			};
		}
		case "radial":
			return {
				kind: "radial",
				cx: box.minX + width * paint.gradientCenter[0],
				cy: box.minY + height * paint.gradientCenter[1],
				r: Math.max(Math.max(width, height) * paint.gradientRadius, 0.01),
				stops: tintStops(paint.stops, hueShift),
			};
		case "grain":
			return {
				kind: "grain",
				color: tint(paint.color, hueShift),
				backgroundColor: paint.backgroundColor ? tint(paint.backgroundColor, hueShift) : null,
				size: paint.grainSize,
				strength: paint.grainStrength,
				seed: paint.grainSeed,
			};
		default:
			return { kind: "solid", color: tint(paint.color, hueShift) };
	}
};

/**
 * The line a gradient runs along in `box`: from its first colour to its last. For a radial one,
 * from its middle straight out to its edge.
 */
export const gradientAxisOf = (
	paint: Extract<TPaint, { kind: "linear" | "radial" }>,
	box: IBounds,
): [TVec, TVec] => {
	const resolved = resolvePaint(paint, box, 0);
	if (resolved.kind === "linear") {
		return [
			[resolved.x1, resolved.y1],
			[resolved.x2, resolved.y2],
		];
	}
	if (resolved.kind === "radial") {
		return [
			[resolved.cx, resolved.cy],
			[resolved.cx + resolved.r, resolved.cy],
		];
	}
	return [centerOf(box), centerOf(box)];
};

/** A pattern, as paths to draw clipped to what it fills. */
export interface IPattern {
	backgroundColor: string | null;
	color: string;
	path: TPath;
	/** Set when the path is lines to stroke; otherwise it's shapes to fill. */
	lineWidth: number | null;
}

const MAX_PER_AXIS = 260;

/** The dots or lines of a pattern paint, laid across `box`; null for paints that aren't patterns. */
export const patternOf = (paint: TPaint, box: IBounds, hueShift: number): IPattern | null => {
	if (paint.kind !== "dots" && paint.kind !== "hatch") {
		return null;
	}
	const center = centerOf(box);
	const width = box.maxX - box.minX;
	const height = box.maxY - box.minY;
	const reach = Math.hypot(width, height) / 2;
	const path: TPath = [];
	const common = {
		backgroundColor: paint.backgroundColor ? tint(paint.backgroundColor, hueShift) : null,
		color: tint(paint.color, hueShift),
	};

	if (paint.kind === "dots") {
		const spacing = Math.max(paint.dotSpacing, (reach * 2) / MAX_PER_AXIS);
		const grid = degToRad(paint.gridAngle);
		const cos = Math.cos(grid);
		const sin = Math.sin(grid);
		const fade = degToRad(paint.fadeAngle);
		const fadeX = Math.cos(fade);
		const fadeY = Math.sin(fade);
		const fadeReach = (Math.abs(fadeX) * width + Math.abs(fadeY) * height) / 2 || 1;
		const count = Math.ceil(reach / spacing) + 1;
		for (let i = -count; i <= count; i++) {
			for (let j = -count; j <= count; j++) {
				const x = center[0] + (i * cos - j * sin) * spacing;
				const y = center[1] + (i * sin + j * cos) * spacing;
				if (
					x < box.minX - spacing ||
					x > box.maxX + spacing ||
					y < box.minY - spacing ||
					y > box.maxY + spacing
				) {
					continue;
				}
				const along = ((x - center[0]) * fadeX + (y - center[1]) * fadeY) / fadeReach;
				const share = lerp(
					paint.dotSizeShare,
					paint.dotSizeShareAtEnd,
					Math.min(Math.max((along + 1) / 2, 0), 1),
				);
				const radius = (share * spacing) / 2;
				if (radius > 0.04) {
					path.push(["O", x, y, radius]);
				}
			}
		}
		return { ...common, path, lineWidth: null };
	}

	const spacing = Math.max(paint.lineSpacing, (reach * 2) / (MAX_PER_AXIS * 2));
	const count = Math.ceil(reach / spacing) + 1;
	const families = paint.isCrossed ? [paint.hatchAngle, paint.hatchAngle + 90] : [paint.hatchAngle];
	for (const degrees of families) {
		const angle = degToRad(degrees);
		const along: TVec = [Math.cos(angle), Math.sin(angle)];
		const across: TVec = [-along[1], along[0]];
		for (let i = -count; i <= count; i++) {
			const x = center[0] + across[0] * i * spacing;
			const y = center[1] + across[1] * i * spacing;
			path.push(["M", x - along[0] * reach, y - along[1] * reach]);
			path.push(["L", x + along[0] * reach, y + along[1] * reach]);
		}
	}
	return { ...common, path, lineWidth: paint.lineWidth };
};

/** One colour that stands for a paint: for a swatch, a dot, a glow. */
export const mainColorOf = (paint: TPaint): string => {
	if (paint.kind === "linear" || paint.kind === "radial") {
		return paint.stops[0]?.color ?? "#000000";
	}
	return paint.color;
};

/** A paint as a CSS background, for swatches in the panels. */
export const paintToCss = (paint: TPaint | null): string => {
	if (!paint) {
		return "transparent";
	}
	const stops = (list: TGradientStop[]) =>
		[...list]
			.sort((a, b) => a.offset - b.offset)
			.map((stop) => `${stop.color} ${Math.round(stop.offset * 100)}%`)
			.join(", ");
	switch (paint.kind) {
		case "solid":
			return paint.color;
		case "linear":
			return `linear-gradient(${paint.gradientAngle + 90}deg, ${stops(paint.stops)})`;
		case "radial":
			return `radial-gradient(circle at ${paint.gradientCenter[0] * 100}% ${paint.gradientCenter[1] * 100}%, ${stops(paint.stops)})`;
		case "dots":
			return `radial-gradient(circle, ${paint.color} 38%, ${paint.backgroundColor ?? "transparent"} 42%) 0 0 / 6px 6px`;
		case "hatch":
			return `repeating-linear-gradient(${paint.hatchAngle + 90}deg, ${paint.color} 0 1px, ${paint.backgroundColor ?? "transparent"} 1px 4px)`;
		case "grain":
			return `radial-gradient(circle at 30% 40%, ${paint.color} 0 1px, transparent 1.5px) 0 0 / 5px 5px, radial-gradient(circle at 70% 75%, ${paint.color} 0 0.8px, transparent 1.2px) 0 0 / 7px 7px, ${paint.backgroundColor ?? "transparent"}`;
	}
};
