import { describe, expect, it } from "vitest";

import { sceneOf } from "./displayList";
import { ellipseShape, newDoc, rectShape } from "./makers";
import { FacetsSchema } from "./schema";

describe("facets lit by other shapes", () => {
	it("a faded light gives that much less of its light", () => {
		const lamp = ellipseShape(10, 10, 4, 4, { opacity: 0.25 });
		const lit = rectShape(0, 0, 100, 100, {
			fill: { kind: "solid", color: "#808080" },
			facets: FacetsSchema.parse({ enabled: true, lightIds: [lamp.id] }),
		});
		const scene = sceneOf(newDoc({ shapes: [lit, lamp] }), 0);
		expect(scene.byId.get(lit.id)?.facetLights).toMatchObject([{ at: [10, 10], strength: 0.25 }]);
	});
});
