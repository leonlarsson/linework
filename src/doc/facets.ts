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

/**
 * A light that is a shape, as the lit shape has it: what it shines from, in the lit shape's
 * own space (a place is a line of no length), how far it reaches there, and its colour.
 */
export interface IFacetLightSpot {
	/** The lines it shines from. */
	lines: [TVec, TVec][];
	/** What it shines from all over: each an outline, then the holes in it. */
	areas: TVec[][][];
	/** The box around all of that. */
	box: IBounds;
	reach: number;
	color: string | null;
	/** How much of its light it gives, from 0 to 1. All of it when left out. */
	strength?: number;
	/** A spotlight's cone: where it opens from, which way (a unit vector), half its width in radians, and how much of it fades. */
	cone?: { from: TVec; towards: TVec; halfWidth: number; softness: number };
}

/** How much of a spotlight's light reaches a place: all of it well inside the cone, none outside. */
const shareInCone = ([x, y]: TVec, cone: NonNullable<IFacetLightSpot["cone"]>) => {
	const [dx, dy] = [x - cone.from[0], y - cone.from[1]];
	const length = Math.hypot(dx, dy);
	if (length < 1e-6) {
		return 1;
	}
	const cos = (dx * cone.towards[0] + dy * cone.towards[1]) / length;
	const off = Math.acos(Math.min(Math.max(cos, -1), 1));
	if (off >= cone.halfWidth) {
		return 0;
	}
	const fadeFrom = cone.halfWidth * (1 - cone.softness);
	if (off <= fadeFrom) {
		return 1;
	}
	// Smooth from full to nothing across the soft edge.
	const t = (cone.halfWidth - off) / (cone.halfWidth - fadeFrom);
	return t * t * (3 - 2 * t);
};

/** A light that shines from one place. */
export const lightAt = (
	at: TVec,
	reach: number,
	color: string | null = null,
	strength = 1,
): IFacetLightSpot => ({
	lines: [[at, at]],
	areas: [],
	box: { minX: at[0], minY: at[1], maxX: at[0], maxY: at[1] },
	reach,
	color,
	strength,
});

const isInside = ([x, y]: TVec, polygon: TVec[]) => {
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const [ax, ay] = polygon[i];
		const [bx, by] = polygon[j];
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
			inside = !inside;
		}
	}
	return inside;
};

/** How far a place is from a light: nothing when it's on one of its areas. */
const distanceToLight = (at: TVec, spot: IFacetLightSpot) => {
	const [x, y] = at;
	// Out of reach of the box is out of reach of everything in it.
	const { box, reach } = spot;
	const outside = Math.hypot(
		Math.max(box.minX - x, 0, x - box.maxX),
		Math.max(box.minY - y, 0, y - box.maxY),
	);
	if (outside >= reach) {
		return reach;
	}
	for (const [outline, ...holes] of spot.areas) {
		if (isInside(at, outline) && !holes.some((hole) => isInside(at, hole))) {
			return 0;
		}
	}
	let nearest = reach * reach;
	for (const [[ax, ay], [bx, by]] of spot.lines) {
		const [dx, dy] = [bx - ax, by - ay];
		const length = dx * dx + dy * dy;
		const along =
			length > 0 ? Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / length, 0), 1) : 0;
		const [px, py] = [ax + dx * along - x, ay + dy * along - y];
		nearest = Math.min(nearest, px * px + py * py);
	}
	return Math.sqrt(nearest);
};

type TFacetLight = Pick<TFacets, "lightAngle" | "contrast" | "variation"> &
	Partial<Pick<TFacets, "focus" | "lightTint">>;

/**
 * The colour of each surface, by its key: `color` lighter or darker by how lit the surface
 * is. With `spots` the lights are those shapes and fade with the distance from them, each adding to the others and,
 * by `lightTint`, colouring what it lights; without, the light comes from `lightAngle`.
 */
export const facetColorsOf = (
	color: string,
	surfaces: ISurface[],
	index: IShapeIndex,
	box: IBounds,
	light: TFacetLight,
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
		// A cone's edge cuts across surfaces, so its share is taken at several places on the
		// surface (its middle and halfway to each corner): one on the edge is partly lit, and
		// the cone keeps a clean edge on a coarse mesh.
		const places: TVec[] = [
			[x, y],
			...(polygon.length <= 8
				? polygon.map((corner): TVec => [(x + corner[0]) / 2, (y + corner[1]) / 2])
				: []),
		];
		const coneShare = (cone: NonNullable<IFacetLightSpot["cone"]>) =>
			places.reduce((sum, place) => sum + shareInCone(place, cone), 0) / places.length;
		// How lit it is by each light, from 0 (the darkest) to 1.
		const byLight = spots.map(
			(spot) =>
				(spot.strength ?? 1) *
				(spot.cone ? coneShare(spot.cone) : 1) *
				(1 - Math.min(distanceToLight([x, y], spot) / Math.max(spot.reach, 1e-6), 1)) ** bend,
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
