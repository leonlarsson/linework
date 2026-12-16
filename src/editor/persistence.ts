import { repairDoc } from "#/doc/repair";
import type { TDoc } from "#/doc/schema";
import { APP_NAME } from "#/lib/app";
import { downloadBlob, fileNameOf } from "#/lib/download";

import { ask } from "./ask";
import { editor, type IPreferences, useEditor } from "./store";
import { notify } from "./toasts";
import { fitArtboard } from "./view";

const PREFIX = APP_NAME.toLowerCase();
const DOC_KEY = `${PREFIX}:document`;
const PREFERENCES_KEY = `${PREFIX}:preferences`;
const BACKUP_PREFIX = `${PREFIX}:backup:`;

/** The file ending of a saved document. */
export const FILE_ENDING = `.${PREFIX}.json`;

/** Whether the document has changes that no file has: replacing it would lose them. */
export const hasUnsavedChanges = () => editor().doc !== editor().docOnFile;

/**
 * Opens a document in place of the current one, asking first when that one has changes no
 * file has.
 */
export const replaceDoc = (doc: TDoc, then?: () => void) => {
	const open = () => {
		editor().openDoc(doc);
		editor().setSaved({ docOnFile: doc });
		fitArtboard();
		then?.();
	};
	if (!hasUnsavedChanges()) {
		open();
		return;
	}
	ask({
		title: `Replace ${editor().doc.name}?`,
		description:
			"It has changes that aren't saved to a file. Save it first (File → Save to file) if you want to keep it.",
		confirmLabel: "Replace it",
		isDangerous: true,
		onConfirm: open,
	});
};

const read = (key: string) => {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
};

const write = (key: string, value: string) => {
	try {
		localStorage.setItem(key, value);
		return true;
	} catch {
		return false;
	}
};

/** A document a link asked for, waiting for the editor to start. */
const arrival: { doc: TDoc | null } = { doc: null };

/** Has the editor open this document when it starts, instead of what was last worked on. */
export const openOnArrival = (doc: TDoc) => {
	arrival.doc = doc;
};

/**
 * Opens what this browser was last working on. A stored document that can't be read is never
 * thrown away: it's kept under a backup key and the user is told. Returns whether this is a
 * first visit: nothing stored, and no link asking for a document.
 */
export const openStored = () => {
	const asked = arrival.doc;
	arrival.doc = null;
	const stored = read(DOC_KEY);
	// The starter a new browser opens with needs no saving.
	editor().setSaved({ docOnFile: stored === null ? editor().doc : null });
	if (asked) {
		// A link to a starter opens it without asking: whoever follows one wants what it shows.
		editor().openDoc(asked);
		editor().setSaved({ docOnFile: asked });
	} else if (stored !== null) {
		let doc: TDoc | null = null;
		try {
			doc = repairDoc(JSON.parse(stored));
		} catch {
			doc = null;
		}
		if (doc) {
			editor().openDoc(doc);
		} else {
			write(`${BACKUP_PREFIX}${Date.now()}`, stored);
			notify(
				"Your last document couldn't be opened",
				"It's kept in this browser's storage as a backup; a starter is open instead.",
				"error",
			);
		}
	}
	try {
		const preferences = JSON.parse(read(PREFERENCES_KEY) ?? "null") as Partial<IPreferences> | null;
		if (preferences && typeof preferences === "object") {
			const known = editor().preferences;
			const kept: Partial<IPreferences> = {};
			for (const key of Object.keys(known) as (keyof IPreferences)[]) {
				if (typeof preferences[key] === typeof known[key]) {
					Object.assign(kept, { [key]: preferences[key] });
				}
			}
			editor().setPreferences(kept);
		}
	} catch {
		// Unreadable preferences: the defaults do.
	}
	return stored === null && !asked;
};

/** Keeps the document and the preferences in this browser as they change. Returns how to stop. */
export const startAutosave = () => {
	let timer: ReturnType<typeof setTimeout> | null = null;
	let hasWarned = false;
	const save = () => {
		timer = null;
		const { doc, preferences } = editor();
		const saved = write(DOC_KEY, JSON.stringify(doc));
		write(PREFERENCES_KEY, JSON.stringify(preferences));
		if (saved !== editor().isKeptInBrowser) {
			editor().setSaved({ isKeptInBrowser: saved });
		}
		if (!saved && !hasWarned) {
			hasWarned = true;
			notify(
				"Couldn't save in this browser",
				"Its storage is full or switched off. Use File → Save to file to keep your work.",
				"error",
			);
		}
	};
	const unsubscribe = useEditor.subscribe((state, before) => {
		if (state.doc !== before.doc || state.preferences !== before.preferences) {
			if (timer) {
				clearTimeout(timer);
			}
			timer = setTimeout(save, 400);
		}
	});
	return () => {
		unsubscribe();
		if (timer) {
			clearTimeout(timer);
			save();
		}
	};
};

export const saveDocToFile = () => {
	const { doc } = editor();
	editor().setSaved({ docOnFile: doc });
	downloadBlob(
		new Blob([JSON.stringify(doc, null, "\t")], { type: "application/json" }),
		`${fileNameOf(doc.name)}${FILE_ENDING}`,
	);
};

/** Asks for a document file and opens it. */
export const openDocFromFile = () => {
	const input = document.createElement("input");
	input.type = "file";
	input.accept = ".json,application/json";
	input.addEventListener("change", async () => {
		const file = input.files?.[0];
		if (!file) {
			return;
		}
		let doc: TDoc | null = null;
		try {
			doc = repairDoc(JSON.parse(await file.text()));
		} catch {
			doc = null;
		}
		if (!doc) {
			notify(`${file.name} isn't a ${APP_NAME} document`, "Nothing was changed.", "error");
			return;
		}
		const opened = doc;
		replaceDoc(opened, () => notify(`Opened ${opened.name}`));
	});
	input.click();
};
