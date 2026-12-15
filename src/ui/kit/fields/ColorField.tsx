import { type CSSProperties, type ReactNode, useId } from "react";

import { Popover } from "../Popover";

import { ColorPicker } from "./ColorPicker";
import { DraftInput } from "./DraftInput";
import { Field } from "./Field";
import { readHex } from "./hex";

import styles from "./Fields.module.css";

interface IColorFieldProps {
	label: string;
	/** "#rrggbb", or "#rrggbbaa" when see-through. */
	value: string;
	onChange: (color: string) => void;
	/** Colours to pick with one click in the picker, e.g. the drawing's palette. */
	swatches?: string[];
	action?: ReactNode;
	disabled?: boolean;
	hint?: ReactNode;
}

/**
 * A colour: its swatch, which opens the picker, and its hex code, which can be typed
 * (Enter or leaving the box applies it). The code is always shown, so a colour is never told
 * by sight alone.
 */
export const ColorField = ({
	label,
	value,
	onChange,
	swatches,
	action,
	disabled,
	hint,
}: IColorFieldProps) => {
	const id = useId();
	return (
		<Field label={label} htmlFor={id} action={action} hint={hint} disabled={disabled}>
			<div className={styles.well} data-disabled={disabled || undefined}>
				<Popover
					label={label}
					side="bottom"
					align="start"
					trigger={
						<button
							type="button"
							className={styles.colorChip}
							style={{ "--swatch-color": value } as CSSProperties}
							aria-label={`Pick ${label.toLowerCase()}`}
							disabled={disabled}
						/>
					}
				>
					<ColorPicker value={value} onChange={onChange} swatches={swatches} />
				</Popover>

				<DraftInput
					id={id}
					value={value}
					onCommit={onChange}
					parse={readHex}
					disabled={disabled}
					isCode
					maxLength={9}
				/>
			</div>
		</Field>
	);
};
