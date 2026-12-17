import type { Draft } from "immer";

import { groupValueAt, type TGroupProperty } from "#/doc/pose";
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

/** Sets a value of a group itself: as a keyframe where it has keyframes (or with Auto-key on). */
export const changeGroupValue = (groupId: string, property: TGroupProperty, value: number) => {
	const { time, autoKey, commit } = editor();
	commit(
		(doc) => {
			const group = doc.groups.find((candidate) => candidate.id === groupId);
			if (!group) {
				return;
			}
			const hasKeys = doc.animation.tracks.some(
				(track) =>
					track.shapeId === groupId && track.property === property && track.keys.length > 0,
			);
			if (hasKeys || autoKey) {
				setKey(doc, groupId, property, time, value);
				if (hasKeys) {
					return;
				}
			}
			if (property === "opacity") {
				group.opacity = value;
			} else {
				group.transform[property] = value;
			}
		},
		{ coalesce: `group-${property}-${groupId}` },
	);
};

/** Sets keyframes of a group's own values at the playhead, or removes them where all are set. */
export const toggleGroupKey = (groupId: string, properties: TGroupProperty[]) => {
	const { doc, time, commit } = editor();
	const group = doc.groups.find((candidate) => candidate.id === groupId);
	if (!group) {
		return;
	}
	const isOnKey = properties.some(
		(property) => keyStateOf(doc, groupId, property, time) === "onKey",
	);
	commit((draft) => {
		for (const property of properties) {
			if (isOnKey) {
				removeKeyAt(draft, groupId, property, time);
			} else {
				setKey(draft, groupId, property, time, groupValueAt(doc, group, property, time));
			}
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
