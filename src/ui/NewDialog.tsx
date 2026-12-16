import { useEffect, useRef, useState } from "react";

import { buildDisplayList } from "#/doc/displayList";
import { newDoc } from "#/doc/makers";
import type { TDoc } from "#/doc/schema";
import { type IStarter, STARTERS } from "#/doc/starters";
import { pickFilesToImport } from "#/editor/importing";
import {
	deleteKeptDoc,
	duplicateKeptDoc,
	type IKeptDoc,
	keptDocs,
	openDocFromFile,
	openKeptDoc,
	startDoc,
} from "#/editor/persistence";
import { useEditor } from "#/editor/store";
import { APP_NAME } from "#/lib/app";
import { renderToCanvas } from "#/render/drawCanvas";

import { Dialog, Icon, IconButton, type TIconName } from "./kit";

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

/** A small picture of a document, filled edge to edge. */
const Thumbnail = ({ doc }: { doc: TDoc }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const ctx = canvas.current?.getContext("2d");
		if (!ctx) {
			return;
		}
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
	}, [doc]);
	return <canvas ref={canvas} className={styles.thumb} />;
};

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
	["day", 86_400_000],
	["hour", 3_600_000],
	["minute", 60_000],
];

/** "3 hours ago", "just now". */
const timeSince = (then: number) => {
	const passed = Date.now() - then;
	for (const [unit, length] of UNITS) {
		if (passed >= length) {
			return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
				-Math.floor(passed / length),
				unit,
			);
		}
	}
	return "just now";
};

interface IKeptCardProps {
	kept: IKeptDoc;
	onOpen: () => void;
	/** Called after the list changed, to read it again. */
	onChange: () => void;
}

/** A document kept in this browser: open it, copy it, delete it. */
const KeptCard = ({ kept, onOpen, onChange }: IKeptCardProps) => {
	const { doc } = kept;
	const count = doc.shapes.length;
	return (
		<div className={styles.kept} data-open={kept.isOpen || undefined}>
			<button type="button" className={styles.starter} onClick={onOpen}>
				<Thumbnail doc={doc} />

				<span className={`${styles.name} ${styles.inset}`}>
					<span className={styles.keptName}>{doc.name}</span>

					{kept.isOpen && <span className={styles.later}>Open now</span>}
				</span>

				<span className={`${styles.description} ${styles.inset}`}>
					{count} shape{count === 1 ? "" : "s"}, changed {timeSince(kept.changedAt)}
				</span>
			</button>

			<span className={styles.keptActions}>
				<IconButton
					size="sm"
					icon="duplicate"
					label={`Make a copy of ${doc.name}`}
					onClick={() => void duplicateKeptDoc(doc).then(onChange)}
				/>

				<IconButton
					size="sm"
					icon="trash"
					label={`Delete ${doc.name}`}
					onClick={() => deleteKeptDoc(doc, onChange)}
				/>
			</span>
		</div>
	);
};

const StarterCard = ({ starter, onPick }: { starter: IStarter; onPick: () => void }) => {
	// Made once: every `create()` is a new document.
	const [doc] = useState(starter.create);
	return (
		<button type="button" className={styles.starter} onClick={onPick}>
			<Thumbnail doc={doc} />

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
	const [kept, setKept] = useState<IKeptDoc[]>([]);
	const readKept = () => void keptDocs().then(setKept);
	// Read whenever the screen opens: the list is whatever the browser holds now.
	useEffect(() => {
		if (isOpen) {
			void keptDocs().then(setKept);
		}
	}, [isOpen]);
	const close = () => setDialog(null);
	const start = (starter: IStarter) => {
		close();
		void startDoc(starter.create(), { isFresh: true });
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
				{kept.length > 0 && (
					<section className={styles.block}>
						<h3 className={styles.heading}>Your documents, kept in this browser</h3>

						<div className={styles.starters}>
							{kept.map((entry) => (
								<KeptCard
									key={entry.doc.id}
									kept={entry}
									onChange={readKept}
									onOpen={() => {
										close();
										if (!entry.isOpen) {
											void openKeptDoc(entry.doc.id);
										}
									}}
								/>
							))}
						</div>
					</section>
				)}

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
									void startDoc(
										newDoc({ name: "Untitled", width: size.width, height: size.height }),
										{ isFresh: true },
									);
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
								// Onto an artboard of its own: what's open stays as it is.
								void startDoc(newDoc({ name: "Untitled" }), { isFresh: true });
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
