import { curveOfEdge, type TCurve } from "#/doc/bezier";
import { ellipseShape, gridShape, polygonShape, rectShape } from "#/doc/makers";
import type { TShape } from "#/doc/schema";
import { applyMatrix, applyToDirection, type IBounds, type TVec } from "#/lib/math";

import { snap } from "../snapping";
import { editedShape, editor, type IToolOptions, NO_SELECTION, type TToolId } from "../store";
import { clearOverlay, setOverlay } from "../toolOverlay";

import { editShape, posedNow } from "./shared";
import type { IPointer, ITool } from "./types";

type TBuild = (box: IBounds, options: IToolOptions) => TShape;

let from: TVec | null = null;

const boxOf = (start: TVec, pointer: IPointer): IBounds => {
	const to = snap(pointer.doc, { isOff: pointer.mod }).at;
	let width = to[0] - start[0];
	let height = to[1] - start[1];
	if (pointer.shift) {
		// As wide as it is tall.
		const side = Math.max(Math.abs(width), Math.abs(height));
		width = Math.sign(width || 1) * side;
		height = Math.sign(height || 1) * side;
	}
	// Alt draws it out from its middle.
	const x1 = pointer.alt ? start[0] - width : start[0];
	const y1 = pointer.alt ? start[1] - height : start[1];
	const x2 = start[0] + width;
	const y2 = start[1] + height;
	return {
		minX: Math.min(x1, x2),
		minY: Math.min(y1, y2),
		maxX: Math.max(x1, x2),
		maxY: Math.max(y1, y2),
	};
};

const curvesOf = (shape: TShape): TCurve[] => {
	const byId = new Map(shape.points.map((point) => [point.id, point]));
	return shape.edges.flatMap((edge) => {
		const a = byId.get(edge.a);
		const b = byId.get(edge.b);
		return a && b ? [curveOfEdge(edge, [a.x, a.y], [b.x, b.y])] : [];
	});
};

/** A tool that drags out a box and puts a shape in it. */
const shapeTool = (id: TToolId, name: string, key: string, what: string, build: TBuild): ITool => ({
	id,
	name,
	key,
	hint: `Drag to draw ${what}. Shift keeps it as wide as it is tall, Alt draws from the middle. While editing a shape, it's added to that shape.`,
	cursor: "crosshair",
	onDown: (pointer) => {
		from = snap(pointer.doc, { isOff: pointer.mod }).at;
	},
	onMove: (pointer, isDown) => {
		if (!isDown || !from) {
			return;
		}
		const box = boxOf(from, pointer);
		setOverlay({ curves: curvesOf(build(box, editor().toolOptions)) });
		editor().setStatus(
			`${name}  ${(box.maxX - box.minX).toFixed(0)} × ${(box.maxY - box.minY).toFixed(0)}`,
		);
	},
	onUp: (pointer) => {
		const start = from;
		from = null;
		clearOverlay();
		const state = editor();
		state.setStatus(null);
		if (!start) {
			return;
		}
		let box = boxOf(start, pointer);
		if (
			(box.maxX - box.minX) * state.view.zoom < 3 &&
			(box.maxY - box.minY) * state.view.zoom < 3
		) {
			// A click without a drag: one of a handy size, right there.
			const half = Math.max(Math.min(state.doc.width, state.doc.height) / 8, 4);
			box = {
				minX: start[0] - half,
				minY: start[1] - half,
				maxX: start[0] + half,
				maxY: start[1] + half,
			};
		}
		const { stroke, fill, glow, dots } = state.brush;
		const made = { ...build(box, state.toolOptions), stroke, fill, glow, dots };
		const editing = editedShape(state);
		const posed = editing && !editing.isLocked ? posedNow(editing.id) : null;
		if (editing && posed) {
			// Into the shape being edited, in its own space: its lines can then be joined to the rest.
			editShape(
				editing.id,
				(shape) => {
					for (const point of made.points) {
						const [x, y] = applyMatrix(posed.inverse, [point.x, point.y]);
						shape.points.push({ ...point, x, y });
					}
					for (const edge of made.edges) {
						shape.edges.push({
							...edge,
							handleA: edge.handleA && applyToDirection(posed.inverse, edge.handleA),
							handleB: edge.handleB && applyToDirection(posed.inverse, edge.handleB),
						});
					}
				},
				{ changesSurfaces: true },
			);
			state.select({
				pointIds: made.points.map((point) => point.id),
				edgeIds: [],
				surfaceKeys: [],
			});
			return;
		}
		state.commit((doc) => {
			doc.shapes.push(made);
		});
		state.select({ ...NO_SELECTION, shapeIds: [made.id] });
	},
	onCancel: () => {
		const had = from !== null;
		from = null;
		clearOverlay();
		return had;
	},
});

const middle = (box: IBounds): [number, number, number, number] => [
	(box.minX + box.maxX) / 2,
	(box.minY + box.maxY) / 2,
	(box.maxX - box.minX) / 2,
	(box.maxY - box.minY) / 2,
];

export const rectTool = shapeTool("rect", "Rectangle", "R", "a rectangle", (box) =>
	rectShape(box.minX, box.minY, box.maxX - box.minX, box.maxY - box.minY),
);

export const ellipseTool = shapeTool("ellipse", "Ellipse", "O", "an ellipse", (box) =>
	ellipseShape(...middle(box)),
);

export const polygonTool = shapeTool("polygon", "Polygon", "Y", "a polygon", (box, options) =>
	polygonShape(...middle(box), {
		cornerCount: options.polygonCornerCount,
		innerRadiusShare: null,
		hasSpokes: options.hasSpokes,
	}),
);

export const starTool = shapeTool("star", "Star", "S", "a star", (box, options) =>
	polygonShape(...middle(box), {
		cornerCount: options.starCornerCount,
		innerRadiusShare: options.starInnerRadiusShare,
		hasSpokes: options.hasSpokes,
	}),
);

export const gridTool = shapeTool("grid", "Grid", "M", "a grid of surfaces", (box, options) =>
	gridShape(
		box.minX,
		box.minY,
		box.maxX - box.minX,
		box.maxY - box.minY,
		options.gridColumnCount,
		options.gridRowCount,
		options.gridHasDiagonals,
	),
);
