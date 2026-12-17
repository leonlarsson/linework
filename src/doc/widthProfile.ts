import type { TVec } from "#/lib/math";

import { flattenCurve } from "./bezier";
import type { IChain } from "./displayList";
import type { TPath } from "./path";

/**
 * A stroke whose width changes along its line: thin at the ends, swelling in the middle,
 * tapering to a point. The profile is a list of stops, each a place along the line (0 to 1)
 * and how much of the stroke's width the line has there (0 to 1); between stops the width
 * runs straight from one to the next. No stops is a line of one width.
 *
 * Such a line can't be drawn as a stroke, so its outline is built here and filled, by the
 * nonzero rule: the outline goes down one side of the line and back up the other, and where
 * it folds over itself inside a tight bend the fold is still inside.
 */
export type TWidthStop = [number, number];

/** The profiles offered by name. "Uniform" is no profile at all. */
export const WIDTH_PROFILES: { id: string; label: string; stops: TWidthStop[] }[] = [
	{ id: "uniform", label: "Uniform", stops: [] },
	{
		id: "taperEnd",
		label: "Taper end",
		stops: [
			[0, 1],
			[0.55, 0.8],
			[1, 0],
		],
	},
	{
		id: "taperStart",
		label: "Taper start",
		stops: [
			[0, 0],
			[0.45, 0.8],
			[1, 1],
		],
	},
	{
		id: "taperBoth",
		label: "Taper both ends",
		stops: [
			[0, 0],
			[0.2, 0.85],
			[0.5, 1],
			[0.8, 0.85],
			[1, 0],
		],
	},
	{
		id: "lens",
		label: "Lens",
		stops: [
			[0, 0],
			[0.25, 0.7],
			[0.5, 1],
			[0.75, 0.7],
			[1, 0],
		],
	},
	{
		id: "wedge",
		label: "Wedge",
		stops: [
			[0, 1],
			[1, 0],
		],
	},
	{
		id: "pinch",
		label: "Pinch",
		stops: [
			[0, 1],
			[0.5, 0.2],
			[1, 1],
		],
	},
];

const sorted = (stops: TWidthStop[]) => [...stops].sort((a, b) => a[0] - b[0]);

/** The name of the offered profile these stops are, or "custom". */
export const profileIdOf = (stops: TWidthStop[]) =>
	WIDTH_PROFILES.find(
		(profile) =>
			profile.stops.length === stops.length &&
			sorted(stops).every(
				(stop, i) =>
					Math.abs(stop[0] - profile.stops[i][0]) < 1e-6 &&
					Math.abs(stop[1] - profile.stops[i][1]) < 1e-6,
			),
	)?.id ?? "custom";

/** How much of the stroke's width the line has at `share` of its length. */
export const widthShareAt = (stops: TWidthStop[], share: number) => {
	if (stops.length === 0) {
		return 1;
	}
	const ordered = sorted(stops);
	if (share <= ordered[0][0]) {
		return ordered[0][1];
	}
	for (let i = 1; i < ordered.length; i++) {
		const [at, value] = ordered[i];
		if (share <= at) {
			const [before, valueBefore] = ordered[i - 1];
			const span = at - before;
			return span < 1e-9 ? value : valueBefore + ((value - valueBefore) * (share - before)) / span;
		}
	}
	return ordered[ordered.length - 1][1];
};

interface ISpot {
	at: TVec;
	/** How far along the whole line, as a length. */
	along: number;
}

/** A line as points close enough together to stand for its curves, without doubles. */
const spotsOf = (chain: IChain): ISpot[] => {
	const spots: ISpot[] = [];
	let along = 0;
	for (const curve of chain.curves) {
		for (const at of flattenCurve(curve)) {
			const last = spots[spots.length - 1];
			if (!last) {
				spots.push({ at, along: 0 });
				continue;
			}
			const step = Math.hypot(at[0] - last.at[0], at[1] - last.at[1]);
			if (step > 1e-6) {
				along += step;
				spots.push({ at, along });
			}
		}
	}
	return spots;
};

/** The part of a line between two lengths along it. */
const between = (spots: ISpot[], from: number, to: number): ISpot[] => {
	const part: ISpot[] = [];
	const spotAt = (along: number, a: ISpot, b: ISpot): ISpot => {
		const share = (along - a.along) / Math.max(b.along - a.along, 1e-9);
		return {
			at: [a.at[0] + (b.at[0] - a.at[0]) * share, a.at[1] + (b.at[1] - a.at[1]) * share],
			along,
		};
	};
	for (let i = 1; i < spots.length; i++) {
		const a = spots[i - 1];
		const b = spots[i];
		if (b.along <= from || a.along >= to) {
			continue;
		}
		if (part.length === 0) {
			part.push(a.along < from ? spotAt(from, a, b) : a);
		}
		part.push(b.along > to ? spotAt(to, a, b) : b);
	}
	return part;
};

const ARC_STEP = Math.PI / 10;

/** Points round `middle` from one direction to another, the short way or by `sweep`. */
const arc = (middle: TVec, radius: number, from: number, sweep: number): TVec[] => {
	const count = Math.max(Math.ceil(Math.abs(sweep) / ARC_STEP), 1);
	const points: TVec[] = [];
	for (let i = 1; i < count; i++) {
		const angle = from + (sweep * i) / count;
		points.push([middle[0] + Math.cos(angle) * radius, middle[1] + Math.sin(angle) * radius]);
	}
	return points;
};

export interface IProfiledStroke {
	width: number;
	stops: TWidthStop[];
	cap: "butt" | "round" | "square";
	join: "miter" | "round" | "bevel";
}

/**
 * One side of a line, moved sideways by half the width the line has at each spot: to the
 * left of the way it runs for `side` 1, to the right for -1. Outer corners are joined.
 */
const sideOf = (spots: ISpot[], halfAt: (spot: ISpot) => number, side: 1 | -1, join: string) => {
	const points: TVec[] = [];
	for (let i = 0; i + 1 < spots.length; i++) {
		const a = spots[i];
		const b = spots[i + 1];
		const length = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
		const normal: TVec = [
			(-(b.at[1] - a.at[1]) / length) * side,
			((b.at[0] - a.at[0]) / length) * side,
		];
		const ha = halfAt(a);
		const hb = halfAt(b);
		if (i > 0) {
			// The corner before this piece: on the outside of a turn the gap is filled.
			const before = spots[i - 1];
			const cross =
				(a.at[0] - before.at[0]) * (b.at[1] - a.at[1]) -
				(a.at[1] - before.at[1]) * (b.at[0] - a.at[0]);
			const last = points[points.length - 1];
			const isOuter = cross * side < 0;
			if (isOuter && ha > 1e-6 && last) {
				const from = Math.atan2(last[1] - a.at[1], last[0] - a.at[0]);
				const to = Math.atan2(normal[1], normal[0]);
				let sweep = to - from;
				while (sweep > Math.PI) {
					sweep -= Math.PI * 2;
				}
				while (sweep < -Math.PI) {
					sweep += Math.PI * 2;
				}
				if (join === "round") {
					points.push(...arc(a.at, ha, from, sweep));
				} else if (join === "miter" && Math.abs(sweep) < Math.PI * 0.84) {
					// A point where the two sides would meet, unless that's too far out.
					const reach = ha / Math.cos(sweep / 2);
					const angle = from + sweep / 2;
					points.push([a.at[0] + Math.cos(angle) * reach, a.at[1] + Math.sin(angle) * reach]);
				}
			}
		}
		points.push(
			[a.at[0] + normal[0] * ha, a.at[1] + normal[1] * ha],
			[b.at[0] + normal[0] * hb, b.at[1] + normal[1] * hb],
		);
	}
	return points;
};

/** The cap past the end of a line that runs towards `heading`: from its left side round to its right. */
const capOf = (end: TVec, heading: number, half: number, cap: string): TVec[] => {
	if (half <= 1e-6 || cap === "butt") {
		return [];
	}
	if (cap === "square") {
		const forward: TVec = [Math.cos(heading) * half, Math.sin(heading) * half];
		const left: TVec = [Math.sin(heading) * half, -Math.cos(heading) * half];
		return [
			[end[0] - left[0] + forward[0], end[1] - left[1] + forward[1]],
			[end[0] + left[0] + forward[0], end[1] + left[1] + forward[1]],
		];
	}
	return arc(end, half, heading + Math.PI / 2, -Math.PI);
};

const headingOf = (from: TVec, to: TVec) => Math.atan2(to[1] - from[1], to[0] - from[0]);

/**
 * The outline of lines drawn with a width profile, to fill by the nonzero rule. Each line has
 * the profile over its own length; with `dash` it's cut into dashes that keep the width the
 * whole line has where they lie.
 */
export const profiledOutline = (
	chains: IChain[],
	stroke: IProfiledStroke,
	dash: { length: number; gap: number; offset: number } | null = null,
): TPath =>
	profiledPolygons(chains, stroke, dash).flatMap(
		(points): TPath => [
			...points.map((p, i): TPath[number] => [i === 0 ? "M" : "L", p[0], p[1]]),
			["Z"],
		],
	);

/** The same outline as closed polygons, each a loop of points. */
export const profiledPolygons = (
	chains: IChain[],
	stroke: IProfiledStroke,
	dash: { length: number; gap: number; offset: number } | null = null,
): TVec[][] => {
	const path: TVec[][] = [];
	const polygon = (points: TVec[]): TVec[][] => (points.length < 3 ? [] : [points]);
	for (const chain of chains) {
		const spots = spotsOf(chain);
		const total = spots[spots.length - 1]?.along ?? 0;
		if (spots.length < 2 || total <= 0) {
			continue;
		}
		const halfAt = (spot: ISpot) =>
			(stroke.width / 2) * Math.max(widthShareAt(stroke.stops, spot.along / total), 0);
		const outline = (part: ISpot[], isLoop: boolean) => {
			if (part.length < 2) {
				return;
			}
			if (isLoop) {
				// Round and round: the corner where it meets itself is joined like any other.
				const round = [...part, { at: part[1].at, along: part[part.length - 1].along }];
				const lead = [{ at: part[part.length - 2].at, along: 0 }, ...round];
				path.push(
					...polygon(sideOf(lead, halfAt, 1, stroke.join).slice(2)),
					...polygon(sideOf(lead, halfAt, -1, stroke.join).slice(2).reverse()),
				);
				return;
			}
			const first = part[0];
			const last = part[part.length - 1];
			const left = sideOf(part, halfAt, 1, stroke.join);
			const right = sideOf(part, halfAt, -1, stroke.join).reverse();
			path.push(
				...polygon([
					...left,
					...capOf(last.at, headingOf(part[part.length - 2].at, last.at), halfAt(last), stroke.cap),
					...right,
					...capOf(first.at, headingOf(part[1].at, first.at), halfAt(first), stroke.cap),
				]),
			);
		};
		if (!dash || dash.length <= 0) {
			outline(spots, chain.isClosed);
			continue;
		}
		const period = dash.length + Math.max(dash.gap, 0.01);
		// Where the first dash starts: slid by the offset, and never past the line's start.
		let start = -((((dash.offset % period) + period) % period) as number);
		for (; start < total; start += period) {
			const from = Math.max(start, 0);
			const to = Math.min(start + dash.length, total);
			if (to > from) {
				outline(between(spots, from, to), false);
			}
		}
	}
	return path;
};
