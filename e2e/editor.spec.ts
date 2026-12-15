import { act, expect, onCanvas, openEditor, read, test } from "./editor";

const click = async (page: Parameters<typeof openEditor>[0], point: [number, number]) => {
	const at = await onCanvas(page, point);
	await page.mouse.click(at.x, at.y);
};

/** An empty document, so a test draws on a clean artboard. */
const startBlank = (page: Parameters<typeof openEditor>[0]) =>
	act(page, (s) =>
		s.openDoc({ ...s.doc, shapes: [], animation: { ...s.doc.animation, tracks: [] } }),
	);

test("opens with the starter drawn and its panels", async ({ page }) => {
	await openEditor(page);
	expect(await read(page, (s) => s.doc.shapes.length)).toBeGreaterThan(0);
	await expect(page.getByRole("menuitem", { name: "File" })).toBeVisible();
	await expect(page.getByLabel("Layers")).toBeVisible();
	await expect(page.getByLabel("Timeline")).toBeVisible();
});

test("the pen draws lines, a closed loop is a surface, and the bucket fills it", async ({
	page,
}) => {
	await openEditor(page);
	await startBlank(page);
	await page.keyboard.press("p");
	for (const point of [
		[120, 120],
		[380, 140],
		[400, 380],
		[140, 360],
		[120, 120],
	] as [number, number][]) {
		await click(page, point);
	}
	// Reaching the first point again ended the line; a new one from it cuts the loop in two.
	await click(page, [120, 120]);
	await click(page, [400, 380]);
	expect(await read(page, (s) => s.doc.shapes.map((shape) => shape.edges.length))).toEqual([5]);

	await page.keyboard.press("g");
	await click(page, [300, 200]);
	expect(await read(page, (s) => Object.keys(s.doc.shapes[0].surfaces).length)).toBe(1);

	await page.keyboard.press("Control+z");
	expect(await read(page, (s) => Object.keys(s.doc.shapes[0].surfaces).length)).toBe(0);
});

test("tool keys work again after a menu was used", async ({ page }) => {
	await openEditor(page);
	await page.getByRole("menuitem", { name: "Select" }).click();
	await page.getByRole("menuitem", { name: /^All/ }).click();
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(
		await read(page, (s) => s.doc.shapes.length),
	);
	// While a menu fades out it still holds the keyboard; once it's gone the editor has it back.
	await expect(page.getByRole("menu")).toHaveCount(0);
	await page.keyboard.press("p");
	expect(await read(page, (s) => s.tool)).toBe("pen");
});

test("select all, invert and edit points", async ({ page }) => {
	await openEditor(page);
	const total = await read(page, (s) => s.doc.shapes.length);
	await click(page, [256, 300]);
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(1);
	await page.keyboard.press("Control+i");
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(total - 1);
	await page.keyboard.press("Control+i");
	await page.keyboard.press("Tab");
	expect(await read(page, (s) => s.selection.editingId)).not.toBeNull();
	await page.keyboard.press("Control+a");
	expect(await read(page, (s) => s.selection.pointIds.length)).toBeGreaterThan(3);
	await page.keyboard.press("Tab");
	expect(await read(page, (s) => s.selection.editingId)).toBeNull();
});

test("K sets keyframes, and moving the shape later sets more", async ({ page }) => {
	await openEditor(page);
	await click(page, [256, 300]);
	await page.keyboard.press("k");
	await act(page, (s) => s.setTime(2));
	// Long enough after the click that selected it for the press not to count as a double click.
	await page.waitForTimeout(600);
	const from = await onCanvas(page, [256, 300]);
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + 60, from.y - 40, { steps: 5 });
	await page.mouse.up();
	const keys = await read(page, (s) =>
		s.doc.animation.tracks
			.filter((track) => track.shapeId === s.selection.shapeIds[0] && track.property === "x")
			.map((track) => track.keys.map((key) => key.time)),
	);
	expect(keys).toEqual([[0, 2]]);
	// Back at the start the shape is where it was: the move was a keyframe, not a new place.
	await act(page, (s) => s.setTime(0));
	expect(
		await read(
			page,
			(s) => s.doc.shapes.find((shape) => shape.id === s.selection.shapeIds[0])?.transform.x,
		),
	).toBe(0);
});

test("exports a picture and a loop", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.commit((doc) => {
			doc.animation.duration = 0.5;
			doc.animation.framesPerSecond = 8;
		}),
	);
	for (const format of ["PNG", "GIF", "Animated SVG"]) {
		await page.getByRole("button", { name: "Export" }).first().click();
		await page.getByText(format, { exact: true }).first().click();
		const download = page.waitForEvent("download");
		await page.getByRole("button", { name: `Export ${format}` }).click();
		const file = await download;
		expect(file.suggestedFilename()).toMatch(/^Prism\.(png|gif|svg)$/);
		await expect(page.getByRole("button", { name: `Export ${format}` })).toHaveCount(0);
	}
});
