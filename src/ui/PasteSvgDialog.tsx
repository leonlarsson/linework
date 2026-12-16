import { useState } from "react";

import { svgInText } from "#/doc/svgText";
import { importSvgText } from "#/editor/importing";
import { useEditor } from "#/editor/store";

import { Dialog, Hint, TextAreaField } from "./kit";

const PasteSvgForm = ({ onClose }: { onClose: () => void }) => {
	const [code, setCode] = useState("");
	const isSvg = svgInText(code) !== null;
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			title="Paste SVG code"
			description="From a file, or copied out of a web page's HTML."
			closeLabel="Cancel"
			confirm={{
				label: "Import",
				disabled: !isSvg,
				onConfirm: () => {
					importSvgText(code, "the pasted SVG", "Pasted SVG");
				},
			}}
		>
			<TextAreaField
				label="SVG code"
				value={code}
				onChange={setCode}
				placeholder={'<svg viewBox="0 0 24 24">…</svg>'}
				rowCount={10}
				startsFocused
			/>

			<Hint>
				{code.trim() === ""
					? "Anything around the <svg> is ignored, and a lone <path> works too. With nothing open, Ctrl+V on the canvas does the same without this box."
					: isSvg
						? "There's an SVG in this. Its paths become shapes, kept together in a group."
						: "No <svg> found in this yet."}
			</Hint>
		</Dialog>
	);
};

/** File → Paste SVG code: a box for SVG as text, for when it isn't a file. */
export const PasteSvgDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "pasteSvg");
	const setDialog = useEditor((s) => s.setDialog);
	// Mounted only while open, so it starts empty every time.
	return isOpen ? <PasteSvgForm onClose={() => setDialog(null)} /> : null;
};
