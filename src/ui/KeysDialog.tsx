import { formatForDisplay, useHotkeyRegistrations } from "@tanstack/react-hotkeys";

import { useEditor } from "#/editor/store";

import { Dialog, Kbd } from "./kit";

import styles from "./KeysDialog.module.css";

const GROUPS = [
	"Tools",
	"Edit",
	"Select",
	"Points",
	"Move",
	"Arrange",
	"Animation",
	"View",
	"File",
];

/** What the mouse does with a key held: not hotkeys, so they're listed by hand. */
const WITH_THE_MOUSE: { keys: string; does: string }[] = [
	{ keys: "Space + drag", does: "Pan" },
	{ keys: "Middle button drag", does: "Pan" },
	{ keys: "Wheel", does: "Zoom towards the pointer" },
	{ keys: "Shift + click", does: "Add to the selection, or take from it" },
	{ keys: "Shift + drag", does: "Keep to straight angles, or to a square" },
	{ keys: "Alt + drag a shape", does: "Move a copy" },
	{ keys: "Double click a shape", does: "Edit its points" },
	{ keys: "Right click", does: "Commands for what's under the pointer" },
];

/** Help → Keys: every shortcut, read from what's registered so the list can't go stale. */
export const KeysDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "keys");
	const setDialog = useEditor((s) => s.setDialog);
	const registrations = useHotkeyRegistrations();

	const groups = new Map<string, Map<string, string[]>>();
	for (const registration of registrations) {
		const name = registration.options.meta?.name;
		if (!name) {
			continue;
		}
		const group = registration.options.meta?.group ?? "Other";
		const names = groups.get(group) ?? new Map<string, string[]>();
		const keys = names.get(name) ?? [];
		const shown = formatForDisplay(registration.hotkey);
		if (!keys.includes(shown)) {
			keys.push(shown);
		}
		names.set(name, keys);
		groups.set(group, names);
	}
	const ordered = [...groups.keys()].sort(
		(a, b) => (GROUPS.indexOf(a) + 1 || 99) - (GROUPS.indexOf(b) + 1 || 99),
	);

	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => setDialog(open ? "keys" : null)}
			title="Keys"
			wide
		>
			<div className={styles.columns}>
				{ordered.map((group) => (
					<section key={group} className={styles.group}>
						<h3 className={styles.heading}>{group}</h3>

						{[...(groups.get(group) ?? [])].map(([name, keys]) => (
							<div key={name} className={styles.line}>
								<span className={styles.name}>{name}</span>

								<span className={styles.keys}>
									{keys.map((key) => (
										<Kbd key={key}>{key}</Kbd>
									))}
								</span>
							</div>
						))}
					</section>
				))}

				<section className={styles.group}>
					<h3 className={styles.heading}>With the mouse</h3>

					{WITH_THE_MOUSE.map((entry) => (
						<div key={entry.keys} className={styles.line}>
							<span className={styles.name}>{entry.does}</span>

							<span className={styles.keys}>
								<Kbd>{entry.keys}</Kbd>
							</span>
						</div>
					))}
				</section>
			</div>
		</Dialog>
	);
};
