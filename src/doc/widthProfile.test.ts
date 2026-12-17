import { describe, expect, it } from "vitest";

import type { TVec } from "#/lib/math";

import { buildDisplayList } from "./displayList";
import { newDoc, newShape } from "./makers";
import { outlineOfShapeStroke, windingAt } from "./stroker";
import { displayListToSvg } from "./svg";
import { profiledPolygons, profileIdOf, WIDTH_PROFILES, widthShareAt } from "./widthProfile";

const straight = (from: TVec, to: TVec) => ({
	curves: [[from, from, to, to] as [TVec, TVec, TVec, TVec]],
	isClosed: false,
});

describe("a stroke's width profile", () => {
	it("runs straight between its stops, and is full width without any", () => {
		expect(widthShareAt([], 0.3)).toBe(1);
		const wedge: [number, number][] = [
			[0, 1],
			[1, 0],
		];
		expect(widthShareAt(wedge, 0.25)).toBeCloseTo(0.75);
		expect(widthShareAt([[0.5, 0.4]], 0.9)).toBe(0.4);
	});

	it("knows the offered profiles by their stops", () => {
		for (const profile of WIDTH_PROFILES) {
			expect(profileIdOf(profile.stops)).toBe(profile.id);
		}
		expect(profileIdOf([[0.3, 0.3]])).toBe("custom");
	});

	it("outlines a line as wide as the profile says at each place", () => {
		const [outline] = profiledPolygons([straight([0, 0], [100, 0])], {
			width: 20,
			stops: [
				[0, 1],
				[1, 0],
			],
			cap: "butt",
			join: "round",
		});
		const inside = (p: TVec) => windingAt([outline], p) !== 0;
		// Ten each side at the start, five at the middle, nothing at the end.
		expect(inside([1, 9])).toBe(true);
		expect(inside([1, -9])).toBe(true);
		expect(inside([50, 4])).toBe(true);
		expect(inside([50, 6])).toBe(false);
		expect(inside([98, 2])).toBe(false);
	});

	it("keeps the inside of a sharp bend filled, and caps a round end", () => {
		const bend = {
			curves: [
				[
					[0, 0],
					[0, 0],
					[50, 0],
					[50, 0],
				] as [TVec, TVec, TVec, TVec],
				[
					[50, 0],
					[50, 0],
					[0, 10],
					[0, 10],
				] as [TVec, TVec, TVec, TVec],
			],
			isClosed: false,
		};
		const outlines = profiledPolygons([bend], {
			width: 12,
			stops: [[0, 1]],
			cap: "round",
			join: "round",
		});
		const inside = (p: TVec) => windingAt(outlines, p) !== 0;
		expect(inside([40, 1])).toBe(true);
		expect(inside([53, 0])).toBe(true);
		// The round cap past the start.
		expect(inside([-4, 0])).toBe(true);
		expect(inside([-7, 0])).toBe(false);
	});

	it("cuts dashes that keep the width the whole line has there", () => {
		const dashes = profiledPolygons(
			[straight([0, 0], [100, 0])],
			{
				width: 20,
				stops: [
					[0, 1],
					[1, 0],
				],
				cap: "butt",
				join: "round",
			},
			{ length: 10, gap: 10, offset: 0 },
		);
		expect(dashes).toHaveLength(5);
		const inside = (p: TVec) => windingAt(dashes, p) !== 0;
		expect(inside([5, 8])).toBe(true);
		expect(inside([15, 0])).toBe(false);
		expect(inside([85, 1])).toBe(true);
		expect(inside([85, 4])).toBe(false);
	});

	it("is drawn as a filled outline, in SVG too, and Outline stroke follows it", () => {
		const shape = newShape({
			points: [
				{ id: "a", x: 0, y: 0, isDot: false, cornerRadius: null },
				{ id: "b", x: 100, y: 0, isDot: false, cornerRadius: null },
			],
			edges: [
				{
					id: "e",
					a: "a",
					b: "b",
					handleA: null,
					handleB: null,
					color: null,
					width: null,
					isHidden: false,
				},
			],
		});
		shape.stroke.cap = "butt";
		shape.stroke.width = 20;
		shape.stroke.widthProfile = [
			[0, 1],
			[1, 0],
		];
		const doc = newDoc({ shapes: [shape] });
		const [group] = buildDisplayList(doc, 0).groups;
		expect(group.items).toHaveLength(1);
		expect(group.items[0].stroke).toBeUndefined();
		expect(group.items[0].fill?.isNonzero).toBe(true);
		expect(displayListToSvg(buildDisplayList(doc, 0))).toContain('fill-rule="nonzero"');
		const outline = outlineOfShapeStroke(shape);
		const ys = outline?.points.map((point) => Math.abs(point.y)) ?? [];
		expect(Math.max(...ys)).toBeCloseTo(10, 0);
		// Narrow at the far end.
		const far = outline?.points.filter((point) => point.x > 90).map((point) => Math.abs(point.y));
		expect(Math.max(...(far ?? [99]))).toBeLessThan(2);
	});
});
