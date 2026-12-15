import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "#/ui/AppShell";

// The editor draws on a canvas and keeps its document in the browser: nothing to render on a server.
export const Route = createFileRoute("/")({
	ssr: false,
	component: EditorPage,
});

function EditorPage() {
	return <AppShell />;
}
