import { type ReactNode, useState } from "react";

import { mainColorOf, paintToCss } from "#/doc/paint";
import type { TGradientStop, TPaint, TPaintKind } from "#/doc/schema";
import { mixColors, withAlpha } from "#/lib/color";

import {
	Button,
	ColorField,
	ColorSwatch,
	Field,
	IconButton,
	SegmentedField,
	SelectField,
	SliderField,
	SwitchField,
	VectorField,
} from "./kit";

import styles from "./PaintField.module.css";

type TChoice = TPaintKind | "none";

const CHOICES: { value: TChoice; label: string }[] = [
	{ value: "none", label: "None" },
	{ value: "solid", label: "Colour" },
	{ value: "linear", label: "Linear gradient" },
	{ value: "radial", label: "Radial gradient" },
	{ value: "dots", label: "Halftone dots" },
	{ value: "hatch", label: "Hatch lines" },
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
	const span = from && from.kind !== "solid" ? from.span : "surface";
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
	}
};

interface IGradientStopsProps {
	stops: TGradientStop[];
	onChange: (stops: TGradientStop[]) => void;
	swatches?: string[];
}

/** A gradient's colours: a strip with a swatch per stop; the picked stop's colour and place below. */
const GradientStops = ({ stops, onChange, swatches }: IGradientStopsProps) => {
	const [picked, setPicked] = useState(0);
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
	return (
		<>
			<div className={styles.stops}>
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

				<IconButton icon="plus" label="Add a colour stop" size="sm" onClick={add} />

				<IconButton
					icon="trash"
					label="Remove the picked stop"
					size="sm"
					disabled={stops.length <= 2}
					onClick={() => {
						onChange(stops.filter((_, i) => i !== index));
						setPicked(Math.max(index - 1, 0));
					}}
				/>
			</div>

			<ColorField
				label="Stop colour"
				value={stop.color}
				swatches={swatches}
				onChange={(color) => setStop({ color })}
			/>

			<SliderField
				label="Stop place"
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
	/** Shown next to the colour of a solid paint: its keyframe button. */
	colorAction?: ReactNode;
}

/** Picks what something is painted with: a colour, a gradient, a pattern, or nothing. */
export const PaintField = ({
	label,
	value,
	onChange,
	isForStroke = false,
	fallbackColor = "#2ff0b4",
	swatches,
	colorAction,
}: IPaintFieldProps) => {
	const choices = isForStroke
		? CHOICES.filter((choice) => ["solid", "linear", "radial"].includes(choice.value))
		: CHOICES;
	const spanField = value && value.kind !== "solid" && !isForStroke && (
		<SegmentedField
			label="Spans"
			value={value.span}
			options={[
				{ value: "surface", label: "Each surface" },
				{ value: "shape", label: "Whole shape" },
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
				onChange={(kind) =>
					onChange(kind === "none" ? null : paintOfKind(kind, value, fallbackColor))
				}
			/>

			{value?.kind === "solid" && (
				<ColorField
					label="Colour"
					value={value.color}
					swatches={swatches}
					action={colorAction}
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
						label="Direction"
						value={value.gradientAngle}
						min={-180}
						max={180}
						step={1}
						suffix="°"
						onChange={(gradientAngle) => onChange({ ...value, gradientAngle })}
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
						label="Centre"
						value={[
							Math.round(value.gradientCenter[0] * 100),
							Math.round(value.gradientCenter[1] * 100),
						]}
						step={1}
						suffix="%"
						onChange={([x, y]) => onChange({ ...value, gradientCenter: [x / 100, y / 100] })}
					/>

					<SliderField
						label="Reach"
						value={Math.round(value.gradientRadius * 100)}
						min={1}
						max={200}
						step={1}
						suffix="%"
						onChange={(reach) => onChange({ ...value, gradientRadius: reach / 100 })}
					/>
				</>
			)}

			{(value?.kind === "dots" || value?.kind === "hatch") && (
				<>
					<ColorField
						label={value.kind === "dots" ? "Dot colour" : "Line colour"}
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
							label="Behind it"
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
						label="Shrink towards"
						value={value.fadeAngle}
						min={-180}
						max={180}
						step={1}
						suffix="°"
						onChange={(fadeAngle) => onChange({ ...value, fadeAngle })}
					/>

					<SliderField
						label="Grid turn"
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

			{spanField}
		</>
	);
};
