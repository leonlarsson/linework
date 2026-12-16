import { formatForDisplay } from "@tanstack/react-hotkeys";
import { type CSSProperties, useEffect, useState } from "react";

import { useQuestion } from "#/editor/ask";
import {
	arrange,
	connectSelection,
	copySelection,
	cutSelection,
	deleteSelection,
	deselectAll,
	dissolveSelection,
	duplicateSelection,
	fanSelection,
	flipSelection,
	invertSelection,
	keySelection,
	pasteClipboard,
	selectAll,
	selectAllSurfaces,
	selectConnected,
	shadeSelectionAsFacets,
	shapesUnderPointer,
	subdivideSelection,
	takePaste,
	toggleEditing,
} from "#/editor/commands";
import { importFiles, importFromPaste } from "#/editor/importing";
import { openStored, saveDocToFile, startAutosave } from "#/editor/persistence";
import { NO_SELECTION, PANEL_SIZES, useEditor } from "#/editor/store";
import { usePlayback } from "#/editor/usePlayback";
import { useShortcuts } from "#/editor/useShortcuts";
import { APP_NAME } from "#/lib/app";
import { Viewport } from "#/render/Viewport";

import { AppMenuBar } from "./AppMenuBar";
import { Commands } from "./Commands";
import { ExportDialog } from "./ExportDialog";
import { GuideDialog } from "./GuideDialog";
import { Inspector } from "./Inspector";
import { KeysDialog } from "./KeysDialog";
import {
	Button,
	ConfirmDialog,
	ContextMenu,
	Icon,
	IconButton,
	InlineText,
	Kbd,
	MenuItem,
	MenuSeparator,
	ResizeHandle,
	SubMenu,
	Toaster,
	Tooltip,
	TooltipProvider,
} from "./kit";
import { LayersPanel } from "./LayersPanel";
import { NewDialog } from "./NewDialog";
import { OptionsBar } from "./OptionsBar";
import { PasteSvgDialog } from "./PasteSvgDialog";
import { StatusBar } from "./StatusBar";
import { TextDialog } from "./TextDialog";
import { Timeline } from "./Timeline";
import { ToolRail } from "./ToolRail";

import styles from "./AppShell.module.css";

/** The app's mark: three points joined by lines, one of them a dot. */
const Mark = () => (
	<svg className={styles.mark} viewBox="0 0 20 20" aria-hidden="true">
		<path d="M3.5 15.5 L9 4.5 L16.5 12 Z" />

		<circle cx="3.5" cy="15.5" r="2" />

		<circle cx="9" cy="4.5" r="2" />

		<circle cx="16.5" cy="12" r="2" />
	</svg>
);

/** The commands for what's under the pointer, on a right click on the canvas. */
const CanvasMenu = ({
	at,
	onClose,
}: {
	at: { x: number; y: number } | null;
	onClose: () => void;
}) => {
	const count = useEditor((s) => s.selection.shapeIds.length);
	const isEditing = useEditor((s) => s.selection.editingId !== null);
	const pointCount = useEditor((s) => s.selection.pointIds.length);
	const surfaceCount = useEditor((s) => s.selection.surfaceKeys.length);
	const selectedIds = useEditor((s) => s.selection.shapeIds);
	const select = useEditor((s) => s.select);
	const none = count === 0;
	// Read when the menu opens: the pointer is on the menu after that.
	const under = at ? shapesUnderPointer() : [];
	return (
		<ContextMenu at={at} onClose={onClose}>
			{isEditing ? (
				<>
					<MenuItem
						label="Connect with a line"
						icon="link"
						shortcut="F"
						disabled={pointCount !== 2}
						onClick={connectSelection}
					/>

					<MenuItem
						label="Subdivide edges"
						icon="scissors"
						shortcut="U"
						onClick={subdivideSelection}
					/>

					<MenuItem
						label="Dissolve"
						icon="minus"
						shortcut="X"
						disabled={pointCount === 0}
						onClick={dissolveSelection}
					/>

					<MenuSeparator />

					<MenuItem label="Select what's connected" icon="link" onClick={selectConnected} />

					<MenuItem label="Select every surface" icon="surface" onClick={selectAllSurfaces} />

					<MenuItem
						label="Fan surfaces into triangles"
						icon="triangle"
						disabled={surfaceCount === 0}
						onClick={fanSelection}
					/>

					<MenuItem label="Shade as facets" icon="wand" onClick={() => shadeSelectionAsFacets()} />

					<MenuSeparator />

					<MenuItem
						label="Keyframe the points here"
						icon="keyframe"
						shortcut="K"
						onClick={keySelection}
					/>

					<MenuItem
						label="Stop editing points"
						icon="check"
						shortcut="Tab"
						onClick={toggleEditing}
					/>
				</>
			) : (
				<>
					<SubMenu label="Select under the pointer" icon="layers" disabled={under.length === 0}>
						{under.map((shape) => (
							<MenuItem
								key={shape.id}
								label={shape.name}
								icon={selectedIds.includes(shape.id) ? "check" : undefined}
								onClick={() => select({ ...NO_SELECTION, shapeIds: [shape.id] })}
							/>
						))}
					</SubMenu>

					<MenuSeparator />

					<MenuItem
						label="Edit points"
						icon="edit"
						shortcut="Tab"
						disabled={count !== 1}
						onClick={toggleEditing}
					/>

					<MenuSeparator />

					<MenuItem label="Cut" icon="cut" disabled={none} onClick={cutSelection} />

					<MenuItem label="Copy" icon="copy" disabled={none} onClick={copySelection} />

					<MenuItem label="Paste" icon="paste" onClick={pasteClipboard} />

					<MenuItem
						label="Duplicate"
						icon="duplicate"
						disabled={none}
						onClick={duplicateSelection}
					/>

					<MenuSeparator />

					<MenuItem
						label="Bring to front"
						icon="bringFront"
						disabled={none}
						onClick={() => arrange("front")}
					/>

					<MenuItem
						label="Send to back"
						icon="sendBack"
						disabled={none}
						onClick={() => arrange("back")}
					/>

					<MenuItem
						label="Flip left to right"
						icon="flipH"
						disabled={none}
						onClick={() => flipSelection("horizontal")}
					/>

					<MenuItem
						label="Shade as facets"
						icon="wand"
						disabled={none}
						onClick={() => shadeSelectionAsFacets()}
					/>

					<MenuItem
						label="Keyframe here"
						icon="keyframe"
						shortcut="K"
						disabled={none}
						onClick={keySelection}
					/>

					<MenuSeparator />

					<MenuItem label="Select all" onClick={selectAll} />

					<MenuItem label="Invert the selection" onClick={invertSelection} />

					<MenuItem label="Deselect all" disabled={none} onClick={deselectAll} />

					<MenuSeparator />

					<MenuItem
						label="Delete"
						icon="trash"
						tone="danger"
						disabled={none}
						onClick={deleteSelection}
					/>
				</>
			)}
		</ContextMenu>
	);
};

/** The question the editor is asking before something that can't be taken back. */
const Question = () => {
	const question = useQuestion((s) => s.question);
	const setQuestion = useQuestion((s) => s.setQuestion);
	// Kept while the dialog closes, so its words don't vanish mid-fade.
	const [shown, setShown] = useState(question);
	if (question && question !== shown) {
		setShown(question);
	}
	return (
		<ConfirmDialog
			open={question !== null}
			onOpenChange={(open) => {
				if (!open) {
					setQuestion(null);
				}
			}}
			title={shown?.title ?? ""}
			description={shown?.description}
			confirmLabel={shown?.confirmLabel ?? "OK"}
			danger={shown?.isDangerous}
			onConfirm={() => {
				shown?.onConfirm();
				setQuestion(null);
			}}
		/>
	);
};

/** How far each panel's edge can be dragged, in px. The window's own size limits them further. */
const SIDE_WIDTHS = { min: 240, max: 560 };
const LAYERS_HEIGHTS = { min: 96, max: 900 };
const TIMELINE_HEIGHTS = { min: 96, max: 700 };

/** Where the document's latest changes are: in a file, only in this browser, or nowhere. */
const SaveStatus = () => {
	const isInFile = useEditor((s) => s.doc === s.docOnFile);
	const isKeptInBrowser = useEditor((s) => s.isKeptInBrowser);
	const status = !isKeptInBrowser
		? {
				icon: "warning" as const,
				label: "Not saved",
				detail:
					"This browser's storage is full or switched off, so closing the tab would lose your changes. Click to save to a file.",
			}
		: isInFile
			? {
					icon: "check" as const,
					label: "No changes",
					detail: "Nothing has changed since this was opened or saved to a file.",
				}
			: {
					icon: "save" as const,
					label: "Kept in this browser",
					detail:
						"Your changes are saved in this browser as you work, and come back when you return. They aren't in a file yet: click to save to one.",
				};
	return (
		<Tooltip label={status.detail}>
			<button
				type="button"
				className={styles.saveStatus}
				data-warns={!isKeptInBrowser || undefined}
				onClick={saveDocToFile}
			>
				<Icon name={status.icon} size={12} />

				<span>{status.label}</span>
			</button>
		</Tooltip>
	);
};

const TopBar = () => {
	const name = useEditor((s) => s.doc.name);
	const commit = useEditor((s) => s.commit);
	const [isRenaming, setRenaming] = useState(false);
	const canUndo = useEditor((s) => s.past.length > 0);
	const canRedo = useEditor((s) => s.future.length > 0);
	const undo = useEditor((s) => s.undo);
	const redo = useEditor((s) => s.redo);
	const setDialog = useEditor((s) => s.setDialog);
	return (
		<header className={styles.top}>
			<div className={styles.brand}>
				<Mark />

				<span className={styles.wordmark}>{APP_NAME}</span>
			</div>

			<AppMenuBar />

			<span className={styles.docName}>
				{isRenaming ? (
					<span className={styles.docNameBox}>
						<InlineText
							label="The document's name"
							value={name}
							startsFocused
							onChange={(next) =>
								commit(
									(doc) => {
										doc.name = next.trim() || doc.name;
									},
									{ coalesce: "document-name" },
								)
							}
							onDone={() => setRenaming(false)}
						/>
					</span>
				) : (
					<Tooltip label="Rename the document">
						<button
							type="button"
							className={styles.docNameButton}
							onClick={() => setRenaming(true)}
						>
							{name}
						</button>
					</Tooltip>
				)}
			</span>

			<SaveStatus />

			<Button size="sm" variant="ghost" icon="search" onClick={() => setDialog("commands")}>
				<span className={styles.searchLabel}>Search</span>

				<Kbd>{formatForDisplay("Mod+K")}</Kbd>
			</Button>

			<IconButton icon="undo" label="Undo" disabled={!canUndo} onClick={undo} />

			<IconButton icon="redo" label="Redo" disabled={!canRedo} onClick={redo} />

			<Button size="sm" variant="primary" icon="download" onClick={() => setDialog("export")}>
				Export
			</Button>
		</header>
	);
};

/** The whole editor: bars, tools, the canvas, the panels and the timeline. */
export const AppShell = () => {
	const preferences = useEditor((s) => s.preferences);
	const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
	const setPreferences = useEditor((s) => s.setPreferences);
	// A file held over the canvas: it says it can be let go there.
	const [isDropping, setDropping] = useState(false);
	// Whether the document to show is known. Until it is, nothing of the editor is drawn: the
	// store begins with a starter in it, and showing that for a moment before the document
	// that was open last would be showing the wrong thing.
	const [isReady, setReady] = useState(false);
	useShortcuts();
	usePlayback();

	useEffect(() => {
		// Kept documents are read in a moment; nothing is saved until the open one is known.
		let stop = () => {};
		let isGone = false;
		void openStored().then((asksWhatToMake) => {
			if (isGone) {
				return;
			}
			if (asksWhatToMake) {
				// Nothing was open last: ask what to make, over the starter that's open.
				useEditor.getState().setDialog("new");
			}
			stop = startAutosave();
			// The canvas mounts now, and fits the artboard to itself before it first draws.
			setReady(true);
		});
		// A paste anywhere but in a text box: an SVG or a picture from outside comes in.
		const onPaste = (event: ClipboardEvent) => {
			const target = event.target;
			const isTyping =
				target instanceof HTMLElement &&
				(target.isContentEditable || target.matches("input, textarea, select"));
			if (
				!isTyping &&
				useEditor.getState().dialog === null &&
				importFromPaste(event.clipboardData)
			) {
				takePaste();
				event.preventDefault();
			}
		};
		window.addEventListener("paste", onPaste);
		return () => {
			window.removeEventListener("paste", onPaste);
			isGone = true;
			stop();
		};
	}, []);

	const hasSide = preferences.showsLayers || preferences.showsInspector;
	if (!isReady) {
		// The app's own background, for the few milliseconds the read takes.
		return <div className={styles.shell} aria-busy="true" />;
	}
	return (
		<TooltipProvider>
			<div
				className={styles.shell}
				style={
					{
						"--timeline-height": `${preferences.timelineHeight}px`,
						"--side-panel-width": `${preferences.sidePanelWidth}px`,
						"--layers-height": `${preferences.layersHeight}px`,
					} as CSSProperties
				}
				data-no-side={!hasSide || undefined}
			>
				<TopBar />

				<OptionsBar />

				<div className={styles.main}>
					<ToolRail />

					<main
						className={styles.canvas}
						data-dropping={isDropping || undefined}
						onDragOver={(event) => {
							if (event.dataTransfer.types.includes("Files")) {
								event.preventDefault();
								event.dataTransfer.dropEffect = "copy";
								setDropping(true);
							}
						}}
						onDragLeave={(event) => {
							// Moving onto something inside the canvas isn't leaving it.
							if (
								!(
									event.relatedTarget instanceof Node &&
									event.currentTarget.contains(event.relatedTarget)
								)
							) {
								setDropping(false);
							}
						}}
						onDrop={(event) => {
							event.preventDefault();
							setDropping(false);
							void importFiles([...event.dataTransfer.files]);
						}}
					>
						<Viewport onContextMenu={setMenuAt} />
					</main>

					{hasSide && (
						<aside
							className={styles.side}
							data-only-one={!(preferences.showsLayers && preferences.showsInspector) || undefined}
							data-layers-folded={preferences.isLayersFolded || undefined}
						>
							<ResizeHandle
								label="Resize the side panel"
								edge="left"
								value={preferences.sidePanelWidth}
								min={SIDE_WIDTHS.min}
								max={SIDE_WIDTHS.max}
								onChange={(sidePanelWidth) => setPreferences({ sidePanelWidth })}
								onReset={() => setPreferences({ sidePanelWidth: PANEL_SIZES.sidePanelWidth })}
							/>

							{preferences.showsLayers && (
								<div className={styles.layers}>
									<LayersPanel />

									{preferences.showsInspector && !preferences.isLayersFolded && (
										<ResizeHandle
											label="Resize the layers"
											edge="bottom"
											value={preferences.layersHeight}
											min={LAYERS_HEIGHTS.min}
											max={LAYERS_HEIGHTS.max}
											onChange={(layersHeight) => setPreferences({ layersHeight })}
											onReset={() => setPreferences({ layersHeight: PANEL_SIZES.layersHeight })}
										/>
									)}
								</div>
							)}

							{preferences.showsInspector && <Inspector />}
						</aside>
					)}
				</div>

				{preferences.showsTimeline && (
					<div className={styles.timeline} data-folded={preferences.isTimelineFolded || undefined}>
						{!preferences.isTimelineFolded && (
							<ResizeHandle
								label="Resize the timeline"
								edge="top"
								value={preferences.timelineHeight}
								min={TIMELINE_HEIGHTS.min}
								max={TIMELINE_HEIGHTS.max}
								onChange={(timelineHeight) => setPreferences({ timelineHeight })}
								onReset={() => setPreferences({ timelineHeight: PANEL_SIZES.timelineHeight })}
							/>
						)}

						<Timeline />
					</div>
				)}

				<StatusBar />
			</div>

			<CanvasMenu at={menuAt} onClose={() => setMenuAt(null)} />

			<Commands />

			<ExportDialog />

			<NewDialog />

			<KeysDialog />

			<GuideDialog />

			<TextDialog />

			<PasteSvgDialog />

			<Question />

			<Toaster />
		</TooltipProvider>
	);
};
