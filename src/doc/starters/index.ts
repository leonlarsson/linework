import { newDoc } from "../makers";
import type { TDoc } from "../schema";

import { createKaleidoscopeDoc } from "./kaleidoscope";
import { createLitGemDoc } from "./litGem";
import { createMonaLisaDoc } from "./monaLisa";
import { createPrismDoc } from "./prism";
import { createSolarDoc } from "./solar";
import { createStreetDoc } from "./street";

export interface IStarter {
	id: string;
	name: string;
	description: string;
	create: () => TDoc;
}

/** Documents to start from. The first is what a new browser opens with. */
export const STARTERS: IStarter[] = [
	{
		id: "prism",
		name: "Prism",
		description: "Facets, glow and halftone on a looping gem.",
		create: createPrismDoc,
	},
	{
		id: "kaleidoscope",
		name: "Kaleidoscope",
		description:
			"A mandala from a few drawn parts, mirrored all the way round, in rings that turn.",
		create: createKaleidoscopeDoc,
	},
	{
		id: "neon-street",
		name: "Neon Street",
		description: "A rainy street at night with animated neon.",
		create: createStreetDoc,
	},
	{
		id: "mona-lisa",
		name: "Mona Lisa",
		description:
			"The portrait as a low-poly mesh of light: facets, glowing wires, a scan that lights them.",
		create: createMonaLisaDoc,
	},
	{
		id: "lit-gem",
		name: "Lit Gem",
		description:
			"One gem in one color, shaded by a light that goes round it: facets with a keyframed light angle.",
		create: createLitGemDoc,
	},
	{
		id: "solar-system",
		name: "Solar System",
		description: "The sun and eight planets, each a group carried around its orbit by keyframes.",
		create: createSolarDoc,
	},
	{
		id: "blank",
		name: "Blank",
		description: "An empty 512 × 512 artboard.",
		create: () => newDoc({ name: "Untitled" }),
	},
	{
		id: "sprite",
		name: "Sprite",
		description: "A small 64 × 64 artboard with a see-through background, for sprite art.",
		create: () =>
			newDoc({
				name: "Sprite",
				width: 64,
				height: 64,
				background: {
					color: "#07080b",
					isTransparent: true,
					pattern: "none",
					patternColor: "#2ff0b422",
					patternSize: 8,
					patternLineWidth: 1,
				},
				animation: { duration: 1, framesPerSecond: 12, tracks: [] },
			}),
	},
];
