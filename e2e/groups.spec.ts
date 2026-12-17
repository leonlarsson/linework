import { act, expect, onCanvas, openEditor, read, test } from "./editor";

test("shapes group, fold, hide and ungroup, and undo takes it back", async ({ page }) => {
	await openEditor(page);
	const total = await read(page, (s) => s.doc.shapes.length);
	expect(total).toBeGreaterThan(2);
	// The bottom shape and the top one: grouping brings them together under the top.
	await act(page, (s) => {
		const shapes = s.doc.shapes;
		s.select({ ...s.selection, shapeIds: [shapes[0].id, shapes[shapes.length - 1].id] });
	});
	const [bottomId, topId] = await read(page, (s) => s.selection.shapeIds);
	await page.locator("canvas").first().hover();
	await page.keyboard.press("Control+g");
	expect(await read(page, (s) => s.doc.groups.length)).toBe(1);
	expect(await read(page, (s) => s.doc.shapes.slice(-2).map((shape) => shape.id))).toEqual([
		bottomId,
		topId,
	]);
	const group = page.locator("[data-group-row]");
	await expect(group).toHaveCount(1);
	await expect(group).toContainText("Group 1");

	// Folded, its shapes take no rows; hiding it hides them all.
	const rows = page.locator("[data-layer-row]");
	const open = await rows.count();
	await page.getByRole("button", { name: "Collapse Group 1" }).click();
	await expect(rows).toHaveCount(open - 2);
	await group.hover();
	await page.getByRole("button", { name: "Hide Group 1" }).click();
	expect(await read(page, (s) => s.doc.shapes.filter((shape) => shape.isHidden).length)).toBe(2);
	await page.getByRole("button", { name: "Show Group 1" }).click();

	// Its row picks every shape in it.
	await act(page, (s) => s.select({ ...s.selection, shapeIds: [] }));
	await group.getByRole("button", { name: "Group 1", exact: true }).click();
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(2);

	await page.locator("canvas").first().hover();
	await page.keyboard.press("Control+Shift+g");
	expect(await read(page, (s) => s.doc.groups.length)).toBe(0);
	expect(await read(page, (s) => s.doc.shapes.every((shape) => shape.groupId === null))).toBe(true);

	await page.keyboard.press("Control+z");
	expect(await read(page, (s) => s.doc.groups.length)).toBe(1);
});

test("a click on the canvas takes the whole group, and Ctrl takes one shape", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.openDoc({
			...s.doc,
			groups: [{ id: "g", name: "Pair" }],
			animation: { ...s.doc.animation, tracks: [] },
			shapes: [0, 1].map((at) => ({
				...s.doc.shapes[0],
				id: `box${at}`,
				name: `Box ${at}`,
				groupId: "g",
				isHidden: false,
				isLocked: false,
				effects: [],
				symmetry: { ...s.doc.shapes[0].symmetry, enabled: false },
				transform: { ...s.doc.shapes[0].transform, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
				origin: [0, 0] as [number, number],
				fill: { kind: "solid" as const, color: "#ff0000" },
				surfaces: {},
				points: [
					{ id: "a", x: 40 + at * 200, y: 40, isDot: false, cornerRadius: null },
					{ id: "b", x: 140 + at * 200, y: 40, isDot: false, cornerRadius: null },
					{ id: "c", x: 140 + at * 200, y: 140, isDot: false, cornerRadius: null },
					{ id: "d", x: 40 + at * 200, y: 140, isDot: false, cornerRadius: null },
				],
				edges: [
					["a", "b"],
					["b", "c"],
					["c", "d"],
					["d", "a"],
				].map(([a, b]) => ({
					...s.doc.shapes[0].edges[0],
					id: a + b,
					a,
					b,
					handleA: null,
					handleB: null,
				})),
			})),
		}),
	);
	await page.keyboard.press("v");
	const first = await onCanvas(page, [90, 90]);
	await page.mouse.click(first.x, first.y);
	expect(await read(page, (s) => s.selection.shapeIds)).toEqual(["box0", "box1"]);

	await page.keyboard.press("Escape");
	await page.keyboard.down("Control");
	await page.mouse.click(first.x, first.y);
	await page.keyboard.up("Control");
	expect(await read(page, (s) => s.selection.shapeIds)).toEqual(["box0"]);
	// Picked alone, its group opens in the list to show it.
	await expect(page.locator("[data-layer-row][data-selected]")).toContainText("Box 0");
});

test("the street starter comes in groups", async ({ page }) => {
	await openEditor(page, "/template/neon-street");
	const groups = await read(page, (s) => s.doc.groups.length);
	expect(groups).toBeGreaterThan(40);
	await page.getByLabel("Search layers").fill("karaoke");
	await expect(page.locator("[data-group-row]").first()).toContainText("Karaoke");
});

test("what's under another shape is reached by Alt+click, keys and the right-click menu", async ({
	page,
}) => {
	await openEditor(page);
	// Three squares on top of each other.
	await act(page, (s) =>
		s.openDoc({
			...s.doc,
			groups: [],
			animation: { ...s.doc.animation, tracks: [] },
			shapes: ["Bottom", "Middle", "Top"].map((name) => ({
				...s.doc.shapes[0],
				id: name,
				name,
				groupId: null,
				isHidden: false,
				isLocked: false,
				effects: [],
				symmetry: { ...s.doc.shapes[0].symmetry, enabled: false },
				transform: { ...s.doc.shapes[0].transform, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 },
				origin: [0, 0] as [number, number],
				fill: { kind: "solid" as const, color: "#ff0000" },
				surfaces: {},
				points: [
					{ id: "a", x: 40, y: 40, isDot: false, cornerRadius: null },
					{ id: "b", x: 140, y: 40, isDot: false, cornerRadius: null },
					{ id: "c", x: 140, y: 140, isDot: false, cornerRadius: null },
					{ id: "d", x: 40, y: 140, isDot: false, cornerRadius: null },
				],
				edges: [
					["a", "b"],
					["b", "c"],
					["c", "d"],
					["d", "a"],
				].map(([a, b]) => ({
					...s.doc.shapes[0].edges[0],
					id: a + b,
					a,
					b,
					handleA: null,
					handleB: null,
				})),
			})),
		}),
	);
	await page.keyboard.press("v");
	const at = await onCanvas(page, [90, 90]);
	const selected = () => read(page, (s) => s.selection.shapeIds);
	await page.mouse.click(at.x, at.y);
	expect(await selected()).toEqual(["Top"]);

	await page.keyboard.down("Alt");
	await page.mouse.click(at.x, at.y);
	expect(await selected()).toEqual(["Middle"]);
	await page.mouse.click(at.x, at.y);
	expect(await selected()).toEqual(["Bottom"]);
	await page.mouse.click(at.x, at.y);
	expect(await selected()).toEqual(["Top"]);
	// Nothing was copied by clicking.
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(3);

	// Alt + drag still moves a copy.
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x + 40, at.y + 10, { steps: 4 });
	await page.mouse.up();
	await page.keyboard.up("Alt");
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(4);
	await page.keyboard.press("Control+z");
	await page.keyboard.press("Control+z");
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(3);

	// Long enough after the last click that this one isn't the second of a double click.
	await page.waitForTimeout(700);
	await page.mouse.click(at.x, at.y);
	await page.keyboard.press("[");
	expect(await selected()).toEqual(["Middle"]);
	await page.keyboard.press("]");
	expect(await selected()).toEqual(["Top"]);

	await page.waitForTimeout(700);
	await page.mouse.click(at.x, at.y, { button: "right" });
	await page.getByRole("menuitem", { name: "Select under pointer" }).click();
	await page.getByRole("menuitem", { name: "Bottom" }).click();
	expect(await selected()).toEqual(["Bottom"]);
});
