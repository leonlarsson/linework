import type { ReactNode } from "react";

import { Icon } from "../Icon";

import styles from "./Fields.module.css";

interface IHintProps {
	children: ReactNode;
	/** "warning": something to know before acting, in amber with a warning icon so it isn't missed. */
	tone?: "muted" | "warning";
}

/** A small line of helper text under a field or at the end of a section. */
export const Hint = ({ children, tone = "muted" }: IHintProps) => {
	return (
		<p className={styles.hint} data-tone={tone}>
			{tone === "warning" && <Icon name="warning" size={12} />}

			<span>{children}</span>
		</p>
	);
};
