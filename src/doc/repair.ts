import { tidyGroups } from "./groups";
import { newId } from "./ids";
import { DocSchema, type TDoc } from "./schema";

const OLD_COLOR_TRACKS: Record<string, string> = { fillColor: "fill", strokeColor: "strokePaint" };

/**
 * Reads a document from outside (a file, storage, a paste): anything that isn't trusted to be
 * in today's shape. Old names are brought up to date here before it's checked, so nothing
 * else ever reads an old shape. Returns null when it can't be a document at all.
 */
export const repairDoc = (input: unknown): TDoc | null => {
	if (typeof input !== "object" || input === null || Array.isArray(input)) {
		return null;
	}
	const raw = { ...(input as Record<string, unknown>) };
	if (typeof raw.id !== "string") {
		raw.id = newId();
	}
	const parsed = DocSchema.safeParse(raw);
	if (!parsed.success) {
		return null;
	}
	const doc = parsed.data;
	// Tracks sorted by time, and none for shapes (or groups, which keyframe their opacity) that are gone.
	const shapeIds = new Set([
		...doc.shapes.map((shape) => shape.id),
		...doc.groups.map((group) => group.id),
	]);
	doc.animation.tracks = doc.animation.tracks
		.filter((track) => shapeIds.has(track.shapeId))
		.map((track) => ({ ...track, keys: [...track.keys].sort((a, b) => a.time - b.time) }))
		.map((track) => {
			// A colour used to be keyframed by itself; now the whole paint is.
			const property = OLD_COLOR_TRACKS[track.property];
			return property
				? {
						...track,
						property,
						keys: track.keys.map((key) => ({
							...key,
							value:
								typeof key.value === "string"
									? ({ kind: "solid", color: key.value } as const)
									: key.value,
						})),
					}
				: track;
		});
	// Edges whose points are missing can't be drawn.
	for (const shape of doc.shapes) {
		const pointIds = new Set(shape.points.map((point) => point.id));
		shape.edges = shape.edges.filter(
			(edge) => pointIds.has(edge.a) && pointIds.has(edge.b) && edge.a !== edge.b,
		);
	}
	tidyGroups(doc);
	return doc;
};
