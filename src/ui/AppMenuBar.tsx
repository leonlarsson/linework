import { formatForDisplay } from "@tanstack/react-hotkeys";

import {
	align,
	applyTransforms,
	arrange,
	centerOrigins,
	clearKeyframes,
	connectSelection,
	copySelection,
	curveSelection,
	cutSelection,
	deleteSelectedKeys,
	deleteSelection,
	deselectAll,
	dissolveSelection,
	distribute,
	duplicateSelection,
	fanSelection,
	flipSelection,
	groupSelection,
	invertSelection,
	joinShapes,
	keySelection,
	markSelectionAsDots,
	partsOfShape,
	pasteClipboard,
	resetTransforms,
	selectAll,
	selectAllSurfaces,
	selectConnected,
	setShapeHidden,
	setShapeLocked,
	shadeSelectionAsFacets,
	smoothSelection,
	splitShapes,
	stepFrame,
	subdivideSelection,
	toggleEditing,
	togglePlaying,
	turnSelection,
	ungroupSelection,
	weldSelection,
} from "#/editor/commands";
import { pickFilesToImport } from "#/editor/importing";
import { openDocFromFile, saveDocToFile } from "#/editor/persistence";
import { selectedShapes, useEditor } from "#/editor/store";
import { fitArtboard, zoomIn, zoomOut, zoomToActualSize } from "#/editor/view";

import { MenuBar, MenuBarMenu, MenuCheckboxItem, MenuItem, MenuSeparator, SubMenu } from "./kit";

/** A shortcut as this machine writes it: Ctrl+Z here, ⌘Z on a Mac. */
const keys = (hotkey: Parameters<typeof formatForDisplay>[0]) => formatForDisplay(hotkey);

const FileMenu = () => {
	const setDialog = useEditor((s) => s.setDialog);
	return (
		<MenuBarMenu label="File">
			<MenuItem label="New…" icon="file" onClick={() => setDialog("new")} />

			<MenuItem
				label="Open a file…"
				icon="folder"
				shortcut={keys("Mod+O")}
				onClick={openDocFromFile}
			/>

			<MenuItem
				label="Import SVGs or pictures…"
				icon="upload"
				description="An SVG becomes shapes to edit and animate; a picture, one to move and trace over."
				onClick={pickFilesToImport}
			/>

			<MenuItem
				label="Paste SVG code…"
				icon="code"
				description="SVG as text, from a file or a web page. Ctrl+V on the canvas does the same."
				onClick={() => setDialog("pasteSvg")}
			/>

			<MenuSeparator />

			<MenuItem label="Save to file" icon="save" shortcut={keys("Mod+S")} onClick={saveDocToFile} />

			<MenuItem
				label="Export…"
				icon="download"
				shortcut={keys("Mod+E")}
				onClick={() => setDialog("export")}
			/>
		</MenuBarMenu>
	);
};

const EditMenu = () => {
	const canUndo = useEditor((s) => s.past.length > 0);
	const canRedo = useEditor((s) => s.future.length > 0);
	const hasSelection = useEditor((s) => s.selection.shapeIds.length > 0);
	const undo = useEditor((s) => s.undo);
	const redo = useEditor((s) => s.redo);
	return (
		<MenuBarMenu label="Edit">
			<MenuItem
				label="Undo"
				icon="undo"
				shortcut={keys("Mod+Z")}
				disabled={!canUndo}
				onClick={undo}
			/>

			<MenuItem
				label="Redo"
				icon="redo"
				shortcut={keys("Mod+Shift+Z")}
				disabled={!canRedo}
				onClick={redo}
			/>

			<MenuSeparator />

			<MenuItem
				label="Cut"
				icon="cut"
				shortcut={keys("Mod+X")}
				disabled={!hasSelection}
				onClick={cutSelection}
			/>

			<MenuItem
				label="Copy"
				icon="copy"
				shortcut={keys("Mod+C")}
				disabled={!hasSelection}
				onClick={copySelection}
			/>

			<MenuItem label="Paste" icon="paste" shortcut={keys("Mod+V")} onClick={pasteClipboard} />

			<MenuItem
				label="Duplicate"
				icon="duplicate"
				shortcut={keys("Mod+D")}
				disabled={!hasSelection}
				onClick={duplicateSelection}
			/>

			<MenuSeparator />

			<MenuItem
				label="Delete"
				icon="trash"
				shortcut="Del"
				disabled={!hasSelection}
				onClick={() => {
					if (!deleteSelectedKeys()) {
						deleteSelection();
					}
				}}
			/>
		</MenuBarMenu>
	);
};

const SelectMenu = () => {
	const hasShapes = useEditor((s) => s.doc.shapes.length > 0);
	const count = useEditor((s) => s.selection.shapeIds.length);
	const isEditing = useEditor((s) => s.selection.editingId !== null);
	return (
		<MenuBarMenu label="Select">
			<MenuItem label="All" shortcut={keys("Mod+A")} disabled={!hasShapes} onClick={selectAll} />

			<MenuItem
				label="Deselect all"
				shortcut={keys("Mod+Shift+A")}
				disabled={count === 0}
				onClick={deselectAll}
			/>

			<MenuItem
				label="Invert"
				shortcut={keys("Mod+I")}
				disabled={!hasShapes}
				onClick={invertSelection}
			/>

			<MenuSeparator />

			<MenuItem
				label="What's connected"
				icon="link"
				shortcut={keys("Mod+L")}
				disabled={!isEditing}
				onClick={selectConnected}
			/>

			<MenuItem
				label="Every surface"
				icon="surface"
				disabled={!isEditing}
				onClick={selectAllSurfaces}
			/>

			<MenuSeparator />

			<MenuItem
				label={isEditing ? "Stop editing points" : "Edit points"}
				icon="edit"
				shortcut="Tab"
				disabled={!isEditing && count !== 1}
				onClick={toggleEditing}
			/>
		</MenuBarMenu>
	);
};

const ObjectMenu = () => {
	const doc = useEditor((s) => s.doc);
	const selection = useEditor((s) => s.selection);
	const shapes = selectedShapes({ doc, selection });
	const count = shapes.length;
	const none = count === 0;
	const areHidden = count > 0 && shapes.every((shape) => shape.isHidden);
	const areLocked = count > 0 && shapes.every((shape) => shape.isLocked);
	return (
		<MenuBarMenu label="Object">
			<MenuItem
				label="Group"
				icon="group"
				shortcut={keys("Mod+G")}
				disabled={none}
				onClick={groupSelection}
			/>

			<MenuItem
				label="Ungroup"
				icon="group"
				shortcut={keys("Mod+Shift+G")}
				disabled={!shapes.some((shape) => shape.groupId !== null)}
				onClick={ungroupSelection}
			/>

			<MenuSeparator />

			<SubMenu label="Arrange" icon="layers" disabled={none}>
				<MenuItem
					label="Bring to front"
					icon="bringFront"
					shortcut={keys("Mod+Shift+]")}
					onClick={() => arrange("front")}
				/>

				<MenuItem
					label="Bring forward"
					icon="bringForward"
					shortcut={keys("Mod+]")}
					onClick={() => arrange("forward")}
				/>

				<MenuItem
					label="Send backward"
					icon="sendBackward"
					shortcut={keys("Mod+[")}
					onClick={() => arrange("backward")}
				/>

				<MenuItem
					label="Send to back"
					icon="sendBack"
					shortcut={keys("Mod+Shift+[")}
					onClick={() => arrange("back")}
				/>
			</SubMenu>

			<SubMenu label="Align" icon="alignLeft" disabled={none}>
				<MenuItem label="Left edges" icon="alignLeft" onClick={() => align("left")} />

				<MenuItem
					label="Centres, left to right"
					icon="alignCenterH"
					onClick={() => align("centerH")}
				/>

				<MenuItem label="Right edges" icon="alignRight" onClick={() => align("right")} />

				<MenuSeparator />

				<MenuItem label="Top edges" icon="alignTop" onClick={() => align("top")} />

				<MenuItem
					label="Centres, top to bottom"
					icon="alignCenterV"
					onClick={() => align("centerV")}
				/>

				<MenuItem label="Bottom edges" icon="alignBottom" onClick={() => align("bottom")} />

				<MenuSeparator />

				<MenuItem
					label="Space evenly, left to right"
					icon="distributeH"
					disabled={count < 3}
					onClick={() => distribute("horizontal")}
				/>

				<MenuItem
					label="Space evenly, top to bottom"
					icon="distributeV"
					disabled={count < 3}
					onClick={() => distribute("vertical")}
				/>
			</SubMenu>

			<MenuSeparator />

			<MenuItem
				label="Flip left to right"
				icon="flipH"
				disabled={none}
				onClick={() => flipSelection("horizontal")}
			/>

			<MenuItem
				label="Flip top to bottom"
				icon="flipV"
				disabled={none}
				onClick={() => flipSelection("vertical")}
			/>

			<MenuItem
				label="Turn 90° right"
				icon="rotateCw"
				disabled={none}
				onClick={() => turnSelection(90)}
			/>

			<MenuItem
				label="Turn 90° left"
				icon="rotateCcw"
				disabled={none}
				onClick={() => turnSelection(-90)}
			/>

			<MenuSeparator />

			<MenuItem
				label="Join into one shape"
				icon="group"
				shortcut={keys("Mod+J")}
				disabled={count < 2}
				onClick={joinShapes}
			/>

			<MenuItem
				label="Split into parts"
				icon="scissors"
				shortcut={keys("Mod+Shift+J")}
				description="One shape for each part that no line joins to the rest."
				disabled={!shapes.some((shape) => !shape.isLocked && partsOfShape(shape).length > 1)}
				onClick={splitShapes}
			/>

			<MenuItem
				label="Put the origin in the middle"
				icon="target"
				disabled={none}
				onClick={centerOrigins}
			/>

			<MenuItem
				label="Apply the transform"
				icon="merge"
				description="Works position, rotation and scale into the points."
				disabled={none}
				onClick={applyTransforms}
			/>

			<MenuItem
				label="Reset the transform"
				icon="reset"
				disabled={none}
				onClick={resetTransforms}
			/>

			<MenuSeparator />

			<MenuItem
				label={areHidden ? "Show" : "Hide"}
				icon={areHidden ? "eye" : "eyeOff"}
				disabled={none}
				onClick={() => {
					for (const shape of shapes) {
						setShapeHidden(shape.id, !areHidden);
					}
				}}
			/>

			<MenuItem
				label={areLocked ? "Unlock" : "Lock"}
				icon={areLocked ? "unlock" : "lock"}
				disabled={none}
				onClick={() => {
					for (const shape of shapes) {
						setShapeLocked(shape.id, !areLocked);
					}
				}}
			/>
		</MenuBarMenu>
	);
};

const PointsMenu = () => {
	const isEditing = useEditor((s) => s.selection.editingId !== null);
	const pointCount = useEditor((s) => s.selection.pointIds.length);
	const edgeCount = useEditor((s) => s.selection.edgeIds.length);
	const surfaceCount = useEditor((s) => s.selection.surfaceKeys.length);
	const hasShapes = useEditor((s) => s.selection.shapeIds.length > 0);
	const some = isEditing && pointCount + edgeCount > 0;
	return (
		<MenuBarMenu label="Points">
			<MenuItem
				label="Connect with a line"
				icon="link"
				shortcut="F"
				disabled={!isEditing || pointCount !== 2}
				onClick={connectSelection}
			/>

			<MenuItem
				label="Weld points that touch"
				icon="merge"
				shortcut="W"
				disabled={!isEditing}
				onClick={weldSelection}
			/>

			<MenuItem
				label="Dissolve"
				icon="minus"
				shortcut="X"
				description="Removes the points and keeps the line."
				disabled={!isEditing || pointCount === 0}
				onClick={dissolveSelection}
			/>

			<MenuItem
				label="Subdivide edges"
				icon="scissors"
				shortcut="U"
				disabled={!some}
				onClick={subdivideSelection}
			/>

			<MenuSeparator />

			<MenuItem
				label="Smooth"
				icon="smooth"
				disabled={!some}
				onClick={() => smoothSelection(true)}
			/>

			<MenuItem
				label="Corner"
				icon="corner"
				disabled={!some}
				onClick={() => smoothSelection(false)}
			/>

			<MenuItem
				label="Curved edges"
				icon="spline"
				disabled={!some}
				onClick={() => curveSelection(true)}
			/>

			<MenuItem
				label="Straight edges"
				icon="line"
				disabled={!some}
				onClick={() => curveSelection(false)}
			/>

			<MenuSeparator />

			<MenuItem
				label="Mark as dots"
				icon="dot"
				disabled={!isEditing || pointCount === 0}
				onClick={() => markSelectionAsDots(true)}
			/>

			<MenuItem
				label="Unmark as dots"
				disabled={!isEditing || pointCount === 0}
				onClick={() => markSelectionAsDots(false)}
			/>

			<MenuSeparator />

			<MenuItem
				label="Fan surfaces into triangles"
				icon="triangle"
				disabled={!isEditing || surfaceCount === 0}
				onClick={fanSelection}
			/>

			<MenuItem
				label="Shade as facets"
				icon="wand"
				disabled={!hasShapes}
				onClick={() => shadeSelectionAsFacets()}
			/>
		</MenuBarMenu>
	);
};

const ViewMenu = () => {
	const preferences = useEditor((s) => s.preferences);
	const set = useEditor((s) => s.setPreferences);
	return (
		<MenuBarMenu label="View">
			<MenuItem label="Zoom in" shortcut={keys("Mod+=")} onClick={zoomIn} />

			<MenuItem label="Zoom out" shortcut={keys("Mod+-")} onClick={zoomOut} />

			<MenuItem
				label="Fit the artboard"
				icon="fit"
				shortcut={keys("Mod+0")}
				onClick={fitArtboard}
			/>

			<MenuItem label="Actual size" shortcut={keys("Mod+1")} onClick={zoomToActualSize} />

			<MenuSeparator />

			<MenuCheckboxItem
				label="Grid"
				icon="grid"
				shortcut={keys("Mod+'")}
				checked={preferences.showsGrid}
				onCheckedChange={(showsGrid) => set({ showsGrid })}
			/>

			<MenuCheckboxItem
				label="Snap to the grid"
				checked={preferences.snapsToGrid}
				onCheckedChange={(snapsToGrid) => set({ snapsToGrid })}
			/>

			<MenuCheckboxItem
				label="Snap to points and lines"
				icon="magnet"
				checked={preferences.snapsToPoints}
				onCheckedChange={(snapsToPoints) => set({ snapsToPoints })}
			/>

			<MenuCheckboxItem
				label="Crop to the artboard"
				icon="crop"
				shortcut={keys("Mod+Shift+H")}
				checked={preferences.cropsToArtboard}
				onCheckedChange={(cropsToArtboard) => set({ cropsToArtboard })}
			/>

			<MenuCheckboxItem
				label="Pixel preview"
				icon="pixel"
				checked={preferences.showsPixels}
				onCheckedChange={(showsPixels) => set({ showsPixels })}
			/>

			<MenuSeparator />

			<MenuCheckboxItem
				label="Layers"
				icon="layers"
				checked={preferences.showsLayers}
				onCheckedChange={(showsLayers) => set({ showsLayers })}
			/>

			<MenuCheckboxItem
				label="Inspector"
				icon="settings"
				checked={preferences.showsInspector}
				onCheckedChange={(showsInspector) => set({ showsInspector })}
			/>

			<MenuCheckboxItem
				label="Timeline"
				icon="timeline"
				checked={preferences.showsTimeline}
				onCheckedChange={(showsTimeline) => set({ showsTimeline })}
			/>
		</MenuBarMenu>
	);
};

const AnimationMenu = () => {
	const isPlaying = useEditor((s) => s.isPlaying);
	const autoKey = useEditor((s) => s.autoKey);
	const setAutoKey = useEditor((s) => s.setAutoKey);
	const playsInFrames = useEditor((s) => s.preferences.playsInFrames);
	const setPreferences = useEditor((s) => s.setPreferences);
	const hasSelection = useEditor((s) => s.selection.shapeIds.length > 0);
	const hasPickedKeys = useEditor((s) => s.selectedKeyIds.length > 0);
	const hasKeys = useEditor((s) =>
		s.doc.animation.tracks.some((track) => s.selection.shapeIds.includes(track.shapeId)),
	);
	return (
		<MenuBarMenu label="Animation">
			<MenuItem
				label={isPlaying ? "Pause" : "Play"}
				icon={isPlaying ? "pause" : "play"}
				shortcut="Space"
				onClick={togglePlaying}
			/>

			<MenuItem
				label="Previous frame"
				icon="chevronLeft"
				shortcut=","
				onClick={() => stepFrame(-1)}
			/>

			<MenuItem label="Next frame" icon="chevronRight" shortcut="." onClick={() => stepFrame(1)} />

			<MenuItem
				label="Back to the start"
				icon="skipBack"
				shortcut="Home"
				onClick={() => {
					const state = useEditor.getState();
					state.setPlaying(false);
					state.setTime(0);
				}}
			/>

			<MenuSeparator />

			<MenuItem
				label="Keyframe the selection here"
				icon="keyframe"
				shortcut="K"
				description="Its points while editing them; else its position, rotation and scale."
				disabled={!hasSelection}
				onClick={keySelection}
			/>

			<MenuCheckboxItem
				label="Auto-key"
				icon="record"
				checked={autoKey}
				onCheckedChange={setAutoKey}
			/>

			<MenuCheckboxItem
				label="Play frame by frame"
				icon="film"
				checked={playsInFrames}
				onCheckedChange={(next) => setPreferences({ playsInFrames: next })}
			/>

			<MenuSeparator />

			<MenuItem
				label="Delete the picked keyframes"
				icon="trash"
				disabled={!hasPickedKeys}
				onClick={() => deleteSelectedKeys()}
			/>

			<MenuItem
				label="Remove every keyframe of the selection"
				tone="danger"
				disabled={!hasKeys}
				onClick={clearKeyframes}
			/>
		</MenuBarMenu>
	);
};

const HelpMenu = () => {
	const setDialog = useEditor((s) => s.setDialog);
	return (
		<MenuBarMenu label="Help">
			<MenuItem
				label="Guide"
				icon="info"
				shortcut="F1"
				description="How to draw, fill, animate, import and export."
				onClick={() => setDialog("guide")}
			/>

			<MenuItem label="Keys" icon="keyboard" shortcut="?" onClick={() => setDialog("keys")} />
		</MenuBarMenu>
	);
};

/** The menus across the top: every command the editor has, the unavailable ones greyed out. */
export const AppMenuBar = () => {
	return (
		<MenuBar>
			<FileMenu />

			<EditMenu />

			<SelectMenu />

			<ObjectMenu />

			<PointsMenu />

			<ViewMenu />

			<AnimationMenu />

			<HelpMenu />
		</MenuBar>
	);
};
