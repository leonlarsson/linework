import type { Font } from "opentype.js";
import { useEffect, useRef, useState } from "react";

import { mainColorOf } from "#/doc/paint";
import { useEditor } from "#/editor/store";
import {
	addFontFile,
	DEFAULT_FONT_ID,
	fontChoices,
	type ITextLayout,
	layoutText,
	loadFont,
	placeText,
} from "#/editor/text";

import {
	Button,
	ColorField,
	Dialog,
	Hint,
	NumberField,
	SelectField,
	SwitchField,
	TextAreaField,
} from "./kit";

import styles from "./TextDialog.module.css";

const PREVIEW_WIDTH = 300;
const PREVIEW_HEIGHT = 150;

/** The text as it will look, fitted into the box. */
const Preview = ({ layout, color }: { layout: ITextLayout | null; color: string }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const ctx = canvas.current?.getContext("2d");
		if (!ctx) {
			return;
		}
		const ratio = window.devicePixelRatio || 1;
		ctx.canvas.width = PREVIEW_WIDTH * ratio;
		ctx.canvas.height = PREVIEW_HEIGHT * ratio;
		if (!layout || layout.width <= 0 || layout.height <= 0) {
			return;
		}
		const fit = Math.min(
			(PREVIEW_WIDTH - 24) / layout.width,
			(PREVIEW_HEIGHT - 24) / layout.height,
			1,
		);
		ctx.setTransform(
			fit * ratio,
			0,
			0,
			fit * ratio,
			(PREVIEW_WIDTH / 2 - (layout.x + layout.width / 2) * fit) * ratio,
			(PREVIEW_HEIGHT / 2 - (layout.y + layout.height / 2) * fit) * ratio,
		);
		ctx.fillStyle = color;
		for (const letter of layout.letters) {
			ctx.fill(new Path2D(letter.d));
		}
	}, [layout, color]);
	return <canvas ref={canvas} className={styles.preview} aria-label="How the text will look" />;
};

/** The Text tool's dialog: what to write, in which font, how large. It becomes shapes. */
export const TextDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "text");
	const setDialog = useEditor((s) => s.setDialog);
	const brush = useEditor((s) => s.brush);
	const palette = useEditor((s) => s.doc.palette);
	const artboardHeight = useEditor((s) => s.doc.height);

	const [text, setText] = useState("Hello");
	const [fontId, setFontId] = useState(DEFAULT_FONT_ID);
	const [size, setSize] = useState<number | null>(null);
	const [letterSpacing, setLetterSpacing] = useState(0);
	const [lineHeight, setLineHeight] = useState(1.15);
	const [isPerLetter, setPerLetter] = useState(true);
	const [ownColor, setOwnColor] = useState<string | null>(null);
	const [choices, setChoices] = useState(fontChoices);
	const [loaded, setLoaded] = useState<{ id: string; font: Font } | null>(null);
	const fileInput = useRef<HTMLInputElement>(null);

	// Until a size is chosen, a sixth of the artboard's height: readable on any artboard.
	const shownSize = size ?? Math.max(Math.round(artboardHeight / 6), 8);
	const color = ownColor ?? mainColorOf(brush.fill ?? brush.stroke.paint);

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		let isCurrent = true;
		loadFont(fontId).then(
			(font) => {
				if (isCurrent) {
					setLoaded({ id: fontId, font });
				}
			},
			() => undefined,
		);
		return () => {
			isCurrent = false;
		};
	}, [isOpen, fontId]);

	const font = loaded?.id === fontId ? loaded.font : null;
	const options = { text, size: shownSize, letterSpacing: letterSpacing / 100, lineHeight };
	const layout = font ? layoutText(font, options) : null;
	const missing = layout ? [...new Set(layout.missing)] : [];

	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => setDialog(open ? "text" : null)}
			title="Text"
			description="What you type becomes shapes made of the font's outlines. They can't be retyped afterwards, but everything else can be done to them."
			closeLabel="Cancel"
			wide
			confirm={{
				label: "Place the text",
				disabled: !layout || layout.letters.length === 0,
				onConfirm: () => {
					void placeText({ ...options, fontId, color, isPerLetter });
				},
			}}
		>
			<div className={styles.layout}>
				<div className={styles.fields}>
					<TextAreaField
						label="Text"
						value={text}
						onChange={setText}
						placeholder="Type here. Enter starts a new line."
						startsFocused
					/>

					<SelectField
						label="Font"
						value={fontId}
						options={choices.map((choice) => ({ value: choice.id, label: choice.label }))}
						onChange={setFontId}
					/>

					<div className={styles.own}>
						<Button size="sm" icon="upload" onClick={() => fileInput.current?.click()}>
							Use a font file…
						</Button>

						<input
							ref={fileInput}
							className={styles.file}
							type="file"
							accept=".ttf,.otf,.woff"
							aria-label="A font file"
							tabIndex={-1}
							onChange={(event) => {
								const file = event.target.files?.[0];
								event.target.value = "";
								if (file) {
									void addFontFile(file).then((choice) => {
										if (choice) {
											setChoices(fontChoices());
											setFontId(choice.id);
										}
									});
								}
							}}
						/>
					</div>

					<NumberField
						label="Size"
						value={shownSize}
						min={4}
						max={2000}
						step={1}
						suffix="px"
						onChange={setSize}
					/>

					<NumberField
						label="Letter spacing"
						value={letterSpacing}
						min={-20}
						max={200}
						step={1}
						suffix="%"
						onChange={setLetterSpacing}
					/>

					<NumberField
						label="Line height"
						value={lineHeight}
						min={0.5}
						max={4}
						step={0.05}
						suffix="×"
						onChange={setLineHeight}
					/>

					<ColorField label="Colour" value={color} swatches={palette} onChange={setOwnColor} />

					<SwitchField
						label="A shape for every letter"
						checked={isPerLetter}
						onChange={setPerLetter}
						hint={
							isPerLetter
								? "Each letter can move, turn and be filled by itself."
								: "All of it is one shape. Object → Split into parts takes it apart later."
						}
					/>
				</div>

				<div className={styles.side}>
					<Preview layout={layout} color={color} />

					{!font && <Hint>Loading the font…</Hint>}

					{missing.length > 0 && (
						<Hint>
							This font has no letter for {missing.join(" ")}:{" "}
							{missing.length === 1 ? "it" : "they"} will be left out.
						</Hint>
					)}

					{layout && (
						<Hint>
							{`${layout.letters.length} letter${layout.letters.length === 1 ? "" : "s"}, ${Math.round(layout.width)} × ${Math.round(layout.height)} on the artboard.`}
						</Hint>
					)}
				</div>
			</div>
		</Dialog>
	);
};
