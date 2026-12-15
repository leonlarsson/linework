import type { TToolId } from "../store";

import { dotTool } from "./dot";
import { editTool } from "./edit";
import { handTool, zoomTool } from "./navigate";
import { bucketTool, eyedropperTool } from "./paint";
import { penTool } from "./pen";
import { pencilTool } from "./pencil";
import { selectTool } from "./select";
import { ellipseTool, gridTool, polygonTool, rectTool, starTool } from "./shapes";
import { textTool } from "./text";
import type { ITool } from "./types";

/** Every tool, in the order the tool rail shows them. A null is a divider. */
export const TOOL_RAIL: (ITool | null)[] = [
	selectTool,
	editTool,
	null,
	penTool,
	pencilTool,
	dotTool,
	null,
	rectTool,
	ellipseTool,
	polygonTool,
	starTool,
	gridTool,
	textTool,
	null,
	bucketTool,
	eyedropperTool,
	null,
	handTool,
	zoomTool,
];

export const TOOLS: ITool[] = TOOL_RAIL.flatMap((tool) => (tool ? [tool] : []));

const BY_ID = new Map(TOOLS.map((tool) => [tool.id, tool]));

export const toolOf = (id: TToolId): ITool => BY_ID.get(id) ?? selectTool;
