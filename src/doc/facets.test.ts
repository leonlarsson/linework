import { describe, expect, it } from "vitest";

import { parseColor } from "#/lib/color";

import { sceneOf } from "./displayList";
import { facetColorsOf } from "./facets";
import { ellipseShape, makeEdge, newDoc, polylineShape, rectShape } from "./makers";
import { FacetsSchema } from "./schema";
import { indexShape, polygonsOfSurface } from "./topology";

describe("facets lit by other shapes", () => {
	it("a faded light gives that much less of its light", () => {
		const lamp = ellipseShape(10, 10, 4, 4, {
			opacity: 0.5,
			light: { source: "middle", pointId: null, strength: 0.5 },
		});
		const lit = rectShape(0, 0, 100, 100, {
			fill: { kind: "solid", color: "#808080" },
			facets: FacetsSchema.parse({ enabled: true, lightIds: [lamp.id] }),
		});
		const scene = sceneOf(newDoc({ shapes: [lit, lamp] }), 0);
		expect(scene.byId.get(lit.id)?.facetLights).toMatchObject([
			{
				lines: [
					[
						[10, 10],
						[10, 10],
					],
				],
				strength: 0.25,
			},
		]);
	});

	it("a light shines from the whole of its shape: a surface under it is fully lit, one beside it by how near its edge is", () => {
		// Two squares side by side, lit by a wide bar lying over the first.
		const lit = polylineShape(
			[
				[0, 0],
				[100, 0],
				[200, 0],
				[200, 100],
				[100, 100],
				[0, 100],
			],
			true,
			{ fill: { kind: "solid", color: "#808080" } },
		);
		lit.edges.push(makeEdge(lit.points[1].id, lit.points[4].id));
		const shadesBy = (source: "area" | "middle") => {
			const bar = rectShape(0, 40, 100, 20, { light: { source, pointId: null, strength: 1 } });
			lit.facets = FacetsSchema.parse({
				enabled: true,
				lightIds: [bar.id],
				lightReach: 100,
				variation: 0,
			});
			const scene = sceneOf(newDoc({ shapes: [lit, bar] }), 0);
			const posed = scene.byId.get(lit.id);
			const colors = facetColorsOf(
				"#808080",
				posed?.topology.surfaces ?? [],
				posed?.index ?? indexShape(lit),
				{ minX: 0, minY: 0, maxX: 200, maxY: 100 },
				lit.facets,
				posed?.facetLights,
			);
			const lightnessAt = (x: number) => {
				const surface = posed?.topology.surfaces.find((one) => {
					const xs = polygonsOfSurface(one, posed.index)[0].map((point) => point[0]);
					return Math.min(...xs) <= x && x <= Math.max(...xs);
				});
				return parseColor(colors.get(surface?.key ?? "") ?? "#000000").r;
			};
			return [lightnessAt(50), lightnessAt(150)];
		};
		const [underBar, besideBar] = shadesBy("area");
		const [underMiddle, besideMiddle] = shadesBy("middle");
		// Under the bar is as lit as can be, and the square beside it is lit from the bar's
		// end, 50 away, not from its middle, 100 away, which reaches nothing there.
		expect(underBar).toBeGreaterThan(besideBar);
		expect(besideBar).toBeGreaterThan(besideMiddle);
		expect(underBar).toBeGreaterThanOrEqual(underMiddle);
	});
});
