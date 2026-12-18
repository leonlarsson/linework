import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { type ReactNode, useId } from "react";

import { Icon, type TIconName } from "../Icon";
import { Tooltip } from "../Tooltip";

import { Field } from "./Field";

import styles from "./Fields.module.css";

interface ISegmentedFieldProps<TValue extends string> {
	label: string;
	value: TValue;
	/** With an `icon` the option shows just the icon; its label is the tooltip and accessible name. */
	/** An option with `disabled` is shown greyed out: there, but not to be had right now. */
	options: { value: TValue; label: string; icon?: TIconName; disabled?: boolean }[];
	onChange: (value: TValue) => void;
	disabled?: boolean;
	action?: ReactNode;
	hint?: ReactNode;
}

/** A choice of a few options, all visible at once as one strip of buttons. */
export const SegmentedField = <TValue extends string>({
	label,
	value,
	options,
	onChange,
	disabled,
	action,
	hint,
}: ISegmentedFieldProps<TValue>) => {
	const labelId = useId();
	return (
		<Field label={label} labelId={labelId} action={action} hint={hint} disabled={disabled}>
			<ToggleGroup<TValue>
				className={styles.segments}
				aria-labelledby={labelId}
				value={[value]}
				disabled={disabled}
				onValueChange={(next) => {
					// Pressing the chosen one again leaves nothing pressed: it stays chosen.
					const picked = next[0];
					if (picked !== undefined) {
						onChange(picked);
					}
				}}
			>
				{options.map((option) =>
					option.icon ? (
						<Tooltip key={option.value} label={option.label}>
							<Toggle<TValue>
								className={styles.segment}
								value={option.value}
								aria-label={option.label}
								disabled={option.disabled}
							>
								<Icon name={option.icon} size={14} />
							</Toggle>
						</Tooltip>
					) : (
						<Toggle<TValue>
							key={option.value}
							className={styles.segment}
							value={option.value}
							disabled={option.disabled}
						>
							<span className={styles.segmentLabel}>{option.label}</span>
						</Toggle>
					),
				)}
			</ToggleGroup>
		</Field>
	);
};
