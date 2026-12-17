import { mixColors } from "#/lib/color";
import { lerp } from "#/lib/math";

import {
	isAnimatable,
	isPaint,
	pointOfProperty,
	surfaceOfProperty,
	writeProperty,
} from "./animatable";
import { ease } from "./easing";
import { applyEffects, effectsMovePoints } from "./effects";
import { inheritedEffects } from "./groups";
import { mixPaints } from "./mixPaint";
import type { TDoc, TEffect, TGroup, TKeyValue, TShape, TTrack } from "./schema";

/** Between two keyframe values of the same kind: numbers, positions, or colours. */
export const mixValues = (from: TKeyValue, to: TKeyValue, t: number): TKeyValue => {
	if (typeof from === "number" && typeof to === "number") {
		return lerp(from, to, t);
	}
	if (Array.isArray(from) && Array.isArray(to)) {
		return [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
	}
	if (typeof from === "string" && typeof to === "string") {
		return mixColors(from, to, Math.min(Math.max(t, 0), 1));
	}
	if (isPaint(from) && isPaint(to)) {
		return mixPaints(from, to, t);
	}
	return t < 1 ? from : to;
};

/**
 * A track's value at `time`: before its first keyframe that one's value, after its last that
 * one's, between two the first's easing takes it to the second. Undefined without keyframes.
 */
export const sampleTrack = (track: TTrack, time: number): TKeyValue | undefined => {
	const keys = track.keys;
	if (keys.length === 0) {
		return undefined;
	}
	if (time <= keys[0].time) {
		return keys[0].value;
	}
	const last = keys[keys.length - 1];
	if (time >= last.time) {
		return last.value;
	}
	for (let i = 1; i < keys.length; i++) {
		if (time < keys[i].time) {
			const from = keys[i - 1];
			const to = keys[i];
			const span = to.time - from.time;
			const t = span > 0 ? (time - from.time) / span : 1;
			return mixValues(from.value, to.value, ease(from.ease, t, from.easeCurve));
		}
	}
	return last.value;
};

/** A document's tracks by the shape they move. Remembered per track list. */
const tracksByShape = new WeakMap<TTrack[], Map<string, TTrack[]>>();

export const tracksOfShape = (doc: Pick<TDoc, "animation">, shapeId: string): TTrack[] => {
	const tracks = doc.animation.tracks;
	let byShape = tracksByShape.get(tracks);
	if (!byShape) {
		byShape = new Map();
		for (const track of tracks) {
			byShape.set(track.shapeId, [...(byShape.get(track.shapeId) ?? []), track]);
		}
		tracksByShape.set(tracks, byShape);
	}
	return byShape.get(shapeId) ?? NO_TRACKS;
};

const NO_TRACKS: TTrack[] = [];

export const trackOf = (doc: Pick<TDoc, "animation">, shapeId: string, property: string) =>
	tracksOfShape(doc, shapeId).find((track) => track.property === property);

/** Whether anything about the shape changes over time. */
export const isShapeAnimated = (doc: Pick<TDoc, "animation">, shape: TShape) =>
	tracksOfShape(doc, shape.id).some((track) => track.keys.length > 0) ||
	shape.effects.some((effect) => effect.enabled);

/** What of a group takes keyframes: how much of it shows, and where it's moved, turned and resized. */
export const GROUP_PROPERTIES = ["opacity", "x", "y", "rotation", "scaleX", "scaleY"] as const;
export type TGroupProperty = (typeof GROUP_PROPERTIES)[number];

/**
 * A group's own value at `time`. A group is keyframed like a shape, in tracks that name the
 * group where a shape's name the shape.
 */
export const groupValueAt = (
	doc: Pick<TDoc, "animation">,
	group: Pick<TGroup, "id" | "opacity" | "transform">,
	property: TGroupProperty,
	time: number,
): number => {
	const track = trackOf(doc, group.id, property);
	const sampled = track && track.keys.length > 0 ? sampleTrack(track, time) : undefined;
	if (typeof sampled === "number") {
		return sampled;
	}
	return property === "opacity" ? group.opacity : group.transform[property];
};

/** Whether the document moves at all. */
export const isDocAnimated = (doc: TDoc) =>
	doc.shapes.some((shape) => isShapeAnimated(doc, shape)) ||
	doc.groups.some(
		(group) =>
			group.effects.some((effect) => effect.enabled) ||
			tracksOfShape(doc, group.id).some((track) => track.keys.length > 0),
	);

/**
 * The shape as it is at `time`: its keyframed properties set, then its effects applied. The
 * shape itself isn't touched; a shape with nothing animated comes back as it is.
 */
export const poseShape = (
	doc: Pick<TDoc, "animation"> & Partial<Pick<TDoc, "groups">>,
	shape: TShape,
	time: number,
	/** False leaves the effects out: the shape as its keyframes alone have it, which is what editing works on. */
	withEffects = true,
): TShape => {
	const tracks = tracksOfShape(doc, shape.id).filter((track) => track.keys.length > 0);
	// What its groups' effects do to each shape by itself (the rest is done to the group as one).
	const inherited =
		withEffects && doc.groups ? inheritedEffects({ groups: doc.groups }, shape) : NO_INHERITED;
	const hasEffects =
		withEffects && (inherited.length > 0 || shape.effects.some((effect) => effect.enabled));
	if (tracks.length === 0 && !hasEffects) {
		return shape;
	}
	const movesPoints =
		(hasEffects && effectsMovePoints(shape, inherited)) ||
		tracks.some((track) => pointOfProperty(track.property) !== null);
	// Copy what posing may change, and nothing else: edges and surfaces are shared.
	const posed: TShape = {
		...shape,
		transform: { ...shape.transform },
		stroke: { ...shape.stroke, paint: { ...shape.stroke.paint } },
		glow: { ...shape.glow },
		dots: { ...shape.dots },
		fill: shape.fill ? { ...shape.fill } : null,
		points: movesPoints ? shape.points.map((point) => ({ ...point })) : shape.points,
		surfaces: tracks.some((track) => surfaceOfProperty(track.property) !== null)
			? { ...shape.surfaces }
			: shape.surfaces,
	};
	for (const track of tracks) {
		const value = sampleTrack(track, time);
		if (value === undefined) {
			continue;
		}
		if (isAnimatable(track.property)) {
			writeProperty(posed, track.property, value);
		}
	}
	if (hasEffects) {
		applyEffects(posed, time, doc.animation.duration);
		if (inherited.length > 0) {
			applyEffects(posed, time, doc.animation.duration, inherited);
		}
	}
	return posed;
};

const NO_INHERITED: TEffect[] = [];
