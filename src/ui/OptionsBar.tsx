import {
	align,
	arrange,
	connectSelection,
	curveSelection,
	dissolveSelection,
	distribute,
	selectAllSurfaces,
	shadeSelectionAsFacets,
	smoothSelection,
	subdivideSelection,
	toggleEditing,
	weldSelection,
} from "#/editor/commands";
import { type TToolId, useEditor } from "#/editor/store";
import { toolOf } from "#/editor/tools";

import { Button, IconButton, IconButtonGroup, InlineNumber, Switch } from "./kit";

import styles from "./OptionsBar.module.css";

/** A switch with its words beside it, for a bar. */
const Toggle = ({
	label,
	checked,
	onChange,
}: {
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) => (
	<span className={styles.toggle}>
		<Switch label={label} checked={checked} onChange={onChange} />

		<span>{label}</span>
	</span>
);

const SelectOptions = () => {
	const count = useEditor((s) => s.selection.shapeIds.length);
	return (
		<>
			<IconButtonGroup>
				<IconButton
					icon="alignLeft"
					label="Align left edges"
					disabled={count === 0}
					onClick={() => align("left")}
				/>

				<IconButton
					icon="alignCenterH"
					label="Align centres, left to right"
					disabled={count === 0}
					onClick={() => align("centerH")}
				/>

				<IconButton
					icon="alignRight"
					label="Align right edges"
					disabled={count === 0}
					onClick={() => align("right")}
				/>

				<IconButton
					icon="alignTop"
					label="Align top edges"
					disabled={count === 0}
					onClick={() => align("top")}
				/>

				<IconButton
					icon="alignCenterV"
					label="Align centres, top to bottom"
					disabled={count === 0}
					onClick={() => align("centerV")}
				/>

				<IconButton
					icon="alignBottom"
					label="Align bottom edges"
					disabled={count === 0}
					onClick={() => align("bottom")}
				/>
			</IconButtonGroup>

			<IconButtonGroup>
				<IconButton
					icon="distributeH"
					label="Space evenly, left to right"
					disabled={count < 3}
					onClick={() => distribute("horizontal")}
				/>

				<IconButton
					icon="distributeV"
					label="Space evenly, top to bottom"
					disabled={count < 3}
					onClick={() => distribute("vertical")}
				/>
			</IconButtonGroup>

			<IconButtonGroup>
				<IconButton
					icon="bringFront"
					label="Bring to front"
					disabled={count === 0}
					onClick={() => arrange("front")}
				/>

				<IconButton
					icon="bringForward"
					label="Bring forward"
					disabled={count === 0}
					onClick={() => arrange("forward")}
				/>

				<IconButton
					icon="sendBackward"
					label="Send backward"
					disabled={count === 0}
					onClick={() => arrange("backward")}
				/>

				<IconButton
					icon="sendBack"
					label="Send to back"
					disabled={count === 0}
					onClick={() => arrange("back")}
				/>
			</IconButtonGroup>

			<Button size="sm" variant="ghost" icon="edit" disabled={count !== 1} onClick={toggleEditing}>
				Edit points
			</Button>
		</>
	);
};

const EditOptions = () => {
	const isEditing = useEditor((s) => s.selection.editingId !== null);
	const pointCount = useEditor((s) => s.selection.pointIds.length);
	const edgeCount = useEditor((s) => s.selection.edgeIds.length);
	const some = pointCount + edgeCount > 0;
	if (!isEditing) {
		return (
			<span className={styles.hint}>Click a shape to work on its points, edges and surfaces.</span>
		);
	}
	return (
		<>
			<IconButtonGroup>
				<IconButton
					icon="smooth"
					label="Smooth: curve through the points"
					disabled={!some}
					onClick={() => smoothSelection(true)}
				/>

				<IconButton
					icon="corner"
					label="Corner: straight into the points"
					disabled={!some}
					onClick={() => smoothSelection(false)}
				/>

				<IconButton
					icon="spline"
					label="Curved edges"
					disabled={!some}
					onClick={() => curveSelection(true)}
				/>

				<IconButton
					icon="line"
					label="Straight edges"
					disabled={!some}
					onClick={() => curveSelection(false)}
				/>
			</IconButtonGroup>

			<IconButtonGroup>
				<IconButton
					icon="link"
					label="Connect two points with a line"
					shortcut="F"
					disabled={pointCount !== 2}
					onClick={connectSelection}
				/>

				<IconButton
					icon="merge"
					label="Weld points that touch"
					shortcut="W"
					disabled={!some}
					onClick={weldSelection}
				/>

				<IconButton
					icon="minus"
					label="Dissolve: remove the points, keep the line"
					shortcut="X"
					disabled={pointCount === 0}
					onClick={dissolveSelection}
				/>

				<IconButton
					icon="scissors"
					label="Subdivide the edges between"
					shortcut="U"
					disabled={!some}
					onClick={subdivideSelection}
				/>
			</IconButtonGroup>

			<Button size="sm" variant="ghost" icon="surface" onClick={selectAllSurfaces}>
				Every surface
			</Button>

			<Button size="sm" variant="ghost" icon="check" onClick={toggleEditing}>
				Done
			</Button>
		</>
	);
};

const ToolSettings = ({ tool }: { tool: TToolId }) => {
	const options = useEditor((s) => s.toolOptions);
	const set = useEditor((s) => s.setToolOptions);
	switch (tool) {
		case "select":
			return <SelectOptions />;
		case "edit":
			return <EditOptions />;
		case "pencil":
			return (
				<InlineNumber
					label="Smoothing"
					value={Math.round(options.pencilSmoothing * 100)}
					min={0}
					max={100}
					step={5}
					suffix="%"
					width={128}
					onChange={(value) => set({ pencilSmoothing: value / 100 })}
				/>
			);
		case "dot":
			return (
				<InlineNumber
					label="Spacing"
					value={options.dotSpacing}
					min={2}
					max={256}
					width={112}
					onChange={(dotSpacing) => set({ dotSpacing })}
				/>
			);
		case "polygon":
			return (
				<>
					<InlineNumber
						label="Corners"
						value={options.polygonCornerCount}
						min={3}
						max={64}
						width={104}
						onChange={(count) => set({ polygonCornerCount: Math.round(count) })}
					/>

					<Toggle
						label="Spokes to the middle"
						checked={options.hasSpokes}
						onChange={(hasSpokes) => set({ hasSpokes })}
					/>
				</>
			);
		case "star":
			return (
				<>
					<InlineNumber
						label="Points"
						value={options.starCornerCount}
						min={3}
						max={64}
						width={96}
						onChange={(count) => set({ starCornerCount: Math.round(count) })}
					/>

					<InlineNumber
						label="Inner"
						value={Math.round(options.starInnerRadiusShare * 100)}
						min={5}
						max={95}
						suffix="%"
						width={100}
						onChange={(value) => set({ starInnerRadiusShare: value / 100 })}
					/>

					<Toggle
						label="Spokes to the middle"
						checked={options.hasSpokes}
						onChange={(hasSpokes) => set({ hasSpokes })}
					/>
				</>
			);
		case "grid":
			return (
				<>
					<InlineNumber
						label="Columns"
						value={options.gridColumnCount}
						min={1}
						max={64}
						width={112}
						onChange={(count) => set({ gridColumnCount: Math.round(count) })}
					/>

					<InlineNumber
						label="Rows"
						value={options.gridRowCount}
						min={1}
						max={64}
						width={92}
						onChange={(count) => set({ gridRowCount: Math.round(count) })}
					/>

					<Toggle
						label="Diagonals"
						checked={options.gridHasDiagonals}
						onChange={(gridHasDiagonals) => set({ gridHasDiagonals })}
					/>
				</>
			);
		case "bucket":
			return (
				<>
					<InlineNumber
						label="Light from"
						value={options.facetLightAngle}
						min={-180}
						max={180}
						step={5}
						suffix="°"
						width={132}
						onChange={(facetLightAngle) => set({ facetLightAngle })}
					/>

					<InlineNumber
						label="Contrast"
						value={Math.round(options.facetContrast * 100)}
						min={0}
						max={100}
						suffix="%"
						width={118}
						onChange={(value) => set({ facetContrast: value / 100 })}
					/>

					<Button size="sm" variant="ghost" icon="wand" onClick={() => shadeSelectionAsFacets()}>
						Shade as facets
					</Button>
				</>
			);
		default:
			return null;
	}
};

/** The bar under the menus: the settings of the tool in hand, and snapping. */
export const OptionsBar = () => {
	const tool = useEditor((s) => s.tool);
	const preferences = useEditor((s) => s.preferences);
	const setPreferences = useEditor((s) => s.setPreferences);
	const info = toolOf(tool);
	return (
		<div className={styles.bar}>
			<span className={styles.tool}>{info.name}</span>

			<div className={styles.settings}>
				<ToolSettings tool={tool} />
			</div>

			<div className={styles.snapping}>
				<IconButton
					icon="magnet"
					label="Snap to points and lines"
					isActive={preferences.snapsToPoints}
					onClick={() => setPreferences({ snapsToPoints: !preferences.snapsToPoints })}
				/>

				<IconButton
					icon="grid"
					label="Snap to the grid"
					isActive={preferences.snapsToGrid}
					onClick={() =>
						setPreferences({
							snapsToGrid: !preferences.snapsToGrid,
							showsGrid: !preferences.snapsToGrid || preferences.showsGrid,
						})
					}
				/>

				<InlineNumber
					label="Grid"
					value={preferences.gridSize}
					min={1}
					max={512}
					width={84}
					onChange={(gridSize) => setPreferences({ gridSize: Math.max(gridSize, 1) })}
				/>

				<IconButton
					icon="crop"
					label="Crop to the artboard: only what an export shows"
					isActive={preferences.cropsToArtboard}
					onClick={() => setPreferences({ cropsToArtboard: !preferences.cropsToArtboard })}
				/>

				<IconButton
					icon="pixel"
					label="Pixel preview: the artboard at its own pixel size"
					isActive={preferences.showsPixels}
					onClick={() => setPreferences({ showsPixels: !preferences.showsPixels })}
				/>
			</div>
		</div>
	);
};
