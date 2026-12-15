import { addEdge, addPoint } from "#/doc/network";
import { distance, type TVec } from "#/lib/math";

import { snap } from "../snapping";
import { editor } from "../store";
import { clearOverlay, setOverlay } from "../toolOverlay";

import { drawingShape, editShape, posedNow, settleOrigin, toLocal } from "./shared";
import type { IPointer, ITool } from "./types";

let trail: TVec[] | null = null;

/** Fewer points for the same line: drops those within `tolerance` of the line through their neighbours (Ramer–Douglas–Peucker). */
export const simplifyLine = (points: TVec[], tolerance: number): TVec[] => {
	if (points.length <= 2) {
		return points;
	}
	const first = points[0];
	const last = points[points.length - 1];
	const span = distance(first, last);
	let farthest = 0;
	let worst = 0;
	for (let i = 1; i < points.length - 1; i++) {
		const [x, y] = points[i];
		const away =
			span < 1e-9
				? distance(points[i], first)
				: Math.abs(
						(last[1] - first[1]) * x -
							(last[0] - first[0]) * y +
							last[0] * first[1] -
							last[1] * first[0],
					) / span;
		if (away > worst) {
			worst = away;
			farthest = i;
		}
	}
	if (worst <= tolerance) {
		return [first, last];
	}
	return [
		...simplifyLine(points.slice(0, farthest + 1), tolerance).slice(0, -1),
		...simplifyLine(points.slice(farthest), tolerance),
	];
};

const onUp = () => {
	const drawn = trail;
	trail = null;
	clearOverlay();
	const state = editor();
	if (!drawn || drawn.length < 2) {
		return;
	}
	const smoothing = state.toolOptions.pencilSmoothing;
	const spots = simplifyLine(drawn, (0.8 + smoothing * 5) / state.view.zoom);
	if (spots.length < 2) {
		return;
	}
	const shapeId = drawingShape("Sketch");
	const posed = posedNow(shapeId);
	if (!posed) {
		return;
	}
	// The ends join what's already there, and each other: a loop drawn shut is a surface.
	const startSnap = snap(spots[0], { shape: posed });
	const endSnap = snap(spots[spots.length - 1], { shape: posed });
	const isLoop =
		spots.length > 3 && distance(spots[0], spots[spots.length - 1]) * state.view.zoom < 12;
	const local = spots.map((spot) => toLocal(posed, spot));
	const made: string[] = [];
	editShape(
		shapeId,
		(shape) => {
			const ids = local.map((spot, i) => {
				if (i === 0 && startSnap.pointId) {
					return startSnap.pointId;
				}
				if (i === local.length - 1) {
					if (isLoop) {
						return "";
					}
					if (endSnap.pointId) {
						return endSnap.pointId;
					}
				}
				return addPoint(shape, spot);
			});
			if (isLoop) {
				ids[ids.length - 1] = ids[0];
				local[local.length - 1] = local[0];
			}
			// Handles along the line through each point's neighbours make the corners flow.
			const count = local.length;
			const tangentAt = (i: number): TVec | null => {
				if (smoothing <= 0) {
					return null;
				}
				const before = local[i - 1] ?? (isLoop ? local[count - 2] : null);
				const after = local[i + 1] ?? (isLoop ? local[1] : null);
				if (!before || !after) {
					return null;
				}
				const reach = 0.1 + smoothing * 0.14;
				return [(after[0] - before[0]) * reach, (after[1] - before[1]) * reach];
			};
			for (let i = 1; i < count; i++) {
				const leaving = tangentAt(i - 1);
				const arriving = tangentAt(i);
				const id = addEdge(shape, ids[i - 1], ids[i], {
					handleA: leaving,
					handleB: arriving ? [-arriving[0], -arriving[1]] : null,
				});
				if (id) {
					made.push(id);
				}
			}
			settleOrigin(shape);
		},
		{ changesSurfaces: true },
	);
	state.select({ pointIds: [], edgeIds: made, surfaceKeys: [] });
};

export const pencilTool: ITool = {
	id: "pencil",
	name: "Pencil",
	key: "B",
	hint: "Draw freehand: the line is smoothed into curves. Start or end on a point to join it; end where you began to close a surface.",
	cursor: "crosshair",
	onDown: (pointer: IPointer) => {
		trail = [pointer.doc];
		setOverlay({ trail });
	},
	onMove: (pointer, isDown) => {
		if (!isDown || !trail) {
			return;
		}
		const last = trail[trail.length - 1];
		if (distance(last, pointer.doc) * editor().view.zoom >= 2) {
			trail = [...trail, pointer.doc];
			setOverlay({ trail });
		}
	},
	onUp,
	onCancel: () => {
		const had = trail !== null;
		trail = null;
		clearOverlay();
		return had;
	},
};
