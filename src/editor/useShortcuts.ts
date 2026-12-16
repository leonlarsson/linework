import { type Hotkey, useHotkeys } from "@tanstack/react-hotkeys";

import {
	arrange,
	connectSelection,
	copySelection,
	cutSelection,
	deleteSelectedKeys,
	deleteSelection,
	deselect,
	deselectAll,
	dissolveSelection,
	duplicateSelection,
	groupSelection,
	invertSelection,
	joinShapes,
	keySelection,
	nudge,
	pasteSoon,
	selectAll,
	selectConnected,
	selectUnderPointer,
	splitShapes,
	stepFrame,
	subdivideSelection,
	toggleEditing,
	togglePlaying,
	ungroupSelection,
	weldSelection,
} from "./commands";
import { openDocFromFile, saveDocToFile } from "./persistence";
import { editor, type TToolId } from "./store";
import { TOOLS, toolOf } from "./tools";
import { fitArtboard, spaceGesture, zoomIn, zoomOut, zoomToActualSize } from "./view";

const step = (dx: number, dy: number) => () => {
	const { preferences } = editor();
	const size = preferences.snapsToGrid ? preferences.gridSize : 1;
	nudge(dx * size, dy * size);
};

interface IShortcut {
	hotkey: Hotkey;
	callback: () => void;
	options: { preventDefault?: boolean; meta: { name: string; group: string } };
}

/** Every shortcut that is a command: a key, what it does, and its name and group for people. */
const shortcuts = (): IShortcut[] => [
	...TOOLS.map((tool) => ({
		hotkey: tool.key as "V",
		callback: () => {
			const state = editor();
			toolOf(state.tool).onCancel?.();
			state.setTool(tool.id as TToolId);
		},
		options: { meta: { name: `${tool.name} tool`, group: "Tools" } },
	})),
	{
		hotkey: "Mod+Z",
		callback: () => editor().undo(),
		options: { meta: { name: "Undo", group: "Edit" } },
	},
	{
		hotkey: "Mod+Shift+Z",
		callback: () => editor().redo(),
		options: { meta: { name: "Redo", group: "Edit" } },
	},
	{
		hotkey: "Mod+Y",
		callback: () => editor().redo(),
		options: { meta: { name: "Redo", group: "Edit" } },
	},
	{
		hotkey: "Mod+C",
		callback: copySelection,
		options: { meta: { name: "Copy", group: "Edit" } },
	},
	{
		hotkey: "Mod+X",
		callback: cutSelection,
		options: { meta: { name: "Cut", group: "Edit" } },
	},
	{
		hotkey: "Mod+V",
		callback: pasteSoon,
		// The browser's own paste must still happen: it's what hands over an SVG or a picture.
		options: { preventDefault: false, meta: { name: "Paste", group: "Edit" } },
	},
	{
		hotkey: "Mod+D",
		callback: duplicateSelection,
		options: { meta: { name: "Duplicate", group: "Edit" } },
	},
	{
		hotkey: "Delete",
		callback: () => {
			if (!deleteSelectedKeys()) {
				deleteSelection();
			}
		},
		options: { meta: { name: "Delete", group: "Edit" } },
	},
	{
		hotkey: "Backspace",
		callback: () => {
			if (!deleteSelectedKeys()) {
				deleteSelection();
			}
		},
		options: { meta: { name: "Delete", group: "Edit" } },
	},
	{
		hotkey: "Mod+A",
		callback: selectAll,
		options: { meta: { name: "Select all", group: "Select" } },
	},
	{
		hotkey: "Mod+Shift+A",
		callback: deselectAll,
		options: { meta: { name: "Deselect all", group: "Select" } },
	},
	{
		hotkey: "Mod+I",
		callback: invertSelection,
		options: { meta: { name: "Invert the selection", group: "Select" } },
	},
	{
		hotkey: "Mod+L",
		callback: selectConnected,
		options: { meta: { name: "Select what's connected", group: "Select" } },
	},
	{
		hotkey: "Tab",
		callback: toggleEditing,
		options: { meta: { name: "Edit the shape's points, or stop", group: "Select" } },
	},
	{
		hotkey: "Escape",
		// One step back per press: what the tool is doing first, then the selection.
		callback: () => {
			const state = editor();
			if (state.isPlaying) {
				state.setPlaying(false);
			} else if (!toolOf(state.tool).onCancel?.()) {
				if (state.selectedKeyIds.length > 0) {
					state.setSelectedKeyIds([]);
				} else {
					deselect();
				}
			}
		},
		options: { meta: { name: "Cancel, then deselect", group: "Select" } },
	},
	{
		hotkey: "Enter",
		callback: () => {
			toolOf(editor().tool).onConfirm?.();
		},
		options: { meta: { name: "Finish the line being drawn", group: "Tools" } },
	},
	{
		hotkey: "ArrowLeft",
		callback: step(-1, 0),
		options: { meta: { name: "Nudge left", group: "Move" } },
	},
	{
		hotkey: "ArrowRight",
		callback: step(1, 0),
		options: { meta: { name: "Nudge right", group: "Move" } },
	},
	{
		hotkey: "ArrowUp",
		callback: step(0, -1),
		options: { meta: { name: "Nudge up", group: "Move" } },
	},
	{
		hotkey: "ArrowDown",
		callback: step(0, 1),
		options: { meta: { name: "Nudge down", group: "Move" } },
	},
	{
		hotkey: "Shift+ArrowLeft",
		callback: step(-10, 0),
		options: { meta: { name: "Nudge left, ten times as far", group: "Move" } },
	},
	{
		hotkey: "Shift+ArrowRight",
		callback: step(10, 0),
		options: { meta: { name: "Nudge right, ten times as far", group: "Move" } },
	},
	{
		hotkey: "Shift+ArrowUp",
		callback: step(0, -10),
		options: { meta: { name: "Nudge up, ten times as far", group: "Move" } },
	},
	{
		hotkey: "Shift+ArrowDown",
		callback: step(0, 10),
		options: { meta: { name: "Nudge down, ten times as far", group: "Move" } },
	},
	{
		hotkey: "[",
		callback: () => selectUnderPointer(1),
		options: { meta: { name: "Select the next shape below, under the pointer", group: "Select" } },
	},
	{
		hotkey: "]",
		callback: () => selectUnderPointer(-1),
		options: { meta: { name: "Select the next shape above, under the pointer", group: "Select" } },
	},
	{
		hotkey: "Mod+G",
		callback: groupSelection,
		options: { meta: { name: "Group", group: "Arrange" } },
	},
	{
		hotkey: "Mod+Shift+G",
		callback: ungroupSelection,
		options: { meta: { name: "Ungroup", group: "Arrange" } },
	},
	{
		hotkey: "Mod+]",
		callback: () => arrange("forward"),
		options: { meta: { name: "Bring forward", group: "Arrange" } },
	},
	{
		hotkey: "Mod+[",
		callback: () => arrange("backward"),
		options: { meta: { name: "Send backward", group: "Arrange" } },
	},
	{
		hotkey: "Mod+Shift+]",
		callback: () => arrange("front"),
		options: { meta: { name: "Bring to front", group: "Arrange" } },
	},
	{
		hotkey: "Mod+Shift+[",
		callback: () => arrange("back"),
		options: { meta: { name: "Send to back", group: "Arrange" } },
	},
	{
		hotkey: "Mod+J",
		callback: joinShapes,
		options: { meta: { name: "Join shapes into one", group: "Arrange" } },
	},
	{
		hotkey: "Mod+Shift+J",
		callback: splitShapes,
		options: { meta: { name: "Split a shape into its parts", group: "Arrange" } },
	},
	{
		hotkey: "F",
		callback: connectSelection,
		options: { meta: { name: "Connect two selected points", group: "Points" } },
	},
	{
		hotkey: "W",
		callback: weldSelection,
		options: { meta: { name: "Weld points that touch", group: "Points" } },
	},
	{
		hotkey: "U",
		callback: subdivideSelection,
		options: { meta: { name: "Subdivide edges", group: "Points" } },
	},
	{
		hotkey: "X",
		callback: dissolveSelection,
		options: { meta: { name: "Dissolve points", group: "Points" } },
	},
	{
		hotkey: "K",
		callback: keySelection,
		options: { meta: { name: "Keyframe the selection here", group: "Animation" } },
	},
	{
		hotkey: ",",
		callback: () => stepFrame(-1),
		options: { meta: { name: "Previous frame", group: "Animation" } },
	},
	{
		hotkey: ".",
		callback: () => stepFrame(1),
		options: { meta: { name: "Next frame", group: "Animation" } },
	},
	{
		hotkey: "Home",
		callback: () => {
			editor().setPlaying(false);
			editor().setTime(0);
		},
		options: { meta: { name: "Back to the start", group: "Animation" } },
	},
	{
		hotkey: "Mod+0",
		callback: fitArtboard,
		options: { meta: { name: "Fit the artboard", group: "View" } },
	},
	{
		hotkey: "Mod+1",
		callback: zoomToActualSize,
		options: { meta: { name: "Actual size", group: "View" } },
	},
	{
		hotkey: "Mod+=",
		callback: zoomIn,
		options: { meta: { name: "Zoom in", group: "View" } },
	},
	{
		hotkey: "Mod+-",
		callback: zoomOut,
		options: { meta: { name: "Zoom out", group: "View" } },
	},
	{
		hotkey: "Mod+'",
		callback: () => {
			const { preferences, setPreferences } = editor();
			setPreferences({ showsGrid: !preferences.showsGrid });
		},
		options: { meta: { name: "Show or hide the grid", group: "View" } },
	},
	{
		hotkey: "Mod+Shift+H",
		callback: () => {
			const { preferences, setPreferences } = editor();
			setPreferences({ cropsToArtboard: !preferences.cropsToArtboard });
		},
		options: { meta: { name: "Crop to the artboard, as an export does", group: "View" } },
	},
	{
		hotkey: "Mod+S",
		callback: saveDocToFile,
		options: { meta: { name: "Save to file", group: "File" } },
	},
	{
		hotkey: "Mod+O",
		callback: openDocFromFile,
		options: { meta: { name: "Open a file", group: "File" } },
	},
	{
		hotkey: "Mod+E",
		callback: () => editor().setDialog("export"),
		options: { meta: { name: "Export", group: "File" } },
	},
	{
		hotkey: "F1",
		callback: () => editor().setDialog("guide"),
		options: { meta: { name: "Guide", group: "File" } },
	},
	{
		hotkey: "Mod+K",
		callback: () => editor().setDialog("commands"),
		options: { meta: { name: "Search commands, settings and layers", group: "File" } },
	},
	{
		hotkey: "?",
		callback: () => editor().setDialog("keys"),
		options: { meta: { name: "Keys", group: "File" } },
	},
];

export interface ICommand {
	name: string;
	group: string;
	/** The key that does the same, if it has one. */
	hotkey?: string;
	run: () => void;
}

/** The shortcuts as commands, for the command palette: one of each name, with its first key. */
export const shortcutCommands = (): ICommand[] => {
	const commands = new Map<string, ICommand>();
	for (const shortcut of shortcuts()) {
		const { name, group } = shortcut.options.meta;
		if (!commands.has(name)) {
			commands.set(name, { name, group, hotkey: String(shortcut.hotkey), run: shortcut.callback });
		}
	}
	return [...commands.values()];
};

/**
 * The editor's keyboard shortcuts, registered with TanStack Hotkeys. They're listed for
 * people in Help → Keys (`ui/KeysDialog.tsx`), which reads the same registrations.
 *
 * Every one leaves text fields alone (`ignoreInputs`), so Ctrl+C, Ctrl+A and Backspace do
 * what they always do while typing.
 */
export const useShortcuts = () => {
	useHotkeys(shortcuts(), { ignoreInputs: true });

	// Space is held to pan, so it plays and pauses on a tap: let go without having dragged.
	useHotkeys(
		[
			{
				hotkey: "Space",
				callback: () => {
					spaceGesture.downAt = performance.now();
					spaceGesture.hasPanned = false;
				},
				options: {
					requireReset: true,
					meta: { name: "Play or pause (hold and drag: pan)", group: "Animation" },
				},
			},
			{
				hotkey: "Space",
				callback: () => {
					if (!spaceGesture.hasPanned && performance.now() - spaceGesture.downAt < 400) {
						togglePlaying();
					}
				},
				options: { eventType: "keyup" },
			},
		],
		{ ignoreInputs: true },
	);
};
