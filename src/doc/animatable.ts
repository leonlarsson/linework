import type { TKeyValue, TShape } from "./schema";

/**
 * What can be keyframed on a shape. Each entry says how to read the value from a shape and
 * how to write one back; the inspector's keyframe buttons, the timeline and playback all work
 * from this list. A point's position is animatable too, as the property `pt:<point id>`.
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

const colorOf = (value: number | string) => (typeof value === "string" ? value : "#000000");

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
		id: "strokeColor",
		label: "Stroke color",
		type: "color",
		read: (shape) => (shape.stroke.paint.kind === "solid" ? shape.stroke.paint.color : null),
		write: (shape, value) => {
			if (shape.stroke.paint.kind === "solid") {
				shape.stroke.paint.color = colorOf(value);
			}
		},
	},
	{
		id: "fillColor",
		label: "Fill color",
		type: "color",
		read: (shape) => (shape.fill?.kind === "solid" ? shape.fill.color : null),
		write: (shape, value) => {
			if (shape.fill?.kind === "solid") {
				shape.fill.color = colorOf(value);
			}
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
	if (!Array.isArray(value)) {
		animatableOf(property)?.write(shape, value);
	}
};

/** How the timeline names a property. */
export const labelOfProperty = (property: string) =>
	pointOfProperty(property) !== null ? "Point" : (animatableOf(property)?.label ?? property);
