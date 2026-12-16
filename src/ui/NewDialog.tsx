import { useEffect, useRef } from "react";

import { buildDisplayList } from "#/doc/displayList";
import { newDoc } from "#/doc/makers";
import { type IStarter, STARTERS } from "#/doc/starters";
import { pickFilesToImport } from "#/editor/importing";
import { hasUnsavedChanges, openDocFromFile, replaceDoc } from "#/editor/persistence";
import { useEditor } from "#/editor/store";
import { APP_NAME } from "#/lib/app";
import { renderToCanvas } from "#/render/drawCanvas";

import { Dialog, Icon, type TIconName } from "./kit";

import styles from "./NewDialog.module.css";

const THUMB_WIDTH = 168;
const THUMB_HEIGHT = 104;

/** Artboards to start a blank document on. */
const SIZES: { name: string; width: number; height: number }[] = [
	{ name: "Square", width: 512, height: 512 },
	{ name: "Wide", width: 1280, height: 720 },
	{ name: "Tall", width: 1080, height: 1920 },
	{ name: "Icon", width: 64, height: 64 },
];

/** The starters that are drawings to take apart; the empty ones are offered as sizes instead. */
const DRAWINGS = STARTERS.filter((starter) => starter.id !== "blank" && starter.id !== "sprite");

const StarterCard = ({ starter, onPick }: { starter: IStarter; onPick: () => void }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const ctx = canvas.current?.getContext("2d");
		if (!ctx) {
			return;
		}
		const doc = starter.create();
		const ratio = window.devicePixelRatio || 1;
		// Filled edge to edge: a thumbnail shows the middle of a drawing wider or taller than it.
		const scale = Math.max(THUMB_WIDTH / doc.width, THUMB_HEIGHT / doc.height) * ratio;
		const picture = renderToCanvas(buildDisplayList(doc, doc.animation.duration * 0.3), scale);
		ctx.canvas.width = THUMB_WIDTH * ratio;
		ctx.canvas.height = THUMB_HEIGHT * ratio;
		ctx.drawImage(
			picture,
			(ctx.canvas.width - picture.width) / 2,
			(ctx.canvas.height - picture.height) / 2,
		);
	}, [starter]);
	return (
		<button type="button" className={styles.starter} onClick={onPick}>
			<canvas ref={canvas} className={styles.thumb} />

			<span className={`${styles.name} ${styles.inset}`}>{starter.name}</span>

			<span className={`${styles.description} ${styles.inset}`}>{starter.description}</span>
		</button>
	);
};

interface IWayInProps {
	icon: TIconName;
	name: string;
	description: string;
	onPick?: () => void;
	/** Shown, and greyed: it isn't built yet. */
	isComingLater?: boolean;
}

/** One way to begin, as a wide button. */
const WayIn = ({ icon, name, description, onPick, isComingLater = false }: IWayInProps) => (
	<button type="button" className={styles.way} disabled={isComingLater} onClick={onPick}>
		<span className={styles.wayIcon}>
			<Icon name={icon} size={18} />
		</span>

		<span className={styles.name}>
			<span>{name}</span>

			{isComingLater && <span className={styles.later}>Coming later</span>}
		</span>

		<span className={styles.description}>{description}</span>
	</button>
);

/**
 * What to make: shown to a browser that has never been here, and by File → New. A blank
 * artboard, a file to bring in or open, or a drawing to take apart.
 */
export const NewDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "new");
	const setDialog = useEditor((s) => s.setDialog);
	const docName = useEditor((s) => s.doc.name);
	const close = () => setDialog(null);
	const start = (starter: IStarter) => {
		close();
		replaceDoc(starter.create());
	};
	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => setDialog(open ? "new" : null)}
			title={`Start in ${APP_NAME}`}
			description="Draw with lines, curves and dots, fill what they enclose, and make it move."
			closeLabel={`Carry on with ${docName}`}
			wide
		>
			<div className={styles.screen}>
				<section className={styles.block}>
					<h3 className={styles.heading}>A blank artboard</h3>

					<div className={styles.sizes}>
						{SIZES.map((size) => (
							<button
								key={size.name}
								type="button"
								className={styles.size}
								onClick={() => {
									close();
									replaceDoc(newDoc({ name: "Untitled", width: size.width, height: size.height }));
								}}
							>
								<span
									className={styles.sizeShape}
									style={{ aspectRatio: `${size.width} / ${size.height}` }}
								/>

								<span className={styles.name}>{size.name}</span>

								<span className={styles.description}>
									{size.width} × {size.height}
								</span>
							</button>
						))}
					</div>
				</section>

				<section className={styles.block}>
					<h3 className={styles.heading}>From something you have</h3>

					<div className={styles.ways}>
						<WayIn
							icon="upload"
							name="An SVG or a picture"
							description="An SVG becomes shapes with points to edit and everything to animate. A picture comes in to trace over. Or copy one anywhere and paste it on the canvas."
							onPick={() => {
								close();
								// Onto a clean artboard, unless there's work here that no file has.
								if (!hasUnsavedChanges()) {
									replaceDoc(newDoc({ name: "Untitled" }));
								}
								pickFilesToImport();
							}}
						/>

						<WayIn
							icon="folder"
							name="A document file"
							description={`Open a ${APP_NAME} document saved to a file.`}
							onPick={() => {
								close();
								openDocFromFile();
							}}
						/>

						<WayIn
							icon="sparkles"
							name="A description"
							description="Say what you want and have it drawn as shapes you can edit."
							isComingLater
						/>
					</div>
				</section>

				<section className={styles.block}>
					<h3 className={styles.heading}>A drawing to take apart</h3>

					<div className={styles.starters}>
						{DRAWINGS.map((starter) => (
							<StarterCard key={starter.id} starter={starter} onPick={() => start(starter)} />
						))}
					</div>
				</section>
			</div>
		</Dialog>
	);
};
