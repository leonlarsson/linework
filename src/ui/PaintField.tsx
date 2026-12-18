import type { ReactNode } from "react";

import { mainColorOf, paintToCss } from "#/doc/paint";
import type { TGradientStop, TPaint, TPaintKind } from "#/doc/schema";
import { useEditor } from "#/editor/store";
import { mixColors, withAlpha } from "#/lib/color";

import {
	Button,
	ColorField,
	ColorSwatch,
	Field,
	IconButton,
	NumberField,
	SegmentedField,
	SelectField,
	SliderField,
	SwitchField,
	useFieldFilter,
	VectorField,
} from "./kit";

import styles from "./PaintField.module.css";

type TChoice = TPaintKind | "none";

const CHOICES: { value: TChoice; label: string }[] = [
	{ value: "none", label: "None" },
	{ value: "solid", label: "Solid color" },
	{ value: "linear", label: "Linear gradient" },
	{ value: "radial", label: "Radial gradient" },
	{ value: "dots", label: "Halftone dots" },
	{ value: "hatch", label: "Hatch" },
	{ value: "grain", label: "Grain" },
];

/** A paint of another kind that keeps the look as close as it can: the same main colour. */
const paintOfKind = (kind: TPaintKind, from: TPaint | null, fallback: string): TPaint => {
	const color = from ? mainColorOf(from) : fallback;
	const stops: TGradientStop[] =
		from && (from.kind === "linear" || from.kind === "radial")
			? from.stops
			: [
					{ offset: 0, color },
					{ offset: 1, color: withAlpha(color, 0) },
				];
	const span = from && "span" in from ? from.span : "surface";
	switch (kind) {
		case "solid":
			return { kind, color };
		case "linear":
			return { kind, stops, gradientAngle: 90, span };
		case "radial":
			return { kind, stops, gradientCenter: [0.5, 0.5], gradientRadius: 0.6, span };
		case "dots":
			return {
				kind,
				color,
				backgroundColor: null,
				dotSpacing: 8,
				dotSizeShare: 0.7,
				dotSizeShareAtEnd: 0.1,
				fadeAngle: 90,
				gridAngle: 45,
				span,
			};
		case "hatch":
			return {
				kind,
				color,
				backgroundColor: null,
				lineSpacing: 6,
				lineWidth: 1,
				hatchAngle: 45,
				isCrossed: false,
				span,
			};
		case "grain":
			return {
				kind,
				color,
				backgroundColor: null,
				grainSize: 1.5,
				grainStrength: 0.5,
				grainSeed: 1,
			};
	}
};

interface IGradientStopsProps {
	stops: TGradientStop[];
	onChange: (stops: TGradientStop[]) => void;
	swatches?: string[];
}

/** A gradient's colours: a strip with a swatch per stop; the picked stop's colour and place below. */
const GradientStops = ({ stops, onChange, swatches }: IGradientStopsProps) => {
	// The same stop is picked here and on the canvas, where the Gradient tool drags them.
	const picked = useEditor((s) => s.pickedStop);
	const setPicked = useEditor((s) => s.setPickedStop);
	const index = Math.min(picked, stops.length - 1);
	const stop = stops[index];
	const setStop = (changes: Partial<TGradientStop>) =>
		onChange(stops.map((other, i) => (i === index ? { ...other, ...changes } : other)));
	const add = () => {
		// In the widest gap, halfway between its two colours.
		const sorted = stops.map((one, i) => ({ ...one, i })).sort((a, b) => a.offset - b.offset);
		let widest = 0;
		for (let i = 1; i < sorted.length - 1; i++) {
			if (
				sorted[i + 1].offset - sorted[i].offset >
				sorted[widest + 1].offset - sorted[widest].offset
			) {
				widest = i;
			}
		}
		const before = sorted[widest];
		const after = sorted[widest + 1] ?? before;
		onChange([
			...stops,
			{
				offset: (before.offset + after.offset) / 2,
				color: mixColors(before.color, after.color, 0.5),
			},
		]);
		setPicked(stops.length);
	};
	// Searched, the strip shows only when the stops are what's looked for, as a field would.
	const filter = useFieldFilter("Gradient stops");
	return (
		<>
			<div className={styles.stops} hidden={filter.hidden}>
				<div
					className={styles.strip}
					style={{
						background: paintToCss({ kind: "linear", stops, gradientAngle: 0, span: "surface" }),
					}}
				/>

				<div className={styles.thumbs}>
					{stops.map((one, i) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: stops have no ids, and their order only changes by adding and removing
							key={i}
							className={styles.thumb}
							style={{ left: `${one.offset * 100}%` }}
						>
							<ColorSwatch
								color={one.color}
								size={14}
								isSelected={i === index}
								label={`Stop ${i + 1} at ${Math.round(one.offset * 100)}%`}
								onClick={() => setPicked(i)}
							/>
						</span>
					))}
				</div>

				<IconButton icon="plus" label="Add stop" size="sm" onClick={add} />

				<IconButton
					icon="trash"
					label="Remove stop"
					size="sm"
					disabled={stops.length <= 2}
					onClick={() => {
						onChange(stops.filter((_, i) => i !== index));
						setPicked(Math.max(index - 1, 0));
					}}
				/>
			</div>

			<ColorField
				label="Stop color"
				value={stop.color}
				swatches={swatches}
				onChange={(color) => setStop({ color })}
			/>

			<SliderField
				label="Stop position"
				value={Math.round(stop.offset * 100)}
				min={0}
				max={100}
				step={1}
				suffix="%"
				onChange={(value) => setStop({ offset: value / 100 })}
			/>
		</>
	);
};

interface IPaintFieldProps {
	label: string;
	value: TPaint | null;
	onChange: (paint: TPaint | null) => void;
	/** Strokes take colours and gradients only, and always have a paint. */
	isForStroke?: boolean;
	/** The colour a fill starts with when switched on from None. */
	fallbackColor?: string;
	swatches?: string[];
	/** Shown next to the kind of paint: its keyframe button. */
	action?: ReactNode;
	/** What it paints is switched off: the kind and the colour are shown greyed. */
	disabled?: boolean;
}

/** Picks what something is painted with: a colour, a gradient, a pattern, or nothing. */
export const PaintField = ({
	label,
	value,
	onChange,
	isForStroke = false,
	fallbackColor = "#2ff0b4",
	swatches,
	action,
	disabled,
}: IPaintFieldProps) => {
	const choices = isForStroke
		? CHOICES.filter((choice) => ["solid", "linear", "radial"].includes(choice.value))
		: CHOICES;
	const spanField = value && "span" in value && !isForStroke && (
		<SegmentedField
			label="Fit to"
			hint="What the paint is laid across: each surface by itself, or the whole shape."
			value={value.span}
			options={[
				{ value: "surface", label: "Surface" },
				{ value: "shape", label: "Shape" },
			]}
			onChange={(span) => onChange({ ...value, span })}
		/>
	);
	return (
		<>
			<SelectField
				label={label}
				value={(value?.kind ?? "none") as TChoice}
				options={choices}
				disabled={disabled}
				action={action}
				onChange={(kind) =>
					onChange(kind === "none" ? null : paintOfKind(kind, value, fallbackColor))
				}
			/>

			{value?.kind === "solid" && (
				<ColorField
					label="Color"
					value={value.color}
					swatches={swatches}
					disabled={disabled}
					onChange={(color) => onChange({ ...value, color })}
				/>
			)}

			{(value?.kind === "linear" || value?.kind === "radial") && (
				<GradientStops
					stops={value.stops}
					swatches={swatches}
					onChange={(stops) => onChange({ ...value, stops })}
				/>
			)}

			{value?.kind === "linear" && (
				<>
					<SliderField
						label="Angle"
						value={value.gradientAngle}
						min={-180}
						max={180}
						step={1}
						suffix="°"
						// An angle typed here lays it across the whole box again, whatever line was dragged on the canvas.
						onChange={(gradientAngle) => onChange({ ...value, gradientAngle, gradientLine: null })}
					/>

					<Field label="">
						<Button
							size="sm"
							icon="flipH"
							onClick={() =>
								onChange({
									...value,
									stops: value.stops.map((stop) => ({ ...stop, offset: 1 - stop.offset })),
								})
							}
						>
							Reverse
						</Button>
					</Field>
				</>
			)}

			{value?.kind === "radial" && (
				<>
					<VectorField
						label="Center"
						value={[
							Math.round(value.gradientCenter[0] * 100),
							Math.round(value.gradientCenter[1] * 100),
						]}
						step={1}
						suffix="%"
						onChange={([x, y]) => onChange({ ...value, gradientCenter: [x / 100, y / 100] })}
					/>

					<SliderField
						label="Radius"
						value={Math.round(value.gradientRadius * 100)}
						min={1}
						max={200}
						step={1}
						suffix="%"
						onChange={(reach) => onChange({ ...value, gradientRadius: reach / 100 })}
					/>
				</>
			)}

			{(value?.kind === "dots" || value?.kind === "hatch" || value?.kind === "grain") && (
				<>
					<ColorField
						label={
							value.kind === "dots"
								? "Dot color"
								: value.kind === "hatch"
									? "Line color"
									: "Grain color"
						}
						value={value.color}
						swatches={swatches}
						onChange={(color) => onChange({ ...value, color })}
					/>

					<SwitchField
						label="Background"
						checked={value.backgroundColor !== null}
						onChange={(on) => onChange({ ...value, backgroundColor: on ? "#07080b" : null })}
					/>

					{value.backgroundColor !== null && (
						<ColorField
							label="Background color"
							value={value.backgroundColor}
							swatches={swatches}
							onChange={(backgroundColor) => onChange({ ...value, backgroundColor })}
						/>
					)}
				</>
			)}

			{value?.kind === "dots" && (
				<>
					<SliderField
						label="Dot spacing"
						value={value.dotSpacing}
						min={2}
						max={60}
						step={0.5}
						onChange={(dotSpacing) => onChange({ ...value, dotSpacing })}
					/>

					<SliderField
						label="Largest dots"
						value={Math.round(value.dotSizeShare * 100)}
						min={2}
						max={150}
						step={1}
						suffix="%"
						onChange={(share) => onChange({ ...value, dotSizeShare: share / 100 })}
					/>

					<SliderField
						label="Smallest dots"
						value={Math.round(value.dotSizeShareAtEnd * 100)}
						min={0}
						max={150}
						step={1}
						suffix="%"
						onChange={(share) => onChange({ ...value, dotSizeShareAtEnd: share / 100 })}
					/>

					<SliderField
						label="Shrink direction"
						value={value.fadeAngle}
						min={-180}
						max={180}
						step={1}
						suffix="°"
						onChange={(fadeAngle) => onChange({ ...value, fadeAngle })}
					/>

					<SliderField
						label="Grid angle"
						value={value.gridAngle}
						min={0}
						max={90}
						step={1}
						suffix="°"
						onChange={(gridAngle) => onChange({ ...value, gridAngle })}
					/>
				</>
			)}

			{value?.kind === "hatch" && (
				<>
					<SliderField
						label="Line spacing"
						value={value.lineSpacing}
						min={1}
						max={60}
						step={0.5}
						onChange={(lineSpacing) => onChange({ ...value, lineSpacing })}
					/>

					<SliderField
						label="Line width"
						value={value.lineWidth}
						min={0.25}
						max={20}
						step={0.25}
						onChange={(lineWidth) => onChange({ ...value, lineWidth })}
					/>

					<SliderField
						label="Line angle"
						value={value.hatchAngle}
						min={-90}
						max={90}
						step={1}
						suffix="°"
						onChange={(hatchAngle) => onChange({ ...value, hatchAngle })}
					/>

					<SwitchField
						label="Crossed"
						checked={value.isCrossed}
						onChange={(isCrossed) => onChange({ ...value, isCrossed })}
					/>
				</>
			)}

			{value?.kind === "grain" && (
				<>
					<SliderField
						label="Grain size"
						value={value.grainSize}
						min={0.25}
						max={16}
						step={0.25}
						onChange={(grainSize) => onChange({ ...value, grainSize })}
					/>

					<SliderField
						label="Strength"
						hint="How strong the strongest specks are. Most are fainter."
						value={Math.round(value.grainStrength * 100)}
						min={0}
						max={100}
						step={1}
						suffix="%"
						onChange={(strength) => onChange({ ...value, grainStrength: strength / 100 })}
					/>

					<NumberField
						label="Seed"
						hint="Each number gives a different grain, the same every time."
						value={value.grainSeed}
						min={0}
						max={9999}
						step={1}
						onChange={(grainSeed) =>
							onChange({ ...value, grainSeed: Math.round(Math.min(Math.max(grainSeed, 0), 9999)) })
						}
					/>
				</>
			)}

			{spanField}
		</>
	);
};
