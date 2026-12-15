import { keyStateOf } from "#/editor/animate";
import { toggleKey } from "#/editor/commands";
import { useEditor } from "#/editor/store";

import { IconButton } from "./kit";

interface IKeyButtonProps {
	shapeIds: string[];
	/** The animatable property it sets keyframes for, or several that are keyframed together. */
	property: string | string[];
	/** What the property is called, for the tooltip. */
	name: string;
}

/**
 * The diamond next to an animatable field: hollow while the property has no keyframes, amber
 * when it's animated, and filled when there's a keyframe right at the playhead. Clicking sets
 * a keyframe here, or removes the one that's here.
 */
export const KeyButton = ({ shapeIds, property, name }: IKeyButtonProps) => {
	const properties = Array.isArray(property) ? property : [property];
	const state = useEditor((s) => {
		const states = shapeIds[0]
			? properties.map((one) => keyStateOf(s.doc, shapeIds[0], one, s.time))
			: [];
		return states.includes("onKey") ? "onKey" : states.includes("animated") ? "animated" : "none";
	});
	const label =
		state === "onKey"
			? `Remove the ${name} keyframe here`
			: state === "animated"
				? `Add a ${name} keyframe here`
				: `Animate ${name}: set a keyframe here`;
	return (
		<IconButton
			icon={state === "onKey" ? "keyframeFilled" : "keyframe"}
			label={label}
			size="sm"
			tone="amber"
			isActive={state !== "none"}
			onClick={() => {
				for (const id of shapeIds) {
					for (const one of properties) {
						toggleKey(id, one, state !== "onKey");
					}
				}
			}}
		/>
	);
};
