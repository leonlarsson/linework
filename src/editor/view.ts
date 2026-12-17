import type { TVec } from "#/lib/math";

import { editor, MAX_ZOOM, MIN_ZOOM } from "./store";

/** Zooms by `factor`, keeping the document point under `around` (a screen point) where it is. */
export const zoomAt = (around: TVec, factor: number) => {
	const { view, setView } = editor();
	const zoom = Math.min(Math.max(view.zoom * factor, MIN_ZOOM), MAX_ZOOM);
	const applied = zoom / view.zoom;
	setView({
		zoom,
		x: around[0] - (around[0] - view.x) * applied,
		y: around[1] - (around[1] - view.y) * applied,
	});
};

const viewportCenter = (): TVec => {
	const { viewportSize } = editor();
	return [viewportSize.width / 2, viewportSize.height / 2];
};

export const zoomIn = () => zoomAt(viewportCenter(), 1.5);

export const zoomOut = () => zoomAt(viewportCenter(), 1 / 1.5);

/** Shows the whole artboard with some room around it. */
export const fitArtboard = () => {
	const { doc, viewportSize, setView } = editor();
	if (viewportSize.width === 0 || viewportSize.height === 0) {
		return;
	}
	const margin = 48;
	const zoom = Math.min(
		(viewportSize.width - margin * 2) / doc.width,
		(viewportSize.height - margin * 2) / doc.height,
	);
	// A fit that lands just under actual size is shown at actual size: every pixel stays sharp.
	const snapped = zoom >= 0.95 && zoom < 1 ? 1 : zoom;
	const fitted = Math.min(Math.max(snapped, MIN_ZOOM), MAX_ZOOM);
	setView({
		zoom: fitted,
		x: (viewportSize.width - doc.width * fitted) / 2,
		y: (viewportSize.height - doc.height * fitted) / 2,
	});
};

/** One screen pixel per document unit, the artboard in the middle. */
export const zoomToActualSize = () => {
	const { doc, viewportSize, setView } = editor();
	setView({
		zoom: 1,
		x: (viewportSize.width - doc.width) / 2,
		y: (viewportSize.height - doc.height) / 2,
	});
};

/** What the Space key is in the middle of: a tap plays and pauses, a hold with a drag pans. */
export const spaceGesture = { downAt: 0, hasPanned: false };
