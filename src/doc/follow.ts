import type { TFollow } from "./schema";

/**
 * How far along its line something that follows one is at `time`, as a share of the line's
 * length from 0 to 1. It goes round a whole number of times per loop, so the loop's end meets
 * its start; back and forth, each lap is a trip out and home.
 */
export const shareAlong = (follow: TFollow, time: number, duration: number) => {
	const turn = duration > 0 ? (time / duration) * follow.lapCount : 0;
	const lap = turn - Math.floor(turn);
	const gone = follow.goesBackAndForth ? 1 - Math.abs(1 - lap * 2) : lap;
	const from = follow.isReversed ? -gone : gone;
	const share = follow.startShare + from;
	return follow.goesBackAndForth
		? // Out and home again never leaves the line: it turns round at an end.
			Math.abs(((((share + 1) % 2) + 2) % 2) - 1)
		: share - Math.floor(share);
};

/** Whether it's on its way back at `time`: it then faces the other way. */
export const isHeadingBack = (follow: TFollow, time: number, duration: number) => {
	if (!follow.goesBackAndForth) {
		return follow.isReversed;
	}
	const turn = duration > 0 ? (time / duration) * follow.lapCount : 0;
	const isSecondHalf = turn - Math.floor(turn) >= 0.5;
	return isSecondHalf !== follow.isReversed;
};
