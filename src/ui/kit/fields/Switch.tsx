import { Switch as BaseSwitch } from "@base-ui/react/switch";

import styles from "./Fields.module.css";

interface ISwitchProps {
	checked: boolean;
	onChange: (checked: boolean) => void;
	/** The accessible name: what it turns on, e.g. "Glow". */
	label: string;
	disabled?: boolean;
	/** For a `<label htmlFor>` that names it instead (SwitchField); `label` is then not read out. */
	id?: string;
}

/** A bare small switch, e.g. a feature's on/off in its section's header. In a row, use SwitchField. */
export const Switch = ({ checked, onChange, label, disabled, id }: ISwitchProps) => {
	return (
		<BaseSwitch.Root
			id={id}
			className={styles.switch}
			aria-label={id ? undefined : label}
			checked={checked}
			disabled={disabled}
			onCheckedChange={(next) => onChange(next)}
		>
			<BaseSwitch.Thumb className={styles.switchThumb} />
		</BaseSwitch.Root>
	);
};
