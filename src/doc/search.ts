import type { TShape } from "./schema";

/** What a search for a layer looks in: its name, and for a text the words it says. */
export const searchTextOf = (shape: TShape) =>
	shape.text ? `${shape.name} ${shape.text.content}` : shape.name;
