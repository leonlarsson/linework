import type { TDots, TGlow, TKeyValue, TPaint, TStamps, TStroke } from "#/doc/schema";
import { profileIdOf, type TWidthStop, WIDTH_PROFILES } from "#/doc/widthProfile";
import { useEditor } from "#/editor/store";

import { KeyButton } from "./KeyButton";
import {
	ColorField,
	More,
	Section,
	SegmentedField,
	SelectField,
	SliderField,
	SwitchField,
	VectorField,
} from "./kit";
import { PaintField } from "./PaintField";
import { WidthProfileField } from "./WidthProfileField";

/** The look being edited: a shape's (or several shapes'), or the brush new shapes are drawn with. */
export interface ILook {
	stroke: TStroke;
	fill: TPaint | null;
	glow: TGlow;
	dots: TDots;
	stamps: TStamps;
}

export interface ILookTarget {
	look: ILook;
	/** Changes the look in place. `coalesce` names the control, so one drag is one undo step. */
	change: (recipe: (look: ILook) => void, coalesce: string) => void;
	/**
	 * Sets an animatable property (see `ANIMATABLE`): as a keyframe where the shapes have
	 * keyframes for it. The brush has no keyframes and just changes.
	 */
	setAnimatable: (property: string, value: TKeyValue, recipe: (look: ILook) => void) => void;
	/** Takes a property's keyframes away, as part of the change named by `coalesce`. */
	clearAnimatable: (property: string, coalesce: string) => void;
	/** The shapes whose look this is, for keyframe buttons; empty for the brush. */
	shapeIds: string[];
	swatches: string[];
	/** Tells the sections of one inspector from another's, for remembering which are folded. */
	idPrefix: string;
}

interface ILookSectionProps {
	target: ILookTarget;
}

const keyButton = (target: ILookTarget, property: string | string[], name: string) =>
	target.shapeIds.length > 0 ? (
		<KeyButton shapeIds={target.shapeIds} property={property} name={name} />
	) : undefined;

interface ITrimFieldProps extends ILookSectionProps {
	hint: string;
	disabled: boolean;
}

/**
 * The part of the line that's drawn, as shares of its length: one setting of the line, shown
 * with its stroke and with its stamps, which it trims alike.
 */
export const TrimField = ({ target, hint, disabled }: ITrimFieldProps) => {
	const { stroke } = target.look;
	return (
		<VectorField
			label="Trim"
			labels={["S", "E"]}
			hint={hint}
			disabled={disabled}
			value={[Math.round(stroke.trimStart * 100), Math.round(stroke.trimEnd * 100)]}
			min={0}
			max={100}
			step={1}
			suffix="%"
			action={keyButton(target, ["trimStart", "trimEnd"], "trim")}
			onChange={([start, end]) => {
				if (start / 100 !== stroke.trimStart) {
					target.setAnimatable("trimStart", start / 100, (look) => {
						look.stroke.trimStart = start / 100;
					});
				}
				if (end / 100 !== stroke.trimEnd) {
					target.setAnimatable("trimEnd", end / 100, (look) => {
						look.stroke.trimEnd = end / 100;
					});
				}
			}}
		/>
	);
};

export const StrokeSection = ({ target }: ILookSectionProps) => {
	const { stroke } = target.look;
	return (
		<Section
			title="Stroke"
			icon="spline"
			id={`${target.idPrefix}-stroke`}
			toggle={{
				checked: stroke.enabled,
				onChange: (enabled) =>
					target.change((look) => {
						look.stroke.enabled = enabled;
					}, "stroke-enabled"),
			}}
		>
			<PaintField
				label="Paint"
				value={stroke.paint}
				isForStroke
				disabled={!stroke.enabled}
				swatches={target.swatches}
				action={keyButton(target, "strokePaint", "stroke color")}
				onChange={(paint) => {
					if (
						!paint ||
						(paint.kind !== "solid" && paint.kind !== "linear" && paint.kind !== "radial")
					) {
						return;
					}
					target.setAnimatable("strokePaint", paint, (look) => {
						look.stroke.paint = paint;
					});
				}}
			/>

			<SliderField
				label="Width"
				disabled={!stroke.enabled}
				value={stroke.width}
				min={0}
				max={40}
				step={0.25}
				action={keyButton(target, "strokeWidth", "stroke width")}
				onChange={(width) =>
					target.setAnimatable("strokeWidth", width, (look) => {
						look.stroke.width = width;
					})
				}
			/>

			<SelectField
				label="Profile"
				hint="How the width changes along each line, from its start to its end."
				disabled={!stroke.enabled}
				value={profileIdOf(stroke.widthProfile)}
				options={[
					...WIDTH_PROFILES.map((profile) => ({ value: profile.id, label: profile.label })),
					{ value: "custom", label: "Custom" },
				]}
				onChange={(id) => {
					const picked = WIDTH_PROFILES.find((profile) => profile.id === id);
					if (id === "custom") {
						// Starts from one width, with its two ends to drag.
						if (stroke.widthProfile.length === 0) {
							target.change((look) => {
								look.stroke.widthProfile = [
									[0, 1],
									[1, 1],
								];
							}, "stroke-profile-preset");
						}
					} else if (picked) {
						target.change((look) => {
							look.stroke.widthProfile = picked.stops.map((stop): TWidthStop => [...stop]);
						}, "stroke-profile-preset");
					}
				}}
			/>

			{stroke.widthProfile.length > 0 && (
				<WidthProfileField
					label="Profile shape"
					hint="Drag a handle to move a stop or change the width there. Click the shape to add a stop, double-click a handle to remove it."
					disabled={!stroke.enabled}
					value={stroke.widthProfile}
					onGrab={() => useEditor.getState().endCoalescing()}
					onChange={(stops) =>
						target.change((look) => {
							look.stroke.widthProfile = stops;
						}, "stroke-profile")
					}
				/>
			)}

			<SliderField
				label="Dash length"
				disabled={!stroke.enabled}
				value={stroke.dashLength}
				min={0}
				max={80}
				step={0.5}
				hint={stroke.dashLength === 0 ? "0 draws a solid line." : undefined}
				onChange={(dashLength) =>
					target.change((look) => {
						look.stroke.dashLength = dashLength;
					}, "stroke-dash")
				}
			/>

			{stroke.dashLength > 0 && (
				<>
					<SliderField
						label="Dash gap"
						disabled={!stroke.enabled}
						value={stroke.dashGap}
						min={0}
						max={80}
						step={0.5}
						hint={stroke.dashGap === 0 ? "0 matches the dash length." : undefined}
						onChange={(dashGap) =>
							target.change((look) => {
								look.stroke.dashGap = dashGap;
							}, "stroke-gap")
						}
					/>

					<SliderField
						label="Dash offset"
						disabled={!stroke.enabled}
						value={stroke.dashOffset}
						min={-200}
						max={200}
						step={0.5}
						action={keyButton(target, "dashOffset", "dash offset")}
						onChange={(dashOffset) =>
							target.setAnimatable("dashOffset", dashOffset, (look) => {
								look.stroke.dashOffset = dashOffset;
							})
						}
					/>
				</>
			)}

			<TrimField
				target={target}
				hint="Only the stroke between the start and the end is drawn, as shares of its length."
				disabled={!stroke.enabled}
			/>

			<More id={`${target.idPrefix}-stroke-more`}>
				<SegmentedField
					label="Cap"
					disabled={!stroke.enabled}
					value={stroke.cap}
					options={[
						{ value: "butt", label: "Butt" },
						{ value: "round", label: "Round" },
						{ value: "square", label: "Square" },
					]}
					onChange={(cap) =>
						target.change((look) => {
							look.stroke.cap = cap;
						}, "stroke-cap")
					}
				/>

				<SegmentedField
					label="Join"
					disabled={!stroke.enabled}
					value={stroke.join}
					options={[
						{ value: "miter", label: "Miter" },
						{ value: "round", label: "Round" },
						{ value: "bevel", label: "Bevel" },
					]}
					onChange={(join) =>
						target.change((look) => {
							look.stroke.join = join;
						}, "stroke-join")
					}
				/>
			</More>
		</Section>
	);
};

export const FillSection = ({ target }: ILookSectionProps) => {
	const { fill } = target.look;
	return (
		<Section title="Fill" icon="surface" id={`${target.idPrefix}-fill`}>
			<PaintField
				label="Paint"
				value={fill}
				swatches={target.swatches}
				action={fill ? keyButton(target, "fill", "fill") : undefined}
				onChange={(paint) => {
					if (paint) {
						target.setAnimatable("fill", paint, (look) => {
							look.fill = paint;
						});
						return;
					}
					// No fill has nothing to animate: its keyframes go with it.
					target.change((look) => {
						look.fill = null;
					}, "fill-paint");
					target.clearAnimatable("fill", "look-fill-paint");
				}}
			/>
		</Section>
	);
};

export const GlowSection = ({ target }: ILookSectionProps) => {
	const { glow } = target.look;
	return (
		<Section
			title="Glow"
			icon="glow"
			id={`${target.idPrefix}-glow`}
			toggle={{
				checked: glow.enabled,
				onChange: (enabled) =>
					target.change((look) => {
						look.glow.enabled = enabled;
					}, "glow-enabled"),
			}}
		>
			<SliderField
				label="Radius"
				value={glow.radius}
				min={0}
				max={80}
				step={0.5}
				disabled={!glow.enabled}
				action={keyButton(target, "glowRadius", "glow radius")}
				onChange={(radius) =>
					target.setAnimatable("glowRadius", radius, (look) => {
						look.glow.radius = radius;
					})
				}
			/>

			<SliderField
				label="Strength"
				value={Math.round(glow.strength * 100)}
				min={0}
				max={300}
				step={5}
				suffix="%"
				disabled={!glow.enabled}
				action={keyButton(target, "glowStrength", "glow strength")}
				onChange={(value) =>
					target.setAnimatable("glowStrength", value / 100, (look) => {
						look.glow.strength = value / 100;
					})
				}
			/>

			<SwitchField
				label="Use shape colors"
				checked={glow.color === null}
				disabled={!glow.enabled}
				hint={glow.color === null ? "Each part glows in its own color." : undefined}
				onChange={(own) =>
					target.change((look) => {
						look.glow.color = own ? null : "#2ff0b4";
					}, "glow-own")
				}
			/>

			{glow.color !== null && (
				<ColorField
					label="Glow color"
					value={glow.color}
					swatches={target.swatches}
					disabled={!glow.enabled}
					onChange={(color) =>
						target.change((look) => {
							look.glow.color = color;
						}, "glow-color")
					}
				/>
			)}
		</Section>
	);
};

export const DotsSection = ({ target }: ILookSectionProps) => {
	const { dots } = target.look;
	return (
		<Section
			title="Dots"
			icon="dot"
			id={`${target.idPrefix}-dots`}
			toggle={{
				checked: dots.enabled,
				onChange: (enabled) =>
					target.change((look) => {
						look.dots.enabled = enabled;
					}, "dots-enabled"),
			}}
		>
			<SelectField
				label="Placement"
				value={dots.placement}
				disabled={!dots.enabled}
				options={[
					{ value: "everyPoint", label: "Every point" },
					{ value: "lineEnds", label: "Line ends" },
					{ value: "markedPoints", label: "Marked points" },
				]}
				onChange={(placement) =>
					target.change((look) => {
						look.dots.placement = placement;
					}, "dots-placement")
				}
			/>

			<SelectField
				label="Shape"
				value={dots.shape}
				disabled={!dots.enabled}
				options={[
					{ value: "circle", label: "Circle" },
					{ value: "ring", label: "Ring" },
					{ value: "square", label: "Square" },
					{ value: "diamond", label: "Diamond" },
					{ value: "cross", label: "Cross" },
				]}
				onChange={(shape) =>
					target.change((look) => {
						look.dots.shape = shape;
					}, "dots-shape")
				}
			/>

			<SliderField
				label="Size"
				value={dots.size}
				min={0.5}
				max={60}
				step={0.5}
				disabled={!dots.enabled}
				action={keyButton(target, "dotSize", "dot size")}
				onChange={(size) =>
					target.setAnimatable("dotSize", size, (look) => {
						look.dots.size = size;
					})
				}
			/>

			<SwitchField
				label="Use stroke color"
				checked={dots.color === null}
				disabled={!dots.enabled}
				onChange={(own) =>
					target.change((look) => {
						look.dots.color = own ? null : "#ffffff";
					}, "dots-own")
				}
			/>

			{dots.color !== null && (
				<ColorField
					label="Dot color"
					value={dots.color}
					swatches={target.swatches}
					disabled={!dots.enabled}
					onChange={(color) =>
						target.change((look) => {
							look.dots.color = color;
						}, "dots-color")
					}
				/>
			)}
		</Section>
	);
};
