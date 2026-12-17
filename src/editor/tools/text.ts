import type { TVec } from "#/lib/math";

import { shapeAt } from "../hitTest";
import { editor, NO_SELECTION } from "../store";

import { pickReach, sceneNow } from "./shared";
import type { ITool } from "./types";

/** Where the next text goes: where the Text tool was clicked, or null for mid-artboard. */
let spot: TVec | null = null;

/** The text shape whose words the dialog is changing, or null when it's writing a new one. */
let targetId: string | null = null;

export const textSpot = () => spot;

export const textTargetId = () => targetId;

/** Opens the text dialog (`ui/TextDialog.tsx`) for new text around a point of the document. */
export const askForText = (at: TVec | null) => {
	spot = at;
	targetId = null;
	editor().setDialog("text");
};

/** Opens the text dialog on a text shape, to change its words and how they're set. */
export const editText = (shapeId: string) => {
	targetId = shapeId;
	const state = editor();
	state.select({ ...NO_SELECTION, shapeIds: [shapeId] });
	state.setDialog("text");
};

export const textTool: ITool = {
	id: "text",
	name: "Text",
	key: "T",
	hint: "Click: place text · Click text: change it",
	cursor: "text",
	onUp: (pointer) => {
		// After the click has run its course: a dialog opened in the middle of one loses the
		// keyboard to the click's own change of focus.
		const at = pointer.doc;
		const under = shapeAt(sceneNow(), at, pickReach());
		const text = under?.base.text && !under.base.isLocked ? under.base.id : null;
		setTimeout(() => (text ? editText(text) : askForText(at)), 0);
	},
};
