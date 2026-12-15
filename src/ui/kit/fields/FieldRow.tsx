import type { ReactNode } from "react";

import styles from "./Fields.module.css";

/** Two or three small things side by side, the full width with no label (e.g. two buttons). */
export const FieldRow = ({ children }: { children: ReactNode }) => {
	return <div className={styles.fieldRow}>{children}</div>;
};
