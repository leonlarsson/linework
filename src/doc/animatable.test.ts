import { describe, expect, it } from "vitest";

import {
	GROUP_PROPERTIES,
	isAnimatable,
	labelOfProperty,
	readProperty,
	SHAPE_PROPERTIES,
	writeProperty,
} from "./animatable";
import { buildDisplayList } from "./displayList";
import { newEffect } from "./effects";
import { makeGroup, newDoc, rectShape } from "./makers";
import { poseGroup, poseShape } from "./pose";
import { FollowSchema } from "./schema";
import { createLitGemDoc } from "./starters/litGem";

describe("what can be keyframed", () => {
	it("is every number, colour, position and paint the schema holds, by its path", () => {
		for (const path of [
			"transform.x",
			"opacity",
			"stroke.dashLength",
			"stroke.paint",
			"fill",
			"glow.color",
			"dots.color",
			"stamps.spacing",
			"symmetry.copyCount",
			"origin",
			"effects.*.amount",
			"follow.startShare",
			"follow.trail.length",
		]) {
			expect(SHAPE_PROPERTIES, path).toContain(path);
		}
		// Not what a font lays out, nor the counts that keep a loop whole.
		for (const path of ["text.size", "effects.*.cycleCount", "follow.lapCount", "name", "blend"]) {
			expect(SHAPE_PROPERTIES, path).not.toContain(path);
		}
		expect(GROUP_PROPERTIES).toEqual(
			expect.arrayContaining(["opacity", "transform.rotation", "effects.*.amount"]),
		);
	});

	it("reads, writes and names a setting by its path, an effect's by the effect's id", () => {
		const sway = { ...newEffect("sway"), id: "fx" };
		const shape = rectShape(0, 0, 10, 10, { effects: [sway] });
		expect(isAnimatable(shape, "effects.fx.amount")).toBe(true);
		expect(isAnimatable(shape, "effects.gone.amount")).toBe(false);
		expect(isAnimatable(shape, "stroke.cap")).toBe(false);
		expect(readProperty(shape, "effects.fx.amount")).toBe(8);
		writeProperty(shape, "effects.fx.amount", 20);
		expect(shape.effects[0].amount).toBe(20);
		expect(labelOfProperty("effects.fx.amount", shape)).toBe("Sway amount");
		expect(labelOfProperty("stroke.dashLength", shape)).toBe("Stroke dash length");
		expect(labelOfProperty("transform.x")).toBe("Position X");
		// A value is kept to its setting's range, and a whole number stays whole.
		writeProperty(shape, "opacity", 1.4);
		expect(shape.opacity).toBe(1);
		writeProperty(shape, "symmetry.copyCount", 6.6);
		expect(shape.symmetry.copyCount).toBe(7);
		// A stroke takes no pattern.
		writeProperty(shape, "stroke.paint", {
			kind: "grain",
			color: "#ffffff",
			backgroundColor: null,
			grainSize: 1,
			grainStrength: 1,
			grainSeed: 1,
		});
		expect(shape.stroke.paint.kind).toBe("solid");
	});

	it("poses a shape and a group by keyframes of any setting, leaving the document's alone", () => {
		const sway = { ...newEffect("sway"), id: "fx" };
		const shape = rectShape(0, 0, 10, 10, {
			effects: [sway],
			glow: { enabled: true, color: "#ff0000", radius: 8, strength: 1 },
		});
		const group = makeGroup("G", { follow: FollowSchema.parse({ lineId: "line" }) });
		const key = (time: number, value: number | string) => ({
			id: `k${time}`,
			time,
			value,
			ease: "linear" as const,
		});
		const doc = newDoc({
			shapes: [shape],
			groups: [group],
			animation: {
				duration: 2,
				framesPerSecond: 24,
				tracks: [
					{
						id: "a",
						shapeId: shape.id,
						property: "stroke.dashLength",
						keys: [key(0, 0), key(2, 20)],
					},
					{
						id: "b",
						shapeId: shape.id,
						property: "glow.color",
						keys: [key(0, "#ff0000"), key(2, "#0000ff")],
					},
					{
						id: "c",
						shapeId: shape.id,
						property: "effects.fx.amount",
						keys: [key(0, 0), key(2, 40)],
					},
					{
						id: "d",
						shapeId: group.id,
						property: "follow.startShare",
						keys: [key(0, 0), key(2, 0.5)],
					},
				],
			},
		});
		const posed = poseShape(doc, shape, 1, false);
		expect(posed.stroke.dashLength).toBe(10);
		expect(posed.glow.color).not.toBe("#ff0000");
		expect(posed.glow.color).not.toBe("#0000ff");
		expect(posed.effects[0].amount).toBe(20);
		expect(shape.stroke.dashLength).toBe(0);
		expect(shape.effects[0].amount).toBe(8);
		expect(poseGroup(doc, group, 1).follow?.startShare).toBe(0.25);
		expect(group.follow?.startShare).toBe(0);
	});

	it("shades facets as the light is at that moment", () => {
		const doc = createLitGemDoc();
		const colorsAt = (time: number) =>
			buildDisplayList(doc, time)
				.groups[0].items.map((item) =>
					item.fill?.paint.kind === "solid" ? item.fill.paint.color : "",
				)
				.filter(Boolean);
		const start = colorsAt(0);
		// One colour in the document, many on the page, and others once the light has moved.
		expect(new Set(start).size).toBeGreaterThan(10);
		expect(colorsAt(2)).not.toEqual(start);
		expect(colorsAt(4)).toEqual(start);
	});
});
