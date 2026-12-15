import { NumberField as BaseNumberField } from "@base-ui/react/number-field";
import { type ReactNode, useId } from "react";

import { Field } from "./Field";
import { NUMBER_FORMAT, NUMBER_LOCALE, NumberBox, ScrubCursor } from "./NumberBox";

import styles from "./Fields.module.css";

interface IAxisProps {
	/** The accessible name: the field's label and the axis, e.g. "Position X". */
	name: string;
	/** The letter inside the box. */
	letter: string;
	value: number;
	onChange: (value: number) => void;
	step: number;
	min?: number;
	max?: number;
	suffix?: string;
	disabled?: boolean;
	id?: string;
}

/** One number of the pair: its letter scrubs, the box takes typed values. */
const Axis = ({
	name,
	letter,
	value,
	onChange,
	step,
	min,
	max,
	suffix,
	disabled,
	id,
}: IAxisProps) => {
	return (
		<BaseNumberField.Root
			id={id}
			className={styles.axis}
			value={value}
			min={min}
			max={max}
			step={step}
			format={NUMBER_FORMAT}
			locale={NUMBER_LOCALE}
			disabled={disabled}
			onValueChange={(next) => {
				if (next !== null) {
					onChange(next);
				}
			}}
		>
			<NumberBox
				ariaLabel={name}
				suffix={suffix}
				prefix={
					<BaseNumberField.ScrubArea className={styles.axisLetter}>
						<span aria-hidden="true">{letter}</span>

						<ScrubCursor />
					</BaseNumberField.ScrubArea>
				}
			/>
		</BaseNumberField.Root>
	);
};

interface IVectorFieldProps {
	label: string;
	value: [number, number];
	onChange: (value: [number, number]) => void;
	/** The letter inside each box. */
	labels?: [string, string];
	step?: number;
	min?: number;
	max?: number;
	/** A unit shown inside both boxes. */
	suffix?: string;
	action?: ReactNode;
	disabled?: boolean;
	hint?: ReactNode;
}

/** Two numbers on one row (a position, a size); drag a box's letter to scrub its number. */
export const VectorField = ({
	label,
	value,
	onChange,
	labels = ["X", "Y"],
	step = 1,
	min,
	max,
	suffix,
	action,
	disabled,
	hint,
}: IVectorFieldProps) => {
	const id = useId();
	return (
		<Field label={label} htmlFor={id} action={action} hint={hint} disabled={disabled}>
			<div className={styles.vector}>
				<Axis
					id={id}
					name={`${label} ${labels[0]}`}
					letter={labels[0]}
					value={value[0]}
					onChange={(next) => onChange([next, value[1]])}
					step={step}
					min={min}
					max={max}
					suffix={suffix}
					disabled={disabled}
				/>

				<Axis
					name={`${label} ${labels[1]}`}
					letter={labels[1]}
					value={value[1]}
					onChange={(next) => onChange([value[0], next])}
					step={step}
					min={min}
					max={max}
					suffix={suffix}
					disabled={disabled}
				/>
			</div>
		</Field>
	);
};
