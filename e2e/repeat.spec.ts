import { act, expect, onCanvas, openEditor, read, test } from "./editor";

test("a selection is repeated round a point and in a row, with its group", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.openDoc({ ...s.doc, shapes: [], animation: { ...s.doc.animation, tracks: [] } }),
	);
	// A beam of two parts above the middle of the artboard, grouped.
	await page.keyboard.press("r");
	for (const [from, to] of [
		[
			[246, 60],
			[266, 120],
		],
		[
			[250, 130],
			[262, 150],
		],
	] as [number, number][][]) {
		const a = await onCanvas(page, from as [number, number]);
		const b = await onCanvas(page, to as [number, number]);
		await page.mouse.move(a.x, a.y);
		await page.mouse.down();
		await page.mouse.move(b.x, b.y, { steps: 4 });
		await page.mouse.up();
	}
	await page.keyboard.press("v");
	await page.keyboard.press("Control+a");
	await page.keyboard.press("Control+g");
	const object = page.getByRole("menuitem", { name: "Object" });
	await object.click();
	await page.getByRole("menuitem", { name: "Repeat…" }).click();
	const dialog = page.getByRole("dialog", { name: "Repeat" });
	await dialog.getByRole("textbox", { name: "Count" }).fill("4");
	await page.keyboard.press("Tab");
	await page.waitForTimeout(200);
	await page.screenshot({
		path: "/tmp/claude-1001/-home-leon/8b4f9095-487f-4255-99e1-d35da9a8e5d3/scratchpad/g/rp1.png",
	});
	const steps = await read(page, (s) => s.past.length);
	await dialog.getByRole("button", { name: "Repeat", exact: true }).click();
	const made = await read(page, (s) => ({
		shapes: s.doc.shapes.length,
		groups: s.doc.groups.length,
		// Where each long bar's origin is on the page, and how it's turned.
		bars: s.doc.shapes
			.filter((shape) => Math.abs(shape.points[0].y - shape.points[2].y) > 40)
			.map((shape) => [
				Math.round(shape.origin[0] + shape.transform.x),
				Math.round(shape.origin[1] + shape.transform.y),
				shape.transform.rotation,
			]),
		selected: s.selection.shapeIds.length,
		steps: s.past.length,
	}));
	expect(made.shapes).toBe(8);
	expect(made.groups).toBe(4);
	// Four round the middle (256, 256), a quarter turn apart.
	expect(made.bars).toEqual([
		[256, 90, 0],
		[422, 256, 90],
		[256, 422, 180],
		[90, 256, 270],
	]);
	expect(made.selected).toBe(8);
	expect(made.steps).toBe(steps + 1);
	await page.waitForTimeout(200);
	await page.screenshot({
		path: "/tmp/claude-1001/-home-leon/8b4f9095-487f-4255-99e1-d35da9a8e5d3/scratchpad/g/rp2.png",
	});

	// In a row: three more to the right of the top one.
	await page.keyboard.press("Control+z");
	await object.click();
	await page.getByRole("menuitem", { name: "Repeat…" }).click();
	await dialog.getByText("Row", { exact: true }).click();
	await dialog.getByRole("textbox", { name: "Count" }).fill("3");
	await dialog.getByRole("textbox", { name: "Step X" }).fill("50");
	await page.keyboard.press("Tab");
	await dialog.getByRole("button", { name: "Repeat", exact: true }).click();
	expect(
		await read(page, (s) =>
			s.doc.shapes
				.filter((shape) => Math.abs(shape.points[0].y - shape.points[2].y) > 40)
				.map((shape) => Math.round(shape.origin[0] + shape.transform.x)),
		),
	).toEqual([256, 306, 356]);
});
