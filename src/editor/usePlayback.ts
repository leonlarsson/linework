import { useEffect } from "react";

import { useEditor } from "./store";

/**
 * Moves the playhead in real time while the animation plays, round and round: as smoothly as
 * the screen redraws, or frame by frame at the document's rate when that's asked for (a
 * preview of what a GIF will look like).
 */
export const usePlayback = () => {
	const isPlaying = useEditor((state) => state.isPlaying);
	useEffect(() => {
		if (!isPlaying) {
			return;
		}
		const started = performance.now();
		const from = useEditor.getState().time;
		let frame = 0;
		const tick = () => {
			const state = useEditor.getState();
			const { duration } = state.doc.animation;
			const time = (from + (performance.now() - started) / 1000) % duration;
			if (state.preferences.playsInFrames) {
				state.setTime(time);
			} else {
				state.setTimeBetweenFrames(time);
			}
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [isPlaying]);
};
