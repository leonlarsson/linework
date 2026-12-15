import type { TCurve } from "#/doc/bezier";
import { addEdge, addPoint, connectWithLine, removeLoosePoints, splitEdge } from "#/doc/network";
import { applyMatrix, type TVec } from "#/lib/math";

import { constrainAngle, snap } from "../snapping";
import { editor, shapeById } from "../store";
import { clearOverlay, setOverlay } from "../toolOverlay";

import { drawingShape, dropIfEmpty, editShape, posedNow, settleOrigin, toLocal } from "./shared";
import type { IPointer, ITool } from "./types";

/** The line being drawn: which shape, the point it last reached, and the curve handle leaving it. */
let chain: { shapeId: string; lastId: string; outHandle: TVec | null } | null = null;

/** The click in progress: dragging it out turns the corner into a curve. */
let press: {
	shapeId: string;
	pointId: string;
	edgeId: string | null;
	at: TVec;
	key: string;
} | null = null;

let gestureCount = 0;

const lastOnPage = (): TVec | null => {
	const posed = chain && posedNow(chain.shapeId);
	const point = posed?.index.pointById.get(chain?.lastId ?? "");
	return posed && point ? applyMatrix(posed.matrix, [point.x, point.y]) : null;
};

const finish = () => {
	const had = chain !== null;
	const shapeId = chain?.shapeId ?? null;
	chain = null;
	press = null;
	clearOverlay();
	if (shapeId) {
		const shape = shapeById(editor().doc, shapeId);
		const used = new Set(shape?.edges.flatMap((edge) => [edge.a, edge.b]));
		if (shape?.points.some((point) => !used.has(point.id) && !point.isDot)) {
			editShape(shapeId, (draft) => removeLoosePoints(draft));
		}
		dropIfEmpty(shapeId);
	}
	editor().setStatus(null);
	return had;
};

const targetOf = (pointer: IPointer): TVec => {
	const from = lastOnPage();
	return pointer.shift && from ? constrainAngle(from, pointer.doc) : pointer.doc;
};

const onDown = (pointer: IPointer) => {
	const state = editor();
	if (chain && chain.shapeId !== state.selection.editingId) {
		chain = null;
	}
	const shapeId = chain?.shapeId ?? drawingShape("Line");
	const posed = posedNow(shapeId);
	if (!posed) {
		return;
	}
	const snapped = snap(targetOf(pointer), { shape: posed, toEdges: true, isOff: pointer.mod });
	const local = toLocal(posed, snapped.at);
	const from = chain;
	let pointId = snapped.pointId ?? null;
	let edgeId: string | null = null;
	editShape(
		shapeId,
		(shape) => {
			if (!pointId && snapped.edge) {
				pointId = splitEdge(shape, snapped.edge.edgeId, snapped.edge.t)?.pointId ?? null;
			}
			pointId ??= addPoint(shape, local);
			if (from && from.lastId !== pointId) {
				if (from.outHandle) {
					edgeId = addEdge(shape, from.lastId, pointId, { handleA: from.outHandle });
				} else {
					// A straight line joins everything it crosses on the way.
					const made = connectWithLine(shape, from.lastId, pointId);
					edgeId = made[made.length - 1] ?? null;
				}
			}
			settleOrigin(shape);
		},
		{ changesSurfaces: true },
	);
	if (!pointId) {
		return;
	}
	if (from && (from.lastId === pointId || snapped.pointId || snapped.edge)) {
		// The same point again (a double click), or the line has reached something that was
		// already there: it ends here. Clicking that point again starts the next line from it.
		finish();
		return;
	}
	gestureCount++;
	chain = { shapeId, lastId: pointId, outHandle: null };
	press = { shapeId, pointId, edgeId, at: local, key: `pen-${gestureCount}` };
	state.select({ pointIds: [pointId], edgeIds: [], surfaceKeys: [] });
	setOverlay({ lines: [], curves: [], snap: null });
};

const onMove = (pointer: IPointer, isDown: boolean) => {
	const state = editor();
	if (isDown && press && chain) {
		// Dragging out of a click pulls curve handles out of the point.
		const posed = posedNow(press.shapeId);
		if (!posed) {
			return;
		}
		const local = toLocal(posed, pointer.doc);
		const pull: TVec = [local[0] - press.at[0], local[1] - press.at[1]];
		if (Math.hypot(pull[0], pull[1]) * state.view.zoom < 4) {
			return;
		}
		chain.outHandle = pull;
		const { edgeId, pointId } = press;
		if (edgeId) {
			editShape(
				press.shapeId,
				(shape) => {
					const edge = shape.edges.find((candidate) => candidate.id === edgeId);
					if (edge?.b === pointId) {
						edge.handleB = [-pull[0], -pull[1]];
					} else if (edge) {
						edge.handleA = [-pull[0], -pull[1]];
					}
				},
				{ coalesce: press.key },
			);
		}
		const at = applyMatrix(posed.matrix, press.at);
		const out = applyMatrix(posed.matrix, [press.at[0] + pull[0], press.at[1] + pull[1]]);
		const back = applyMatrix(posed.matrix, [press.at[0] - pull[0], press.at[1] - pull[1]]);
		setOverlay({
			handles: [
				[at, out],
				[at, back],
			],
			lines: [],
			curves: [],
		});
		return;
	}
	const posed = posedNow(chain?.shapeId ?? state.selection.editingId);
	const snapped = snap(targetOf(pointer), { shape: posed, toEdges: true, isOff: pointer.mod });
	const from = lastOnPage();
	const marker = snapped.kind ? { at: snapped.at, kind: snapped.kind } : null;
	if (!chain || !from || !posed) {
		setOverlay({ snap: marker, lines: [], curves: [] });
		return;
	}
	if (chain.outHandle) {
		const point = posed.index.pointById.get(chain.lastId);
		const control = point
			? applyMatrix(posed.matrix, [point.x + chain.outHandle[0], point.y + chain.outHandle[1]])
			: from;
		const curve: TCurve = [from, control, snapped.at, snapped.at];
		setOverlay({ snap: marker, lines: [], curves: [curve], handles: [[from, control]] });
	} else {
		setOverlay({ snap: marker, lines: [[from, snapped.at]], curves: [], handles: [] });
	}
	state.setStatus(
		snapped.kind === "point"
			? "Click to join this point"
			: snapped.kind === "edge"
				? "Click to join this edge with a new point"
				: "Click for a corner, drag for a curve. Enter or Esc ends the line.",
	);
};

const onUp = () => {
	press = null;
	editor().endCoalescing();
	setOverlay({ handles: [] });
};

export const penTool: ITool = {
	id: "pen",
	name: "Pen",
	key: "P",
	hint: "Click to place points joined by lines, drag for curves. Click an existing point or edge to end the line there: closed loops become surfaces.",
	cursor: "crosshair",
	onDown,
	onMove,
	onUp,
	onConfirm: finish,
	onCancel: finish,
};
