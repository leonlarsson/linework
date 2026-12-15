import { round, type TVec } from "#/lib/math";

/**
 * A path as the display list keeps it: move, line, cubic curve, close, and "O", a whole circle
 * by its centre and radius (dots and halftones are thousands of them, so it gets its own letter).
 */
export type TSegment =
	| ["M", number, number]
	| ["L", number, number]
	| ["C", number, number, number, number, number, number]
	| ["Z"]
	| ["O", number, number, number];

export type TPath = TSegment[];

export const rectPath = (x: number, y: number, width: number, height: number): TPath => [
	["M", x, y],
	["L", x + width, y],
	["L", x + width, y + height],
	["L", x, y + height],
	["Z"],
];

export const polygonPath = (points: TVec[]): TPath => [
	...points.map((p, i): TSegment => [i === 0 ? "M" : "L", p[0], p[1]]),
	["Z"],
];

/** The path as an SVG `d` attribute. */
export const pathToSvg = (path: TPath, decimals = 2) => {
	const n = (value: number) => String(round(value, decimals));
	const parts: string[] = [];
	for (const segment of path) {
		switch (segment[0]) {
			case "M":
			case "L":
				parts.push(`${segment[0]}${n(segment[1])} ${n(segment[2])}`);
				break;
			case "C":
				parts.push(
					`C${n(segment[1])} ${n(segment[2])} ${n(segment[3])} ${n(segment[4])} ${n(segment[5])} ${n(segment[6])}`,
				);
				break;
			case "Z":
				parts.push("Z");
				break;
			case "O": {
				const [, cx, cy, r] = segment;
				parts.push(
					`M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`,
				);
				break;
			}
		}
	}
	return parts.join("");
};
