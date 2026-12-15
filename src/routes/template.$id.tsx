import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { STARTERS } from "#/doc/starters";
import { openOnArrival } from "#/editor/persistence";

// A link straight to a starter: /template/neon-street. It hands the starter to the editor and goes
// to the editor's own page; an id that isn't a starter's just goes there.
export const Route = createFileRoute("/template/$id")({
	ssr: false,
	component: TemplatePage,
});

function TemplatePage() {
	const { id } = Route.useParams();
	const navigate = useNavigate();
	useEffect(() => {
		const starter = STARTERS.find((candidate) => candidate.id === id);
		if (starter) {
			openOnArrival(starter.create());
		}
		navigate({ to: "/", replace: true });
	}, [id, navigate]);
	return null;
}
