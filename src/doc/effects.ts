import { degToRad, hashToUnit, mod, TAU } from "#/lib/math";

import { newId } from "./ids";
import type { TEffect, TEffectKind, TShape } from "./schema";

/**
 * Effects: motions a shape makes by itself, over and over. Each one happens a whole number of
 * times per loop of the animation and ends where it began, so whatever is combined, the loop
 * is seamless. They're applied to a posed copy of the shape, after its keyframes.
 */

interface IEffectInfo {
	kind: TEffectKind;
	label: string;
	description: string;
	/** What Amount measures for this effect, with its usual range. */
	amount: { label: string; min: number; max: number; step: number; value: number; suffix?: string };
	hasAngle?: boolean;
	hasWaveLength?: boolean;
}

export const EFFECTS: IEffectInfo[] = [
	{
		kind: "pulse",
		label: "Pulse",
		description: "A quick swell and a slow release, like a beat.",
		amount: { label: "Swell", min: 0, max: 1, step: 0.01, value: 0.12 },
	},
	{
		kind: "breathe",
		label: "Breathe",
		description: "Grows and shrinks smoothly.",
		amount: { label: "Growth", min: 0, max: 1, step: 0.01, value: 0.05 },
	},
	{
		kind: "spin",
		label: "Spin",
		description: "Turns around its origin.",
		amount: { label: "Turns per cycle", min: -4, max: 4, step: 1, value: 1 },
	},
	{
		kind: "sway",
		label: "Sway",
		description: "Rocks from side to side around its origin.",
		amount: { label: "Swing", min: 0, max: 180, step: 1, value: 8, suffix: "°" },
	},
	{
		kind: "float",
		label: "Float",
		description: "Drifts back and forth along a direction.",
		amount: { label: "Distance", min: 0, max: 400, step: 1, value: 8 },
		hasAngle: true,
	},
	{
		kind: "wiggle",
		label: "Wiggle",
		description: "Every point wanders a little, each its own way.",
		amount: { label: "Distance", min: 0, max: 100, step: 0.5, value: 2 },
	},
	{
		kind: "wave",
		label: "Wave",
		description: "A wave travels through the points.",
		amount: { label: "Height", min: 0, max: 200, step: 0.5, value: 6 },
		hasAngle: true,
		hasWaveLength: true,
	},
	{
		kind: "flow",
		label: "Flow",
		description: "Dashes march along the line. Give the stroke a dash length first.",
		amount: { label: "Dashes per cycle", min: -20, max: 20, step: 1, value: 2 },
	},
	{
		kind: "draw",
		label: "Draw on",
		description: "The line draws itself, holds, then wipes away from its start.",
		amount: { label: "Hold share", min: 0, max: 0.8, step: 0.01, value: 0.3 },
	},
	{
		kind: "travel",
		label: "Travel",
		description: "A stretch of the line runs from its start to its end.",
		amount: { label: "Stretch share", min: 0.02, max: 1, step: 0.01, value: 0.25 },
	},
	{
		kind: "blink",
		label: "Blink",
		description: "Switches on and off.",
		amount: { label: "Share of time on", min: 0.02, max: 0.98, step: 0.01, value: 0.5 },
	},
	{
		kind: "fade",
		label: "Fade",
		description: "Fades out and back in.",
		amount: { label: "Fade depth", min: 0, max: 1, step: 0.01, value: 0.6 },
	},
	{
		kind: "hue",
		label: "Hue cycle",
		description: "Its colours turn round the colour wheel.",
		amount: { label: "Turns per cycle", min: -4, max: 4, step: 1, value: 1 },
	},
];

const INFO = new Map(EFFECTS.map((info) => [info.kind, info]));

export const effectInfo = (kind: TEffectKind) => INFO.get(kind) ?? EFFECTS[0];

export const newEffect = (kind: TEffectKind): TEffect => ({
	id: newId(),
	kind,
	enabled: true,
	amount: effectInfo(kind).amount.value,
	cycleCount: 1,
	phase: 0,
	angle: 90,
	waveLength: 120,
});

/** How many cycles the effect has done at `time`, its phase included (not wrapped). */
const cyclesDone = (effect: TEffect, time: number, duration: number) =>
	(effect.cycleCount * time) / duration + effect.phase;

/** Where the effect is in its cycle, from 0 to 1. Drive every effect with this, never raw time. */
export const loopPhase = (effect: TEffect, time: number, duration: number) =>
	mod(cyclesDone(effect, time, duration), 1);

const beat = (phase: number) =>
	phase < 0.12
		? 1 - (1 - phase / 0.12) ** 3
		: Math.exp(-(phase - 0.12) * 7) - Math.exp(-0.88 * 7) * phase;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Applies a shape's effects at `time`, changing the (already copied) shape in place. */
export const applyEffects = (shape: TShape, time: number, duration: number) => {
	for (const effect of shape.effects) {
		if (!effect.enabled) {
			continue;
		}
		const phase = loopPhase(effect, time, duration);
		const turn = phase * TAU;
		switch (effect.kind) {
			case "pulse": {
				const grow = 1 + effect.amount * beat(phase);
				shape.transform.scaleX *= grow;
				shape.transform.scaleY *= grow;
				break;
			}
			case "breathe": {
				const grow = 1 + effect.amount * Math.sin(turn);
				shape.transform.scaleX *= grow;
				shape.transform.scaleY *= grow;
				break;
			}
			case "spin":
				shape.transform.rotation += 360 * effect.amount * cyclesDone(effect, time, duration);
				break;
			case "sway":
				shape.transform.rotation += effect.amount * Math.sin(turn);
				break;
			case "float": {
				const reach = effect.amount * Math.sin(turn);
				shape.transform.x += Math.cos(degToRad(effect.angle)) * reach;
				shape.transform.y += Math.sin(degToRad(effect.angle)) * reach;
				break;
			}
			case "wiggle":
				for (const point of shape.points) {
					const a = hashToUnit(`${point.id}a`) * TAU;
					const b = hashToUnit(`${point.id}b`) * TAU;
					point.x += effect.amount * (Math.sin(turn + a) + 0.5 * Math.sin(2 * turn + b)) * 0.67;
					point.y += effect.amount * (Math.cos(turn + b) + 0.5 * Math.sin(2 * turn + a)) * 0.67;
				}
				break;
			case "wave": {
				const along = [Math.cos(degToRad(effect.angle)), Math.sin(degToRad(effect.angle))];
				for (const point of shape.points) {
					const travelled = point.x * along[0] + point.y * along[1];
					const lift = effect.amount * Math.sin(turn - (travelled / effect.waveLength) * TAU);
					point.x += -along[1] * lift;
					point.y += along[0] * lift;
				}
				break;
			}
			case "flow": {
				const stroke = shape.stroke;
				const period = stroke.dashLength + (stroke.dashGap || stroke.dashLength);
				stroke.dashOffset -=
					period * Math.round(effect.amount) * cyclesDone(effect, time, duration);
				break;
			}
			case "draw": {
				const hold = Math.min(Math.max(effect.amount, 0), 0.9);
				const drawing = (1 - hold) / 2;
				if (phase < drawing) {
					shape.stroke.trimEnd *= smooth(phase / drawing);
				} else if (phase > drawing + hold) {
					shape.stroke.trimStart = Math.max(
						shape.stroke.trimStart,
						smooth((phase - drawing - hold) / drawing) * shape.stroke.trimEnd,
					);
				}
				break;
			}
			case "travel": {
				const stretch = Math.min(Math.max(effect.amount, 0.01), 1);
				const head = phase * (1 + stretch);
				shape.stroke.trimEnd = Math.min(head, 1) * shape.stroke.trimEnd;
				shape.stroke.trimStart = Math.max(shape.stroke.trimStart, Math.max(head - stretch, 0));
				break;
			}
			case "blink":
				if (phase >= effect.amount) {
					shape.opacity = 0;
				}
				break;
			case "fade":
				shape.opacity *= 1 - effect.amount * (0.5 - 0.5 * Math.cos(turn));
				break;
			case "hue":
				shape.hueShift += 360 * effect.amount * cyclesDone(effect, time, duration);
				break;
		}
	}
};

/** Whether any enabled effect moves the shape's own points (so they must be copied to pose it). */
export const effectsMovePoints = (shape: Pick<TShape, "effects">) =>
	shape.effects.some(
		(effect) => effect.enabled && (effect.kind === "wiggle" || effect.kind === "wave"),
	);
