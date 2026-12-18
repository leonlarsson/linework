import { wholeGroupOf } from "#/doc/groups";
import { FollowSchema, type TFollow, type TShape } from "#/doc/schema";

import { editor, selectedShapes } from "./store";
import { notify } from "./toasts";

/**
 * Moving along a path: a shape, or a group as one, rides another shape's line a whole number
 * of times per loop (`doc/follow.ts`, placed by `poseFollowers()` in the display list). The
 * rider names its line (`follow.lineId`), so the line can be reshaped, moved or animated after.
 */

/** What the selection is as a rider: the one group it's the whole of, or its shapes. */
export const ridersOf = (state: Pick<ReturnType<typeof editor>, "doc" | "selection">) => {
	const shapes = selectedShapes(state);
	const group = wholeGroupOf(state.doc, shapes);
	return { group: group ?? null, shapes: group ? [] : shapes };
};

/** What they follow now: the group's, or the first shape's. */
export const followOfRiders = (riders: ReturnType<typeof ridersOf>): TFollow | null =>
	riders.group ? riders.group.follow : (riders.shapes[0]?.follow ?? null);

/** Whether a shape has a line something could ride: anything drawn with lines, but not an image. */
export const canBeFollowed = (shape: TShape) => !shape.picture && shape.edges.length > 0;

const writeFollow = (recipe: (follow: TFollow | null) => TFollow | null, coalesce?: string) => {
	const state = editor();
	const riders = ridersOf(state);
	const ids = new Set(riders.shapes.map((shape) => shape.id));
	state.commit(
		(doc) => {
			if (riders.group) {
				const group = doc.groups.find((candidate) => candidate.id === riders.group?.id);
				if (group) {
					group.follow = recipe(group.follow);
				}
				return;
			}
			for (const shape of doc.shapes) {
				if (ids.has(shape.id) && !shape.isLocked) {
					shape.follow = recipe(shape.follow);
				}
			}
		},
		{ coalesce },
	);
};

/** Sets what's selected to ride a line. Returns whether it did. */
export const followLine = (lineId: string) => {
	const state = editor();
	const riders = ridersOf(state);
	const line = state.doc.shapes.find((shape) => shape.id === lineId);
	const isOwn =
		riders.shapes.some((shape) => shape.id === lineId) ||
		(riders.group !== null && selectedShapes(state).some((shape) => shape.id === lineId));
	if (!line || !canBeFollowed(line) || isOwn) {
		notify("Pick another line", "A shape can't ride its own line.");
		return false;
	}
	// A rider keeps how it rides when it's given another line.
	writeFollow((follow) => (follow ? { ...follow, lineId } : FollowSchema.parse({ lineId })));
	return true;
};

/** Changes how what's selected rides its line. */
export const changeFollow = (changes: Partial<Omit<TFollow, "lineId">>, coalesce?: string) =>
	writeFollow((follow) => (follow ? { ...follow, ...changes } : follow), coalesce);

/** Takes what's selected off its line: it stays where its own place puts it. */
export const releaseFollow = () => writeFollow(() => null);
