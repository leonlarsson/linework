import { newDoc } from "../makers";
import type { TDoc } from "../schema";

import { createKaleidoscopeDoc } from "./kaleidoscope";
import { createPrismDoc } from "./prism";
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
		description: "A cut gem: shaded facets, glows, a halftone, looping effects and keyframes.",
		create: createPrismDoc,
	},
	{
		id: "kaleidoscope",
		name: "Kaleidoscope",
		description: "Three small shapes turned and mirrored around the middle.",
		create: createKaleidoscopeDoc,
	},
	{
		id: "neon-street",
		name: "Neon Street",
		description:
			"A wet street at night: neon that flickers, rain, a noodle stall, a passing train.",
		create: createStreetDoc,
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
