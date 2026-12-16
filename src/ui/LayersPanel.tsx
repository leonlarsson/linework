import { useHotkey } from "@tanstack/react-hotkeys";
import { useEffect, useRef, useState } from "react";

import { mainColorOf } from "#/doc/paint";
import { isShapeAnimated } from "#/doc/pose";
import type { TShape } from "#/doc/schema";
import {
	arrange,
	deleteSelection,
	duplicateSelection,
	moveShapeTo,
	renameShape,
	setShapeHidden,
	setShapeLocked,
} from "#/editor/commands";
import { NO_SELECTION, useEditor } from "#/editor/store";

import { Icon, IconButton, InlineText, SearchField } from "./kit";

import styles from "./LayersPanel.module.css";

interface ILayerRowProps {
	shape: TShape;
	/** Its place in the document's list, bottom first. */
	index: number;
	/** How far down the list it is drawn, in px. */
	top: number;
	isSelected: boolean;
	isEditing: boolean;
	isAnimated: boolean;
	isRenaming: boolean;
	onRename: (isRenaming: boolean) => void;
	/** Where a dragged row would land: above or below this one. */
	dropSide: "above" | "below" | null;
	onDragOver: (side: "above" | "below" | null) => void;
}

const LayerRow = ({
	shape,
	index,
	top,
	isSelected,
	isEditing,
	isAnimated,
	isRenaming,
	onRename,
	dropSide,
	onDragOver,
}: ILayerRowProps) => {
	const select = useEditor((s) => s.select);
	const color = shape.stroke.enabled
		? mainColorOf(shape.stroke.paint)
		: shape.fill
			? mainColorOf(shape.fill)
			: null;
	return (
		<div
			className={styles.row}
			data-layer-row=""
			style={{ top }}
			data-selected={isSelected || undefined}
			data-hidden={shape.isHidden || undefined}
			data-drop={dropSide ?? undefined}
			draggable={!isRenaming}
			onDragStart={(event) => {
				event.dataTransfer.setData("text/plain", shape.id);
				event.dataTransfer.effectAllowed = "move";
			}}
			onDragOver={(event) => {
				event.preventDefault();
				const box = event.currentTarget.getBoundingClientRect();
				onDragOver(event.clientY < box.top + box.height / 2 ? "above" : "below");
			}}
			onDragLeave={() => onDragOver(null)}
			onDrop={(event) => {
				event.preventDefault();
				const id = event.dataTransfer.getData("text/plain");
				const state = useEditor.getState();
				const from = state.doc.shapes.findIndex((candidate) => candidate.id === id);
				onDragOver(null);
				if (from < 0 || id === shape.id) {
					return;
				}
				// The list shows the top shape first, so "above" a row is later in the document.
				const target = dropSide === "above" ? index + 1 : index;
				moveShapeTo(id, from < target ? target - 1 : target);
			}}
		>
			<span
				className={styles.chip}
				style={{ background: color ?? "transparent" }}
				data-none={color === null || undefined}
			/>

			{isRenaming ? (
				<InlineText
					label={`Name of ${shape.name}`}
					value={shape.name}
					startsFocused
					onChange={(name) => renameShape(shape.id, name)}
					onDone={() => onRename(false)}
				/>
			) : (
				<button
					type="button"
					className={styles.name}
					onClick={(event) => {
						const { selection } = useEditor.getState();
						if (event.shiftKey || event.metaKey || event.ctrlKey) {
							const has = selection.shapeIds.includes(shape.id);
							select({
								...NO_SELECTION,
								shapeIds: has
									? selection.shapeIds.filter((id) => id !== shape.id)
									: [...selection.shapeIds, shape.id],
							});
						} else {
							select({ ...NO_SELECTION, shapeIds: [shape.id] });
						}
					}}
					onDoubleClick={() => onRename(true)}
				>
					{shape.name}
				</button>
			)}

			{isEditing && <span className={styles.tag}>editing</span>}

			{isAnimated && (
				<span className={styles.animated} role="img" aria-label="Animated">
					<Icon name="zap" size={12} />
				</span>
			)}

			<span className={styles.switches} data-set={shape.isLocked || shape.isHidden || undefined}>
				<IconButton
					size="sm"
					icon={shape.isLocked ? "lock" : "unlock"}
					label={shape.isLocked ? "Unlock" : "Lock: can't be picked or changed on the canvas"}
					isActive={shape.isLocked}
					onClick={() => setShapeLocked(shape.id, !shape.isLocked)}
				/>

				<IconButton
					size="sm"
					icon={shape.isHidden ? "eyeOff" : "eye"}
					label={shape.isHidden ? "Show" : "Hide"}
					isActive={shape.isHidden}
					onClick={() => setShapeHidden(shape.id, !shape.isHidden)}
				/>
			</span>
		</div>
	);
};

/** A row's height, in px: the list draws only the rows in view, so it has to know. */
const ROW_HEIGHT = 26;
/** Rows drawn beyond each end of what's in view, so a quick scroll doesn't show a gap. */
const SPARE_ROWS = 8;

/** Every shape of the document, the top one first: find, pick, name, hide, lock and reorder them. */
export const LayersPanel = () => {
	const shapes = useEditor((s) => s.doc.shapes);
	const animation = useEditor((s) => s.doc.animation);
	const selection = useEditor((s) => s.selection);
	const select = useEditor((s) => s.select);
	const isFolded = useEditor((s) => s.preferences.isLayersFolded);
	const setPreferences = useEditor((s) => s.setPreferences);
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [drop, setDrop] = useState<{ id: string; side: "above" | "below" } | null>(null);
	const [query, setQuery] = useState("");
	const [scroll, setScroll] = useState({ top: 0, height: 400 });
	const list = useRef<HTMLDivElement>(null);
	const search = useRef<HTMLInputElement>(null);
	const count = selection.shapeIds.length;

	const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	const rows = shapes
		.map((shape, index) => ({ shape, index }))
		.filter(({ shape }) => {
			const name = shape.name.toLowerCase();
			return words.every((word) => name.includes(word));
		})
		.reverse();
	const from = Math.max(Math.floor(scroll.top / ROW_HEIGHT) - SPARE_ROWS, 0);
	const to = Math.min(
		Math.ceil((scroll.top + scroll.height) / ROW_HEIGHT) + SPARE_ROWS,
		rows.length,
	);

	// The list's own height, to know how many rows fit.
	useEffect(() => {
		const element = list.current;
		if (!element) {
			return;
		}
		const observer = new ResizeObserver(() => {
			setScroll((known) =>
				known.height === element.clientHeight ? known : { ...known, height: element.clientHeight },
			);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	// A shape picked on the canvas is brought into view here, so the two never disagree.
	const firstSelectedId = selection.shapeIds[0];
	useEffect(() => {
		const element = list.current;
		if (!element || !firstSelectedId) {
			return;
		}
		const shown = useEditor
			.getState()
			.doc.shapes.filter((shape) => {
				const name = shape.name.toLowerCase();
				return words.every((word) => name.includes(word));
			})
			.reverse();
		const at = shown.findIndex((shape) => shape.id === firstSelectedId);
		if (at < 0) {
			return;
		}
		const top = at * ROW_HEIGHT;
		if (top < element.scrollTop || top + ROW_HEIGHT > element.scrollTop + element.clientHeight) {
			element.scrollTop = top - element.clientHeight / 2 + ROW_HEIGHT / 2;
		}
		// Only when the selection changes: typing in the search mustn't move the list.
	}, [firstSelectedId]);

	useHotkey(
		"Mod+F",
		() => {
			setPreferences({ isLayersFolded: false });
			// Unfolding draws the box; it can take the keyboard a moment later.
			setTimeout(() => {
				search.current?.focus();
				search.current?.select();
			}, 0);
		},
		{ meta: { name: "Search the layers", group: "Select" } },
	);

	return (
		<section className={styles.panel} aria-label="Layers" data-folded={isFolded || undefined}>
			<header className={styles.header}>
				<IconButton
					size="sm"
					icon={isFolded ? "chevronRight" : "chevronDown"}
					label={isFolded ? "Unfold the layers" : "Fold the layers"}
					onClick={() => setPreferences({ isLayersFolded: !isFolded })}
				/>

				<span className={styles.title}>Layers</span>

				<span className={styles.count}>{shapes.length}</span>

				<span className={styles.spacer} />

				<IconButton
					size="sm"
					icon="bringForward"
					label="Bring forward"
					disabled={count === 0}
					onClick={() => arrange("forward")}
				/>

				<IconButton
					size="sm"
					icon="sendBackward"
					label="Send backward"
					disabled={count === 0}
					onClick={() => arrange("backward")}
				/>

				<IconButton
					size="sm"
					icon="duplicate"
					label="Duplicate"
					disabled={count === 0}
					onClick={duplicateSelection}
				/>

				<IconButton
					size="sm"
					icon="trash"
					label="Delete"
					disabled={count === 0}
					onClick={deleteSelection}
				/>
			</header>

			{!isFolded && (
				<div className={styles.search}>
					<SearchField
						label="Search the layers"
						placeholder="Search the layers"
						value={query}
						inputRef={search}
						note={`${rows.length} of ${shapes.length}`}
						onChange={(next) => {
							setQuery(next);
							if (list.current) {
								list.current.scrollTop = 0;
							}
						}}
					/>

					<IconButton
						size="sm"
						icon="check"
						label="Select every layer found"
						disabled={words.length === 0 || rows.length === 0}
						onClick={() => select({ ...NO_SELECTION, shapeIds: rows.map(({ shape }) => shape.id) })}
					/>
				</div>
			)}

			{!isFolded && (
				<div
					ref={list}
					className={styles.list}
					onScroll={(event) => {
						const top = event.currentTarget.scrollTop;
						setScroll((known) => (known.top === top ? known : { ...known, top }));
					}}
				>
					{shapes.length === 0 && (
						<p className={styles.empty}>
							Nothing drawn yet. Pick the pen (P) and click on the artboard.
						</p>
					)}

					{shapes.length > 0 && rows.length === 0 && (
						<p className={styles.empty}>No layer is called that.</p>
					)}

					<div className={styles.rows} style={{ height: rows.length * ROW_HEIGHT }}>
						{rows.slice(from, to).map(({ shape, index }, at) => (
							<LayerRow
								key={shape.id}
								shape={shape}
								index={index}
								top={(from + at) * ROW_HEIGHT}
								isSelected={selection.shapeIds.includes(shape.id)}
								isEditing={selection.editingId === shape.id}
								isAnimated={isShapeAnimated({ animation }, shape)}
								isRenaming={renamingId === shape.id}
								onRename={(isRenaming) => setRenamingId(isRenaming ? shape.id : null)}
								dropSide={drop?.id === shape.id ? drop.side : null}
								onDragOver={(side) => setDrop(side ? { id: shape.id, side } : null)}
							/>
						))}
					</div>
				</div>
			)}
		</section>
	);
};
