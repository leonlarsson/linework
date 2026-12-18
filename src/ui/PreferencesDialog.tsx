import { ask } from "#/editor/ask";
import { DEFAULT_PREFERENCES, type IPreferences, useEditor } from "#/editor/store";

import { type ISettingsPage, NumberField, SettingsDialog, SwitchField } from "./kit";

type TKey = keyof IPreferences;

/** The preferences on each page, for resetting a page. */
const START: TKey[] = ["opensNewOnStart", "savesToSameFile"];
const CANVAS: TKey[] = [
	"showsGrid",
	"gridSize",
	"snapsToGrid",
	"snapsToPoints",
	"selectsOnClick",
	"cropsToArtboard",
	"showsPixels",
	"showsOutlines",
];
const PLAYBACK: TKey[] = ["playsInFrames", "lengthStretchesKeys"];
const PANELS: TKey[] = [
	"showsLayers",
	"showsInspector",
	"showsTimeline",
	"sidePanelWidth",
	"layersHeight",
	"timelineHeight",
	"isLayersFolded",
	"isTimelineFolded",
	"inspectorTab",
	"timelineShowsAll",
];

/**
 * Edit → Preferences: how the editor behaves for you, saved in this browser for every
 * document and never in one. Each is also where it's used (the options bar, the View menu);
 * here they're all in one place, to search and to put back.
 */
export const PreferencesDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "preferences");
	const setDialog = useEditor((s) => s.setDialog);
	const preferences = useEditor((s) => s.preferences);
	const setPreferences = useEditor((s) => s.setPreferences);

	const isChanged = (keys: TKey[]) =>
		keys.some((key) => preferences[key] !== DEFAULT_PREFERENCES[key]);
	const reset = (keys: TKey[]) =>
		setPreferences(Object.fromEntries(keys.map((key) => [key, DEFAULT_PREFERENCES[key]])));
	const pageReset = (keys: TKey[]) => ({ isChanged: isChanged(keys), onReset: () => reset(keys) });
	const toggle = (key: TKey, label: string, hint: string, keywords?: string) => ({
		label,
		keywords,
		field: (
			<SwitchField
				label={label}
				checked={preferences[key] === true}
				hint={hint}
				onChange={(checked) => setPreferences({ [key]: checked })}
			/>
		),
	});
	const size = (key: TKey, label: string, min: number, max: number, keywords?: string) => ({
		label,
		keywords,
		field: (
			<NumberField
				label={label}
				value={Number(preferences[key])}
				min={min}
				max={max}
				suffix="px"
				onChange={(value) => setPreferences({ [key]: Math.round(value) })}
			/>
		),
	});

	const pages: ISettingsPage[] = [
		{
			id: "start",
			label: "General",
			reset: pageReset(START),
			groups: [
				{
					title: "On start",
					rows: [
						toggle(
							"opensNewOnStart",
							"Show New document",
							"Opens the New document window every time the app starts, instead of going straight to the last document.",
							"start launch open welcome recent templates",
						),
					],
				},
				{
					title: "Saving",
					rows: [
						toggle(
							"savesToSameFile",
							"Save to the same file",
							"Save writes back to the file a document was opened from or last saved to, in browsers that can write to files. Off, Save always downloads a copy.",
							"save file download copy overwrite disk ctrl+s",
						),
					],
				},
			],
		},
		{
			id: "canvas",
			label: "Canvas",
			reset: pageReset(CANVAS),
			groups: [
				{
					title: "Grid",
					rows: [
						toggle(
							"showsGrid",
							"Show grid",
							"Draws the grid over the canvas.",
							"dots lines guides",
						),
						size("gridSize", "Grid size", 1, 512, "spacing step cell"),
					],
				},
				{
					title: "Snapping",
					rows: [
						toggle(
							"snapsToGrid",
							"Snap to grid",
							"Points and shapes land on the grid as you draw and drag.",
							"align magnet",
						),
						toggle(
							"snapsToPoints",
							"Snap to points and lines",
							"Points land on other points and edges nearby.",
							"align magnet edges",
						),
					],
				},
				{
					title: "Select tool",
					rows: [
						toggle(
							"selectsOnClick",
							"Auto-select",
							"A press on the canvas selects what's under it. Off, it moves what's already selected wherever it lands, and Ctrl selects for one press.",
							"click pick layer drag move",
						),
					],
				},
				{
					title: "View",
					rows: [
						toggle(
							"cropsToArtboard",
							"Crop to artboard",
							"Hides everything outside the artboard, as an export does.",
							"clip hide outside",
						),
						toggle(
							"showsPixels",
							"Pixel preview",
							"Shows the artboard at its real pixel size, unsmoothed.",
							"pixels raster sprite",
						),
						toggle(
							"showsOutlines",
							"Outline view",
							"Draws every path as a thin line with nothing filled.",
							"wireframe lines fills off",
						),
					],
				},
			],
		},
		{
			id: "playback",
			label: "Playback",
			reset: pageReset(PLAYBACK),
			groups: [
				{
					title: "Timeline",
					rows: [
						toggle(
							"playsInFrames",
							"Play in whole frames",
							"Plays at the document's frame rate, as a GIF or sprite sheet will look, instead of as smoothly as the screen can.",
							"fps frame rate smooth preview animation",
						),
						toggle(
							"lengthStretchesKeys",
							"Stretch keyframes with length",
							"Changing the loop's length moves every keyframe with it, so the animation slows down or speeds up. Off, keyframes keep their times.",
							"length duration speed slow fast keyframes stretch retime",
						),
					],
				},
			],
		},
		{
			id: "panels",
			label: "Panels",
			reset: pageReset(PANELS),
			groups: [
				{
					title: "Shown",
					rows: [
						toggle("showsLayers", "Layers", "Shows the layers list.", "show hide panel list"),
						toggle("showsInspector", "Inspector", "Shows the settings panel.", "show hide panel"),
						toggle("showsTimeline", "Timeline", "Shows the timeline.", "show hide panel animation"),
					],
				},
				{
					title: "Sizes",
					rows: [
						size("sidePanelWidth", "Side panel width", 220, 640, "resize layers inspector"),
						size("layersHeight", "Layers height", 80, 900, "resize"),
						size("timelineHeight", "Timeline height", 80, 700, "resize"),
					],
				},
			],
		},
	];

	const all = [...START, ...CANVAS, ...PLAYBACK, ...PANELS];
	return (
		<SettingsDialog
			open={isOpen}
			onOpenChange={(open) => setDialog(open ? "preferences" : null)}
			title="Preferences"
			searchLabel="Search preferences"
			pages={pages}
			note="Saved in this browser for every document."
			resetAll={{
				label: "Reset all",
				isChanged: isChanged(all),
				onReset: () =>
					ask({
						title: "Reset all preferences?",
						description:
							"Every preference goes back to its default. Your documents aren't touched.",
						confirmLabel: "Reset",
						onConfirm: () => reset(all),
					}),
			}}
		/>
	);
};
