import type { MouseEvent } from "react";

/**
 * After a mouse click, let go of focus. Otherwise the next single-key shortcut (V, P, Space…)
 * counts as keyboard use and the browser draws its focus ring on the clicked button, and Space
 * would press it again. Clicks from the keyboard (Enter, Space: `detail` 0) keep focus, so
 * keyboard users don't lose their place.
 */
export const releaseFocusAfterPointerClick = (event: MouseEvent<HTMLElement>) => {
	if (event.detail > 0) {
		event.currentTarget.blur();
	}
};

/**
 * After a menu or a dialog closes, focus goes back to whatever opened it. When that was done
 * with the mouse, let go of it: a menu button holding the keyboard would swallow the editor's
 * single-key shortcuts. Keyboard users (the button shows its focus ring) keep their place.
 */
export const releaseFocusAfterClosing = () => {
	requestAnimationFrame(() => {
		const active = document.activeElement;
		if (
			active instanceof HTMLElement &&
			active !== document.body &&
			!active.matches(":focus-visible") &&
			!active.matches("input, textarea, select, [contenteditable]")
		) {
			active.blur();
		}
	});
};
