import type { TEase } from "./schema";

const backOut = (t: number) => {
	const overshoot = 1.70158;
	return 1 + (overshoot + 1) * (t - 1) ** 3 + overshoot * (t - 1) ** 2;
};

const elasticOut = (t: number) =>
	t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1;

const bounceOut = (t: number) => {
	const n = 7.5625;
	const d = 2.75;
	if (t < 1 / d) {
		return n * t * t;
	}
	if (t < 2 / d) {
		return n * (t - 1.5 / d) ** 2 + 0.75;
	}
	if (t < 2.5 / d) {
		return n * (t - 2.25 / d) ** 2 + 0.9375;
	}
	return n * (t - 2.625 / d) ** 2 + 0.984375;
};

/** How far a value has got (0 to 1, or past it for the springy ones) at `t` between two keyframes. */
export const ease = (kind: TEase, t: number): number => {
	switch (kind) {
		case "linear":
			return t;
		case "easeIn":
			return t * t * t;
		case "easeOut":
			return 1 - (1 - t) ** 3;
		case "easeInOut":
			return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
		case "backOut":
			return backOut(t);
		case "elasticOut":
			return elasticOut(t);
		case "bounceOut":
			return bounceOut(t);
		case "hold":
			return 0;
	}
};

export const EASES: { value: TEase; label: string }[] = [
	{ value: "linear", label: "Linear" },
	{ value: "easeIn", label: "Ease in" },
	{ value: "easeOut", label: "Ease out" },
	{ value: "easeInOut", label: "Ease in and out" },
	{ value: "backOut", label: "Overshoot" },
	{ value: "elasticOut", label: "Elastic" },
	{ value: "bounceOut", label: "Bounce" },
	{ value: "hold", label: "Hold, then jump" },
];
