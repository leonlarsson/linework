import { useKeyHold } from "@tanstack/react-hotkeys";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from "react";

import { buildDisplayList } from "#/doc/displayList";
import { membersOf } from "#/doc/groups";
import { pointerOnCanvas } from "#/editor/pointer";
import { shownDocOf } from "#/editor/shown";
import { enteredGroupOf, type IView, toDoc, useEditor } from "#/editor/store";
import { onRedrawRequest, toolOverlay } from "#/editor/toolOverlay";
import { toolOf } from "#/editor/tools";
import type { IPointer } from "#/editor/tools/types";
import { fitArtboard, spaceGesture, zoomAt } from "#/editor/view";
import type { TVec } from "#/lib/math";

import { drawDisplayList } from "./drawCanvas";
import { drawOverlay } from "./overlay";
import { canvasTokens } from "./tokens";

import styles from "./Viewport.module.css";

interface IViewportProps {
	/** Asked for where the pointer is, on a right click. */
	onContextMenu: (at: { x: number; y: number }) => void;
}

/** A canvas the size of the artboard, for showing it pixel for pixel. */
let pixelCanvas: HTMLCanvasElement | null = null;

/** How much of itself a shape outside the group being worked in shows. */
const FAINT = 0.25;

const drawCheckerboard = (
	ctx: CanvasRenderingContext2D,
	view: IView,
	width: number,
	height: number,
) => {
	const cell = 8;
	const x0 = view.x;
	const y0 = view.y;
	const w = width * view.zoom;
	const h = height * view.zoom;
	ctx.save();
	ctx.beginPath();
	ctx.rect(x0, y0, w, h);
	ctx.clip();
	ctx.fillStyle = "#14171c";
	ctx.fillRect(x0, y0, w, h);
	ctx.fillStyle = "#1c2027";
	for (let row = 0; row * cell < h; row++) {
		for (let column = row % 2; column * cell < w; column += 2) {
			ctx.fillRect(x0 + column * cell, y0 + row * cell, cell, cell);
		}
	}
	ctx.restore();
};

/**
 * The view of the document: one canvas that draws the artwork and the editor's marks over it,
 * and hands the pointer to the tool in hand.
 */
export const Viewport = ({ onContextMenu }: IViewportProps) => {
	const frame = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const isSpaceHeld = useKeyHold("Space");
	const spaceHeld = useRef(false);
	useEffect(() => {
		spaceHeld.current = isSpaceHeld;
	}, [isSpaceHeld]);
	const gesture = useRef<{
		isDown: boolean;
		pan: { from: TVec; view: IView } | null;
		lastDown: { time: number; at: TVec; count: number } | null;
	}>({ isDown: false, pan: null, lastDown: null });

	useEffect(() => {
		const element = canvas.current;
		const holder = frame.current;
		const ctx = element?.getContext("2d");
		if (!element || !holder || !ctx) {
			return;
		}
		let scheduled = 0;
		let hasFitted = false;

		const draw = () => {
			scheduled = 0;
			const state = useEditor.getState();
			const ratio = window.devicePixelRatio || 1;
			const { width, height } = state.viewportSize;
			if (width === 0 || height === 0) {
				return;
			}
			const tokens = canvasTokens();
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			ctx.fillStyle = tokens.bg;
			ctx.fillRect(0, 0, width, height);
			if (state.doc.background.isTransparent) {
				drawCheckerboard(ctx, state.view, state.doc.width, state.doc.height);
			}
			const built = buildDisplayList(shownDocOf(state), state.time);
			// While working inside a group, everything outside it is drawn faint.
			const inside = state.isPlaying ? null : enteredGroupOf(state);
			const within =
				inside === null ? null : new Set(membersOf(state.doc, inside).map((shape) => shape.id));
			const list = within
				? {
						...built,
						groups: built.groups.map((group) =>
							within.has(group.shapeId)
								? group
								: { ...group, opacity: group.opacity * FAINT, blend: "normal" as const },
						),
					}
				: built;
			const { zoom, x, y } = state.view;
			if (state.preferences.showsPixels) {
				// The artboard at its own size, then enlarged with hard edges: what a sprite will look like.
				pixelCanvas ??= document.createElement("canvas");
				if (pixelCanvas.width !== list.width || pixelCanvas.height !== list.height) {
					pixelCanvas.width = list.width;
					pixelCanvas.height = list.height;
				}
				const pixels = pixelCanvas.getContext("2d");
				if (pixels) {
					pixels.setTransform(1, 0, 0, 1, 0, 0);
					pixels.clearRect(0, 0, list.width, list.height);
					drawDisplayList(pixels, list, [1, 0, 0, 1, 0, 0], { clipsToArtboard: true });
					ctx.imageSmoothingEnabled = false;
					ctx.drawImage(pixelCanvas, x, y, list.width * zoom, list.height * zoom);
					ctx.imageSmoothingEnabled = true;
				}
			} else {
				drawDisplayList(ctx, list, [zoom * ratio, 0, 0, zoom * ratio, x * ratio, y * ratio], {
					clipsToArtboard: state.preferences.cropsToArtboard,
				});
			}
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			const overlay = toolOverlay();
			if (!state.isPlaying) {
				drawOverlay(ctx, state, overlay);
			}
			const panning = gesture.current.pan !== null;
			element.style.cursor = panning
				? "grabbing"
				: spaceHeld.current
					? "grab"
					: (overlay.cursor ?? toolOf(state.tool).cursor);
		};
		const schedule = () => {
			if (scheduled === 0) {
				scheduled = requestAnimationFrame(draw);
			}
		};

		const resize = () => {
			const ratio = window.devicePixelRatio || 1;
			const { width, height } = holder.getBoundingClientRect();
			element.width = Math.max(Math.round(width * ratio), 1);
			element.height = Math.max(Math.round(height * ratio), 1);
			useEditor.getState().setViewportSize(width, height);
			if (!hasFitted && width > 0 && height > 0) {
				hasFitted = true;
				fitArtboard();
			}
			schedule();
		};
		const observer = new ResizeObserver(resize);
		observer.observe(holder);
		resize();

		// The wheel zooms towards the pointer; a trackpad's two fingers pan, its pinch zooms.
		const onWheel = (event: WheelEvent) => {
			event.preventDefault();
			const box = element.getBoundingClientRect();
			const at: TVec = [event.clientX - box.left, event.clientY - box.top];
			const isMouseWheel =
				event.deltaX === 0 && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 50;
			if (event.ctrlKey || event.metaKey) {
				zoomAt(at, Math.exp(-event.deltaY * (isMouseWheel ? 0.0025 : 0.012)));
			} else if (isMouseWheel && !event.shiftKey) {
				zoomAt(at, Math.exp(-event.deltaY * 0.0018));
			} else {
				const { view, setView } = useEditor.getState();
				const dx = event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
				const dy = event.shiftKey && event.deltaX === 0 ? 0 : event.deltaY;
				setView({ zoom: view.zoom, x: view.x - dx, y: view.y - dy });
			}
		};
		element.addEventListener("wheel", onWheel, { passive: false });

		const unsubscribe = useEditor.subscribe(schedule);
		const stopListening = onRedrawRequest(schedule);
		return () => {
			observer.disconnect();
			element.removeEventListener("wheel", onWheel);
			unsubscribe();
			stopListening();
			cancelAnimationFrame(scheduled);
		};
	}, []);

	const pointerOf = (event: ReactPointerEvent<HTMLCanvasElement>, clickCount = 1): IPointer => {
		const box = event.currentTarget.getBoundingClientRect();
		const screen: TVec = [event.clientX - box.left, event.clientY - box.top];
		const doc = toDoc(useEditor.getState().view, screen);
		pointerOnCanvas.doc = doc;
		return {
			screen,
			doc,
			shift: event.shiftKey,
			alt: event.altKey,
			mod: event.ctrlKey || event.metaKey,
			button: event.button,
			clickCount,
		};
	};

	const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
		const state = useEditor.getState();
		if (event.button === 2) {
			return;
		}
		event.currentTarget.setPointerCapture(event.pointerId);
		// Something else may still hold the keyboard (a number box): typing a tool's key should work now.
		if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
			document.activeElement.blur();
		}
		const now = gesture.current;
		const pointer = pointerOf(event);
		if (event.button === 1 || spaceHeld.current) {
			now.pan = { from: pointer.screen, view: state.view };
			spaceGesture.hasPanned = true;
			return;
		}
		// Clicks close together in time and place count up: the second is a double click.
		const last = now.lastDown;
		const isRepeat =
			last !== null &&
			event.timeStamp - last.time < 350 &&
			Math.hypot(pointer.screen[0] - last.at[0], pointer.screen[1] - last.at[1]) < 5;
		const count = isRepeat && last ? last.count + 1 : 1;
		now.lastDown = { time: event.timeStamp, at: pointer.screen, count };
		now.isDown = true;
		if (state.isPlaying) {
			state.setPlaying(false);
		}
		toolOf(state.tool).onDown?.({ ...pointer, clickCount: count });
	};

	const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
		const state = useEditor.getState();
		const now = gesture.current;
		const pointer = pointerOf(event);
		if (now.pan) {
			state.setView({
				zoom: now.pan.view.zoom,
				x: now.pan.view.x + pointer.screen[0] - now.pan.from[0],
				y: now.pan.view.y + pointer.screen[1] - now.pan.from[1],
			});
			return;
		}
		toolOf(state.tool).onMove?.(pointer, now.isDown);
	};

	const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
		const now = gesture.current;
		if (now.pan) {
			now.pan = null;
			useEditor.getState().setStatus(null);
			return;
		}
		if (!now.isDown) {
			return;
		}
		now.isDown = false;
		toolOf(useEditor.getState().tool).onUp?.(pointerOf(event));
	};

	return (
		<div ref={frame} className={styles.frame}>
			<canvas
				ref={canvas}
				className={styles.canvas}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerUp}
				onPointerCancel={onPointerUp}
				onContextMenu={(event) => {
					event.preventDefault();
					const box = event.currentTarget.getBoundingClientRect();
					pointerOnCanvas.doc = toDoc(useEditor.getState().view, [
						event.clientX - box.left,
						event.clientY - box.top,
					]);
					onContextMenu({ x: event.clientX, y: event.clientY });
				}}
			/>
		</div>
	);
};
