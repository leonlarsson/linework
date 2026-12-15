import { mainColorOf } from "#/doc/paint";
import type { TPaint } from "#/doc/schema";

import { copiesOfPosed, hitInShape, shapeAt } from "../hitTest";
import { editor } from "../store";
import { setOverlay, toolOverlay } from "../toolOverlay";

import { editShape, pickReach, sceneNow } from "./shared";
import type { IPointer, ITool } from "./types";

/** The topmost surface under the pointer, in any shape that can be picked, filled or not. */
const surfaceUnder = (pointer: IPointer) => {
	const scene = sceneNow();
	for (let i = scene.shapes.length - 1; i >= 0; i--) {
		const posed = scene.shapes[i];
		if (posed.base.isHidden || posed.base.isLocked) {
			continue;
		}
		for (const copy of copiesOfPosed(posed)) {
			const hit = hitInShape(copy, pointer.doc, 0, {
				surfaces: "all",
				points: false,
				edges: false,
			});
			if (hit?.kind === "surface") {
				return {
					shapeId: posed.base.id,
					key: hit.key,
					paint: posed.base.surfaces[hit.key] ?? null,
				};
			}
		}
	}
	return null;
};

/** What the bucket pours: the brush's fill, or its stroke colour when it has none. */
const bucketPaint = (): TPaint => {
	const { brush } = editor();
	return brush.fill ?? { kind: "solid", color: mainColorOf(brush.stroke.paint) };
};

let pour: { key: string; done: Set<string> } | null = null;
let gestureCount = 0;

const paintAt = (pointer: IPointer) => {
	const found = surfaceUnder(pointer);
	if (!found || !pour) {
		return;
	}
	const id = `${found.shapeId}/${found.key}`;
	if (pour.done.has(id)) {
		return;
	}
	pour.done.add(id);
	const state = editor();
	if (pointer.alt) {
		// Alt picks the surface's fill up instead of pouring.
		if (found.paint) {
			state.setBrush({ fill: found.paint });
		}
		return;
	}
	const paint = bucketPaint();
	editShape(
		found.shapeId,
		(shape) => {
			if (pointer.shift) {
				delete shape.surfaces[found.key];
			} else {
				shape.surfaces[found.key] = paint;
			}
		},
		{ coalesce: pour.key },
	);
};

export const bucketTool: ITool = {
	id: "bucket",
	name: "Fill surfaces",
	key: "G",
	hint: "Click a surface to fill it with the brush's fill; drag across several. Shift empties a surface, Alt picks its fill up.",
	cursor: "cell",
	onDown: (pointer) => {
		gestureCount++;
		pour = { key: `bucket-${gestureCount}`, done: new Set() };
		paintAt(pointer);
	},
	onMove: (pointer, isDown) => {
		if (isDown && pour) {
			paintAt(pointer);
			return;
		}
		const found = surfaceUnder(pointer);
		const next = found ? { shapeId: found.shapeId, surfaceKey: found.key } : null;
		if (JSON.stringify(next) !== JSON.stringify(toolOverlay().hover)) {
			setOverlay({ hover: next });
		}
	},
	onUp: () => {
		pour = null;
		editor().endCoalescing();
	},
};

export const eyedropperTool: ITool = {
	id: "eyedropper",
	name: "Eyedropper",
	key: "I",
	hint: "Click a shape to load its look into the brush: its stroke, fill, glow and dots. On a filled surface, that surface's fill.",
	cursor: "copy",
	onDown: (pointer) => {
		const state = editor();
		const posed = shapeAt(sceneNow(), pointer.doc, pickReach());
		if (!posed) {
			return;
		}
		const { stroke, fill, glow, dots } = posed.base;
		const surface = surfaceUnder(pointer);
		state.setBrush({
			stroke,
			glow,
			dots,
			fill: surface?.shapeId === posed.base.id && surface.paint ? surface.paint : fill,
		});
		state.setStatus(`The brush now draws like ${posed.base.name}`);
	},
};
