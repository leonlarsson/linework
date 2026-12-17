import { TAU, type TVec } from "#/lib/math";

import { combineShapes } from "../boolean";
import { newId } from "../ids";
import { makeEdge, makePoint, newShape } from "../makers";
import type { TKeyframe, TPaint, TShape, TStrokePaint, TTrack } from "../schema";
import { freshTopologyOf } from "../topology";
import { WIDTH_PROFILES } from "../widthProfile";

/**
 * What the Solar System is drawn with: orbits seen at a slant, the keyframes that carry a
 * group around one, and a few looks (light on a ball, a gradient placed by hand, a ring's
 * near and far halves).
 */

export const WIDTH = 1920;
export const HEIGHT = 1080;
/** One loop, in which the outermost planet goes around once. */
export const LOOP = 90;
/** The sun's middle. */
export const CX = 960;
export const CY = 500;
/** The orbits are seen from above at a slant: this much of their depth is their height on the page. */
export const TILT = 0.44;
/** A quarter circle's handle length, as a share of its radius. */
export const QUARTER = 0.5523;

/** To two decimals, and never the negative zero a file would bring back as zero. */
export const tidy = (value: number) => Math.round(value * 100) / 100 + 0;

export const profile = (id: string) => WIDTH_PROFILES.find((each) => each.id === id)?.stops ?? [];

/** A gradient along a line placed by hand: from one spot of the shape's box to another. */
export const along = (from: TVec, to: TVec, ...colors: string[]): TStrokePaint & TPaint => ({
	kind: "linear",
	stops: colors.map((color, i) => ({ offset: i / (colors.length - 1), color })),
	gradientAngle: 0,
	gradientLine: [from, to],
	span: "shape",
});

/** Light from one side of a ball. */
export const ball = (...colors: string[]): TPaint => ({
	kind: "radial",
	stops: colors.map((color, i) => ({ offset: i / (colors.length - 1), color })),
	gradientCenter: [0.36, 0.3],
	gradientRadius: 0.8,
	span: "shape",
});

/** Light that fades out from the middle of a shape. */
export const fading = (...colors: string[]): TPaint => ({
	kind: "radial",
	stops: colors.map((color, i) => ({ offset: i / (colors.length - 1), color })),
	gradientCenter: [0.5, 0.5],
	gradientRadius: 0.5,
	span: "shape",
});

/** Half of a ring around a planet: the far half over the top, or the near half under it. */
export const halfRing = (
	name: string,
	[cx, cy]: TVec,
	[rx, ry]: TVec,
	rotation: number,
	isNear: boolean,
	look: Partial<TShape>,
) => {
	const side = isNear ? 1 : -1;
	const left = makePoint([cx - rx, cy]);
	const middle = makePoint([cx, cy + ry * side]);
	const right = makePoint([cx + rx, cy]);
	return newShape({
		name,
		points: [left, middle, right],
		edges: [
			makeEdge(left.id, middle.id, [0, ry * QUARTER * side], [-rx * QUARTER, 0]),
			makeEdge(middle.id, right.id, [rx * QUARTER, 0], [0, ry * QUARTER * side]),
		],
		origin: [cx, cy],
		transform: { x: 0, y: 0, rotation, scaleX: 1, scaleY: 1 },
		...look,
	});
};

/** One shape's area with another's taken out of it, as Object → Subtract leaves it. */
export const cutOut = (from: TShape, cutter: TShape): TShape => {
	const result = combineShapes([from, cutter], "subtract");
	if (!result) {
		return from;
	}
	const shape = { ...from, points: result.points, edges: result.edges, surfaces: {} };
	const filled = new Set(result.filledKeys);
	shape.surfaces = Object.fromEntries(
		freshTopologyOf(shape)
			.surfaces.filter((surface) => !filled.has(surface.key))
			.map((surface) => [surface.key, null]),
	);
	return shape;
};

/**
 * An orbit: an ellipse in the plane the planets share, with the sun at one focus, seen at a
 * slant. A planet's is a circle (`stretch` 0); a comet's is long and thin.
 */
export interface IOrbit {
	/** Half its length. */
	reach: number;
	/** How far from a circle: 0 is one, towards 1 it's ever longer and thinner. */
	stretch?: number;
	/** Which way its long side points in the plane, in radians. */
	turn?: number;
}

const partsOf = ({ reach, stretch = 0, turn = 0 }: IOrbit) => {
	const depth = reach * Math.sqrt(1 - stretch * stretch);
	const cos = Math.cos(turn);
	const sin = Math.sin(turn);
	return {
		stretch,
		// Across and down the page, each a swing: so much with the cosine, so much with the sine.
		x: { cos: reach * cos, sin: -depth * sin, middle: -reach * stretch * cos },
		y: { cos: TILT * reach * sin, sin: TILT * depth * cos, middle: -TILT * reach * stretch * sin },
	};
};

/** Where something on an orbit is on the page, at an angle around it. */
export const onOrbit = (orbit: IOrbit, angle: number): TVec => {
	const { x, y } = partsOf(orbit);
	return [
		CX + x.middle + x.cos * Math.cos(angle) + x.sin * Math.sin(angle),
		CY + y.middle + y.cos * Math.cos(angle) + y.sin * Math.sin(angle),
	];
};

/** An orbit's path as a shape: four curves, exact however the orbit lies. */
export const orbitPath = (name: string, orbit: IOrbit, look: Partial<TShape>) => {
	const { x, y } = partsOf(orbit);
	const spots = [0, 1, 2, 3].map((quarter) => {
		const angle = (quarter * TAU) / 4;
		return {
			point: makePoint(onOrbit(orbit, angle)),
			// The way it's heading there, a quarter circle's handle long.
			heading: [
				(-x.cos * Math.sin(angle) + x.sin * Math.cos(angle)) * QUARTER + 0,
				(-y.cos * Math.sin(angle) + y.sin * Math.cos(angle)) * QUARTER + 0,
			] as TVec,
		};
	});
	return newShape({
		name,
		points: spots.map((spot) => spot.point),
		edges: spots.map((spot, i) => {
			const next = spots[(i + 1) % 4];
			return makeEdge(spot.point.id, next.point.id, spot.heading, [
				-next.heading[0] + 0,
				-next.heading[1] + 0,
			]);
		}),
		origin: [CX + x.middle, CY + y.middle],
		...look,
	});
};

/** When something that started at `start` is at `angle`, going around `turnCount` times a loop. */
const timeAt = (orbit: IOrbit, start: number, angle: number, turnCount: number) => {
	const stretch = orbit.stretch ?? 0;
	// It sweeps equal areas in equal times: fast near the sun, slow far from it.
	const swept = (at: number) => at - stretch * Math.sin(at);
	return ((swept(start) - swept(angle)) / (TAU * turnCount)) * LOOP;
};

/** The angles keyframes are set at, from the start to the end of the loop, `count` to a turn. */
const anglesOf = (start: number, turnCount: number, count: number, from = 0) => {
	const end = start - TAU * turnCount;
	const step = TAU / count;
	const angles = [start];
	// On a grid that starts at `from`, so a swing's turning points can be among them.
	for (let k = Math.floor((start - from) / step); from + k * step > end + 1e-6; k--) {
		const angle = from + k * step;
		if (angle < start - 1e-6) {
			angles.push(angle);
		}
	}
	angles.push(end);
	return angles;
};

/**
 * Keyframes that take a group around an orbit, from `start`, `turnCount` times a loop. Its
 * place across and its place down the page each swing like a pendulum, so each gets keyframes
 * at its own turning points and evenly between, with a custom ease that follows the swing:
 * the group stays on the drawn orbit, and keeps to the speed an orbit that shape has.
 */
export const orbitTracks = (
	groupId: string,
	orbit: IOrbit,
	start: number,
	turnCount: number,
	keysPerTurn = 8,
): TTrack[] => {
	const { x, y, stretch } = partsOf(orbit);
	return [
		{ property: "x", swing: x },
		{ property: "y", swing: y },
	].map(({ property, swing }) => {
		const at = (angle: number) => swing.cos * Math.cos(angle) + swing.sin * Math.sin(angle);
		// How fast the value changes, in units a second.
		const speed = (angle: number) =>
			((-swing.cos * Math.sin(angle) + swing.sin * Math.cos(angle)) * -(TAU * turnCount)) /
			LOOP /
			(1 - stretch * Math.cos(angle));
		const turning = Math.atan2(swing.sin, swing.cos);
		const angles = anglesOf(start, turnCount, keysPerTurn, turning);
		const keys: TKeyframe[] = angles.map((angle, i) => {
			const time = i === angles.length - 1 ? LOOP : timeAt(orbit, start, angle, turnCount);
			const next = angles[i + 1] ?? angle - TAU / keysPerTurn;
			const change = at(next) - at(angle);
			const length = timeAt(orbit, start, next, turnCount) - timeAt(orbit, start, angle, turnCount);
			const key: TKeyframe = {
				id: newId(),
				time: Math.max(time, 0) + 0,
				value: tidy(at(angle) - at(start)),
				ease: "linear",
			};
			if (Math.abs(change) > 1e-6) {
				key.ease = "custom";
				key.easeCurve = [
					1 / 3,
					(speed(angle) * length) / 3 / change + 0,
					2 / 3,
					1 - (speed(next) * length) / 3 / change + 0,
				];
			}
			return key;
		});
		return { id: newId(), shapeId: groupId, property, keys };
	});
};

/**
 * Keyframes that keep a shape turned from the sun as it goes around (a planet's night side),
 * or turned to trail behind it (a comet's tail).
 */
export const turnedFromSun = (
	shape: TShape,
	orbit: IOrbit,
	start: number,
	turnCount: number,
	keysPerTurn = 16,
	/** Turned to trail behind where it's going instead: a tail left along the path. */
	trailsBehind = false,
) => {
	const angles = anglesOf(start, turnCount, keysPerTurn, start);
	const step = (angles[1] - angles[0] > 0 ? 1 : -1) * 0.002;
	let last = 0;
	const keys: TKeyframe[] = angles.map((angle, i) => {
		const [x, y] = onOrbit(orbit, angle);
		const [nextX, nextY] = onOrbit(orbit, angle + step);
		let degrees =
			((trailsBehind ? Math.atan2(y - nextY, x - nextX) : Math.atan2(y - CY, x - CX)) * 360) / TAU;
		// Never a jump of a whole turn from one keyframe to the next.
		if (i > 0) {
			degrees += 360 * Math.round((last - degrees) / 360);
		}
		last = degrees;
		return {
			id: newId(),
			time:
				i === angles.length - 1 ? LOOP : Math.max(timeAt(orbit, start, angle, turnCount), 0) + 0,
			value: tidy(degrees),
			ease: "linear",
		};
	});
	shape.transform = { ...shape.transform, rotation: keys[0].value as number };
	return {
		track: { id: newId(), shapeId: shape.id, property: "rotation", keys } as TTrack,
		angles,
	};
};

/** How far from the sun something on an orbit is, in the plane, at an angle. */
export const distanceAt = (orbit: IOrbit, angle: number) =>
	orbit.reach * (1 - (orbit.stretch ?? 0) * Math.cos(angle));

/** The time of each of `angles` on an orbit: for tracks that follow one beside `turnedFromSun`. */
export const timesOf = (orbit: IOrbit, start: number, turnCount: number, angles: number[]) =>
	angles.map((angle, i) =>
		i === angles.length - 1 ? LOOP : Math.max(timeAt(orbit, start, angle, turnCount), 0) + 0,
	);
