import { formatForDisplay } from "@tanstack/react-hotkeys";
import { useState } from "react";

import { paletteCommands } from "#/editor/palette";
import { useEditor } from "#/editor/store";

import { CommandPalette, type TIconName } from "./kit";

const GROUP_ICONS: Record<string, TIconName> = {
	Tools: "select",
	Edit: "edit",
	Select: "target",
	Points: "spline",
	Move: "maximize",
	Arrange: "bringForward",
	Animation: "film",
	View: "fit",
	File: "file",
	Help: "info",
	Starter: "sparkles",
	Layer: "layers",
};

const CommandsForm = ({ onClose }: { onClose: () => void }) => {
	const [query, setQuery] = useState("");
	const commands = paletteCommands(query);
	return (
		<CommandPalette
			open
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			query={query}
			onQueryChange={setQuery}
			placeholder="Search commands, settings and layers"
			emptyText="Nothing by that name."
			items={commands.map((command) => ({
				id: command.id,
				label: command.name,
				group: command.group,
				icon: GROUP_ICONS[command.group],
				shortcut: command.hotkey
					? formatForDisplay(command.hotkey as Parameters<typeof formatForDisplay>[0])
					: undefined,
			}))}
			onPick={(item) => {
				const command = commands.find((candidate) => candidate.id === item.id);
				onClose();
				// After the palette has let go of the keyboard, so a command that opens something keeps it.
				setTimeout(() => command?.run(), 0);
			}}
		/>
	);
};

/** Ctrl+K: find any command, setting or layer by name and run or select it. */
export const Commands = () => {
	const isOpen = useEditor((s) => s.dialog === "commands");
	const setDialog = useEditor((s) => s.setDialog);
	// Mounted only while open, so it starts empty every time.
	return isOpen ? <CommandsForm onClose={() => setDialog(null)} /> : null;
};
