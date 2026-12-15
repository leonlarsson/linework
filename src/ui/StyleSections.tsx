import type { TDots, TGlow, TPaint, TStroke } from "#/doc/schema";

import { KeyButton } from "./KeyButton";
import {
	ColorField,
	Hint,
	Section,
	SegmentedField,
	SelectField,
	SliderField,
	Switch,
	SwitchField,
} from "./kit";
import { PaintField } from "./PaintField";

/** The look being edited: a shape's (or several shapes'), or the brush new shapes are drawn with. */
export interface ILook {
	stroke: TStroke;
	fill: TPaint | null;
	glow: TGlow;
	dots: TDots;
}

export interface ILookTarget {
	look: ILook;
	/** Changes the look in place. `coalesce` names the control, so one drag is one undo step. */
	change: (recipe: (look: ILook) => void, coalesce: string) => void;
	/**
	 * Sets an animatable property (see `ANIMATABLE`): as a keyframe where the shapes have
	 * keyframes for it. The brush has no keyframes and just changes.
	 */
	setAnimatable: (property: string, value: number | string, recipe: (look: ILook) => void) => void;
	/** The shapes whose look this is, for keyframe buttons; empty for the brush. */
	shapeIds: string[];
	swatches: string[];
	/** Tells the sections of one inspector from another's, for remembering which are folded. */
	idPrefix: string;
}

interface ILookSectionProps {
	target: ILookTarget;
}

const keyButton = (target: ILookTarget, property: string, name: string) =>
	target.shapeIds.length > 0 ? (
		<KeyButton shapeIds={target.shapeIds} property={property} name={name} />
	) : undefined;

export const StrokeSection = ({ target }: ILookSectionProps) => {
	const { stroke } = target.look;
	return (
		<Section
			title="Stroke"
			icon="spline"
			id={`${target.idPrefix}-stroke`}
			action={
				<Switch
					label="Draw the lines"
					checked={stroke.enabled}
					onChange={(enabled) =>
						target.change((look) => {
							look.stroke.enabled = enabled;
						}, "stroke-enabled")
					}
				/>
			}
		>
			<PaintField
				label="Paint"
				value={stroke.paint}
				isForStroke
				swatches={target.swatches}
				colorAction={keyButton(target, "strokeColor", "stroke colour")}
				onChange={(paint) => {
					if (
						!paint ||
						(paint.kind !== "solid" && paint.kind !== "linear" && paint.kind !== "radial")
					) {
						return;
					}
					if (paint.kind === "solid" && stroke.paint.kind === "solid") {
						target.setAnimatable("strokeColor", paint.color, (look) => {
							look.stroke.paint = paint;
						});
						return;
					}
					target.change((look) => {
						look.stroke.paint = paint;
					}, "stroke-paint");
				}}
			/>

			<SliderField
				label="Width"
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

			<SegmentedField
				label="Ends"
				value={stroke.cap}
				options={[
					{ value: "butt", label: "Flat" },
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
				label="Corners"
				value={stroke.join}
				options={[
					{ value: "miter", label: "Sharp" },
					{ value: "round", label: "Round" },
					{ value: "bevel", label: "Cut" },
				]}
				onChange={(join) =>
					target.change((look) => {
						look.stroke.join = join;
					}, "stroke-join")
				}
			/>

			<SliderField
				label="Dash length"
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
						value={stroke.dashGap}
						min={0}
						max={80}
						step={0.5}
						hint={stroke.dashGap === 0 ? "0 makes the gaps as long as the dashes." : undefined}
						onChange={(dashGap) =>
							target.change((look) => {
								look.stroke.dashGap = dashGap;
							}, "stroke-gap")
						}
					/>

					<SliderField
						label="Dash offset"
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

			<SliderField
				label="Trim start"
				value={Math.round(stroke.trimStart * 100)}
				min={0}
				max={100}
				step={1}
				suffix="%"
				action={keyButton(target, "trimStart", "trim start")}
				onChange={(value) =>
					target.setAnimatable("trimStart", value / 100, (look) => {
						look.stroke.trimStart = value / 100;
					})
				}
			/>

			<SliderField
				label="Trim end"
				value={Math.round(stroke.trimEnd * 100)}
				min={0}
				max={100}
				step={1}
				suffix="%"
				action={keyButton(target, "trimEnd", "trim end")}
				hint="Only the part of the line between the two trims is drawn. Keyframe them to draw a line on."
				onChange={(value) =>
					target.setAnimatable("trimEnd", value / 100, (look) => {
						look.stroke.trimEnd = value / 100;
					})
				}
			/>
		</Section>
	);
};

export const FillSection = ({ target }: ILookSectionProps) => {
	const { fill } = target.look;
	return (
		<Section title="Fill" icon="surface" id={`${target.idPrefix}-fill`}>
			<PaintField
				label="Surfaces"
				value={fill}
				swatches={target.swatches}
				colorAction={keyButton(target, "fillColor", "fill colour")}
				onChange={(paint) => {
					if (paint?.kind === "solid" && fill?.kind === "solid") {
						target.setAnimatable("fillColor", paint.color, (look) => {
							look.fill = paint;
						});
						return;
					}
					target.change((look) => {
						look.fill = paint;
					}, "fill-paint");
				}}
			/>

			<Hint>
				Fills every surface the lines enclose. A surface can have a fill of its own: edit the
				shape's points and click the surface, or pour one in with the Fill surfaces tool.
			</Hint>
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
			action={
				<Switch
					label="Glow"
					checked={glow.enabled}
					onChange={(enabled) =>
						target.change((look) => {
							look.glow.enabled = enabled;
						}, "glow-enabled")
					}
				/>
			}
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
				label="Own colours"
				checked={glow.color === null}
				disabled={!glow.enabled}
				hint={glow.color === null ? "Every part glows in its own colour." : undefined}
				onChange={(own) =>
					target.change((look) => {
						look.glow.color = own ? null : "#2ff0b4";
					}, "glow-own")
				}
			/>

			{glow.color !== null && (
				<ColorField
					label="Glow colour"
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
			defaultOpen={dots.enabled}
			action={
				<Switch
					label="Dots on points"
					checked={dots.enabled}
					onChange={(enabled) =>
						target.change((look) => {
							look.dots.enabled = enabled;
						}, "dots-enabled")
					}
				/>
			}
		>
			<SelectField
				label="On"
				value={dots.placement}
				disabled={!dots.enabled}
				options={[
					{ value: "everyPoint", label: "Every point" },
					{ value: "lineEnds", label: "Line ends" },
					{ value: "markedPoints", label: "Points marked as dots" },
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
				label="Stroke's colour"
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
					label="Dot colour"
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
