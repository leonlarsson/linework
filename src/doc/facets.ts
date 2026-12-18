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

/** A light that is a place: where it is in the shape's own space, and how far it reaches there. */
export interface IFacetLightSpot {
	at: TVec;
	reach: number;
}

/**
 * How much lighter (above 0) or darker each surface is, by its key, in lightness. With a
 * `spot` the light is there and fades with distance; without, it comes from `lightAngle`.
 */
export const facetShadesOf = (
	surfaces: ISurface[],
	index: IShapeIndex,
	box: IBounds,
	light: Pick<TFacets, "lightAngle" | "contrast" | "variation"> & Partial<Pick<TFacets, "focus">>,
	spot: IFacetLightSpot | null = null,
) => {
	const middle = centerOf(box);
	const reach = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2 || 1;
	const towards: TVec = [
		Math.cos(degToRad(light.lightAngle)),
		Math.sin(degToRad(light.lightAngle)),
	];
	// Focus bends the grade from dark to light, so less of the shape is on its light side.
	const bend = 1 + (light.focus ?? 0) * 7;
	const shades = new Map<string, number>();
	for (const surface of surfaces) {
		const polygon = polygonsOfSurface(surface, index)[0] ?? [];
		let x = 0;
		let y = 0;
		for (const point of polygon) {
			x += point[0] / polygon.length;
			y += point[1] / polygon.length;
		}
		// How lit it is, from 0 (the darkest) to 1.
		const lit = spot
			? 1 - Math.min(Math.hypot(x - spot.at[0], y - spot.at[1]) / Math.max(spot.reach, 1e-6), 1)
			: (Math.min(
					Math.max(((x - middle[0]) * towards[0] + (y - middle[1]) * towards[1]) / reach, -1),
					1,
				) +
					1) /
				2;
		const stray = (hashToUnit(surface.key) - 0.5) * light.variation;
		shades.set(surface.key, (lit ** bend - 0.5 + stray) * light.contrast);
	}
	return shades;
};
