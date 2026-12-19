import { useEffect, useState } from "react";

import {
	DEFAULT_PATTERN,
	type IPatternOptions,
	makePattern,
	PATTERN_KINDS,
	type TPatternColoring,
	type TPatternKind,
	type TPatternSetting,
} from "#/doc/patterns";
import { insertPattern, patternBox, type TPatternTarget } from "#/editor/patterns";
import { useEditor } from "#/editor/store";

import {
	Button,
	ColorField,
	Dialog,
	Field,
	IconButton,
	SegmentedField,
	SelectField,
	SliderField,
	SwitchField,
} from "./kit";

const KINDS = PATTERN_KINDS.map((kind) => ({ value: kind.id, label: kind.name }));

const COLORINGS: { value: TPatternColoring; label: string }[] = [
	{ value: "gradient", label: "Gradient" },
	{ value: "palette", label: "Mixed" },
	{ value: "facets", label: "Facets" },
];

const TARGETS: { value: TPatternTarget; label: string }[] = [
	{ value: "artboard", label: "Artboard" },
	{ value: "selection", label: "Selection" },
];

/** What Size means for each kind. */
const SIZE_HINTS: Partial<Record<TPatternKind, string>> = {
	stripes: "How wide a stripe is.",
	waves: "How far apart a wave's bends are.",
	peaks: "How far apart the peaks are.",
	steps: "How wide a step is.",
	bubbles: "How large the bubbles are, around this.",
};

/** The most colours a pattern is made from. */
const MOST_COLORS = 6;

const PatternForm = ({ onClose }: { onClose: () => void }) => {
	const palette = useEditor((s) => s.doc.palette);
	const hasSelection = useEditor((s) => s.selection.shapeIds.length > 0);
	const setPreview = useEditor((s) => s.setPreview);
	const [settings, setSettings] = useState(DEFAULT_PATTERN);
	const [target, setTarget] = useState<TPatternTarget>("artboard");
	const [isBehind, setIsBehind] = useState(false);
	const kind = PATTERN_KINDS.find((one) => one.id === settings.kind) ?? PATTERN_KINDS[0];
	const uses = (setting: TPatternSetting) => kind.uses.includes(setting);
	const change = (patch: Partial<typeof settings>) => setSettings({ ...settings, ...patch });
	const optionsNow = (): IPatternOptions => ({ ...settings, box: patternBox(target) });
	// What it would make is drawn on the artwork as the settings change.
	useEffect(() => {
		const made = makePattern({ ...settings, box: patternBox(target) });
		setPreview({ ...made, isBehind });
		return () => setPreview(null);
	}, [settings, target, isBehind, setPreview]);
	const isMesh = kind.family === "mesh";
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			title="Generate pattern"
			showsArtwork
			closeLabel="Cancel"
			confirm={{
				label: "Add",
				onConfirm: () => insertPattern(optionsNow(), isBehind),
			}}
		>
			<SelectField
				label="Pattern"
				hint="A mesh is one shape with a surface for each cell, so it takes facets and lights. Waves, peaks, steps and bubbles are several shapes in a group."
				value={settings.kind}
				options={KINDS}
				onChange={(value) => change({ kind: value })}
			/>

			<SegmentedField
				label="Fills"
				hint="The whole artboard, or the box around what's selected."
				value={hasSelection ? target : "artboard"}
				options={TARGETS.map((one) => ({
					...one,
					disabled: one.value === "selection" && !hasSelection,
				}))}
				onChange={setTarget}
			/>

			{uses("size") && (
				<SliderField
					label="Size"
					hint={SIZE_HINTS[settings.kind] ?? "How large a cell is."}
					value={settings.size}
					min={6}
					max={300}
					step={1}
					suffix="px"
					onChange={(size) => change({ size })}
				/>
			)}

			{uses("count") && (
				<SliderField
					label={kind.countName ?? "Count"}
					value={settings.count}
					min={settings.kind === "rays" ? 3 : 1}
					max={settings.kind === "bubbles" ? 300 : settings.kind === "rays" ? 72 : 16}
					step={1}
					onChange={(count) => change({ count })}
				/>
			)}

			{uses("stray") && (
				<SliderField
					label="Irregular"
					hint="How far from even it strays: 0% is a strict grid."
					value={Math.round(settings.stray * 100)}
					min={0}
					max={100}
					step={1}
					suffix="%"
					onChange={(value) => change({ stray: value / 100 })}
				/>
			)}

			{uses("height") && (
				<SliderField
					label="Height"
					hint="How much each layer rises and falls."
					value={Math.round(settings.height * 100)}
					min={0}
					max={100}
					step={1}
					suffix="%"
					onChange={(value) => change({ height: value / 100 })}
				/>
			)}

			{uses("coloring") && (
				<SegmentedField
					label="Coloring"
					hint="Gradient lays the colors across the cells. Mixed deals each cell one of them. Facets shades the first color by a light, which a shape can be."
					value={settings.coloring}
					options={COLORINGS}
					onChange={(coloring) => change({ coloring })}
				/>
			)}

			{(uses("angle") || (isMesh && settings.coloring === "gradient")) && (
				<SliderField
					label="Angle"
					hint="Which way the colors run, and the stripes with them."
					value={settings.angle}
					min={-180}
					max={180}
					step={1}
					suffix="°"
					onChange={(angle) => change({ angle })}
				/>
			)}

			{isMesh && (
				<SwitchField
					label="Cell lines"
					hint="Draws the lines between the cells."
					checked={settings.hasLines}
					onChange={(hasLines) => change({ hasLines })}
				/>
			)}

			{settings.colors.map((color, index) => (
				<ColorField
					// biome-ignore lint/suspicious/noArrayIndexKey: the colours are a list by place, with nothing else to tell two apart
					key={index}
					label={`Color ${index + 1}`}
					value={color}
					swatches={palette}
					action={
						<IconButton
							icon="trash"
							label={`Remove color ${index + 1}`}
							size="sm"
							disabled={settings.colors.length <= 1}
							onClick={() =>
								change({ colors: settings.colors.filter((_, other) => other !== index) })
							}
						/>
					}
					onChange={(next) =>
						change({ colors: settings.colors.map((old, other) => (other === index ? next : old)) })
					}
				/>
			))}

			<Field label="">
				<Button
					size="sm"
					icon="plus"
					disabled={settings.colors.length >= MOST_COLORS}
					onClick={() =>
						change({ colors: [...settings.colors, settings.colors.at(-1) ?? "#ffffff"] })
					}
				>
					Add color
				</Button>
			</Field>

			<Field label="Throw" hint="Another throw of the same settings.">
				<Button size="sm" icon="dice" onClick={() => change({ seed: settings.seed + 1 })}>
					Shuffle
				</Button>
			</Field>

			<SwitchField
				label="Behind"
				hint="Puts it under everything else, as a background. Off, it goes on top."
				checked={isBehind}
				onChange={setIsBehind}
			/>
		</Dialog>
	);
};

/** Object → Generate pattern: a mesh, layers or strewn shapes from settings, shown on the artwork first. */
export const PatternDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "pattern");
	const setDialog = useEditor((s) => s.setDialog);
	// Mounted only while open, so it starts from the same values every time.
	return isOpen ? <PatternForm onClose={() => setDialog(null)} /> : null;
};
