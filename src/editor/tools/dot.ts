import { addPoint } from "#/doc/network";
import { distance, type TVec } from "#/lib/math";

import { snap } from "../snapping";
import { editor } from "../store";
import { setOverlay } from "../toolOverlay";

import { drawingShape, editShape, posedNow, settleOrigin, toLocal } from "./shared";
import type { IPointer, ITool } from "./types";

let stroke: { shapeId: string; last: TVec; key: string } | null = null;
let gestureCount = 0;

const place = (shapeId: string, pointer: IPointer, key: string) => {
	const posed = posedNow(shapeId);
	if (!posed) {
		return null;
	}
	const snapped = snap(pointer.doc, { shape: posed, isOff: pointer.mod });
	const local = toLocal(posed, snapped.at);
	editShape(
		shapeId,
		(shape) => {
			const existing = shape.points.find((point) => point.id === snapped.pointId);
			if (existing) {
				// A click on a point marks it as a dot instead of stacking another on it.
				existing.isDot = true;
			} else {
				addPoint(shape, local, true);
			}
			// A shape that's stamped shows its stamps on its dots, not dots.
			if (!shape.dots.enabled && !shape.stamps.enabled) {
				shape.dots.enabled = true;
				shape.dots.placement = shape.edges.length > 0 ? "markedPoints" : "everyPoint";
			}
			settleOrigin(shape);
		},
		{ coalesce: key },
	);
	return snapped.at;
};

export const dotTool: ITool = {
	id: "dot",
	name: "Dot",
	key: "D",
	hint: "Click: place a dot · Drag: place a row · Click a point: mark it as a dot",
	cursor: "crosshair",
	onDown: (pointer) => {
		const state = editor();
		gestureCount++;
		const key = `dot-${gestureCount}`;
		// With the brush stamping a shape, each dot is a stamp of it, and shows as that alone.
		const { stamps } = state.brush;
		const isStamping =
			stamps.enabled &&
			[...state.doc.shapes, ...state.doc.groups].some((each) => each.id === stamps.sourceId);
		const shapeId = drawingShape(isStamping ? "Stamps" : "Dots", {
			dots: { ...state.brush.dots, enabled: !isStamping, placement: "everyPoint" },
		});
		const at = place(shapeId, pointer, key);
		stroke = at ? { shapeId, last: at, key } : null;
	},
	onMove: (pointer, isDown) => {
		const state = editor();
		if (!isDown || !stroke) {
			const posed = posedNow(state.selection.editingId);
			const snapped = snap(pointer.doc, { shape: posed, isOff: pointer.mod });
			setOverlay({ snap: snapped.kind ? { at: snapped.at, kind: snapped.kind } : null });
			return;
		}
		if (distance(stroke.last, pointer.doc) >= state.toolOptions.dotSpacing) {
			const at = place(stroke.shapeId, pointer, stroke.key);
			if (at) {
				stroke.last = at;
			}
		}
	},
	onUp: () => {
		stroke = null;
		editor().endCoalescing();
	},
};
