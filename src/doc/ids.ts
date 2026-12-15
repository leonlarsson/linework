import { nanoid } from "nanoid";

/** A short id for a point, an edge, a shape, a keyframe: unique within a document. */
export const newId = () => nanoid(8);
