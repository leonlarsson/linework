import { act, expect, openEditor, read, test } from "./editor";

test("nothing in the side panel runs past its edge, at any width", async ({ page }) => {
	await openEditor(page, "/template/neon-street");
	await act(page, (s) => {
		const shape = s.doc.shapes.find((candidate) => candidate.name === "Karaoke tubes");
		s.select({ ...s.selection, shapeIds: shape ? [shape.id] : [] });
	});
	for (const sidePanelWidth of [240, 288, 480]) {
		await act(page, (s, width) => s.setPreferences({ sidePanelWidth: width }), sidePanelWidth);
		const overflowing = await page.evaluate(() => {
			const side = document.querySelector("aside");
			if (!side) {
				return ["no side panel"];
			}
			const edge = side.getBoundingClientRect().right;
			return [...side.querySelectorAll("*")]
				.filter((element) => {
					const box = element.getBoundingClientRect();
					return box.width > 0 && box.right > edge + 0.5;
				})
				.map((element) => element.className.toString());
		});
		expect(overflowing, `at ${sidePanelWidth}px`).toEqual([]);
	}
});

test("panels resize by their edges and remember it", async ({ page }) => {
	await openEditor(page);
	const edge = page.getByRole("separator", { name: "Resize the side panel" });
	const box = await edge.boundingBox();
	if (!box) {
		throw new Error("no edge to drag");
	}
	await page.mouse.move(box.x + box.width / 2, box.y + 200);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 - 100, box.y + 200, { steps: 4 });
	await page.mouse.up();
	expect(await read(page, (s) => s.preferences.sidePanelWidth)).toBe(388);
	const width = await page.evaluate(() => document.querySelector("aside")?.clientWidth);
	expect(width).toBeGreaterThan(380);

	await edge.dblclick();
	expect(await read(page, (s) => s.preferences.sidePanelWidth)).toBe(288);

	await edge.focus();
	await page.keyboard.press("ArrowLeft");
	expect(await read(page, (s) => s.preferences.sidePanelWidth)).toBe(304);

	await page.getByRole("button", { name: "Fold the timeline to this bar" }).click();
	await expect(page.getByRole("separator", { name: "Resize the timeline" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Play" }).first()).toBeVisible();
	await page.getByRole("button", { name: "Unfold the timeline" }).click();

	await page.getByRole("button", { name: "Fold the layers" }).click();
	await expect(page.getByLabel("Search the layers")).toHaveCount(0);
	await page.getByRole("button", { name: "Unfold the layers" }).click();
	await expect(page.getByLabel("Search the layers")).toBeVisible();
});

test("the layers are searched by name", async ({ page }) => {
	await openEditor(page, "/template/neon-street");
	const total = await read(page, (s) => s.doc.shapes.length);
	const named = await read(
		page,
		(s) => s.doc.shapes.filter((shape) => shape.name.toLowerCase().includes("lantern")).length,
	);
	// Only the rows in view are drawn, however many shapes there are.
	expect(await page.locator("[data-layer-row]").count()).toBeLessThan(80);

	await page.keyboard.press("Control+f");
	await expect(page.getByLabel("Search the layers")).toBeFocused();
	await page.keyboard.type("lantern");
	await expect(page.getByText(`${named} of ${total}`)).toBeVisible();
	await page.getByRole("button", { name: "Select every layer found" }).click();
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(named);

	await page.getByLabel("Search the layers").press("Escape");
	await expect(page.getByLabel("Search the layers")).toHaveValue("");
});

test("the inspector is searched by section and by setting", async ({ page }) => {
	await openEditor(page, "/template/neon-street");
	await act(page, (s) => {
		const shape = s.doc.shapes.find((candidate) => candidate.name === "Karaoke tubes");
		s.select({ ...s.selection, shapeIds: shape ? [shape.id] : [] });
	});
	const inspector = page.locator("aside");
	await page.getByLabel("Search the settings").fill("glow");
	await expect(inspector.getByText("Radius", { exact: true })).toBeVisible();
	await expect(inspector.getByText("Rotation", { exact: true })).toBeHidden();

	await page.getByLabel("Search the settings").fill("rotation");
	await expect(inspector.getByText("Rotation", { exact: true })).toBeVisible();
	await expect(inspector.getByText("Position", { exact: true })).toBeHidden();

	await page.getByLabel("Search the settings").fill("zzzz");
	await expect(page.getByText("No setting is called that.")).toBeVisible();
});

test("the command palette runs commands and finds layers", async ({ page }) => {
	await openEditor(page, "/template/neon-street");
	const box = page.getByRole("combobox");
	await page.keyboard.press("Control+k");
	await expect(box).toBeFocused();
	await box.fill("crop to");
	await expect(page.getByRole("option")).toHaveCount(1);
	await page.keyboard.press("Enter");
	// The command runs once the palette has closed.
	await expect.poll(() => read(page, (s) => s.preferences.cropsToArtboard)).toBe(true);
	expect(await read(page, (s) => s.dialog)).toBe(null);

	await page.getByRole("button", { name: "Search" }).click();
	await expect(box).toBeFocused();
	await box.fill("karaoke tubes");
	await expect(page.getByRole("option")).toHaveCount(1);
	await page.keyboard.press("Enter");
	await expect
		.poll(() =>
			read(page, (s) => s.doc.shapes.find((shape) => shape.id === s.selection.shapeIds[0])?.name),
		)
		.toBe("Karaoke tubes");
});

test("a first visit is asked what to make, and the save status follows the work", async ({
	page,
}) => {
	await openEditor(page, "/", true);
	const screen = page.getByRole("dialog");
	await expect(screen).toContainText("A blank artboard");
	await expect(page.getByRole("button", { name: /A description/ })).toBeDisabled();
	// Behind the open screen, so not reachable by role.
	await expect(page.locator("button", { hasText: "No changes" })).toBeVisible();

	// A starter that needs no saving is replaced without a question.
	await screen.getByRole("button", { name: /Wide/ }).click();
	await expect(screen).toBeHidden();
	expect(await read(page, (s) => [s.doc.width, s.doc.height, s.doc.shapes.length])).toEqual([
		1280, 720, 0,
	]);

	await act(page, (s) =>
		s.commit((doc) => {
			doc.name = "Mine";
		}),
	);
	await expect(page.getByRole("button", { name: "Kept in this browser" })).toBeVisible();

	// Back again later: the work is there, and nobody asks what to make.
	await page.waitForTimeout(600);
	await openEditor(page, "/", true);
	expect(await read(page, (s) => s.doc.name)).toBe("Mine");
	await expect(page.getByRole("dialog")).toHaveCount(0);
});
