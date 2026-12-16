import type { TVec } from "#/lib/math";

/**
 * Where the pointer last was over the canvas, in document space: what "under the pointer"
 * means to a key or a menu, which have no pointer of their own. Null until it has been there.
 */
export const pointerOnCanvas: { doc: TVec | null } = { doc: null };
