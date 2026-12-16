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

test("several documents are kept: starting another loses nothing", async ({ page }) => {
	await openEditor(page, "/", true);
	const screen = page.getByRole("dialog");
	// A starter that was only looked at leaves nothing behind.
	await expect(screen).not.toContainText("Your documents");
	await screen.getByRole("button", { name: /Square/ }).click();
	await expect(screen).toBeHidden();

	// Named from the top bar, and changed: it's kept.
	await page.getByRole("button", { name: "Untitled" }).click();
	await page.getByLabel("The document's name").fill("First");
	await page.getByLabel("The document's name").press("Enter");
	await expect.poll(() => read(page, (s) => s.doc.name)).toBe("First");
	const firstId = await read(page, (s) => s.doc.id);

	// Another one is started over it, with no question asked.
	await act(page, (s) => s.setDialog("new"));
	await expect(screen).toContainText("First");
	await screen.getByRole("button", { name: /Wide/ }).click();
	await expect(screen).toBeHidden();
	await act(page, (s) =>
		s.commit((doc) => {
			doc.name = "Second";
		}),
	);
	expect(await read(page, (s) => s.doc.id)).not.toBe(firstId);

	// Both are listed; the first opens again as it was.
	await act(page, (s) => s.setDialog("new"));
	await expect(screen).toContainText("Second");
	await expect(screen).toContainText("Open now");
	await screen.getByRole("button", { name: /^First/ }).click();
	await expect.poll(() => read(page, (s) => s.doc.id)).toBe(firstId);
	expect(await read(page, (s) => [s.doc.name, s.doc.width])).toEqual(["First", 512]);

	// Coming back later opens what was open last.
	await page.waitForTimeout(600);
	await openEditor(page, "/", true);
	expect(await read(page, (s) => s.doc.name)).toBe("First");

	// A copy, then deleting it after a question.
	await act(page, (s) => s.setDialog("new"));
	await screen.getByRole("button", { name: "Make a copy of Second" }).click();
	await expect(screen).toContainText("Second copy");
	await screen.getByRole("button", { name: "Delete Second copy" }).click();
	await page.getByRole("button", { name: "Delete it" }).click();
	await expect(screen).not.toContainText("Second copy");
	await expect(screen).toContainText("Second");
});

test("a document from before there were several is moved into its own slot", async ({ page }) => {
	await openEditor(page);
	const old = await read(page, (s) => ({ ...s.doc, id: "from-before", name: "From before" }));
	await page.evaluate((doc) => {
		localStorage.setItem("linework:document", JSON.stringify(doc));
	}, old);
	await openEditor(page, "/", true);
	expect(await read(page, (s) => s.doc.name)).toBe("From before");
	expect(await page.evaluate(() => localStorage.getItem("linework:document"))).toBe(null);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a link to a starter opens it even when another document was open last", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.commit((doc) => {
			doc.name = "Mine";
		}),
	);
	await page.waitForTimeout(600);
	await openEditor(page, "/template/kaleidoscope");
	expect(await read(page, (s) => s.doc.name)).toBe("Kaleidoscope");
	// And the one from before is still kept.
	await act(page, (s) => s.setDialog("new"));
	await expect(page.getByRole("dialog")).toContainText("Mine");
});

test("coming back shows the document that was open, and never another one first", async ({
	page,
}) => {
	await openEditor(page, "/template/neon-street");
	await act(page, (s) =>
		s.commit((doc) => {
			doc.name = "Mine";
		}),
	);
	await page.waitForTimeout(700);

	// Watches the page from before the app starts: every frame, and every change to the page,
	// notes which document's name is on screen and where the artboard is drawn.
	await page.addInitScript(() => {
		const seen = { names: [] as string[], views: [] as string[], layerCounts: [] as string[] };
		Object.assign(globalThis, { __seen: seen });
		const note = (list: string[], value: string | null | undefined) => {
			if (value && list[list.length - 1] !== value) {
				list.push(value);
			}
		};
		const look = () => {
			note(seen.names, document.querySelector("header button[class*=docName]")?.textContent);
			note(seen.layerCounts, document.querySelector("[aria-label=Layers] header")?.textContent);
			const store = (globalThis as { __editorStore?: { getState: () => { view: unknown } } })
				.__editorStore;
			if (store && document.querySelector("canvas")) {
				note(seen.views, JSON.stringify(store.getState().view));
			}
		};
		new MutationObserver(look).observe(document, {
			childList: true,
			subtree: true,
			characterData: true,
		});
		const everyFrame = () => {
			look();
			requestAnimationFrame(everyFrame);
		};
		requestAnimationFrame(everyFrame);
	});
	await openEditor(page, "/", true);
	await page.waitForTimeout(500);
	const seen = await page.evaluate(
		() =>
			(globalThis as unknown as { __seen: Record<"names" | "views" | "layerCounts", string[]> })
				.__seen,
	);
	expect(seen.names).toEqual(["Mine"]);
	expect(seen.layerCounts).toEqual(["Layers401"]);
	// The artboard is where it stays from the first frame the canvas exists: no jump.
	expect(seen.views).toHaveLength(1);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});
