import { type IPatternOptions, makePattern } from "#/doc/patterns";
import type { IBounds } from "#/lib/math";

import { gizmoOf } from "./gizmo";
import { editor, NO_SELECTION } from "./store";

/** What a pattern fills: the artboard, or the box around what's selected. */
export type TPatternTarget = "artboard" | "selection";

export const patternBox = (target: TPatternTarget): IBounds => {
	const state = editor();
	const selected = target === "selection" ? gizmoOf(state)?.bounds : null;
	return selected ?? { minX: 0, minY: 0, maxX: state.doc.width, maxY: state.doc.height };
};

/** Makes a pattern's shapes part of the document, under everything or over it, and selects them. */
export const insertPattern = (options: IPatternOptions, isBehind: boolean) => {
	const state = editor();
	const made = makePattern(options);
	if (made.shapes.length === 0) {
		return;
	}
	state.commit((doc) => {
		doc.groups.push(...made.groups);
		if (isBehind) {
			doc.shapes.unshift(...made.shapes);
		} else {
			doc.shapes.push(...made.shapes);
		}
	});
	state.select({ ...NO_SELECTION, shapeIds: made.shapes.map((shape) => shape.id) });
};
