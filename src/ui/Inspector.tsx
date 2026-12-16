import { useState } from "react";

import { pointProperty } from "#/doc/animatable";
import { isStraightEdge } from "#/doc/bezier";
import { isPointSmooth } from "#/doc/network";
import { centerOrigin, moveOrigin } from "#/doc/operations";
import { poseShape } from "#/doc/pose";
import type { TBlend, TDoc, TShape } from "#/doc/schema";
import { topologyOf } from "#/doc/topology";
import { changeAnimated, changeShapes } from "#/editor/change";
import {
	applyTransforms,
	connectSelection,
	curveSelection,
	dissolveSelection,
	fanSelection,
	fillSelectedSurfaces,
	flipSelection,
	keyPoints,
	markSelectionAsDots,
	resetTransforms,
	selectAllSurfaces,
	shadeSelectionAsFacets,
	smoothSelection,
	subdivideSelection,
	turnSelection,
	weldSelection,
} from "#/editor/commands";
import { editedShape, type ISelection, selectedShapes, useEditor } from "#/editor/store";
import { pointsOfSelection } from "#/editor/tools/edit";
import { editShape } from "#/editor/tools/shared";

import { EffectsSection } from "./EffectsSection";
import { KeyButton } from "./KeyButton";
import {
	Button,
	ColorField,
	ColorSwatch,
	Field,
	FieldRow,
	Hint,
	IconButton,
	IconButtonGroup,
	NumberField,
	PanelFilter,
	SearchField,
	Section,
	SelectField,
	SliderField,
	SwitchField,
	TextField,
	VectorField,
} from "./kit";
import { PaintField } from "./PaintField";
import {
	DotsSection,
	FillSection,
	GlowSection,
	type ILook,
	type ILookTarget,
	StrokeSection,
} from "./StyleSections";

import styles from "./Inspector.module.css";

const BLENDS: { value: TBlend; label: string }[] = [
	{ value: "normal", label: "Normal" },
	{ value: "add", label: "Add (light on light)" },
	{ value: "screen", label: "Screen" },
	{ value: "multiply", label: "Multiply" },
	{ value: "overlay", label: "Overlay" },
];

const SIZES: { label: string; width: number; height: number }[] = [
	{ label: "32", width: 32, height: 32 },
	{ label: "64", width: 64, height: 64 },
	{ label: "128", width: 128, height: 128 },
	{ label: "256", width: 256, height: 256 },
	{ label: "512", width: 512, height: 512 },
	{ label: "1024", width: 1024, height: 1024 },
	{ label: "1280 × 720", width: 1280, height: 720 },
];

// ---------------------------------------------------------------- the document

const DocumentSections = ({ doc }: { doc: TDoc }) => {
	const commit = useEditor((s) => s.commit);
	const { background } = doc;
	return (
		<>
			<Section title="Artboard" icon="image" id="doc-artboard">
				<TextField
					label="Name"
					value={doc.name}
					onChange={(name) =>
						commit((draft) => {
							draft.name = name.trim() || "Untitled";
						})
					}
				/>

				<VectorField
					label="Size"
					labels={["W", "H"]}
					value={[doc.width, doc.height]}
					min={1}
					max={8192}
					step={1}
					onChange={([width, height]) =>
						commit(
							(draft) => {
								draft.width = Math.max(Math.round(width), 1);
								draft.height = Math.max(Math.round(height), 1);
							},
							{ coalesce: "doc-size" },
						)
					}
				/>

				<SelectField
					label="Preset"
					value={
						SIZES.find((size) => size.width === doc.width && size.height === doc.height)?.label ??
						"custom"
					}
					options={[
						...SIZES.map((size) => ({
							value: size.label,
							label: size.label.includes("×") ? size.label : `${size.label} × ${size.label}`,
						})),
						{ value: "custom", label: "Custom", disabled: true },
					]}
					onChange={(label) => {
						const size = SIZES.find((candidate) => candidate.label === label);
						if (size) {
							commit((draft) => {
								draft.width = size.width;
								draft.height = size.height;
							});
						}
					}}
				/>
			</Section>

			<Section title="Background" icon="layers" id="doc-background">
				<SwitchField
					label="See-through"
					checked={background.isTransparent}
					hint={
						background.isTransparent
							? "Exports keep the background empty. The checks are only shown here."
							: undefined
					}
					onChange={(isTransparent) =>
						commit((draft) => {
							draft.background.isTransparent = isTransparent;
						})
					}
				/>

				<ColorField
					label="Colour"
					value={background.color}
					swatches={doc.palette}
					disabled={background.isTransparent}
					onChange={(color) =>
						commit(
							(draft) => {
								draft.background.color = color;
							},
							{ coalesce: "background-color" },
						)
					}
				/>

				<SelectField
					label="Pattern"
					value={background.pattern}
					disabled={background.isTransparent}
					options={[
						{ value: "none", label: "None" },
						{ value: "grid", label: "Grid" },
						{ value: "dots", label: "Dots" },
						{ value: "hexagons", label: "Hexagons" },
						{ value: "triangles", label: "Triangles" },
					]}
					onChange={(pattern) =>
						commit((draft) => {
							draft.background.pattern = pattern;
						})
					}
				/>

				{background.pattern !== "none" && !background.isTransparent && (
					<>
						<ColorField
							label="Pattern colour"
							value={background.patternColor}
							swatches={doc.palette}
							onChange={(color) =>
								commit(
									(draft) => {
										draft.background.patternColor = color;
									},
									{ coalesce: "pattern-color" },
								)
							}
						/>

						<SliderField
							label="Cell size"
							value={background.patternSize}
							min={4}
							max={128}
							step={1}
							onChange={(size) =>
								commit(
									(draft) => {
										draft.background.patternSize = size;
									},
									{ coalesce: "pattern-size" },
								)
							}
						/>

						<SliderField
							label={background.pattern === "dots" ? "Dot radius" : "Line width"}
							value={background.patternLineWidth}
							min={0.25}
							max={8}
							step={0.25}
							onChange={(width) =>
								commit(
									(draft) => {
										draft.background.patternLineWidth = width;
									},
									{ coalesce: "pattern-width" },
								)
							}
						/>
					</>
				)}
			</Section>

			<Section title="Palette" icon="palette" id="doc-palette">
				<div className={styles.palette}>
					{doc.palette.map((color, index) => (
						<ColorSwatch
							// biome-ignore lint/suspicious/noArrayIndexKey: a palette may hold the same colour twice
							key={index}
							color={color}
							label={`${color}: click to remove from the palette`}
							onClick={() =>
								commit((draft) => {
									draft.palette.splice(index, 1);
								})
							}
						/>
					))}
				</div>

				<ColorField
					label="Add a colour"
					value="#2ff0b4"
					onChange={(color) =>
						commit(
							(draft) => {
								// While the picker is dragged, the colour being added keeps changing.
								if (useEditor.getState().coalesceKey === "palette-add") {
									draft.palette[draft.palette.length - 1] = color;
								} else {
									draft.palette.push(color);
								}
							},
							{ coalesce: "palette-add" },
						)
					}
				/>

				<Hint>The palette is kept with the document and offered wherever a colour is picked.</Hint>
			</Section>
		</>
	);
};

// ---------------------------------------------------------------- one or more shapes

const lookTargetOf = (shown: TShape, shapeIds: string[], swatches: string[]): ILookTarget => ({
	look: shown,
	change: (recipe, coalesce) =>
		changeShapes(shapeIds, (draft) => recipe(draft as ILook), `look-${coalesce}`),
	setAnimatable: (property, value) => changeAnimated(shapeIds, property, value),
	shapeIds,
	swatches,
	idPrefix: "shape",
});

interface IShapeSectionsProps {
	/** The first of the shapes, as its keyframes have it at the playhead. */
	shown: TShape;
	shapeIds: string[];
	doc: TDoc;
}

const TransformSection = ({ shown, shapeIds }: IShapeSectionsProps) => {
	const { transform } = shown;
	return (
		<Section title="Transform" icon="maximize" id="shape-transform">
			<VectorField
				label="Position"
				value={[transform.x, transform.y]}
				step={1}
				action={<KeyButton shapeIds={shapeIds} property={["x", "y"]} name="position" />}
				onChange={([x, y]) => {
					if (x !== transform.x) {
						changeAnimated(shapeIds, "x", x);
					}
					if (y !== transform.y) {
						changeAnimated(shapeIds, "y", y);
					}
				}}
			/>

			<NumberField
				label="Rotation"
				value={transform.rotation}
				step={1}
				suffix="°"
				action={<KeyButton shapeIds={shapeIds} property="rotation" name="rotation" />}
				onChange={(rotation) => changeAnimated(shapeIds, "rotation", rotation)}
			/>

			<VectorField
				label="Scale"
				labels={["W", "H"]}
				value={[Math.round(transform.scaleX * 1000) / 10, Math.round(transform.scaleY * 1000) / 10]}
				step={1}
				suffix="%"
				action={<KeyButton shapeIds={shapeIds} property={["scaleX", "scaleY"]} name="scale" />}
				onChange={([x, y]) => {
					if (x / 100 !== transform.scaleX) {
						changeAnimated(shapeIds, "scaleX", x / 100);
					}
					if (y / 100 !== transform.scaleY) {
						changeAnimated(shapeIds, "scaleY", y / 100);
					}
				}}
			/>

			<VectorField
				label="Origin"
				value={[shown.origin[0], shown.origin[1]]}
				step={1}
				hint="What the shape turns, resizes and mirrors around."
				onChange={(origin) =>
					changeShapes(shapeIds, (draft) => moveOrigin(draft, origin), "origin")
				}
			/>

			<Field label="">
				<IconButtonGroup>
					<IconButton
						icon="flipH"
						label="Flip left to right"
						onClick={() => flipSelection("horizontal")}
					/>

					<IconButton
						icon="flipV"
						label="Flip top to bottom"
						onClick={() => flipSelection("vertical")}
					/>

					<IconButton icon="rotateCcw" label="Turn 90° left" onClick={() => turnSelection(-90)} />

					<IconButton icon="rotateCw" label="Turn 90° right" onClick={() => turnSelection(90)} />
				</IconButtonGroup>
			</Field>

			<Field label="">
				<IconButtonGroup>
					<IconButton
						icon="target"
						label="Put the origin in the middle"
						onClick={() => changeShapes(shapeIds, (draft) => centerOrigin(draft))}
					/>

					<IconButton
						icon="reset"
						label="Reset position, rotation and scale"
						onClick={resetTransforms}
					/>

					<IconButton
						icon="merge"
						label="Apply: work the transform into the points"
						onClick={applyTransforms}
					/>
				</IconButtonGroup>
			</Field>
		</Section>
	);
};

const AppearanceSection = ({ shown, shapeIds }: IShapeSectionsProps) => (
	<Section title="Appearance" icon="sun" id="shape-appearance">
		<SliderField
			label="Opacity"
			value={Math.round(shown.opacity * 100)}
			min={0}
			max={100}
			step={1}
			suffix="%"
			action={<KeyButton shapeIds={shapeIds} property="opacity" name="opacity" />}
			onChange={(value) => changeAnimated(shapeIds, "opacity", value / 100)}
		/>

		<SelectField
			label="Blend"
			value={shown.blend}
			options={BLENDS}
			onChange={(blend) =>
				changeShapes(shapeIds, (draft) => {
					draft.blend = blend;
				})
			}
		/>

		<SliderField
			label="Hue shift"
			value={shown.hueShift}
			min={-180}
			max={180}
			step={1}
			suffix="°"
			action={<KeyButton shapeIds={shapeIds} property="hueShift" name="hue shift" />}
			onChange={(value) => changeAnimated(shapeIds, "hueShift", value)}
		/>
	</Section>
);

const SymmetrySection = ({ shown, shapeIds }: IShapeSectionsProps) => {
	const { symmetry } = shown;
	return (
		<Section
			title="Symmetry"
			icon="symmetry"
			id="shape-symmetry"
			defaultOpen={symmetry.kind !== "none"}
		>
			<SelectField
				label="Repeat"
				value={symmetry.kind}
				options={[
					{ value: "none", label: "None" },
					{ value: "mirrorX", label: "Mirror left and right" },
					{ value: "mirrorY", label: "Mirror top and bottom" },
					{ value: "mirrorBoth", label: "Mirror both ways" },
					{ value: "radial", label: "Around the origin" },
				]}
				onChange={(kind) =>
					changeShapes(shapeIds, (draft) => {
						draft.symmetry.kind = kind;
					})
				}
			/>

			{symmetry.kind === "radial" && (
				<>
					<SliderField
						label="Copies"
						value={symmetry.copyCount}
						min={2}
						max={32}
						step={1}
						onChange={(count) =>
							changeShapes(
								shapeIds,
								(draft) => {
									draft.symmetry.copyCount = Math.round(count);
								},
								"symmetry-count",
							)
						}
					/>

					<SwitchField
						label="Kaleidoscope"
						checked={symmetry.isMirrored}
						hint="Every other copy is a mirror image."
						onChange={(isMirrored) =>
							changeShapes(shapeIds, (draft) => {
								draft.symmetry.isMirrored = isMirrored;
							})
						}
					/>
				</>
			)}

			{symmetry.kind !== "none" && (
				<Hint>Copies are drawn around the shape's origin: move the origin to move the mirror.</Hint>
			)}
		</Section>
	);
};

const FacetsSection = ({ shown, shapeIds }: IShapeSectionsProps) => {
	const options = useEditor((s) => s.toolOptions);
	const setOptions = useEditor((s) => s.setToolOptions);
	const surfaceCount = topologyOf(shown).surfaces.length;
	const ownFills = Object.keys(shown.surfaces).length;
	return (
		<Section title="Facets" icon="triangle" id="shape-facets" defaultOpen={false}>
			<Hint>
				{surfaceCount === 0
					? "No surfaces yet: lines that close a loop enclose one."
					: `${surfaceCount} surface${surfaceCount === 1 ? "" : "s"}, ${ownFills} with a fill of ${ownFills === 1 ? "its" : "their"} own.`}
			</Hint>

			<SliderField
				label="Light from"
				value={options.facetLightAngle}
				min={-180}
				max={180}
				step={5}
				suffix="°"
				onChange={(facetLightAngle) => {
					setOptions({ facetLightAngle });
					if (ownFills > 0) {
						shadeSelectionAsFacets();
					}
				}}
			/>

			<SliderField
				label="Contrast"
				value={Math.round(options.facetContrast * 100)}
				min={0}
				max={100}
				step={1}
				suffix="%"
				onChange={(value) => {
					setOptions({ facetContrast: value / 100 });
					if (ownFills > 0) {
						shadeSelectionAsFacets();
					}
				}}
			/>

			<FieldRow>
				<Button
					size="sm"
					icon="wand"
					disabled={surfaceCount === 0}
					onClick={() => shadeSelectionAsFacets()}
				>
					Shade as facets
				</Button>

				<Button
					size="sm"
					variant="ghost"
					disabled={ownFills === 0}
					onClick={() =>
						changeShapes(shapeIds, (draft) => {
							draft.surfaces = {};
						})
					}
				>
					Clear
				</Button>
			</FieldRow>
		</Section>
	);
};

// ---------------------------------------------------------------- points, edges and surfaces

interface ISelectionSectionProps {
	shape: TShape;
	shown: TShape;
	selection: ISelection;
	doc: TDoc;
}

const SelectionSection = ({ shape, shown, selection, doc }: ISelectionSectionProps) => {
	const { pointIds, edgeIds, surfaceKeys } = selection;
	const nothing = pointIds.length + edgeIds.length + surfaceKeys.length === 0;
	const point = pointIds.length === 1 ? shown.points.find((one) => one.id === pointIds[0]) : null;
	const points = shape.points.filter((one) => pointIds.includes(one.id));
	const edges = shape.edges.filter((edge) => edgeIds.includes(edge.id));
	const taken = pointsOfSelection(shape, selection);
	const firstEdge = edges[0];
	const firstFill = surfaceKeys[0] ? (shape.surfaces[surfaceKeys[0]] ?? null) : null;
	const changeEdges = (recipe: (edge: TShape["edges"][number]) => void, control: string) =>
		editShape(
			shape.id,
			(draft) => {
				for (const edge of draft.edges) {
					if (edgeIds.includes(edge.id)) {
						recipe(edge);
					}
				}
			},
			{ coalesce: `edges-${control}` },
		);
	return (
		<Section title="Selection" icon="edit" id="edit-selection">
			{nothing && (
				<Hint>
					Click a point, an edge or a surface of {shape.name}. Shift adds to the selection; drag a
					box to take several points.
				</Hint>
			)}

			{pointIds.length > 0 && (
				<>
					<div className={styles.count}>
						{pointIds.length} point{pointIds.length === 1 ? "" : "s"}
					</div>

					{point && (
						<VectorField
							label="Position"
							value={[point.x, point.y]}
							step={1}
							action={
								<KeyButton
									shapeIds={[shape.id]}
									property={pointProperty(point.id)}
									name="point position"
								/>
							}
							onChange={(value) => changeAnimated([shape.id], pointProperty(point.id), value)}
						/>
					)}

					<SwitchField
						label="Dot"
						checked={points.length > 0 && points.every((one) => one.isDot)}
						hint="Marks the points for dots, when the shape's dots go on marked points."
						onChange={markSelectionAsDots}
					/>
				</>
			)}

			{taken.size > 0 && (
				<Field label="Points">
					<IconButtonGroup>
						<IconButton
							icon="smooth"
							label="Smooth: curve through the points"
							isActive={[...taken].every((id) => isPointSmooth(shape, id))}
							onClick={() => smoothSelection(true)}
						/>

						<IconButton
							icon="corner"
							label="Corner: straight into the points"
							onClick={() => smoothSelection(false)}
						/>

						<IconButton
							icon="link"
							label="Connect two points with a line"
							shortcut="F"
							disabled={pointIds.length !== 2}
							onClick={connectSelection}
						/>

						<IconButton
							icon="merge"
							label="Weld points that touch"
							shortcut="W"
							onClick={weldSelection}
						/>
					</IconButtonGroup>
				</Field>
			)}

			{taken.size > 0 && (
				<Field label="">
					<IconButtonGroup>
						<IconButton
							icon="minus"
							label="Dissolve: remove the points, keep the line"
							shortcut="X"
							disabled={pointIds.length === 0}
							onClick={dissolveSelection}
						/>

						<IconButton
							icon="scissors"
							label="Subdivide the edges between"
							shortcut="U"
							onClick={subdivideSelection}
						/>

						<IconButton
							icon="keyframe"
							label="Keyframe every point of the shape here"
							onClick={keyPoints}
						/>
					</IconButtonGroup>
				</Field>
			)}

			{firstEdge && (
				<>
					<div className={styles.count}>
						{edges.length} edge{edges.length === 1 ? "" : "s"}
					</div>

					<Field label="Line">
						<IconButtonGroup>
							<IconButton
								icon="line"
								label="Straight"
								isActive={edges.every(isStraightEdge)}
								onClick={() => curveSelection(false)}
							/>

							<IconButton
								icon="spline"
								label="Curved"
								isActive={edges.every((edge) => !isStraightEdge(edge))}
								onClick={() => curveSelection(true)}
							/>
						</IconButtonGroup>
					</Field>

					<SwitchField
						label="Own colour"
						checked={firstEdge.color !== null}
						onChange={(own) =>
							changeEdges((edge) => {
								edge.color = own ? "#ffffff" : null;
							}, "own-color")
						}
					/>

					{firstEdge.color !== null && (
						<ColorField
							label="Edge colour"
							value={firstEdge.color}
							swatches={doc.palette}
							onChange={(color) =>
								changeEdges((edge) => {
									edge.color = color;
								}, "color")
							}
						/>
					)}

					<SwitchField
						label="Own width"
						checked={firstEdge.width !== null}
						onChange={(own) =>
							changeEdges((edge) => {
								edge.width = own ? shape.stroke.width : null;
							}, "own-width")
						}
					/>

					{firstEdge.width !== null && (
						<SliderField
							label="Edge width"
							value={firstEdge.width}
							min={0}
							max={40}
							step={0.25}
							onChange={(width) =>
								changeEdges((edge) => {
									edge.width = width;
								}, "width")
							}
						/>
					)}

					<SwitchField
						label="Hidden"
						checked={firstEdge.isHidden}
						hint="A hidden edge isn't drawn, but still closes surfaces."
						onChange={(isHidden) =>
							changeEdges((edge) => {
								edge.isHidden = isHidden;
							}, "hidden")
						}
					/>
				</>
			)}

			{surfaceKeys.length > 0 && (
				<>
					<div className={styles.count}>
						{surfaceKeys.length} surface{surfaceKeys.length === 1 ? "" : "s"}
					</div>

					<PaintField
						label="Fill"
						value={firstFill}
						swatches={doc.palette}
						onChange={(paint) => fillSelectedSurfaces(paint, "surface-fill")}
					/>

					<FieldRow>
						<Button size="sm" icon="triangle" onClick={fanSelection}>
							Fan into triangles
						</Button>

						<Button size="sm" icon="wand" onClick={() => shadeSelectionAsFacets()}>
							Shade as facets
						</Button>
					</FieldRow>
				</>
			)}

			{nothing && topologyOf(shape).surfaces.length > 0 && (
				<Field label="">
					<Button size="sm" variant="ghost" onClick={selectAllSurfaces}>
						Select every surface
					</Button>
				</Field>
			)}
		</Section>
	);
};

// ---------------------------------------------------------------- the panel

/** The properties of whatever is selected: the document and the brush when nothing is. */
export const Inspector = () => {
	const doc = useEditor((s) => s.doc);
	// While playing, the fields stay as they were: redrawing them every frame would cost the animation its smoothness.
	const time = useEditor((s) => (s.isPlaying ? 0 : s.time));
	const selection = useEditor((s) => s.selection);
	const brush = useEditor((s) => s.brush);
	const setBrush = useEditor((s) => s.setBrush);
	const [query, setQuery] = useState("");
	const editing = editedShape({ doc, selection });
	const shapes = editing ? [editing] : selectedShapes({ doc, selection });
	const first = shapes[0];
	const search = (
		<div className={styles.search}>
			<SearchField
				label="Search the settings"
				placeholder="Search the settings"
				value={query}
				onChange={setQuery}
			/>
		</div>
	);
	const nothingFound = <p className={styles.nothingFound}>No setting is called that.</p>;

	if (!first) {
		const brushTarget: ILookTarget = {
			look: brush,
			change: (recipe) => {
				const next = structuredClone(useEditor.getState().brush);
				recipe(next);
				setBrush(next);
			},
			setAnimatable: (_property, _value, recipe) => {
				const next = structuredClone(useEditor.getState().brush);
				recipe(next);
				setBrush(next);
			},
			shapeIds: [],
			swatches: doc.palette,
			idPrefix: "brush",
		};
		return (
			<div className={styles.inspector}>
				<header className={styles.header}>
					<span className={styles.kind}>Document</span>

					<span className={styles.title}>{doc.name}</span>
				</header>

				{search}

				<PanelFilter query={query}>
					<DocumentSections doc={doc} />

					<header className={styles.subheader}>
						<span className={styles.kind}>Brush</span>

						<span className={styles.title}>What new shapes look like</span>
					</header>

					<StrokeSection target={brushTarget} />

					<FillSection target={brushTarget} />

					<GlowSection target={brushTarget} />

					<DotsSection target={brushTarget} />
				</PanelFilter>

				{nothingFound}
			</div>
		);
	}

	const shapeIds = shapes.map((shape) => shape.id);
	const shown = poseShape(doc, first, time, false);
	const target = lookTargetOf(shown, shapeIds, doc.palette);
	const props = { shown, shapeIds, doc };
	return (
		<div className={styles.inspector}>
			<header className={styles.header}>
				<span className={styles.kind}>{editing ? "Editing" : "Shape"}</span>

				<span className={styles.title}>
					{shapes.length === 1 ? first.name : `${shapes.length} shapes`}
				</span>
			</header>

			{search}

			<PanelFilter query={query}>
				{editing && (
					<SelectionSection shape={editing} shown={shown} selection={selection} doc={doc} />
				)}

				{shown.picture && (
					<Section title="Picture" icon="image" id="shape-picture">
						<Hint>
							{shown.picture.width} × {shown.picture.height} px. It fills the box around the shape's
							points: move and resize the shape to place it. To trace over it, lower its opacity and
							lock it in the layers.
						</Hint>
					</Section>
				)}

				<TransformSection {...props} />

				<AppearanceSection {...props} />

				<StrokeSection target={target} />

				<FillSection target={target} />

				<FacetsSection {...props} />

				<GlowSection target={target} />

				<DotsSection target={target} />

				<SymmetrySection {...props} />

				<EffectsSection shape={first} shapeIds={shapeIds} />
			</PanelFilter>

			{nothingFound}
		</div>
	);
};
