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

/** How many times larger than it shows a thumbnail is drawn before it's brought down. */
const OVERSAMPLING = 3;

/** Artboards to start a blank document on. */
const SIZES: { name: string; width: number; height: number }[] = [
	{ name: "Square", width: 512, height: 512 },
	{ name: "Wide", width: 1280, height: 720 },
	{ name: "Tall", width: 1080, height: 1920 },
	{ name: "Icon", width: 64, height: 64 },
];

/** The starters that are drawings to take apart; the empty ones are offered as sizes instead. */
const DRAWINGS = STARTERS.filter((starter) => starter.id !== "blank" && starter.id !== "sprite");

/**
 * A small picture of a document, filled edge to edge: the middle of a drawing wider or taller
 * than the card. It's drawn three times as large as it shows and brought down smoothly, since
 * fine lines and glows drawn straight at thumbnail size come out as blocks.
 */
const Thumbnail = ({ doc }: { doc: TDoc }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		// After the screen has opened: a busy drawing takes a moment.
		const timer = setTimeout(() => {
			const element = canvas.current;
			const ctx = element?.getContext("2d");
			if (!element || !ctx) {
				return;
			}
			const ratio = window.devicePixelRatio || 1;
			const width = Math.round(element.clientWidth * ratio);
			const height = Math.round(element.clientHeight * ratio);
			if (width === 0 || height === 0) {
				return;
			}
			const cover = Math.max(width / doc.width, height / doc.height);
			const picture = renderToCanvas(
				buildDisplayList(doc, doc.animation.duration * 0.3),
				cover * OVERSAMPLING,
			);
			element.width = width;
			element.height = height;
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "high";
			const shownWidth = picture.width / OVERSAMPLING;
			const shownHeight = picture.height / OVERSAMPLING;
			ctx.drawImage(
				picture,
				(width - shownWidth) / 2,
				(height - shownHeight) / 2,
				shownWidth,
				shownHeight,
			);
		}, 0);
		return () => clearTimeout(timer);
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

					{kept.isOpen && <span className={styles.later}>Open</span>}
				</span>

				<span className={`${styles.description} ${styles.inset}`}>
					{count} shape{count === 1 ? "" : "s"} · {timeSince(kept.changedAt)}
				</span>
			</button>

			<span className={styles.keptActions}>
				<IconButton
					size="sm"
					icon="duplicate"
					label={`Duplicate ${doc.name}`}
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

			{isComingLater && <span className={styles.later}>Coming soon</span>}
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
			title="New document"
			closeLabel="Close"
			wide
		>
			<div className={styles.screen}>
				{kept.length > 0 && (
					<section className={styles.block}>
						<h3 className={styles.heading}>Recent</h3>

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
					<h3 className={styles.heading}>Blank</h3>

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
					<h3 className={styles.heading}>Import</h3>

					<div className={styles.ways}>
						<WayIn
							icon="upload"
							name="SVG or image"
							description="SVGs become editable shapes. You can also paste one with Ctrl+V."
							onPick={() => {
								close();
								// Onto an artboard of its own: what's open stays as it is.
								void startDoc(newDoc({ name: "Untitled" }), { isFresh: true });
								pickFilesToImport();
							}}
						/>

						<WayIn
							icon="folder"
							name="Open file"
							description={`A saved ${APP_NAME} document.`}
							onPick={() => {
								close();
								openDocFromFile();
							}}
						/>

						<WayIn
							icon="sparkles"
							name="Generate with AI"
							description="Describe a drawing and get editable shapes."
							isComingLater
						/>
					</div>
				</section>

				<section className={styles.block}>
					<h3 className={styles.heading}>Templates</h3>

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
