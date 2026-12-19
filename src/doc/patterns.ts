import { mixColors } from "#/lib/color";
import { degToRad, type IBounds, seededRandom, TAU, type TVec } from "#/lib/math";

import { makeEdge, makeGroup, makePoint, newShape, rectShape } from "./makers";
import { FacetsSchema, type TEdge, type TGroup, type TPoint, type TShape } from "./schema";
import { freshTopologyOf, indexShape, polygonsOfSurface } from "./topology";

/**
 * Patterns made from settings: a mesh of cells, bands stacked back to front, or shapes
 * strewn about, filling a box. What comes out is ordinary shapes (points, edges, a surface
 * per cell), so it takes facets, lights, fills and keyframes like anything drawn by hand.
 */

export type TPatternKind =
	| "triangles"
	| "shards"
	| "squares"
	| "hexagons"
	| "stripes"
	| "rays"
	| "waves"
	| "peaks"
	| "steps"
	| "bubbles";

/** How a mesh's cells get their colours. */
export type TPatternColoring = "facets" | "palette" | "gradient";

/** A setting a kind of pattern goes by; the others don't change it. */
export type TPatternSetting = "size" | "stray" | "count" | "height" | "angle" | "coloring";

export interface IPatternKind {
	id: TPatternKind;
	name: string;
	/** A mesh is one shape with a surface per cell; layers and strewn shapes are several, in a group. */
	family: "mesh" | "layers" | "strewn";
	uses: TPatternSetting[];
	/** What `count` counts, for the kinds that use it. */
	countName?: string;
}

export const PATTERN_KINDS: IPatternKind[] = [
	{ id: "triangles", name: "Triangles", family: "mesh", uses: ["size", "stray", "coloring"] },
	{ id: "shards", name: "Shards", family: "mesh", uses: ["size", "stray", "coloring"] },
	{ id: "squares", name: "Squares", family: "mesh", uses: ["size", "stray", "coloring"] },
	{ id: "hexagons", name: "Hexagons", family: "mesh", uses: ["size", "coloring"] },
	{
		id: "stripes",
		name: "Stripes",
		family: "mesh",
		uses: ["size", "stray", "angle", "coloring"],
	},
	{
		id: "rays",
		name: "Rays",
		family: "mesh",
		uses: ["count", "stray", "coloring"],
		countName: "Rays",
	},
	{
		id: "waves",
		name: "Waves",
		family: "layers",
		uses: ["count", "size", "height"],
		countName: "Layers",
	},
	{
		id: "peaks",
		name: "Peaks",
		family: "layers",
		uses: ["count", "size", "height"],
		countName: "Layers",
	},
	{
		id: "steps",
		name: "Steps",
		family: "layers",
		uses: ["count", "size", "height"],
		countName: "Layers",
	},
	{
		id: "bubbles",
		name: "Bubbles",
		family: "strewn",
		uses: ["count", "size"],
		countName: "Bubbles",
	},
];

export interface IPatternOptions {
	kind: TPatternKind;
	/** What it fills. */
	box: IBounds;
	/** A cell's size, a stripe's width, the distance between a wave's bends, a bubble's size. */
	size: number;
	/** How far things stray from even, from 0 to 1. */
	stray: number;
	/** Rays, layers or bubbles. */
	count: number;
	/** How much layers rise and fall, from 0 to 1. */
	height: number;
	/** Which way stripes run and a gradient is laid, in degrees. */
	angle: number;
	coloring: TPatternColoring;
	/** Shows the lines between a mesh's cells. */
	hasLines: boolean;
	/** One or more: the first is the base, the rest what it grades to or is dealt from. */
	colors: string[];
	/** Another seed is another throw of the same settings. */
	seed: number;
}

export const DEFAULT_PATTERN: Omit<IPatternOptions, "box"> = {
	kind: "triangles",
	size: 40,
	stray: 0.5,
	count: 5,
	height: 0.5,
	angle: 45,
	coloring: "gradient",
	hasLines: false,
	colors: ["#1d1b4b", "#7a3cff", "#ff3d81", "#ffc53d"],
	seed: 1,
};

/** No more cells than this, however small they're asked for: past it a shape is too heavy to work on. */
const MOST_CELLS = 4000;

/** The colour a share of the way along the colours, from the first at 0 to the last at 1. */
const rampOf = (colors: string[], share: number) => {
	if (colors.length === 1) {
		return colors[0];
	}
	const at = Math.min(Math.max(share, 0), 1) * (colors.length - 1);
	const from = Math.min(Math.floor(at), colors.length - 2);
	return mixColors(colors[from], colors[from + 1], at - from);
};

const NO_STROKE = { enabled: false } as const;

/**
 * One shape from cells given as outlines: corners that coincide become one point and sides
 * that coincide one edge, so neighbours share them and each cell is a surface.
 */
const meshShape = (name: string, cells: TVec[][], options: IPatternOptions): TShape => {
	const { box, colors, coloring, hasLines } = options;
	const points = new Map<string, TPoint>();
	const edges = new Map<string, TEdge>();
	const pointAt = (at: TVec) => {
		const key = `${Math.round(at[0] * 100)},${Math.round(at[1] * 100)}`;
		const known = points.get(key);
		if (known) {
			return known;
		}
		const made = makePoint(at);
		points.set(key, made);
		return made;
	};
	for (const cell of cells) {
		const corners = cell.map(pointAt);
		corners.forEach((a, i) => {
			const b = corners[(i + 1) % corners.length];
			if (a.id === b.id) {
				return;
			}
			const key = a.id < b.id ? `${a.id}+${b.id}` : `${b.id}+${a.id}`;
			if (!edges.has(key)) {
				edges.set(key, makeEdge(a.id, b.id));
			}
		});
	}
	const base = colors[0];
	const shape = newShape({
		name,
		points: [...points.values()],
		edges: [...edges.values()],
		origin: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
		fill: { kind: "solid", color: base },
		stroke: hasLines
			? {
					enabled: true,
					paint: { kind: "solid", color: mixColors(base, "#000000", 0.55) },
					width: 1,
				}
			: NO_STROKE,
	} as Partial<TShape>);
	if (coloring === "facets") {
		shape.facets = FacetsSchema.parse({ enabled: true, lightAngle: -60, contrast: 0.5 });
		return shape;
	}
	// A colour per cell: dealt from the colours, or by where the cell lies along the angle.
	const random = seededRandom(options.seed * 7919 + 13);
	const index = indexShape(shape);
	// Stripes run along the angle, so their colours run across it.
	const turn = degToRad(options.angle + (options.kind === "stripes" ? 90 : 0));
	const along: TVec = [Math.cos(turn), Math.sin(turn)];
	const corners: TVec[] = [
		[box.minX, box.minY],
		[box.maxX, box.minY],
		[box.maxX, box.maxY],
		[box.minX, box.maxY],
	];
	const spans = corners.map((corner) => corner[0] * along[0] + corner[1] * along[1]);
	const [low, high] = [Math.min(...spans), Math.max(...spans)];
	for (const surface of freshTopologyOf(shape).surfaces) {
		const [outline] = polygonsOfSurface(surface, index);
		let x = 0;
		let y = 0;
		for (const corner of outline) {
			x += corner[0] / outline.length;
			y += corner[1] / outline.length;
		}
		const share = (x * along[0] + y * along[1] - low) / Math.max(high - low, 1e-6);
		const color =
			coloring === "palette"
				? colors[Math.floor(random() * colors.length)]
				: rampOf(colors, share + (random() - 0.5) * 0.16);
		shape.surfaces[surface.key] = { kind: "solid", color };
	}
	return shape;
};

/** What's left of an outline on the side of a line that `normal` points away from. */
const cutBy = (outline: TVec[], on: TVec, normal: TVec): TVec[] => {
	const sideOf = (at: TVec) => (at[0] - on[0]) * normal[0] + (at[1] - on[1]) * normal[1];
	const kept: TVec[] = [];
	outline.forEach((a, i) => {
		const b = outline[(i + 1) % outline.length];
		const [sideA, sideB] = [sideOf(a), sideOf(b)];
		if (sideA <= 0) {
			kept.push(a);
		}
		if (sideA < 0 !== sideB < 0 && sideA !== 0 && sideB !== 0) {
			const t = sideA / (sideA - sideB);
			kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
		}
	});
	return kept;
};

const cornersOf = (box: IBounds): TVec[] => [
	[box.minX, box.minY],
	[box.maxX, box.minY],
	[box.maxX, box.maxY],
	[box.minX, box.maxY],
];

/** What's left of an outline inside a box. */
const withinBox = (outline: TVec[], box: IBounds) => {
	let kept = cutBy(outline, [box.minX, 0], [-1, 0]);
	kept = cutBy(kept, [box.maxX, 0], [1, 0]);
	kept = cutBy(kept, [0, box.minY], [0, -1]);
	return cutBy(kept, [0, box.maxY], [0, 1]);
};

const areaOf = (outline: TVec[]) => {
	let twice = 0;
	outline.forEach((a, i) => {
		const b = outline[(i + 1) % outline.length];
		twice += a[0] * b[1] - b[0] * a[1];
	});
	return Math.abs(twice) / 2;
};

/** The size to go by so that no more than `MOST_CELLS` cells of it fit the box. */
const sizeFor = (box: IBounds, size: number, cellsPerSquare = 1) => {
	const area = (box.maxX - box.minX) * (box.maxY - box.minY);
	return Math.max(size, Math.sqrt((area * cellsPerSquare) / MOST_CELLS), 2);
};

/** Triangles between two rows of points that each run from left to right. */
const stripOf = (upper: TVec[], lower: TVec[]) => {
	const triangles: TVec[][] = [];
	let i = 0;
	let j = 0;
	while (i < upper.length - 1 || j < lower.length - 1) {
		// On along whichever row's next point comes first.
		const takesUpper =
			j >= lower.length - 1 || (i < upper.length - 1 && upper[i + 1][0] <= lower[j + 1][0]);
		if (takesUpper) {
			triangles.push([upper[i], upper[i + 1], lower[j]]);
			i++;
		} else {
			triangles.push([upper[i], lower[j + 1], lower[j]]);
			j++;
		}
	}
	return triangles;
};

const trianglesIn = ({ box, size, stray, seed }: IPatternOptions) => {
	const random = seededRandom(seed);
	const side = sizeFor(box, size, 2.3);
	const width = box.maxX - box.minX;
	const height = box.maxY - box.minY;
	const columns = Math.max(Math.round(width / side), 1);
	const rows = Math.max(Math.round(height / ((side * Math.sqrt(3)) / 2)), 1);
	const reach = (Math.min(width / columns, height / rows) * stray * 0.42) / 1;
	const grid: TVec[][] = [];
	for (let row = 0; row <= rows; row++) {
		// Every other row is half a cell along, with a point at each end of the box as well.
		const xs =
			row % 2 === 0
				? Array.from({ length: columns + 1 }, (_, c) => (c * width) / columns)
				: [0, ...Array.from({ length: columns }, (_, c) => ((c + 0.5) * width) / columns), width];
		const isEdgeRow = row === 0 || row === rows;
		grid.push(
			xs.map((x, c): TVec => {
				const isEnd = c === 0 || c === xs.length - 1;
				// Points on the box's own edge stay on it.
				return [
					box.minX + x + (isEnd ? 0 : (random() - 0.5) * 2 * reach),
					box.minY + (row * height) / rows + (isEdgeRow ? 0 : (random() - 0.5) * 2 * reach),
				];
			}),
		);
	}
	const cells: TVec[][] = [];
	for (let row = 0; row < rows; row++) {
		cells.push(...stripOf(grid[row], grid[row + 1]));
	}
	return cells;
};

const squaresIn = ({ box, size, stray, seed }: IPatternOptions) => {
	const random = seededRandom(seed);
	const side = sizeFor(box, size);
	const width = box.maxX - box.minX;
	const height = box.maxY - box.minY;
	const columns = Math.max(Math.round(width / side), 1);
	const rows = Math.max(Math.round(height / side), 1);
	const reach = Math.min(width / columns, height / rows) * stray * 0.4;
	const grid: TVec[][] = [];
	for (let row = 0; row <= rows; row++) {
		grid.push(
			Array.from({ length: columns + 1 }, (_, column): TVec => {
				const onSide = column === 0 || column === columns;
				const onEnd = row === 0 || row === rows;
				return [
					box.minX + (column * width) / columns + (onSide ? 0 : (random() - 0.5) * 2 * reach),
					box.minY + (row * height) / rows + (onEnd ? 0 : (random() - 0.5) * 2 * reach),
				];
			}),
		);
	}
	const cells: TVec[][] = [];
	for (let row = 0; row < rows; row++) {
		for (let column = 0; column < columns; column++) {
			cells.push([
				grid[row][column],
				grid[row][column + 1],
				grid[row + 1][column + 1],
				grid[row + 1][column],
			]);
		}
	}
	return cells;
};

const hexagonsIn = ({ box, size }: IPatternOptions) => {
	// `size` is a hexagon from flat side to flat side.
	const across = sizeFor(box, size, 1.2);
	const radius = across / Math.sqrt(3);
	const cells: TVec[][] = [];
	for (let row = 0; box.minY + row * radius * 1.5 - radius < box.maxY; row++) {
		const shift = row % 2 === 0 ? 0 : across / 2;
		for (let column = 0; box.minX + column * across + shift - across / 2 < box.maxX; column++) {
			const middle: TVec = [box.minX + column * across + shift, box.minY + row * radius * 1.5];
			const outline = Array.from({ length: 6 }, (_, corner): TVec => {
				const angle = (TAU * (corner + 0.5)) / 6;
				return [middle[0] + Math.cos(angle) * radius, middle[1] + Math.sin(angle) * radius];
			});
			const kept = withinBox(outline, box);
			if (kept.length >= 3 && areaOf(kept) > 0.5) {
				cells.push(kept);
			}
		}
	}
	return cells;
};

const stripesIn = ({ box, size, stray, angle, seed }: IPatternOptions) => {
	const random = seededRandom(seed);
	const turn = degToRad(angle);
	// Stripes run along the angle; they follow one another across it.
	const across: TVec = [-Math.sin(turn), Math.cos(turn)];
	const spans = cornersOf(box).map((corner) => corner[0] * across[0] + corner[1] * across[1]);
	const [low, high] = [Math.min(...spans), Math.max(...spans)];
	const width = Math.max(size, (high - low) / 600, 2);
	const cells: TVec[][] = [];
	let from = low;
	while (from < high - 1e-6) {
		const to = Math.min(from + width * (1 + (random() - 0.5) * 1.6 * stray), high);
		const strip = cutBy(
			cutBy(cornersOf(box), [across[0] * to, across[1] * to], across),
			[across[0] * from, across[1] * from],
			[-across[0], -across[1]],
		);
		if (strip.length >= 3 && areaOf(strip) > 0.5) {
			cells.push(strip);
		}
		from = to;
	}
	return cells;
};

const raysIn = ({ box, count, stray, seed }: IPatternOptions) => {
	const random = seededRandom(seed);
	const rays = Math.min(Math.max(Math.round(count), 3), 360);
	const middle: TVec = [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2];
	const step = TAU / rays;
	const turns = Array.from(
		{ length: rays },
		(_, i) => i * step + (random() - 0.5) * step * 0.8 * stray,
	);
	return turns.flatMap((from, i) => {
		const to = i === rays - 1 ? turns[0] + TAU : turns[i + 1];
		// Between two lines through the middle: the box cut by each.
		const wedge = cutBy(cutBy(cornersOf(box), middle, [Math.sin(from), -Math.cos(from)]), middle, [
			-Math.sin(to),
			Math.cos(to),
		]);
		return wedge.length >= 3 && areaOf(wedge) > 0.5 ? [wedge] : [];
	});
};

/** Triangles joining strewn points so that none is long and thin where a rounder one would do. */
const joined = (spots: TVec[]): TVec[][] => {
	const xs = spots.map((spot) => spot[0]);
	const ys = spots.map((spot) => spot[1]);
	const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1);
	const middle: TVec = [
		(Math.max(...xs) + Math.min(...xs)) / 2,
		(Math.max(...ys) + Math.min(...ys)) / 2,
	];
	// One triangle round everything to begin with; what touches it is taken out at the end.
	const all: TVec[] = [
		...spots,
		[middle[0] - span * 20, middle[1] - span],
		[middle[0], middle[1] + span * 20],
		[middle[0] + span * 20, middle[1] - span],
	];
	interface ITriangle {
		corners: [number, number, number];
		x: number;
		y: number;
		reach: number;
	}
	const triangleOf = (a: number, b: number, c: number): ITriangle | null => {
		const [[ax, ay], [bx, by], [cx, cy]] = [all[a], all[b], all[c]];
		const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
		if (Math.abs(d) < 1e-9) {
			return null;
		}
		const x =
			((ax * ax + ay * ay) * (by - cy) +
				(bx * bx + by * by) * (cy - ay) +
				(cx * cx + cy * cy) * (ay - by)) /
			d;
		const y =
			((ax * ax + ay * ay) * (cx - bx) +
				(bx * bx + by * by) * (ax - cx) +
				(cx * cx + cy * cy) * (bx - ax)) /
			d;
		return { corners: [a, b, c], x, y, reach: (ax - x) ** 2 + (ay - y) ** 2 };
	};
	const first = triangleOf(spots.length, spots.length + 1, spots.length + 2);
	let triangles: ITriangle[] = first ? [first] : [];
	spots.forEach(([x, y], spot) => {
		// Every triangle whose circle holds the new point goes; the hole is joined to the point.
		const sides = new Map<string, [number, number]>();
		const kept: ITriangle[] = [];
		for (const triangle of triangles) {
			if ((x - triangle.x) ** 2 + (y - triangle.y) ** 2 >= triangle.reach) {
				kept.push(triangle);
				continue;
			}
			const [a, b, c] = triangle.corners;
			for (const [from, to] of [
				[a, b],
				[b, c],
				[c, a],
			]) {
				const key = from < to ? `${from}+${to}` : `${to}+${from}`;
				// A side two of them share is inside the hole.
				if (sides.has(key)) {
					sides.delete(key);
				} else {
					sides.set(key, [from, to]);
				}
			}
		}
		for (const [from, to] of sides.values()) {
			const made = triangleOf(from, to, spot);
			if (made) {
				kept.push(made);
			}
		}
		triangles = kept;
	});
	return triangles
		.filter((triangle) => triangle.corners.every((corner) => corner < spots.length))
		.map((triangle) => triangle.corners.map((corner) => all[corner]));
};

const shardsIn = ({ box, size, stray, seed }: IPatternOptions) => {
	const random = seededRandom(seed);
	// Joining is slow for a great many points, so fewer here than in the even meshes.
	const side = Math.max(sizeFor(box, size, 2), sizeFor(box, 2, 2) * 1.6);
	const width = box.maxX - box.minX;
	const height = box.maxY - box.minY;
	const columns = Math.max(Math.round(width / side), 1);
	const rows = Math.max(Math.round(height / side), 1);
	const spots: TVec[] = [];
	// Never quite even: points in a row all on one circle can't be joined one right way.
	const reach = 0.12 + stray * 0.42;
	for (let row = 0; row <= rows; row++) {
		for (let column = 0; column <= columns; column++) {
			const onSide = column === 0 || column === columns;
			const onEnd = row === 0 || row === rows;
			spots.push([
				box.minX + ((column + (onSide ? 0 : (random() - 0.5) * 2 * reach)) * width) / columns,
				box.minY + ((row + (onEnd ? 0 : (random() - 0.5) * 2 * reach)) * height) / rows,
			]);
		}
	}
	return joined(spots).filter((triangle) => areaOf(triangle) > 0.01);
};

const MESHES: Partial<Record<TPatternKind, (options: IPatternOptions) => TVec[][]>> = {
	triangles: trianglesIn,
	shards: shardsIn,
	squares: squaresIn,
	hexagons: hexagonsIn,
	stripes: stripesIn,
	rays: raysIn,
};

/** Bands across the box, each from its own line down to the bottom, the nearest last. */
const layersIn = (options: IPatternOptions): { shapes: TShape[]; groups: TGroup[] } => {
	const { box, kind, colors, height } = options;
	const random = seededRandom(options.seed);
	const layers = Math.min(Math.max(Math.round(options.count), 1), 24);
	const width = box.maxX - box.minX;
	const tall = box.maxY - box.minY;
	const bends = Math.min(Math.max(Math.round(width / Math.max(options.size, 4)), 1), 200);
	const name = PATTERN_KINDS.find((one) => one.id === kind)?.name ?? "Layers";
	const group = makeGroup(name);
	const backdrop = rectShape(box.minX, box.minY, width, tall, {
		name: "Backdrop",
		groupId: group.id,
		fill: { kind: "solid", color: rampOf(colors, 0) },
		stroke: NO_STROKE,
	} as Partial<TShape>);
	const shapes = Array.from({ length: layers }, (_, layer) => {
		const level = box.minY + (tall * (layer + 0.9)) / (layers + 0.9);
		const swing = (tall / (layers + 1)) * height * 0.95;
		const heights = Array.from({ length: bends + 1 }, () => level + (random() - 0.5) * 2 * swing);
		const xs = Array.from({ length: bends + 1 }, (_, bend) => {
			const isEnd = bend === 0 || bend === bends;
			// Peaks don't stand at even distances.
			const drift = kind === "peaks" && !isEnd ? (random() - 0.5) * 0.7 : 0;
			return box.minX + ((bend + drift) * width) / bends;
		});
		const line: TVec[] =
			kind === "steps"
				? xs.slice(0, -1).flatMap((x, bend): TVec[] => [
						[x, heights[bend]],
						[xs[bend + 1], heights[bend]],
					])
				: xs.map((x, bend): TVec => [x, heights[bend]]);
		const points = [
			...line.map((at) => makePoint(at)),
			makePoint([box.maxX, box.maxY]),
			makePoint([box.minX, box.maxY]),
		];
		const edges = points.map((point, i) => {
			const next = points[(i + 1) % points.length];
			if (kind !== "waves" || i >= line.length - 1) {
				return makeEdge(point.id, next.id);
			}
			// A smooth line through the bends: each handle a third of the way along the line
			// between the bend's neighbours.
			const lean = (at: number): TVec => {
				const before = line[Math.max(at - 1, 0)];
				const after = line[Math.min(at + 1, line.length - 1)];
				return [(after[0] - before[0]) / 6, (after[1] - before[1]) / 6];
			};
			const [out, into] = [lean(i), lean(i + 1)];
			return makeEdge(point.id, next.id, out, [-into[0], -into[1]]);
		});
		return newShape({
			name: `${name} ${layer + 1}`,
			groupId: group.id,
			points,
			edges,
			origin: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
			fill: { kind: "solid", color: rampOf(colors, (layer + 1) / layers) },
			stroke: NO_STROKE,
		} as Partial<TShape>);
	});
	return { shapes: [backdrop, ...shapes], groups: [group] };
};

/** Circles strewn over the box without touching, one shape for each colour. */
const bubblesIn = (options: IPatternOptions): { shapes: TShape[]; groups: TGroup[] } => {
	const { box, colors, size } = options;
	const random = seededRandom(options.seed);
	const wanted = Math.min(Math.max(Math.round(options.count), 1), 600);
	const placed: { at: TVec; radius: number; color: number }[] = [];
	for (let tries = 0; placed.length < wanted && tries < wanted * 40; tries++) {
		const radius = Math.max(size * (0.25 + random() * random() * 1.5), 1);
		const at: TVec = [
			box.minX + radius + random() * Math.max(box.maxX - box.minX - radius * 2, 0),
			box.minY + radius + random() * Math.max(box.maxY - box.minY - radius * 2, 0),
		];
		const gap = size * 0.12;
		if (
			placed.every(
				(other) =>
					Math.hypot(at[0] - other.at[0], at[1] - other.at[1]) > radius + other.radius + gap,
			)
		) {
			placed.push({ at, radius, color: Math.floor(random() * colors.length) });
		}
	}
	const group = makeGroup("Bubbles");
	// A quarter of a circle as one curve.
	const quarter = 0.5522847498;
	const shapes = colors.flatMap((color, which) => {
		const circles = placed.filter((bubble) => bubble.color === which);
		if (circles.length === 0) {
			return [];
		}
		const points: TPoint[] = [];
		const edges: TEdge[] = [];
		for (const { at, radius } of circles) {
			const k = radius * quarter;
			const ring = [
				makePoint([at[0] + radius, at[1]]),
				makePoint([at[0], at[1] + radius]),
				makePoint([at[0] - radius, at[1]]),
				makePoint([at[0], at[1] - radius]),
			];
			points.push(...ring);
			edges.push(
				makeEdge(ring[0].id, ring[1].id, [0, k], [k, 0]),
				makeEdge(ring[1].id, ring[2].id, [-k, 0], [0, k]),
				makeEdge(ring[2].id, ring[3].id, [0, -k], [-k, 0]),
				makeEdge(ring[3].id, ring[0].id, [k, 0], [0, -k]),
			);
		}
		return [
			newShape({
				name: `Bubbles ${which + 1}`,
				groupId: group.id,
				points,
				edges,
				origin: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
				fill: { kind: "solid", color },
				stroke: NO_STROKE,
			} as Partial<TShape>),
		];
	});
	return { shapes, groups: shapes.length > 0 ? [group] : [] };
};

/** The shapes of a pattern, the lowest first, and the group they're in when they're several. */
export const makePattern = (options: IPatternOptions): { shapes: TShape[]; groups: TGroup[] } => {
	const { box } = options;
	if (!(box.maxX - box.minX > 1) || !(box.maxY - box.minY > 1) || options.colors.length === 0) {
		return { shapes: [], groups: [] };
	}
	const cells = MESHES[options.kind];
	if (cells) {
		const name = PATTERN_KINDS.find((kind) => kind.id === options.kind)?.name ?? "Pattern";
		return { shapes: [meshShape(name, cells(options), options)], groups: [] };
	}
	return options.kind === "bubbles" ? bubblesIn(options) : layersIn(options);
};
