import { useEffect, useRef, useState } from "react";

import { buildDisplayList } from "#/doc/displayList";
import type { TDoc } from "#/doc/schema";
import { useEditor } from "#/editor/store";
import { notify } from "#/editor/toasts";
import { downloadBlob, fileNameOf } from "#/lib/download";
import { renderToCanvas } from "#/render/drawCanvas";
import {
	canExportVideo,
	defaultFrameRateOf,
	EXPORT_FORMATS,
	exportDoc,
	fileExtensionOf,
	frameCountOf,
	frameRatesOf,
	sheetLayoutOf,
	type TExportFormat,
} from "#/render/exports";

import { Dialog, Hint, SelectField, SliderField, TabPanel, Tabs } from "./kit";

import styles from "./ExportDialog.module.css";

const SCALES = ["0.5", "1", "2", "3", "4", "8", "16"] as const;
type TScale = (typeof SCALES)[number];

/** A frame rate as it's shown: a GIF's 33⅓ is "33.3". */
const rateLabel = (rate: number) => String(Math.round(rate * 10) / 10);

/** The longest side of the preview, in px. */
const PREVIEW_SIZE = 340;

interface IPreviewProps {
	doc: TDoc;
	/** Plays the loop; else shows the frame at `time`. */
	isAnimated: boolean;
	time: number;
	/** How many frames a second the loop plays at. */
	framesPerSecond: number;
}

/** What will be exported, small: the frame, or the loop playing. */
const Preview = ({ doc, isAnimated, time, framesPerSecond }: IPreviewProps) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	const scale = Math.min(PREVIEW_SIZE / doc.width, PREVIEW_SIZE / doc.height);
	const width = Math.max(Math.round(doc.width * scale), 1);
	const height = Math.max(Math.round(doc.height * scale), 1);
	useEffect(() => {
		const ctx = canvas.current?.getContext("2d");
		if (!ctx) {
			return;
		}
		const ratio = window.devicePixelRatio || 1;
		const draw = (at: number) => {
			const frame = renderToCanvas(buildDisplayList(doc, at), scale * ratio);
			ctx.clearRect(0, 0, frame.width, frame.height);
			ctx.drawImage(frame, 0, 0);
		};
		if (!isAnimated) {
			draw(time);
			return;
		}
		const started = performance.now();
		let request = 0;
		const tick = () => {
			const { duration } = doc.animation;
			const elapsed = ((performance.now() - started) / 1000) % duration;
			// Frame by frame, as the export will be.
			draw(Math.floor(elapsed * framesPerSecond) / framesPerSecond);
			request = requestAnimationFrame(tick);
		};
		request = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(request);
	}, [doc, isAnimated, time, scale, framesPerSecond]);
	const ratio = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
	return (
		<div className={styles.preview} data-see-through={doc.background.isTransparent || undefined}>
			<canvas
				ref={canvas}
				width={Math.round(width * ratio)}
				height={Math.round(height * ratio)}
				style={{ width, height }}
			/>
		</div>
	);
};

const ExportForm = ({ onClose }: { onClose: () => void }) => {
	const doc = useEditor((s) => s.doc);
	const playhead = useEditor((s) => s.time);
	const documentRate = doc.animation.framesPerSecond;
	const lastFrame = Math.max(Math.round(doc.animation.duration * documentRate) - 1, 0);
	// The frame a still export shows: the playhead's until another is picked here.
	const [frame, setFrame] = useState(Math.min(Math.round(playhead * documentRate), lastFrame));
	const time = frame / documentRate;
	const [formatId, setFormatId] = useState<TExportFormat>("png");
	const [scaleText, setScaleText] = useState<TScale>(doc.width <= 128 ? "8" : "1");
	// The rate picked for each format; a format not picked for yet starts on its own best.
	const [pickedRates, setPickedRates] = useState<Partial<Record<TExportFormat, number>>>({});
	const [progress, setProgress] = useState<number | null>(null);
	const format = EXPORT_FORMATS.find((candidate) => candidate.id === formatId) ?? EXPORT_FORMATS[0];
	const scale = Number.parseFloat(scaleText);
	const rates = frameRatesOf(format.id, doc);
	const rate = pickedRates[format.id] ?? defaultFrameRateOf(format.id, doc);
	const frameCount = frameCountOf(doc, rate);
	const isUnavailable = format.id === "video" && !canExportVideo();
	const width = Math.max(Math.round(doc.width * scale), 1);
	const height = Math.max(Math.round(doc.height * scale), 1);
	const sheet = sheetLayoutOf(doc);
	const isBusy = progress !== null;

	const facts: string[] = [];
	if (format.id === "spriteSheet") {
		facts.push(
			`${width * sheet.columns} × ${height * sheet.rows} px`,
			`${sheet.count} frames at ${width} × ${height} px, ${sheet.columns} per row`,
		);
	} else if (format.hasScale) {
		facts.push(`${width} × ${height} px`);
	} else {
		facts.push(`${doc.width} × ${doc.height}, scales to any size`);
	}
	if (format.isAnimated && format.id !== "spriteSheet") {
		facts.push(`${frameCount} frames at ${rateLabel(rate)} fps, ${doc.animation.duration} s`);
	}
	const isHeavy =
		format.hasScale &&
		format.isAnimated &&
		format.id !== "video" &&
		width * height * frameCount > 60_000_000;

	const run = async () => {
		setProgress(0);
		try {
			const blob = await exportDoc(doc, {
				format: format.id,
				scale,
				time,
				framesPerSecond: rates.length > 0 ? rate : undefined,
				onProgress: setProgress,
			});
			const name = `${fileNameOf(doc.name)}${format.id === "spriteSheet" ? "-sheet" : ""}.${fileExtensionOf(format, blob)}`;
			downloadBlob(blob, name);
			notify(
				`Exported ${name}`,
				`${(blob.size / 1024).toFixed(blob.size < 102_400 ? 1 : 0)} KB`,
				"success",
			);
			onClose();
		} catch {
			notify("Export failed", "Try a smaller scale or a shorter loop.", "error");
		}
		setProgress(null);
	};

	return (
		<Dialog
			open
			wide
			title="Export"
			onOpenChange={(open) => {
				if (!open && !isBusy) {
					onClose();
				}
			}}
			confirm={{
				label: isBusy ? "Exporting…" : `Export ${format.label}`,
				onConfirm: run,
				disabled: isBusy || isUnavailable,
				keepOpen: true,
			}}
		>
			<Tabs
				value={formatId}
				onChange={setFormatId}
				tabs={EXPORT_FORMATS.map((candidate) => ({ value: candidate.id, label: candidate.label }))}
			>
				<TabPanel value={formatId}>
					<div className={styles.layout}>
						<Preview doc={doc} isAnimated={format.isAnimated} time={time} framesPerSecond={rate} />

						<div className={styles.fields}>
							<SelectField
								label="Scale"
								value={scaleText}
								disabled={!format.hasScale}
								options={SCALES.map((value) => ({ value, label: `${value}×` }))}
								onChange={setScaleText}
								hint={format.hasScale ? undefined : "Vector formats scale to any size."}
							/>

							{!format.isAnimated && (
								<SliderField
									label="Frame"
									value={frame}
									min={0}
									max={lastFrame}
									step={1}
									disabled={lastFrame === 0}
									onChange={(value) => setFrame(Math.round(value))}
								/>
							)}

							{format.isAnimated && (
								<SelectField
									label="Frame rate"
									value={String(rate)}
									disabled={rates.length === 0}
									options={(rates.length > 0 ? rates : [rate]).map((value) => ({
										value: String(value),
										label: `${rateLabel(value)} fps`,
									}))}
									onChange={(value) =>
										setPickedRates({ ...pickedRates, [format.id]: Number.parseFloat(value) })
									}
									hint={rates.length > 0 ? undefined : "Uses the document's frame rate."}
								/>
							)}

							{isHeavy && <Hint>Large export. This may take a while and make a big file.</Hint>}

							{isUnavailable && <Hint>This browser can't export video. Use GIF instead.</Hint>}

							{format.id === "video" && !isUnavailable && (
								<Hint>
									Exports one loop as MP4, or WebM where the browser can't make MP4.
									{doc.background.isTransparent &&
										" Video can't be transparent, so the background color is filled in."}
								</Hint>
							)}

							{doc.background.isTransparent && format.id === "gif" && (
								<Hint>GIF transparency has hard edges, so glows are cut off where they fade.</Hint>
							)}

							<div
								className={styles.progress}
								role="progressbar"
								aria-label="Export progress"
								aria-valuemin={0}
								aria-valuemax={100}
								aria-valuenow={Math.round((progress ?? 0) * 100)}
								data-busy={isBusy || undefined}
							>
								<div
									className={styles.progressBar}
									style={{ width: `${(progress ?? 0) * 100}%` }}
								/>
							</div>

							<ul className={styles.facts}>
								{facts.map((fact) => (
									<li key={fact}>{fact}</li>
								))}
							</ul>
						</div>
					</div>
				</TabPanel>
			</Tabs>
		</Dialog>
	);
};

/** File → Export: the picture or the loop, as a file. */
export const ExportDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "export");
	const setDialog = useEditor((s) => s.setDialog);
	// Mounted only while open, so its choices start fresh and the preview costs nothing otherwise.
	return isOpen ? <ExportForm onClose={() => setDialog(null)} /> : null;
};
