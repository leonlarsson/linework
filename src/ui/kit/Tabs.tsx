import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ReactNode } from "react";

import { Icon, type TIconName } from "./Icon";

import styles from "./Tabs.module.css";

interface ITabsProps<TValue extends string> {
	value: TValue;
	onChange: (value: TValue) => void;
	tabs: { value: TValue; label: string; icon?: TIconName }[];
	/** One TabPanel per tab. */
	children: ReactNode;
}

/**
 * A row of tabs over their panels; a mint line marks the open one. The arrow keys move along
 * the tabs, and Enter or Space opens the one that has focus.
 */
export const Tabs = <TValue extends string>({
	value,
	onChange,
	tabs,
	children,
}: ITabsProps<TValue>) => {
	return (
		<BaseTabs.Root
			className={styles.root}
			value={value}
			onValueChange={(next) => onChange(next as TValue)}
		>
			<BaseTabs.List className={styles.list}>
				{tabs.map((tab) => (
					<BaseTabs.Tab key={tab.value} value={tab.value} className={styles.tab}>
						{tab.icon && <Icon name={tab.icon} size={14} />}

						<span className={styles.tabLabel}>{tab.label}</span>
					</BaseTabs.Tab>
				))}

				<BaseTabs.Indicator className={styles.indicator} />
			</BaseTabs.List>

			{children}
		</BaseTabs.Root>
	);
};

interface ITabPanelProps {
	/** The tab it belongs to. */
	value: string;
	children: ReactNode;
}

export const TabPanel = ({ value, children }: ITabPanelProps) => {
	return (
		<BaseTabs.Panel value={value} className={styles.panel}>
			{children}
		</BaseTabs.Panel>
	);
};
