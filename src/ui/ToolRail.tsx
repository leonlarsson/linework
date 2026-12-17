import { mainColorOf } from "#/doc/paint";
import { type TToolId, useEditor } from "#/editor/store";
import { TOOL_RAIL, toolOf } from "#/editor/tools";

import { ColorWell, IconButton, type TIconName } from "./kit";

import styles from "./ToolRail.module.css";

const TOOL_ICONS: Record<TToolId, TIconName> = {
	select: "select",
	edit: "edit",
	pen: "pen",
	pencil: "pencil",
	dot: "dot",
	rect: "rect",
	ellipse: "ellipse",
	polygon: "polygon",
	star: "star",
	grid: "grid",
	text: "text",
	bucket: "bucket",
	gradient: "gradient",
	eyedropper: "eyedropper",
	hand: "hand",
	zoom: "zoom",
};

/** The brush's two colours, at the foot of the rail: what the next line and fill will be. */
const BrushColors = () => {
	const brush = useEditor((s) => s.brush);
	const setBrush = useEditor((s) => s.setBrush);
	const palette = useEditor((s) => s.doc.palette);
	const strokeColor = mainColorOf(brush.stroke.paint);
	const fillColor = brush.fill ? mainColorOf(brush.fill) : null;
	return (
		<div className={styles.brush}>
			<ColorWell
				label="Stroke color for new shapes"
				color={strokeColor}
				swatches={palette}
				size={18}
				side="right"
				onChange={(color) =>
					setBrush({ stroke: { ...brush.stroke, enabled: true, paint: { kind: "solid", color } } })
				}
			/>

			<ColorWell
				label="Fill color for new shapes"
				color={fillColor}
				fallbackColor={strokeColor}
				swatches={palette}
				size={18}
				side="right"
				onChange={(color) => setBrush({ fill: { kind: "solid", color } })}
			/>
		</div>
	);
};

/** The tools, down the left edge. */
export const ToolRail = () => {
	const tool = useEditor((s) => s.tool);
	const setTool = useEditor((s) => s.setTool);
	let dividerCount = 0;
	return (
		<nav className={styles.rail} aria-label="Tools">
			{TOOL_RAIL.map((entry) => {
				if (!entry) {
					dividerCount += 1;
					return <div key={`divider-${dividerCount}`} className={styles.divider} />;
				}
				return (
					<IconButton
						key={entry.id}
						icon={TOOL_ICONS[entry.id]}
						label={entry.name}
						shortcut={entry.key}
						tooltipSide="right"
						isActive={tool === entry.id}
						onClick={() => {
							toolOf(tool).onCancel?.();
							setTool(entry.id);
						}}
					/>
				);
			})}

			<div className={styles.spacer} />

			<BrushColors />
		</nav>
	);
};
