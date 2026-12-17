import { curveOfEdge, nearestOnCurve } from "#/doc/bezier";
import type { IPosedShape } from "#/doc/displayList";
import { applyMatrix, distance, snapTo, type TVec } from "#/lib/math";

import { reachScale } from "./pointer";
import { editor } from "./store";

export interface ISnap {
	/** Where to put the thing, in document space. */
	at: TVec;
	kind: "point" | "edge" | "grid" | null;
	/** The point snapped to. */
	pointId?: string;
	/** The edge snapped onto, and how far along it. */
	edge?: { edgeId: string; t: number };
}

interface ISnapOptions {
	/** Snap to this shape's points (and its edges with `toEdges`). */
	shape?: IPosedShape | null;
	/** Points that don't count: the ones being moved. */
	exclude?: Set<string>;
	toEdges?: boolean;
	/** Holding the key that turns snapping off for a moment. */
	isOff?: boolean;
}

/** How near the pointer must be to snap, in screen pixels. */
export const SNAP_REACH = 9;

/**
 * Where a pointer position snaps to: a point of the shape first, then one of its edges, then
 * the grid. Joining to what's already there is how lines come to enclose surfaces, so points
 * win over everything.
 */
export const snap = (at: TVec, options: ISnapOptions = {}): ISnap => {
	const { view, preferences } = editor();
	const reach = (SNAP_REACH * reachScale()) / view.zoom;
	if (options.isOff) {
		return { at, kind: null };
	}
	const posed = options.shape;
	if (posed && preferences.snapsToPoints) {
		let best: { id: string; at: TVec; distance: number } | null = null;
		for (const point of posed.shape.points) {
			if (options.exclude?.has(point.id)) {
				continue;
			}
			const spot = applyMatrix(posed.matrix, [point.x, point.y]);
			const away = distance(spot, at);
			if (away <= reach && (!best || away < best.distance)) {
				best = { id: point.id, at: spot, distance: away };
			}
		}
		if (best) {
			return { at: best.at, kind: "point", pointId: best.id };
		}
		if (options.toEdges) {
			const local = applyMatrix(posed.inverse, at);
			let bestEdge: { edgeId: string; t: number; at: TVec; distance: number } | null = null;
			for (const edge of posed.shape.edges) {
				if (options.exclude?.has(edge.a) || options.exclude?.has(edge.b)) {
					continue;
				}
				const a = posed.index.pointById.get(edge.a);
				const b = posed.index.pointById.get(edge.b);
				if (!a || !b) {
					continue;
				}
				const found = nearestOnCurve(curveOfEdge(edge, [a.x, a.y], [b.x, b.y]), local);
				const spot = applyMatrix(posed.matrix, found.point);
				const away = distance(spot, at);
				if (away <= reach * 0.8 && (!bestEdge || away < bestEdge.distance)) {
					bestEdge = { edgeId: edge.id, t: found.t, at: spot, distance: away };
				}
			}
			if (bestEdge && bestEdge.t > 0.02 && bestEdge.t < 0.98) {
				return {
					at: bestEdge.at,
					kind: "edge",
					edge: { edgeId: bestEdge.edgeId, t: bestEdge.t },
				};
			}
		}
	}
	if (preferences.snapsToGrid) {
		return {
			at: [snapTo(at[0], preferences.gridSize), snapTo(at[1], preferences.gridSize)],
			kind: "grid",
		};
	}
	return { at, kind: null };
};

/** A direction held to steps of 45° from `from`, for Shift while drawing. */
export const constrainAngle = (from: TVec, to: TVec): TVec => {
	const dx = to[0] - from[0];
	const dy = to[1] - from[1];
	const step = Math.PI / 4;
	const angle = Math.round(Math.atan2(dy, dx) / step) * step;
	const size = Math.hypot(dx, dy);
	return [from[0] + Math.cos(angle) * size, from[1] + Math.sin(angle) * size];
};
