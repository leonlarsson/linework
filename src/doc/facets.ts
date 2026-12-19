import { mixColors, shade } from "#/lib/color";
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

/** A light that is a place: where it is in the shape's own space, how far it reaches there, and its colour. */
export interface IFacetLightSpot {
	at: TVec;
	reach: number;
	color: string | null;
	/** How much of its light it gives, from 0 to 1: the light shape's opacity. All of it when left out. */
	strength?: number;
}

type TLight = Pick<TFacets, "lightAngle" | "contrast" | "variation"> &
	Partial<Pick<TFacets, "focus" | "lightTint">>;

/**
 * The colour of each surface, by its key: `color` lighter or darker by how lit the surface
 * is. With `spots` the lights are there and fade with distance, each adding to the others and,
 * by `lightTint`, colouring what it lights; without, the light comes from `lightAngle`.
 */
export const facetColorsOf = (
	color: string,
	surfaces: ISurface[],
	index: IShapeIndex,
	box: IBounds,
	light: TLight,
	spots: IFacetLightSpot[] = [],
) => {
	const middle = centerOf(box);
	const reach = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2 || 1;
	const towards: TVec = [
		Math.cos(degToRad(light.lightAngle)),
		Math.sin(degToRad(light.lightAngle)),
	];
	// Focus bends the grade from dark to light, so less of the shape is on its light side.
	const bend = 1 + (light.focus ?? 0) * 7;
	const tint = light.lightTint ?? 0;
	const colors = new Map<string, string>();
	for (const surface of surfaces) {
		const polygon = polygonsOfSurface(surface, index)[0] ?? [];
		let x = 0;
		let y = 0;
		for (const point of polygon) {
			x += point[0] / polygon.length;
			y += point[1] / polygon.length;
		}
		// How lit it is by each light, from 0 (the darkest) to 1.
		const byLight = spots.map(
			(spot) =>
				(spot.strength ?? 1) *
				(1 -
					Math.min(Math.hypot(x - spot.at[0], y - spot.at[1]) / Math.max(spot.reach, 1e-6), 1)) **
					bend,
		);
		const facing = ((x - middle[0]) * towards[0] + (y - middle[1]) * towards[1]) / reach;
		// Lights add up as light does: two half-lit make three quarters, never more than all.
		const lit =
			spots.length > 0
				? 1 - byLight.reduce((dark, one) => dark * (1 - one), 1)
				: ((Math.min(Math.max(facing, -1), 1) + 1) / 2) ** bend;
		const stray = (hashToUnit(surface.key) - 0.5) * light.variation;
		let shaded = shade(color, (lit - 0.5 + stray) * light.contrast);
		spots.forEach((spot, i) => {
			if (spot.color && tint > 0) {
				shaded = mixColors(shaded, spot.color, byLight[i] * tint);
			}
		});
		colors.set(surface.key, shaded);
	}
	return colors;
};
