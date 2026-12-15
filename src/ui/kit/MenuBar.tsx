import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Menubar } from "@base-ui/react/menubar";
import type { ReactNode } from "react";

import { releaseFocusAfterClosing } from "./focus";
import { MenuPopup } from "./Menu";

import styles from "./MenuBar.module.css";

/**
 * The app's menu bar (File, Edit, Select…). A click opens a menu; while one is open, moving
 * onto a neighbour switches to it, and the left and right arrow keys do the same.
 */
export const MenuBar = ({ children }: { children: ReactNode }) => {
	return <Menubar className={styles.bar}>{children}</Menubar>;
};

interface IMenuBarMenuProps {
	/** The word in the bar, e.g. "File". */
	label: string;
	/** MenuItem, SubMenu, MenuSeparator and the other menu parts. */
	children: ReactNode;
}

/** One menu of a MenuBar. */
export const MenuBarMenu = ({ label, children }: IMenuBarMenuProps) => {
	return (
		<BaseMenu.Root
			onOpenChangeComplete={(open) => {
				if (!open) {
					releaseFocusAfterClosing();
				}
			}}
		>
			<BaseMenu.Trigger className={styles.trigger}>{label}</BaseMenu.Trigger>

			<MenuPopup sideOffset={3}>{children}</MenuPopup>
		</BaseMenu.Root>
	);
};
