import type { Draft } from "immer";

import { groupOpacityAt } from "#/doc/pose";
import type { TGroup, TKeyValue, TShape } from "#/doc/schema";

import { keyStateOf, removeKeyAt, setKey, writeAnimated } from "./animate";
import { editor } from "./store";

/** Changes several shapes at once, as one undo step (and one with the last, given the same `coalesce`). */
export const changeShapes = (
	shapeIds: string[],
	recipe: (shape: Draft<TShape>) => void,
	coalesce?: string,
) => {
	const ids = new Set(shapeIds);
	editor().commit(
		(doc) => {
			for (const shape of doc.shapes) {
				if (ids.has(shape.id)) {
					recipe(shape);
				}
			}
		},
		{ coalesce },
	);
};

/** Changes a group, as one undo step (and one with the last, given the same `coalesce`). */
export const changeGroup = (
	groupId: string,
	recipe: (group: Draft<TGroup>) => void,
	coalesce?: string,
) => {
	editor().commit(
		(doc) => {
			const group = doc.groups.find((candidate) => candidate.id === groupId);
			if (group) {
				recipe(group);
			}
		},
		{ coalesce },
	);
};

/** Sets how much of a group shows: as a keyframe where its opacity has keyframes (or with Auto-key on). */
export const changeGroupOpacity = (groupId: string, opacity: number) => {
	const { time, autoKey, commit } = editor();
	commit(
		(doc) => {
			const group = doc.groups.find((candidate) => candidate.id === groupId);
			if (!group) {
				return;
			}
			const hasKeys = doc.animation.tracks.some(
				(track) =>
					track.shapeId === groupId && track.property === "opacity" && track.keys.length > 0,
			);
			if (hasKeys || autoKey) {
				setKey(doc, groupId, "opacity", time, opacity);
				if (hasKeys) {
					return;
				}
			}
			group.opacity = opacity;
		},
		{ coalesce: `group-opacity-${groupId}` },
	);
};

/** Sets or removes a keyframe of a group's opacity at the playhead. */
export const toggleGroupOpacityKey = (groupId: string) => {
	const { doc, time, commit } = editor();
	const group = doc.groups.find((candidate) => candidate.id === groupId);
	if (!group) {
		return;
	}
	const isOnKey = keyStateOf(doc, groupId, "opacity", time) === "onKey";
	const value = groupOpacityAt(doc, group, time);
	commit((draft) => {
		if (isOnKey) {
			removeKeyAt(draft, groupId, "opacity", time);
		} else {
			setKey(draft, groupId, "opacity", time, value);
		}
	});
};

/** Sets an animatable property on several shapes: a keyframe where it has keyframes, else its value. */
export const changeAnimated = (shapeIds: string[], property: string, value: TKeyValue) => {
	editor().commit(
		(doc) => {
			for (const id of shapeIds) {
				writeAnimated(doc, id, property, value);
			}
		},
		{ coalesce: `animated-${property}-${shapeIds.join(",")}` },
	);
};
