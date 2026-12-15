import { useEffect, useRef, useState } from "react";

import { buildDisplayList } from "#/doc/displayList";
import type { TDoc } from "#/doc/schema";
import { useEditor } from "#/editor/store";
import { notify } from "#/editor/toasts";
import { downloadBlob, fileNameOf } from "#/lib/download";
import { renderToCanvas } from "#/render/drawCanvas";
import {
	EXPORT_FORMATS,
	exportDoc,
	frameCountOf,
	sheetLayoutOf,
	type TExportFormat,
} from "#/render/exports";

import { Dialog, Hint, SegmentedField, SelectField } from "./kit";

import styles from "./ExportDialog.module.css";

const SCALES = ["0.5", "1", "2", "3", "4", "8", "16"] as const;
type TScale = (typeof SCALES)[number];

/** The longest side of the preview, in px. */
const PREVIEW_SIZE = 260;

interface IPreviewProps {
	doc: TDoc;
	/** Plays the loop; else shows the frame at `time`. */
	isAnimated: boolean;
	time: number;
}

/** What will be exported, small: the frame, or the loop playing. */
const Preview = ({ doc, isAnimated, time }: IPreviewProps) => {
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
			const { duration, framesPerSecond } = doc.animation;
			const elapsed = ((performance.now() - started) / 1000) % duration;
			// Frame by frame, as the export will be.
			draw(Math.floor(elapsed * framesPerSecond) / framesPerSecond);
			request = requestAnimationFrame(tick);
		};
		request = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(request);
	}, [doc, isAnimated, time, scale]);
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
	const time = useEditor((s) => s.time);
	const [formatId, setFormatId] = useState<TExportFormat>("png");
	const [scaleText, setScaleText] = useState<TScale>(doc.width <= 128 ? "8" : "1");
	const [progress, setProgress] = useState<number | null>(null);
	const format = EXPORT_FORMATS.find((candidate) => candidate.id === formatId) ?? EXPORT_FORMATS[0];
	const scale = Number.parseFloat(scaleText);
	const frameCount = frameCountOf(doc);
	const width = Math.max(Math.round(doc.width * scale), 1);
	const height = Math.max(Math.round(doc.height * scale), 1);
	const sheet = sheetLayoutOf(doc);
	const isBusy = progress !== null;

	const facts: string[] = [];
	if (format.id === "spriteSheet") {
		facts.push(
			`${width * sheet.columns} × ${height * sheet.rows} px`,
			`${sheet.count} frames of ${width} × ${height}, ${sheet.columns} across`,
		);
	} else if (format.hasScale) {
		facts.push(`${width} × ${height} px`);
	} else {
		facts.push(`${doc.width} × ${doc.height}, sharp at any size`);
	}
	if (format.isAnimated && format.id !== "spriteSheet") {
		facts.push(
			`${frameCount} frames at ${doc.animation.framesPerSecond} a second, ${doc.animation.duration} s`,
		);
	}
	if (!format.isAnimated) {
		facts.push(`the frame at the playhead (${Math.round(time * doc.animation.framesPerSecond)})`);
	}
	const isHeavy = format.hasScale && format.isAnimated && width * height * frameCount > 60_000_000;

	const run = async () => {
		setProgress(0);
		try {
			const blob = await exportDoc(doc, {
				format: format.id,
				scale,
				time,
				onProgress: setProgress,
			});
			const name = `${fileNameOf(doc.name)}${format.id === "spriteSheet" ? "-sheet" : ""}.${format.extension}`;
			downloadBlob(blob, name);
			notify(
				`Exported ${name}`,
				`${(blob.size / 1024).toFixed(blob.size < 102_400 ? 1 : 0)} KB`,
				"success",
			);
			onClose();
		} catch {
			notify("The export didn't work", "Try a smaller scale or a shorter loop.", "error");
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
				disabled: isBusy,
				keepOpen: true,
			}}
		>
			<div className={styles.format}>
				<SegmentedField
					label="Format"
					value={formatId}
					options={EXPORT_FORMATS.map((candidate) => ({
						value: candidate.id,
						label: candidate.label,
					}))}
					onChange={setFormatId}
					hint={format.description}
				/>
			</div>

			<div className={styles.layout}>
				<Preview doc={doc} isAnimated={format.isAnimated} time={time} />

				<div className={styles.fields}>
					<SelectField
						label="Scale"
						value={scaleText}
						disabled={!format.hasScale}
						options={SCALES.map((value) => ({ value, label: `${value}×` }))}
						onChange={setScaleText}
						hint={format.hasScale ? undefined : "Vectors have no pixels to scale."}
					/>

					<ul className={styles.facts}>
						{facts.map((fact) => (
							<li key={fact}>{fact}</li>
						))}
					</ul>

					{isHeavy && (
						<Hint>That's a lot of pixels: this may take a while, and make a large file.</Hint>
					)}

					{doc.background.isTransparent && format.id === "gif" && (
						<Hint>
							A GIF's see-through background has hard edges: glows are cut off where they fade.
						</Hint>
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
						<div className={styles.progressBar} style={{ width: `${(progress ?? 0) * 100}%` }} />
					</div>
				</div>
			</div>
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
