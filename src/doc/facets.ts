import { centerOf, degToRad, hashToUnit, type IBounds, type TVec } from "#/lib/math";

import type { TFacets } from "./schema";
import { type IShapeIndex, type ISurface, polygonsOfSurface } from "./topology";

/**
 * Facets: a shape's surfaces shaded as the faces of one lit solid. Nothing is solid here, so
 * it's a trick of place: a surface on the side of the shape the light comes from is lighter,
 * one on the far side darker, and each strays a little from its neighbours (by its own key,
 * so it's the same every frame). A shape with `facets.enabled` is shaded so whenever it's
 * drawn (the display list), which is what lets the light be keyframed; `shadeFacets()` in
 * `doc/operations.ts` writes the same shades into the surfaces as fills that stay.
 */

/** How much lighter (above 0) or darker each surface is, by its key, in lightness. */
export const facetShadesOf = (
	surfaces: ISurface[],
	index: IShapeIndex,
	box: IBounds,
	light: Pick<TFacets, "lightAngle" | "contrast" | "variation">,
) => {
	const middle = centerOf(box);
	const reach = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2 || 1;
	const towards: TVec = [
		Math.cos(degToRad(light.lightAngle)),
		Math.sin(degToRad(light.lightAngle)),
	];
	const shades = new Map<string, number>();
	for (const surface of surfaces) {
		const polygon = polygonsOfSurface(surface, index)[0] ?? [];
		let x = 0;
		let y = 0;
		for (const point of polygon) {
			x += point[0] / polygon.length;
			y += point[1] / polygon.length;
		}
		const facing = ((x - middle[0]) * towards[0] + (y - middle[1]) * towards[1]) / reach;
		const stray = (hashToUnit(surface.key) - 0.5) * light.variation;
		shades.set(surface.key, (Math.min(Math.max(facing, -1), 1) * 0.5 + stray) * light.contrast);
	}
	return shades;
};
