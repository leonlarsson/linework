import type { TVec } from "#/lib/math";

import { editor } from "../store";

import type { ITool } from "./types";

/** Where the next text goes: where the Text tool was clicked, or null for mid-artboard. */
let spot: TVec | null = null;

export const textSpot = () => spot;

/** Opens the text dialog (`ui/TextDialog.tsx`) for text around a point of the document. */
export const askForText = (at: TVec | null) => {
	spot = at;
	editor().setDialog("text");
};

export const textTool: ITool = {
	id: "text",
	name: "Text",
	key: "T",
	hint: "Click where the text should go. What you type becomes shapes, one per letter: to fill, edit and animate.",
	cursor: "text",
	onUp: (pointer) => {
		// After the click has run its course: a dialog opened in the middle of one loses the
		// keyboard to the click's own change of focus.
		const at = pointer.doc;
		setTimeout(() => askForText(at), 0);
	},
};
