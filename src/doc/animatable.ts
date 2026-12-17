import type { TKeyValue, TPaint, TShape } from "./schema";
import { paintOfSurface } from "./topology";

/**
 * What can be keyframed on a shape. Each entry says how to read the value from a shape and
 * how to write one back; the inspector's keyframe buttons, the timeline and playback all work
 * from this list. A point's position is animatable too, as the property `pt:<point id>`, and
 * so is what paints: the properties in `PAINTS`, and `surface:<key>` for one surface's own fill.
 */
export interface IAnimatable {
	id: string;
	/** As the timeline and the inspector name it. */
	label: string;
	type: "number" | "color";
	/** Null when the shape has no such value right now (a stroke colour while it's a gradient). */
	read: (shape: TShape) => number | string | null;
	write: (shape: TShape, value: number | string) => void;
}

const numberOf = (value: number | string) => (typeof value === "number" ? value : 0);

export const ANIMATABLE: IAnimatable[] = [
	{
		id: "x",
		label: "Position X",
		type: "number",
		read: (shape) => shape.transform.x,
		write: (shape, value) => {
			shape.transform.x = numberOf(value);
		},
	},
	{
		id: "y",
		label: "Position Y",
		type: "number",
		read: (shape) => shape.transform.y,
		write: (shape, value) => {
			shape.transform.y = numberOf(value);
		},
	},
	{
		id: "rotation",
		label: "Rotation",
		type: "number",
		read: (shape) => shape.transform.rotation,
		write: (shape, value) => {
			shape.transform.rotation = numberOf(value);
		},
	},
	{
		id: "scaleX",
		label: "Scale X",
		type: "number",
		read: (shape) => shape.transform.scaleX,
		write: (shape, value) => {
			shape.transform.scaleX = numberOf(value);
		},
	},
	{
		id: "scaleY",
		label: "Scale Y",
		type: "number",
		read: (shape) => shape.transform.scaleY,
		write: (shape, value) => {
			shape.transform.scaleY = numberOf(value);
		},
	},
	{
		id: "opacity",
		label: "Opacity",
		type: "number",
		read: (shape) => shape.opacity,
		write: (shape, value) => {
			shape.opacity = Math.min(Math.max(numberOf(value), 0), 1);
		},
	},
	{
		id: "hueShift",
		label: "Hue shift",
		type: "number",
		read: (shape) => shape.hueShift,
		write: (shape, value) => {
			shape.hueShift = numberOf(value);
		},
	},
	{
		id: "strokeWidth",
		label: "Stroke width",
		type: "number",
		read: (shape) => shape.stroke.width,
		write: (shape, value) => {
			shape.stroke.width = Math.max(numberOf(value), 0);
		},
	},
	{
		id: "trimStart",
		label: "Trim start",
		type: "number",
		read: (shape) => shape.stroke.trimStart,
		write: (shape, value) => {
			shape.stroke.trimStart = Math.min(Math.max(numberOf(value), 0), 1);
		},
	},
	{
		id: "trimEnd",
		label: "Trim end",
		type: "number",
		read: (shape) => shape.stroke.trimEnd,
		write: (shape, value) => {
			shape.stroke.trimEnd = Math.min(Math.max(numberOf(value), 0), 1);
		},
	},
	{
		id: "dashOffset",
		label: "Dash offset",
		type: "number",
		read: (shape) => shape.stroke.dashOffset,
		write: (shape, value) => {
			shape.stroke.dashOffset = numberOf(value);
		},
	},
	{
		id: "glowRadius",
		label: "Glow radius",
		type: "number",
		read: (shape) => shape.glow.radius,
		write: (shape, value) => {
			shape.glow.radius = Math.max(numberOf(value), 0);
		},
	},
	{
		id: "glowStrength",
		label: "Glow strength",
		type: "number",
		read: (shape) => shape.glow.strength,
		write: (shape, value) => {
			shape.glow.strength = Math.max(numberOf(value), 0);
		},
	},
	{
		id: "dotSize",
		label: "Dot size",
		type: "number",
		read: (shape) => shape.dots.size,
		write: (shape, value) => {
			shape.dots.size = Math.max(numberOf(value), 0.5);
		},
	},
	{
		id: "cornerRadius",
		label: "Corner radius",
		type: "number",
		read: (shape) => shape.cornerRadius,
		write: (shape, value) => {
			shape.cornerRadius = Math.max(numberOf(value), 0);
		},
	},
];

export type TAnimatableId = (typeof ANIMATABLE)[number]["id"];

const BY_ID = new Map(ANIMATABLE.map((entry) => [entry.id, entry]));

export const animatableOf = (property: string) => BY_ID.get(property);

/** The paints that can be keyframed whole: a colour, a gradient or a pattern at each keyframe. */
export const PAINTS: Record<
	string,
	{
		label: string;
		read: (shape: TShape) => TPaint | null;
		write: (shape: TShape, paint: TPaint) => void;
	}
> = {
	fill: {
		label: "Fill",
		read: (shape) => shape.fill,
		write: (shape, paint) => {
			shape.fill = paint;
		},
	},
	strokePaint: {
		label: "Stroke color",
		read: (shape) => shape.stroke.paint,
		write: (shape, paint) => {
			if (paint.kind === "solid" || paint.kind === "linear" || paint.kind === "radial") {
				shape.stroke.paint = paint;
			}
		},
	},
};

const SURFACE_PREFIX = "surface:";

/** The property name of one surface's own fill. */
export const surfaceProperty = (surfaceKey: string) => `${SURFACE_PREFIX}${surfaceKey}`;

/** The surface a property fills, or null when it's not a surface's. */
export const surfaceOfProperty = (property: string) =>
	property.startsWith(SURFACE_PREFIX) ? property.slice(SURFACE_PREFIX.length) : null;

/** Whether a property's keyframes hold paints. */
export const isPaintProperty = (property: string) =>
	property in PAINTS || surfaceOfProperty(property) !== null;

export const isPaint = (value: TKeyValue | null | undefined): value is TPaint =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const POINT_PREFIX = "pt:";

/** The property name of a point's position. */
export const pointProperty = (pointId: string) => `${POINT_PREFIX}${pointId}`;

/** The point a property moves, or null when it's not a point's. */
export const pointOfProperty = (property: string) =>
	property.startsWith(POINT_PREFIX) ? property.slice(POINT_PREFIX.length) : null;

/** A property's value on a shape as it is without animation, or null when it has none. */
export const readProperty = (shape: TShape, property: string): TKeyValue | null => {
	const pointId = pointOfProperty(property);
	if (pointId !== null) {
		const point = shape.points.find((candidate) => candidate.id === pointId);
		return point ? [point.x, point.y] : null;
	}
	const surfaceKey = surfaceOfProperty(property);
	if (surfaceKey !== null) {
		return paintOfSurface(shape, surfaceKey);
	}
	if (property in PAINTS) {
		return PAINTS[property].read(shape);
	}
	return animatableOf(property)?.read(shape) ?? null;
};

/** Writes a property's value onto a shape (a draft, or a copy being posed). */
export const writeProperty = (shape: TShape, property: string, value: TKeyValue) => {
	const pointId = pointOfProperty(property);
	if (pointId !== null) {
		const point = shape.points.find((candidate) => candidate.id === pointId);
		if (point && Array.isArray(value)) {
			point.x = value[0];
			point.y = value[1];
		}
		return;
	}
	if (isPaint(value)) {
		const surfaceKey = surfaceOfProperty(property);
		if (surfaceKey !== null) {
			shape.surfaces[surfaceKey] = value;
		} else {
			PAINTS[property]?.write(shape, value);
		}
		return;
	}
	if (!Array.isArray(value)) {
		animatableOf(property)?.write(shape, value);
	}
};

/** How the timeline names a property. */
export const labelOfProperty = (property: string) => {
	if (pointOfProperty(property) !== null) {
		return "Point";
	}
	if (surfaceOfProperty(property) !== null) {
		return "Surface fill";
	}
	return PAINTS[property]?.label ?? animatableOf(property)?.label ?? property;
};

/** Whether a property is one keyframes can drive. */
export const isAnimatable = (property: string) =>
	pointOfProperty(property) !== null ||
	isPaintProperty(property) ||
	animatableOf(property) !== undefined;

/**
 * Tracks of surface fills follow their surface when an edit renames it (cutting an edge in two
 * gives the surface around it a new key). Returns the tracks to rename: track id to new property.
 */
export const surfaceTrackRenames = (
	tracks: { id: string; shapeId: string; property: string }[],
	before: Map<string, TShape>,
	after: Map<string, TShape>,
	surfaceKeysOf: (shape: TShape) => string[],
) => {
	const renames = new Map<string, string>();
	for (const track of tracks) {
		const key = surfaceOfProperty(track.property);
		const was = before.get(track.shapeId);
		const now = after.get(track.shapeId);
		if (key === null || !was || !now || was.edges === now.edges) {
			continue;
		}
		const keys = surfaceKeysOf(now);
		if (keys.includes(key)) {
			continue;
		}
		const taken = new Set(
			tracks.filter((other) => other.shapeId === track.shapeId).map((other) => other.property),
		);
		const mine = new Set(key.split("+"));
		let best: { key: string; share: number } | null = null;
		for (const candidate of keys) {
			if (
				taken.has(surfaceProperty(candidate)) ||
				[...renames.values()].includes(surfaceProperty(candidate))
			) {
				continue;
			}
			const theirs = candidate.split("+");
			const shared = theirs.filter((id) => mine.has(id)).length;
			const share = shared / (mine.size + theirs.length - shared);
			if (share >= 0.5 && (!best || share > best.share)) {
				best = { key: candidate, share };
			}
		}
		if (best) {
			renames.set(track.id, surfaceProperty(best.key));
		}
	}
	return renames;
};

/** Whether a property belongs to a shape's outline (a point's place, a surface's fill), and so goes when the outline is replaced. */
export const isOutlineProperty = (property: string) =>
	pointOfProperty(property) !== null || surfaceOfProperty(property) !== null;
