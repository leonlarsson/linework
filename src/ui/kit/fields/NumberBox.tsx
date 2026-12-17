import { NumberField as BaseNumberField } from "@base-ui/react/number-field";
import type { ReactNode } from "react";

import { Icon } from "../Icon";

import styles from "./Fields.module.css";

/** Numbers show up to three decimals, with a dot and no thousands separators. */
export const NUMBER_FORMAT: Intl.NumberFormatOptions = {
	maximumFractionDigits: 3,
	useGrouping: false,
};
export const NUMBER_LOCALE = "en-US";

/** The pointer shown while a number is dragged by its label or its letter. */
export const ScrubCursor = () => {
	return (
		<BaseNumberField.ScrubAreaCursor className={styles.scrubCursor}>
			<Icon name="scrub" size={16} />
		</BaseNumberField.ScrubAreaCursor>
	);
};

interface INumberBoxProps {
	/** The accessible name, when no `<label>` points at the box. */
	ariaLabel?: string;
	/** A unit shown muted inside the box, after the number: "px", "°", "%". */
	suffix?: string;
	/** Shown inside the box before the number, e.g. a vector's axis letter. */
	prefix?: ReactNode;
}

/** The number box itself: a sunken well. Must sit inside a number field's root. */
export const NumberBox = ({ ariaLabel, suffix, prefix }: INumberBoxProps) => {
	return (
		<BaseNumberField.Group className={styles.well} data-number-box="">
			{prefix}

			<BaseNumberField.Input
				className={styles.wellInput}
				data-number=""
				aria-label={ariaLabel}
				// Typing replaces the number, as in any editor's number box.
				onFocus={(event) => event.currentTarget.select()}
			/>

			{suffix && (
				<span className={styles.suffix} data-tight={suffix === "°" || undefined}>
					{suffix}
				</span>
			)}
		</BaseNumberField.Group>
	);
};
