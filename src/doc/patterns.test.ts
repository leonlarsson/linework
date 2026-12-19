import { describe, expect, it } from "vitest";

import { checkDoc } from "./check";
import { newDoc } from "./makers";
import { DEFAULT_PATTERN, type IPatternOptions, makePattern, PATTERN_KINDS } from "./patterns";
import { repairDoc } from "./repair";
import { freshTopologyOf } from "./topology";

const BOX = { minX: 0, minY: 0, maxX: 400, maxY: 240 };
const optionsFor = (patch: Partial<IPatternOptions>): IPatternOptions => ({
	...DEFAULT_PATTERN,
	box: BOX,
	...patch,
});

describe("patterns", () => {
	for (const kind of PATTERN_KINDS) {
		it(`${kind.name} makes shapes that open as they are, inside the box`, () => {
			const made = makePattern(optionsFor({ kind: kind.id }));
			expect(made.shapes.length).toBeGreaterThan(0);
			const doc = newDoc({ width: 400, height: 240, ...made });
			// Nothing is dropped or moved on opening, and the checker has no complaint.
			expect(repairDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
			expect(checkDoc(doc).warnings).toEqual([]);
			for (const shape of made.shapes) {
				for (const point of shape.points) {
					expect(point.x).toBeGreaterThanOrEqual(-0.001);
					expect(point.x).toBeLessThanOrEqual(400.001);
					expect(point.y).toBeGreaterThanOrEqual(-0.001);
					expect(point.y).toBeLessThanOrEqual(240.001);
				}
			}
			// The same settings are the same pattern; another seed is another throw.
			const again = makePattern(optionsFor({ kind: kind.id }));
			const placesOf = (shapes: typeof made.shapes) =>
				shapes.flatMap((shape) => shape.points.map((point) => [point.x, point.y]));
			expect(placesOf(again.shapes)).toEqual(placesOf(made.shapes));
		});
	}

	it("a mesh is one shape with a surface for each cell, coloured by the setting", () => {
		const squares = (coloring: IPatternOptions["coloring"]) =>
			makePattern(optionsFor({ kind: "squares", size: 40, coloring })).shapes[0];
		const gradient = squares("gradient");
		// 400 by 240 in cells of 40: ten by six.
		expect(freshTopologyOf(gradient).surfaces).toHaveLength(60);
		expect(Object.keys(gradient.surfaces)).toHaveLength(60);
		const dealt = new Set(
			Object.values(squares("palette").surfaces).map((paint) =>
				paint?.kind === "solid" ? paint.color : "",
			),
		);
		expect([...dealt].sort()).toEqual([...DEFAULT_PATTERN.colors].sort());
		const faceted = squares("facets");
		expect(faceted.facets.enabled).toBe(true);
		expect(Object.keys(faceted.surfaces)).toHaveLength(0);
	});

	it("never makes more cells than a shape can carry, however small they're asked for", () => {
		const [mesh] = makePattern(
			optionsFor({ kind: "triangles", size: 1, box: { minX: 0, minY: 0, maxX: 2000, maxY: 2000 } }),
		).shapes;
		expect(freshTopologyOf(mesh).surfaces.length).toBeLessThanOrEqual(4600);
	});

	it("layers are a backdrop and one shape a layer, in a group", () => {
		const made = makePattern(optionsFor({ kind: "waves", count: 4 }));
		expect(made.shapes.map((shape) => shape.name)).toEqual([
			"Backdrop",
			"Waves 1",
			"Waves 2",
			"Waves 3",
			"Waves 4",
		]);
		expect(made.groups).toHaveLength(1);
		expect(made.shapes.every((shape) => shape.groupId === made.groups[0].id)).toBe(true);
	});
});
