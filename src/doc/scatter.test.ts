import { describe, expect, it } from "vitest";

import { scatterAlong, scatterInside, seededRandom, sizesOfSpots } from "./scatter";

describe("scatter", () => {
	it("gives the same spots for the same seed, and others for another", () => {
		const a = seededRandom(3);
		const b = seededRandom(3);
		const c = seededRandom(4);
		const first = [a(), a(), a()];
		expect([b(), b(), b()]).toEqual(first);
		expect([c(), c(), c()]).not.toEqual(first);
		expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
	});

	it("keeps spots along a line within its spread", () => {
		const along = (s: number) => ({ spot: [s, 10] as [number, number], angle: 0 });
		const spots = scatterAlong(100, along, 200, 8, 1);
		expect(spots).toHaveLength(200);
		expect(spots.every(([x, y]) => x >= 0 && x <= 100 && Math.abs(y - 10) <= 8)).toBe(true);
		// To both sides.
		expect(spots.some(([, y]) => y > 12) && spots.some(([, y]) => y < 8)).toBe(true);
	});

	it("keeps spots inside an area", () => {
		const box = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
		const inCircle = ([x, y]: [number, number]) => Math.hypot(x - 50, y - 50) <= 50;
		const spots = scatterInside(box, inCircle, 150, 2);
		expect(spots).toHaveLength(150);
		expect(spots.every(inCircle)).toBe(true);
		// Nowhere to land: it stops.
		expect(scatterInside(box, () => false, 10, 2)).toEqual([]);
	});

	it("deals out sizes", () => {
		const sizes = sizesOfSpots(300, 3, 5);
		expect(new Set(sizes)).toEqual(new Set([0, 1, 2]));
	});
});
