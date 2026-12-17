import type { TVec } from "#/lib/math";

import { newEffect } from "../effects";
import { makeEdge, makePoint, newDoc, newShape, polygonShape } from "../makers";
import type { TDoc, TStroke } from "../schema";

const stroke = (color: string, width: number): TStroke => ({
	enabled: true,
	paint: { kind: "solid", color },
	width,
	cap: "round",
	join: "round",
	dashLength: 0,
	dashGap: 0,
	dashOffset: 0,
	trimStart: 0,
	trimEnd: 1,
	widthProfile: [],
});

/** A few curves, mirrored and turned around the middle: what radial symmetry and effects do together. */
export const createKaleidoscopeDoc = (): TDoc => {
	const center: TVec = [256, 256];

	// One petal: two curves that part at the middle and meet at the tip, so it's a surface.
	const root = makePoint(center);
	const tip = makePoint([256, 52]);
	const petal = newShape({
		name: "Petals",
		points: [root, tip],
		edges: [
			makeEdge(root.id, tip.id, [70, -60], [44, 70]),
			makeEdge(root.id, tip.id, [-6, -70], [-6, 70]),
		],
		origin: center,
		fill: {
			kind: "linear",
			stops: [
				{ offset: 0, color: "#ff4d3d00" },
				{ offset: 1, color: "#ff4d3dcc" },
			],
			gradientAngle: -90,
			span: "surface",
		},
		stroke: stroke("#ffb224", 1.5),
		glow: { enabled: true, color: null, radius: 12, strength: 1 },
		symmetry: { kind: "radial", copyCount: 12, isMirrored: true },
		effects: [newEffect("hue"), { ...newEffect("spin"), amount: 1 }],
	});

	// A line that waves, repeated all the way round.
	const spots: TVec[] = [];
	for (let i = 0; i <= 8; i++) {
		spots.push([256 + (i % 2 === 0 ? -12 : 12), 236 - i * 26]);
	}
	const points = spots.map((spot) => makePoint(spot));
	const zigzag = newShape({
		name: "Rays",
		points,
		edges: points.slice(1).map((point, i) => makeEdge(points[i].id, point.id)),
		origin: center,
		stroke: stroke("#2ff0b4", 2),
		glow: { enabled: true, color: null, radius: 8, strength: 1.2 },
		dots: { enabled: true, placement: "lineEnds", shape: "circle", size: 6, color: "#ffffff" },
		symmetry: { kind: "radial", copyCount: 6, isMirrored: false },
		effects: [
			{ ...newEffect("wave"), amount: 5, angle: -90, waveLength: 90, cycleCount: 2 },
			{ ...newEffect("spin"), amount: -1 },
		],
	});

	const core = polygonShape(
		256,
		256,
		34,
		34,
		{ cornerCount: 6, innerRadiusShare: null, hasSpokes: true },
		{
			name: "Core",
			fill: { kind: "solid", color: "#07080b" },
			stroke: stroke("#ffffff", 1.5),
			glow: { enabled: true, color: "#2ff0b4", radius: 14, strength: 1.5 },
			effects: [{ ...newEffect("pulse"), amount: 0.18, cycleCount: 4 }],
		},
	);

	return newDoc({
		name: "Kaleidoscope",
		background: {
			color: "#060509",
			isTransparent: false,
			pattern: "triangles",
			patternColor: "#8b5cff1c",
			patternSize: 32,
			patternLineWidth: 1,
		},
		shapes: [petal, zigzag, core],
		animation: { duration: 8, framesPerSecond: 24, tracks: [] },
		palette: ["#2ff0b4", "#ffb224", "#ff4d3d", "#8b5cff", "#ffffff", "#060509"],
	});
};
