import { type ReactNode, useId } from "react";

import { DraftInput } from "./DraftInput";
import { Field } from "./Field";

import styles from "./Fields.module.css";

interface ITextFieldProps {
	label: string;
	value: string;
	/** Called on Enter or when the box loses focus, not per keystroke. */
	onChange: (value: string) => void;
	placeholder?: string;
	disabled?: boolean;
	action?: ReactNode;
	hint?: ReactNode;
}

/** A line of text, e.g. a name. */
export const TextField = ({
	label,
	value,
	onChange,
	placeholder,
	disabled,
	action,
	hint,
}: ITextFieldProps) => {
	const id = useId();
	return (
		<Field label={label} htmlFor={id} action={action} hint={hint} disabled={disabled}>
			<div className={styles.well} data-disabled={disabled || undefined}>
				<DraftInput
					id={id}
					value={value}
					onCommit={onChange}
					placeholder={placeholder}
					disabled={disabled}
				/>
			</div>
		</Field>
	);
};
