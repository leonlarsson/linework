import type { ReactNode } from "react";

import { Hint } from "./Hint";

import styles from "./Fields.module.css";

interface IFieldLayoutProps {
	/** The label cell: a `<label>`, or a number field's scrub area around one. */
	labelCell: ReactNode;
	/** The control. */
	children: ReactNode;
	action?: ReactNode;
	hint?: ReactNode;
}

/**
 * What goes inside every field's wrapper (`styles.field`): the row (label cell, control,
 * action slot) and the hint under it. The wrapper is the caller's, because a number field's
 * has to be the number root that its label and its box both sit in.
 */
export const FieldLayout = ({ labelCell, children, action, hint }: IFieldLayoutProps) => {
	return (
		<>
			<div className={styles.row}>
				{labelCell}

				<div className={styles.control}>{children}</div>

				{action && <div className={styles.action}>{action}</div>}
			</div>

			{hint && <Hint>{hint}</Hint>}
		</>
	);
};
