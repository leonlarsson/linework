import { topologyOf } from "#/doc/topology";
import { editedShape, useEditor } from "#/editor/store";
import { toolOf } from "#/editor/tools";
import { fitArtboard, zoomAt, zoomToActualSize } from "#/editor/view";

import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger, Tooltip } from "./kit";

import styles from "./StatusBar.module.css";

const ZOOMS = [0.25, 0.5, 1, 2, 4, 8, 16];

/** What's selected, in a few words. */
const SelectionSummary = () => {
	const doc = useEditor((s) => s.doc);
	const selection = useEditor((s) => s.selection);
	const editing = editedShape({ doc, selection });
	if (editing) {
		const picked = [
			selection.pointIds.length > 0 && `${selection.pointIds.length} pt`,
			selection.edgeIds.length > 0 && `${selection.edgeIds.length} edge`,
			selection.surfaceKeys.length > 0 && `${selection.surfaceKeys.length} surface`,
		].filter(Boolean);
		const summary =
			`${editing.name}: ${editing.points.length} points, ${editing.edges.length} edges, ` +
			`${topologyOf(editing).surfaces.length} surfaces` +
			(picked.length > 0 ? ` · picked ${picked.join(", ")}` : "");
		return (
			<span className={styles.item}>
				<span className={styles.mode} data-editing="">
					Edit
				</span>

				{summary}
			</span>
		);
	}
	const count = selection.shapeIds.length;
	return (
		<span className={styles.item}>
			<span className={styles.mode}>Object</span>

			{count === 0 ? `${doc.shapes.length} shapes` : `${count} of ${doc.shapes.length} selected`}
		</span>
	);
};

const ZoomMenu = () => {
	const zoom = useEditor((s) => s.view.zoom);
	return (
		<Menu>
			<MenuTrigger label="Zoom">{Math.round(zoom * 100)}%</MenuTrigger>

			<MenuPopup side="top" align="end">
				{ZOOMS.map((level) => (
					<MenuItem
						key={level}
						label={`${level * 100}%`}
						onClick={() => {
							const { view, viewportSize } = useEditor.getState();
							zoomAt([viewportSize.width / 2, viewportSize.height / 2], level / view.zoom);
						}}
					/>
				))}

				<MenuSeparator />

				<MenuItem label="Fit the artboard" icon="fit" onClick={fitArtboard} />

				<MenuItem label="Actual size" onClick={zoomToActualSize} />
			</MenuPopup>
		</Menu>
	);
};

/** The line along the bottom: what the tool does, what's selected, the artboard and the zoom. */
export const StatusBar = () => {
	const tool = useEditor((s) => s.tool);
	const status = useEditor((s) => s.status);
	const width = useEditor((s) => s.doc.width);
	const height = useEditor((s) => s.doc.height);
	return (
		<footer className={styles.bar}>
			<SelectionSummary />

			<span className={styles.hint}>{status ?? toolOf(tool).hint}</span>

			<Tooltip label="The artboard's size: what an export measures at 1×">
				<span className={styles.size}>
					<span className={styles.sizeLabel}>Artboard</span>

					<span>
						{width} × {height}
					</span>
				</span>
			</Tooltip>

			<ZoomMenu />
		</footer>
	);
};
