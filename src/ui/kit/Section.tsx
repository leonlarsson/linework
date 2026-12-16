import { Collapsible } from "@base-ui/react/collapsible";
import { type ReactNode, useState } from "react";

import { APP_NAME } from "#/lib/app";

import { Icon, type TIconName } from "./Icon";
import { matchesFilter, PanelFilter, usePanelFilter } from "./PanelFilter";

import styles from "./Section.module.css";

/** Where a section's fold is remembered in this browser. */
const storageKeyOf = (id: string) => `${APP_NAME.toLowerCase()}:section:${id}`;

/** Whether the section was left open, or null when nothing is remembered (or storage is off). */
const readIsOpen = (id: string | undefined) => {
	if (!id) {
		return null;
	}
	try {
		const stored = localStorage.getItem(storageKeyOf(id));
		return stored === null ? null : stored === "1";
	} catch {
		return null;
	}
};

const rememberIsOpen = (id: string, isOpen: boolean) => {
	try {
		localStorage.setItem(storageKeyOf(id), isOpen ? "1" : "0");
	} catch {
		// No storage (private mode, full): it just starts as `defaultOpen` says next time.
	}
};

interface ISectionProps {
	title: string;
	icon?: TIconName;
	/** The section's fields. */
	children: ReactNode;
	/**
	 * A control at the right of the header, e.g. the feature's on/off Switch or an IconButton.
	 * Using it doesn't fold the section.
	 */
	action?: ReactNode;
	/** Open until it's folded for the first time. */
	defaultOpen?: boolean;
	/** Remembers in this browser whether it's open. Unique and stable, e.g. "inspector.stroke". */
	id?: string;
}

/**
 * A panel section that folds: a header (chevron, icon, title, action) over its fields, with a
 * hairline to the next section. Clicking the header folds it; Enter and Space do too.
 */
export const Section = ({
	title,
	icon,
	children,
	action,
	defaultOpen = true,
	id,
}: ISectionProps) => {
	// Kept with the id it belongs to: the same spot in a panel may show another section next.
	const [fold, setFold] = useState(() => ({ id, isOpen: readIsOpen(id) ?? defaultOpen }));
	let isOpen = fold.isOpen;
	if (fold.id !== id) {
		isOpen = readIsOpen(id) ?? defaultOpen;
		setFold({ id, isOpen });
	}
	// While its panel is searched, a section is open whatever its fold, and the fold is left alone.
	const query = usePanelFilter();
	const isTitleFound = query !== "" && matchesFilter(title, query);
	return (
		<Collapsible.Root
			render={<section />}
			className={styles.section}
			open={isOpen || query !== ""}
			data-filtering={(query !== "" && !isTitleFound) || undefined}
			data-filter-match={isTitleFound || undefined}
			onOpenChange={(next) => {
				if (query !== "") {
					return;
				}
				setFold({ id, isOpen: next });
				if (id) {
					rememberIsOpen(id, next);
				}
			}}
		>
			<header className={styles.header}>
				<Collapsible.Trigger className={styles.trigger}>
					<span className={styles.chevron}>
						<Icon name="chevronRight" size={12} />
					</span>

					{icon && (
						<span className={styles.icon}>
							<Icon name={icon} size={12} />
						</span>
					)}

					<h3 className={styles.title}>{title}</h3>
				</Collapsible.Trigger>

				{action && <div className={styles.action}>{action}</div>}
			</header>

			<Collapsible.Panel className={styles.body}>
				{isTitleFound ? <PanelFilter query="">{children}</PanelFilter> : children}
			</Collapsible.Panel>
		</Collapsible.Root>
	);
};
