import type { Draft } from "immer";

import { readProperty, writeProperty } from "#/doc/animatable";
import { newId } from "#/doc/ids";
import { sampleTrack, trackOf } from "#/doc/pose";
import type { TDoc, TEase, TKeyValue, TShape } from "#/doc/schema";

import { editor } from "./store";

/** Two times within this of each other are the same moment (the playhead sits on frames). */
export const SAME_TIME = 1e-4;

/**
 * A property's value at `time` as its keyframes have it, or as stored when it has none.
 * Effects aren't in it: this is what an edit starts from and writes back to.
 */
export const valueAt = (
	doc: Pick<TDoc, "animation">,
	shape: TShape,
	property: string,
	time: number,
): TKeyValue | null => {
	const track = trackOf(doc, shape.id, property);
	const sampled = track ? sampleTrack(track, time) : undefined;
	return sampled ?? readProperty(shape, property);
};

/** Sets a keyframe at `time` (replacing one already there). The document is a draft. */
export const setKey = (
	doc: Draft<TDoc>,
	shapeId: string,
	property: string,
	time: number,
	value: TKeyValue,
	ease: TEase = "easeInOut",
) => {
	let track = doc.animation.tracks.find(
		(candidate) => candidate.shapeId === shapeId && candidate.property === property,
	);
	if (!track) {
		doc.animation.tracks.push({ id: newId(), shapeId, property, keys: [] });
		track = doc.animation.tracks[doc.animation.tracks.length - 1];
	}
	const existing = track.keys.find((key) => Math.abs(key.time - time) < SAME_TIME);
	if (existing) {
		existing.value = value;
		return;
	}
	track.keys.push({ id: newId(), time, value, ease });
	track.keys.sort((a, b) => a.time - b.time);
};

/** Removes the keyframe at `time`; a track left without any goes too. */
export const removeKeyAt = (doc: Draft<TDoc>, shapeId: string, property: string, time: number) => {
	const track = doc.animation.tracks.find(
		(candidate) => candidate.shapeId === shapeId && candidate.property === property,
	);
	if (!track) {
		return;
	}
	track.keys = track.keys.filter((key) => Math.abs(key.time - time) >= SAME_TIME);
	if (track.keys.length === 0) {
		doc.animation.tracks = doc.animation.tracks.filter((candidate) => candidate !== track);
	}
};

/**
 * Writes an animatable property the way an edit should: as a keyframe at the playhead when
 * the property has keyframes (or Auto-key is on), else as its stored value. Call it inside
 * `commit()`. Every edit of an animatable property goes through here: writing straight to the
 * document would be undone by the next frame's keyframes.
 */
export const writeAnimated = (
	doc: Draft<TDoc>,
	shapeId: string,
	property: string,
	value: TKeyValue,
) => {
	const { time, autoKey } = editor();
	const shape = doc.shapes.find((candidate) => candidate.id === shapeId);
	if (!shape) {
		return;
	}
	const hasKeys = doc.animation.tracks.some(
		(track) => track.shapeId === shapeId && track.property === property && track.keys.length > 0,
	);
	if (hasKeys || autoKey) {
		setKey(doc, shapeId, property, time, value);
		if (hasKeys) {
			return;
		}
	}
	writeProperty(shape, property, value);
};

/** How a property stands at the playhead: no keyframes, keyframes elsewhere, or one right here. */
export type TKeyState = "none" | "animated" | "onKey";

export const keyStateOf = (
	doc: Pick<TDoc, "animation">,
	shapeId: string,
	property: string,
	time: number,
): TKeyState => {
	const track = trackOf(doc, shapeId, property);
	if (!track || track.keys.length === 0) {
		return "none";
	}
	return track.keys.some((key) => Math.abs(key.time - time) < SAME_TIME) ? "onKey" : "animated";
};
