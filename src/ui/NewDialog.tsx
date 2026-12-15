import { useEffect, useRef } from "react";

import { buildDisplayList } from "#/doc/displayList";
import { type IStarter, STARTERS } from "#/doc/starters";
import { replaceDoc } from "#/editor/persistence";
import { useEditor } from "#/editor/store";
import { renderToCanvas } from "#/render/drawCanvas";

import { Button, Dialog } from "./kit";

import styles from "./NewDialog.module.css";

const THUMB_SIZE = 96;

const StarterCard = ({ starter, onPick }: { starter: IStarter; onPick: () => void }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const ctx = canvas.current?.getContext("2d");
		if (!ctx) {
			return;
		}
		const doc = starter.create();
		const ratio = window.devicePixelRatio || 1;
		const scale = (Math.min(THUMB_SIZE / doc.width, THUMB_SIZE / doc.height) * ratio) / 1;
		const picture = renderToCanvas(buildDisplayList(doc, doc.animation.duration * 0.3), scale);
		ctx.canvas.width = THUMB_SIZE * ratio;
		ctx.canvas.height = THUMB_SIZE * ratio;
		ctx.drawImage(
			picture,
			(ctx.canvas.width - picture.width) / 2,
			(ctx.canvas.height - picture.height) / 2,
		);
	}, [starter]);
	return (
		<li className={styles.card}>
			<canvas ref={canvas} className={styles.thumb} />

			<div className={styles.text}>
				<span className={styles.name}>{starter.name}</span>

				<span className={styles.description}>{starter.description}</span>
			</div>

			<Button size="sm" onClick={onPick}>
				Start
			</Button>
		</li>
	);
};

/** File → New: a document to start from. */
export const NewDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "new");
	const setDialog = useEditor((s) => s.setDialog);
	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => setDialog(open ? "new" : null)}
			title="New document"
			description="Start from a blank artboard, or from something to take apart."
		>
			<ul className={styles.list}>
				{STARTERS.map((starter) => (
					<StarterCard
						key={starter.id}
						starter={starter}
						onPick={() => {
							setDialog(null);
							replaceDoc(starter.create());
						}}
					/>
				))}
			</ul>
		</Dialog>
	);
};
