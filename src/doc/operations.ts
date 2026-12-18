import { shade } from "#/lib/color";
import {
	applyMatrix,
	applyToDirection,
	centerOf,
	degToRad,
	hashToUnit,
	type IBounds,
	isEmptyBounds,
	scaleOf,
	type TMatrix,
	type TVec,
} from "#/lib/math";

import { pointInsidePolygons } from "./bezier";
import { localBoundsOf, matrixOfShape } from "./displayList";
import { newId } from "./ids";
import { addEdge, addPoint, splitEdge } from "./network";
import type { TShape } from "./schema";
import { freshTopologyOf, indexShape, polygonsOfSurface } from "./topology";

/**
 * Things done to a whole shape. Like `network.ts`, these change the shape they're given in
 * place: call them inside the store's `commit()`.
 */

/** Moves every point (or only `pointIds`) through a matrix, handles turning and scaling with them. */
export const transformPoints = (shape: TShape, matrix: TMatrix, pointIds?: Set<string>) => {
	for (const point of shape.points) {
		if (pointIds && !pointIds.has(point.id)) {
			continue;
		}
		const [x, y] = applyMatrix(matrix, [point.x, point.y]);
		point.x = x;
		point.y = y;
	}
	for (const edge of shape.edges) {
		if (edge.handleA && (!pointIds || pointIds.has(edge.a))) {
			edge.handleA = applyToDirection(matrix, edge.handleA);
		}
		if (edge.handleB && (!pointIds || pointIds.has(edge.b))) {
			edge.handleB = applyToDirection(matrix, edge.handleB);
		}
	}
};

/** Puts the origin at `to` (in the shape's own space) without the shape moving on the page. */
export const moveOrigin = (shape: TShape, to: TVec) => {
	const before = applyMatrix(matrixOfShape(shape), to);
	shape.origin = to;
	const after = applyMatrix(matrixOfShape(shape), to);
	shape.transform.x += before[0] - after[0];
	shape.transform.y += before[1] - after[1];
};

/** Puts the origin in the middle of the shape's points. */
export const centerOrigin = (shape: TShape) => {
	const box = localBoundsOf(shape);
	if (!isEmptyBounds(box)) {
		moveOrigin(shape, centerOf(box));
	}
};

/** Works the shape's move, turn and resize into its points, leaving it looking the same with a plain transform. */
export const applyTransform = (shape: TShape) => {
	const matrix = matrixOfShape(shape);
	// Its points are about to hold its place: what it was a linked copy of mustn't take them.
	shape.linkId = null;
	transformPoints(shape, matrix);
	// Rounded corners grow and shrink with the shape.
	const size = scaleOf(matrix);
	shape.cornerRadius *= size;
	for (const point of shape.points) {
		if (point.cornerRadius !== null) {
			point.cornerRadius *= size;
		}
	}
	shape.origin = applyMatrix(matrix, shape.origin);
	shape.transform = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
};

/** Mirrors the shape's points across a line through its origin. */
export const flipShape = (shape: TShape, across: "horizontal" | "vertical") => {
	const [ox, oy] = shape.origin;
	transformPoints(
		shape,
		across === "horizontal" ? [-1, 0, 0, 1, 2 * ox, 0] : [1, 0, 0, -1, 0, 2 * oy],
	);
};

/** A copy with an id of its own. Its points and edges keep their ids, so its surfaces keep their fills. */
export const copyOfShape = (shape: TShape, name = `${shape.name} copy`): TShape => ({
	...structuredClone(shape),
	id: newId(),
	name,
	effects: shape.effects.map((effect) => ({ ...effect, id: newId() })),
	// A copy is a shape of its own unless it's asked to stay linked (`linkCopies()`).
	linkId: null,
});

/** Cuts edges in half, a new point in the middle of each. Returns the new points' ids. */
export const subdivideEdges = (shape: TShape, edgeIds: string[]) => {
	const made: string[] = [];
	for (const edgeId of edgeIds) {
		const cut = splitEdge(shape, edgeId, 0.5);
		if (cut) {
			made.push(cut.pointId);
		}
	}
	return made;
};

/**
 * Cuts surfaces into triangles round a new point inside each: a line from it to every corner.
 * The pieces keep the surface's fill. Returns the new points' ids.
 */
export const fanSurfaces = (shape: TShape, surfaceKeys: string[]) => {
	const index = indexShape(shape);
	const surfaces = freshTopologyOf(shape).surfaces.filter((surface) =>
		surfaceKeys.includes(surface.key),
	);
	const made: string[] = [];
	for (const surface of surfaces) {
		const spot = pointInsidePolygons(polygonsOfSurface(surface, index));
		const corners = [...new Set(surface.boundary.map((half) => half.from))];
		if (!spot || corners.length < 3) {
			continue;
		}
		// The middle of the corners when that's inside (it looks right for anything convex),
		// else a point that surely is.
		const mean: TVec = [0, 0];
		for (const id of corners) {
			const point = index.pointById.get(id);
			mean[0] += (point?.x ?? 0) / corners.length;
			mean[1] += (point?.y ?? 0) / corners.length;
		}
		const polygons = polygonsOfSurface(surface, index);
		const inside = polygons.length === 1 && isConvexAround(polygons[0], mean);
		const middle = addPoint(shape, inside ? mean : spot);
		const hasOwn = surface.key in shape.surfaces;
		const fill = shape.surfaces[surface.key] ?? null;
		for (const corner of corners) {
			addEdge(shape, middle, corner);
		}
		if (hasOwn) {
			delete shape.surfaces[surface.key];
			const cut = freshTopologyOf(shape);
			for (const piece of cut.surfaces) {
				if (piece.boundary.some((half) => half.from === middle) && !(piece.key in shape.surfaces)) {
					shape.surfaces[piece.key] = fill;
				}
			}
		}
		made.push(middle);
	}
	return made;
};

/** Whether `p` sees every side of the outline from the same side (so it's inside, and lines to the corners stay inside). */
const isConvexAround = (polygon: TVec[], p: TVec) => {
	let sign = 0;
	for (let i = 0; i < polygon.length; i++) {
		const a = polygon[i];
		const b = polygon[(i + 1) % polygon.length];
		const turn = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
		if (Math.abs(turn) < 1e-9) {
			continue;
		}
		if (sign !== 0 && Math.sign(turn) !== sign) {
			return false;
		}
		sign = Math.sign(turn);
	}
	return sign !== 0;
};

export interface IFacetLight {
	color: string;
	/** Where the light comes from, in degrees: 0 from the right, -90 from above. */
	lightAngle: number;
	/** How far apart the lightest and darkest facets are, in lightness (0 to 1). */
	contrast: number;
	/** How much each facet strays from its neighbours, 0 to 1. */
	variation: number;
}

/**
 * Colours every surface as a facet of one lit solid: those facing the light lighter, those
 * facing away darker, each a little different. Only `surfaceKeys` when given.
 */
export const shadeFacets = (shape: TShape, light: IFacetLight, surfaceKeys?: string[]) => {
	const index = indexShape(shape);
	const surfaces = freshTopologyOf(shape).surfaces;
	if (surfaces.length === 0) {
		return;
	}
	const centers = surfaces.map((surface) => {
		const polygon = polygonsOfSurface(surface, index)[0] ?? [];
		const sum: TVec = [0, 0];
		for (const [x, y] of polygon) {
			sum[0] += x / polygon.length;
			sum[1] += y / polygon.length;
		}
		return sum;
	});
	const box: IBounds = localBoundsOf(shape);
	const middle = centerOf(box);
	const reach = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2 || 1;
	const towards: TVec = [
		Math.cos(degToRad(light.lightAngle)),
		Math.sin(degToRad(light.lightAngle)),
	];
	surfaces.forEach((surface, i) => {
		if (surfaceKeys && !surfaceKeys.includes(surface.key)) {
			return;
		}
		const facing =
			((centers[i][0] - middle[0]) * towards[0] + (centers[i][1] - middle[1]) * towards[1]) / reach;
		const stray = (hashToUnit(surface.key) - 0.5) * light.variation;
		const amount = (Math.min(Math.max(facing, -1), 1) * 0.5 + stray) * light.contrast;
		shape.surfaces[surface.key] = { kind: "solid", color: shade(light.color, amount) };
	});
};
