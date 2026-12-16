import { createContext, type ReactNode, useContext } from "react";

const FilterContext = createContext("");

/** What a panel is being searched for, lower-cased; empty when it isn't. */
export const usePanelFilter = () => useContext(FilterContext);

/** Whether a title or a label is what's searched for: every word typed is somewhere in it. */
export const matchesFilter = (text: string, query: string) => {
	const lowered = text.toLowerCase();
	return query.split(/\s+/).every((word) => lowered.includes(word));
};

/**
 * What a field's wrapper takes so its panel's search can hide or find it: spread it on the
 * element that carries `styles.field`.
 */
export const useFieldFilter = (label: string) => {
	const query = usePanelFilter();
	const isFound = query !== "" && matchesFilter(label, query);
	return { hidden: query !== "" && !isFound, "data-filter-match": isFound || undefined };
};

interface IPanelFilterProps {
	/** What was typed into the panel's search box. */
	query: string;
	children: ReactNode;
}

/**
 * Searches the panel inside it: a `Section` whose title matches stays whole, any other keeps
 * only the fields whose labels match, and one with none of those goes.
 */
export const PanelFilter = ({ query, children }: IPanelFilterProps) => (
	<FilterContext.Provider value={query.trim().toLowerCase()}>{children}</FilterContext.Provider>
);
