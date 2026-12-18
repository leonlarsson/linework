import { describe, expect, it } from "vitest";

import { sceneOf } from "./displayList";
import { shareAlong } from "./follow";
import { makeGroup, newDoc, newShape, polylineShape } from "./makers";
import { FollowSchema } from "./schema";

const follow = (rest: Record<string, unknown> = {}) =>
	FollowSchema.parse({ lineId: "line", ...rest });

describe("following a line", () => {
	it("goes round a whole number of times and ends where it began", () => {
		expect(shareAlong(follow(), 0, 4)).toBe(0);
		expect(shareAlong(follow(), 1, 4)).toBeCloseTo(0.25);
		expect(shareAlong(follow({ lapCount: 3 }), 1, 4)).toBeCloseTo(0.75);
		expect(shareAlong(follow({ startShare: 0.5 }), 3, 4)).toBeCloseTo(0.25);
		expect(shareAlong(follow({ isReversed: true }), 1, 4)).toBeCloseTo(0.75);
	});

	it("goes out and home again when it goes back and forth", () => {
		const there = follow({ goesBackAndForth: true });
		expect(shareAlong(there, 1, 4)).toBeCloseTo(0.5);
		expect(shareAlong(there, 2, 4)).toBeCloseTo(1);
		expect(shareAlong(there, 3, 4)).toBeCloseTo(0.5);
	});

	it("carries a shape's origin along the line as it's drawn, and turns it when asked", () => {
		const line = {
			...polylineShape(
				[
					[100, 100],
					[300, 100],
					[300, 300],
				],
				false,
			),
			id: "line",
		};
		const dot = newShape({
			points: [{ id: "p", x: 5, y: 5, isDot: true, cornerRadius: null }],
			origin: [5, 5],
			follow: follow(),
		});
		const doc = newDoc({ shapes: [line, dot] });
		doc.animation.duration = 4;
		const placeAt = (time: number) => {
			const posed = sceneOf(structuredClone(doc), time).byId.get(dot.id);
			const m = posed?.matrix ?? [1, 0, 0, 1, 0, 0];
			return [Math.round(m[0] * 5 + m[2] * 5 + m[4]), Math.round(m[1] * 5 + m[3] * 5 + m[5])];
		};
		expect(placeAt(0)).toEqual([100, 100]);
		expect(placeAt(1)).toEqual([200, 100]);
		expect(placeAt(2)).toEqual([300, 100]);
		expect(placeAt(3)).toEqual([300, 200]);
		// Turned to face down the second stretch: a quarter turn.
		doc.shapes[1].follow = follow({ turnsWithLine: true });
		const turned = sceneOf(structuredClone(doc), 3).byId.get(dot.id)?.matrix ?? [];
		expect(turned[0]).toBeCloseTo(0);
		expect(turned[1]).toBeCloseTo(1);
		expect(placeAt(3)).toEqual([300, 200]);
	});

	it("carries a group by the middle of what's in it, and moves with the line", () => {
		const line = {
			...polylineShape(
				[
					[0, 0],
					[400, 0],
				],
				false,
			),
			id: "line",
		};
		const group = makeGroup("Pair", { follow: follow() });
		const a = newShape({
			groupId: group.id,
			points: [
				{ id: "a1", x: 0, y: 0, isDot: true, cornerRadius: null },
				{ id: "a2", x: 20, y: 20, isDot: true, cornerRadius: null },
			],
		});
		const doc = newDoc({ shapes: [line, a], groups: [group] });
		doc.animation.duration = 4;
		const middleAt = (time: number) => {
			const m = sceneOf(structuredClone(doc), time).byId.get(a.id)?.matrix ?? [1, 0, 0, 1, 0, 0];
			return [Math.round(m[4] + 10), Math.round(m[5] + 10)];
		};
		expect(middleAt(0)).toEqual([0, 0]);
		expect(middleAt(2)).toEqual([200, 0]);
		// The line moved down the page: what follows it goes with it.
		doc.shapes[0].transform.y = 50;
		expect(middleAt(2)).toEqual([200, 50]);
	});
});
