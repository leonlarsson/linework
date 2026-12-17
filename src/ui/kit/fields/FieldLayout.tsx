import { cloneElement, type ReactElement, type ReactNode } from "react";

import { Tooltip } from "../Tooltip";

import styles from "./Fields.module.css";

interface IFieldLayoutProps {
	/** The label cell: a `<label>` in a box, or a number field's scrub area around one. */
	labelCell: ReactElement<{ "data-explains"?: string }>;
	/** The control. */
	children: ReactNode;
	action?: ReactNode;
	/** What the field is for: a tooltip on its label. */
	hint?: ReactNode;
}

/**
 * What goes inside every field's wrapper (`styles.field`): the row (label cell, control,
 * action slot). A hint is a tooltip on the label, which is underlined with dots to say so:
 * panels stay rows of controls, and the explaining is there for whoever points at a name.
 * The wrapper is the caller's, because a number field's has to be the number root that its
 * label and its box both sit in.
 */
export const FieldLayout = ({ labelCell, children, action, hint }: IFieldLayoutProps) => {
	return (
		<div className={styles.row}>
			{hint ? (
				<Tooltip label={hint} side="left">
					{cloneElement(labelCell, { "data-explains": "" })}
				</Tooltip>
			) : (
				labelCell
			)}

			<div className={styles.control}>{children}</div>

			{action && <div className={styles.action}>{action}</div>}
		</div>
	);
};
