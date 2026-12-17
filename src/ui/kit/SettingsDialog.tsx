import { type ReactNode, useState } from "react";

import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { SearchField } from "./fields";

import styles from "./SettingsDialog.module.css";

/** One setting: a field from the kit, with its label repeated here so it can be searched. */
export interface ISettingsRow {
	label: string;
	field: ReactNode;
	/** More words that find it. */
	keywords?: string;
}

export interface ISettingsGroup {
	title: string;
	rows: ISettingsRow[];
}

export interface ISettingsPage {
	id: string;
	label: string;
	groups: ISettingsGroup[];
	/** Puts this page's settings back to their defaults; `isChanged` says whether any differs now. */
	reset?: { onReset: () => void; isChanged: boolean };
}

interface ISettingsDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	/** What the search box is called, e.g. "Search preferences". */
	searchLabel: string;
	pages: ISettingsPage[];
	/** A line under the page list, e.g. where these settings are kept. */
	note?: string;
	/** Puts every setting back to its default. */
	resetAll?: { label: string; onReset: () => void; isChanged: boolean };
}

const matches = (row: ISettingsRow, words: string[]) => {
	const text = `${row.label} ${row.keywords ?? ""}`.toLowerCase();
	return words.every((word) => text.includes(word));
};

/**
 * A settings window: a search and the pages on the left, the open page's settings on the
 * right, one per row, in titled groups. Searching shows the settings of every page that
 * match, by their label or their keywords, under their page's name.
 */
export const SettingsDialog = ({
	open,
	onOpenChange,
	title,
	searchLabel,
	pages,
	note,
	resetAll,
}: ISettingsDialogProps) => {
	const [pageId, setPageId] = useState(pages[0]?.id ?? "");
	const [query, setQuery] = useState("");
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const isSearching = words.length > 0;
	const shown = (isSearching ? pages : pages.filter((page) => page.id === pageId))
		.map((page) => ({
			...page,
			groups: page.groups
				.map((group) => ({
					...group,
					rows: isSearching ? group.rows.filter((row) => matches(row, words)) : group.rows,
				}))
				.filter((group) => group.rows.length > 0),
		}))
		.filter((page) => page.groups.length > 0);
	return (
		<Dialog open={open} onOpenChange={onOpenChange} title={title} closeLabel="Done" wide>
			<div className={styles.columns}>
				<nav className={styles.nav}>
					<div className={styles.search}>
						<SearchField
							label={searchLabel}
							placeholder={searchLabel}
							value={query}
							onChange={setQuery}
						/>
					</div>

					<ul className={styles.pages}>
						{pages.map((page) => (
							<li key={page.id}>
								<button
									type="button"
									className={styles.page}
									aria-current={!isSearching && page.id === pageId ? "page" : undefined}
									onClick={() => {
										setQuery("");
										setPageId(page.id);
									}}
								>
									{page.label}
								</button>
							</li>
						))}
					</ul>

					<div className={styles.foot}>
						{note && <p className={styles.note}>{note}</p>}

						{resetAll && (
							<Button size="sm" block disabled={!resetAll.isChanged} onClick={resetAll.onReset}>
								{resetAll.label}
							</Button>
						)}
					</div>
				</nav>

				<div className={styles.content}>
					{shown.length === 0 && <p className={styles.empty}>No matching settings.</p>}

					{shown.map((page) => (
						<section key={page.id} className={styles.pageBody}>
							{isSearching && <h3 className={styles.pageTitle}>{page.label}</h3>}

							{page.groups.map((group) => (
								<div key={group.title} className={styles.group}>
									<h4 className={styles.groupTitle}>{group.title}</h4>

									{group.rows.map((row) => (
										<div key={row.label} className={styles.row}>
											{row.field}
										</div>
									))}
								</div>
							))}

							{page.reset && !isSearching && (
								<div className={styles.pageActions}>
									<Button size="sm" disabled={!page.reset.isChanged} onClick={page.reset.onReset}>
										{`Reset ${page.label}`}
									</Button>
								</div>
							)}
						</section>
					))}
				</div>
			</div>
		</Dialog>
	);
};
