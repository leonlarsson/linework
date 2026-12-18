import { act, expect, onCanvas, openEditor, read, test } from "./editor";

type TPage = Parameters<typeof openEditor>[0];

const drag = async (page: TPage, from: [number, number], to: [number, number]) => {
	const a = await onCanvas(page, from);
	const b = await onCanvas(page, to);
	await page.mouse.move(a.x, a.y);
	await page.mouse.down();
	await page.mouse.move(b.x, b.y, { steps: 5 });
	await page.mouse.up();
};

test("a shape is set to move along a line by clicking the line", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.openDoc({ ...s.doc, shapes: [], animation: { ...s.doc.animation, tracks: [] } }),
	);
	// An orbit, and a small moon off to the side.
	await page
		.getByRole("button", { name: /Ellipse/ })
		.first()
		.click();
	await drag(page, [56, 156], [456, 356]);
	await drag(page, [20, 20], [50, 50]);
	await page.keyboard.press("v");
	const [orbit, moon] = await read(page, (s) => s.doc.shapes.map((shape) => shape.id));
	expect(await read(page, (s) => s.selection.shapeIds)).toEqual([moon]);

	// Escape calls the pick off.
	await page.getByRole("button", { name: "Move along a path" }).click();
	await expect(page.getByText("Click the line to move along")).toBeVisible();
	await page.keyboard.press("Escape");
	expect(await read(page, (s) => s.doc.shapes[1].follow)).toBeNull();

	// A click on the orbit's line sets it, as one undo step, and keeps the moon selected.
	const steps = await read(page, (s) => s.past.length);
	await page.getByRole("button", { name: "Move along a path" }).click();
	const on = await onCanvas(page, [256, 156]);
	await page.mouse.move(on.x, on.y - 2);
	await page.mouse.move(on.x, on.y);
	await page.mouse.click(on.x, on.y);
	expect(await read(page, (s) => s.doc.shapes[1].follow?.lineId)).toBe(orbit);
	expect(await read(page, (s) => s.past.length)).toBe(steps + 1);
	expect(await read(page, (s) => s.selection.shapeIds)).toEqual([moon]);
	await page.screenshot({
		path: "/tmp/claude-1001/-home-leon/8b4f9095-487f-4255-99e1-d35da9a8e5d3/scratchpad/g/f1.png",
	});

	// How it rides is set in the panel.
	await page.getByRole("textbox", { name: "Laps" }).fill("3");
	await page.keyboard.press("Enter");
	await page.getByRole("switch", { name: "Turn with path" }).click();
	expect(await read(page, (s) => s.doc.shapes[1].follow)).toMatchObject({
		lapCount: 3,
		turnsWithLine: true,
	});
	// Halfway through one lap it's at the far side of the orbit: the box around it has moved.
	await act(page, (s) => s.setTime(s.doc.animation.duration / 6));
	await page.waitForTimeout(200);
	await page.screenshot({
		path: "/tmp/claude-1001/-home-leon/8b4f9095-487f-4255-99e1-d35da9a8e5d3/scratchpad/g/f2.png",
	});

	// The panel names the line, and the line can be let go of.
	await expect(
		page.locator("[data-shape-link]").getByRole("button", { name: "Ellipse" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Release", exact: true }).click();
	expect(await read(page, (s) => s.doc.shapes[1].follow)).toBeNull();
});

test("a group rides a line as one", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.openDoc({ ...s.doc, shapes: [], animation: { ...s.doc.animation, tracks: [] } }),
	);
	await page.keyboard.press("p");
	for (const point of [
		[60, 400],
		[450, 400],
	] as [number, number][]) {
		const at = await onCanvas(page, point);
		await page.mouse.click(at.x, at.y);
	}
	await page.keyboard.press("Enter");
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	await page.keyboard.press("r");
	await drag(page, [100, 100], [160, 140]);
	await drag(page, [120, 150], [140, 190]);
	await page.keyboard.press("v");
	const ids = await read(page, (s) => s.doc.shapes.slice(1).map((shape) => shape.id));
	await act(
		page,
		(s, picked) =>
			s.select({ shapeIds: picked, pointIds: [], edgeIds: [], surfaceKeys: [], editingId: null }),
		ids,
	);
	await page.keyboard.press("Control+g");
	await page.getByRole("button", { name: "Move along a path" }).click();
	const on = await onCanvas(page, [300, 400]);
	await page.mouse.move(on.x, on.y - 2);
	await page.mouse.move(on.x, on.y);
	await page.mouse.click(on.x, on.y);
	expect(await read(page, (s) => s.doc.groups[0].follow?.lapCount)).toBe(1);
	expect(await read(page, (s) => s.doc.shapes.every((shape) => shape.follow === null))).toBe(true);
	await act(page, (s) => s.setTime(s.doc.animation.duration / 2));
	await page.waitForTimeout(200);
	await page.screenshot({
		path: "/tmp/claude-1001/-home-leon/8b4f9095-487f-4255-99e1-d35da9a8e5d3/scratchpad/g/f3.png",
	});
});
