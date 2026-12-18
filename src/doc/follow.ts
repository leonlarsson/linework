import type { TFollow } from "./schema";
import type { TMeasuredPath } from "./textOnPath";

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

/**
 * How far along a measured line a share of it is, by the rider's pace: a share of its length,
 * or a share of its curves, each curve taking the same time whatever its length.
 */
export const distanceOfShare = (path: TMeasuredPath, share: number, pace: TFollow["pace"]) => {
	if (pace === "even" || path.lengths.length < 2) {
		return share * path.total;
	}
	const at = Math.min(Math.max(share, 0), 1) * (path.lengths.length - 1);
	const before = Math.min(Math.floor(at), path.lengths.length - 2);
	const from = path.lengths[before];
	return from + (path.lengths[before + 1] - from) * (at - before);
};

/** The other way round: the share of the line that a distance along it is, by the rider's pace. */
export const shareOfDistance = (path: TMeasuredPath, distance: number, pace: TFollow["pace"]) => {
	if (path.total <= 0) {
		return 0;
	}
	const along = Math.min(Math.max(distance, 0), path.total);
	if (pace === "even" || path.lengths.length < 2) {
		return along / path.total;
	}
	let i = 1;
	while (i < path.lengths.length - 1 && path.lengths[i] < along) {
		i += 1;
	}
	const span = path.lengths[i] - path.lengths[i - 1] || 1;
	return (i - 1 + (along - path.lengths[i - 1]) / span) / (path.lengths.length - 1);
};
