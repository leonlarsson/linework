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
	await expect(page.getByLabel("Layers", { exact: true })).toBeVisible();
	await expect(page.getByLabel("Timeline", { exact: true })).toBeVisible();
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
	await page.getByRole("menuitem", { name: /^Select all(?! surfaces)/ }).click();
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
	for (const format of ["PNG", "GIF", "Video", "Animated SVG"]) {
		await page.getByRole("button", { name: "Export" }).first().click();
		await page.getByText(format, { exact: true }).first().click();
		const download = page.waitForEvent("download");
		await page.getByRole("button", { name: `Export ${format}` }).click();
		const file = await download;
		expect(file.suggestedFilename()).toMatch(/^Prism\.(png|gif|svg|mp4|webm)$/);
		await expect(page.getByRole("button", { name: `Export ${format}` })).toHaveCount(0);
	}
});

test("a GIF and a video are made at the frame rate picked for them", async ({ page }) => {
	await openEditor(page);
	const sizes = await page.evaluate(async () => {
		const { exportDoc } = await import("/src/render/exports.ts" as string);
		const state = globalThis.__editorStore.getState();
		const doc = { ...state.doc, animation: { ...state.doc.animation, duration: 0.5 } };
		const sizeOf = async (format: string, framesPerSecond: number) =>
			(await exportDoc(doc, { format, scale: 0.25, time: 0, framesPerSecond })).size;
		return {
			slowGif: await sizeOf("gif", 10),
			fastGif: await sizeOf("gif", 50),
			video: await sizeOf("video", 60),
			videoType: (await exportDoc(doc, { format: "video", scale: 0.25, time: 0 })).type,
		};
	});
	expect(sizes.slowGif).toBeGreaterThan(0);
	expect(sizes.fastGif).toBeGreaterThan(sizes.slowGif * 2);
	expect(sizes.video).toBeGreaterThan(0);
	expect(sizes.videoType).toMatch(/^video\/(mp4|webm)$/);
});

test("cropping to the artboard leaves out what's off it", async ({ page }) => {
	await openEditor(page);
	// A big square that hangs off the artboard on every side.
	await act(page, (s) =>
		s.commit((doc) => {
			const shape = JSON.parse(JSON.stringify(doc.shapes[0]));
			const spots = [
				[-4000, -4000],
				[4000, -4000],
				[4000, 4000],
				[-4000, 4000],
			];
			shape.id = "spill";
			shape.points = spots.map(([x, y], i) => ({ id: `p${i}`, x, y, isDot: false }));
			shape.edges = spots.map((_, i) => ({
				id: `e${i}`,
				a: `p${i}`,
				b: `p${(i + 1) % 4}`,
				handleA: null,
				handleB: null,
				color: null,
				width: null,
				isHidden: false,
			}));
			shape.surfaces = {};
			shape.fill = { kind: "solid", color: "#ff0000" };
			shape.effects = [];
			shape.transform = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
			doc.shapes.push(shape);
			doc.animation.tracks = [];
		}),
	);
	const cornerColor = () =>
		page.evaluate(() => {
			const canvas = document.querySelector("canvas");
			const pixel = canvas?.getContext("2d")?.getImageData(6, 6, 1, 1).data;
			return pixel ? [pixel[0], pixel[1], pixel[2]] : null;
		});
	await page.waitForTimeout(200);
	expect(await cornerColor()).toEqual([255, 0, 0]);
	await page.getByRole("button", { name: /Crop to artboard/ }).click();
	await page.waitForTimeout(200);
	expect(await read(page, (s) => s.preferences.cropsToArtboard)).toBe(true);
	expect(await cornerColor()).not.toEqual([255, 0, 0]);
});

test("a link to a template opens it, and a wrong one opens the editor as usual", async ({
	page,
}) => {
	await openEditor(page, "/template/neon-street");
	expect(new URL(page.url()).pathname).toBe("/");
	expect(await read(page, (s) => s.doc.name)).toBe("Neon Street");
	await page.evaluate(() => localStorage.clear());
	await openEditor(page, "/template/no-such-thing");
	expect(new URL(page.url()).pathname).toBe("/");
	expect(await read(page, (s) => s.doc.name)).toBe("Prism");
});

test("a still export shows the frame picked in the dialog", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) => s.setDialog("export"));
	const dialog = page.getByRole("dialog");
	const frame = dialog.getByRole("textbox", { name: "Frame" });
	await expect(frame).toHaveValue("0");
	await frame.fill("12");
	await frame.press("Enter");
	await expect(frame).toHaveValue("12");
	// A loop has no one frame to pick.
	await dialog.getByText("GIF", { exact: true }).click();
	await expect(dialog.getByRole("textbox", { name: "Frame" })).toHaveCount(0);
});

test("subdividing an edge selects only the new point", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.commit((doc) => {
			doc.shapes = [];
			doc.groups = [];
		}),
	);
	await page.keyboard.press("p");
	const a = await onCanvas(page, [100, 256]);
	const b = await onCanvas(page, [400, 256]);
	await page.mouse.click(a.x, a.y);
	await page.waitForTimeout(700);
	await page.mouse.click(b.x, b.y);
	await page.keyboard.press("Escape");
	const edgeId = await read(page, (s) => s.doc.shapes[0].edges[0].id);
	await act(
		page,
		(s, edgeId) => {
			s.setTool("edit");
			s.select({ pointIds: [], edgeIds: [edgeId], surfaceKeys: [] });
		},
		edgeId,
	);
	await page.keyboard.press("u");
	expect(
		await read(page, (s) => [s.selection.pointIds.length, s.selection.edgeIds.length]),
	).toEqual([1, 0]);
	// Dragging it moves it alone: the ends stay where they were.
	const middle = await onCanvas(page, [250, 256]);
	await page.mouse.move(middle.x, middle.y);
	await page.mouse.down();
	await page.mouse.move(middle.x, middle.y + 60, { steps: 6 });
	await page.mouse.up();
	const ys = await read(page, (s) => s.doc.shapes[0].points.map((point) => Math.round(point.y)));
	expect(ys.filter((y) => y === 256)).toHaveLength(2);
});

test("a press just beside a point on a line drags the point, not the line", async ({ page }) => {
	await openEditor(page);
	await act(page, (s) =>
		s.commit((doc) => {
			doc.shapes = [];
			doc.groups = [];
		}),
	);
	await page.keyboard.press("p");
	const a = await onCanvas(page, [100, 256]);
	const b = await onCanvas(page, [400, 256]);
	await page.mouse.click(a.x, a.y);
	await page.waitForTimeout(700);
	await page.mouse.click(b.x, b.y);
	await page.keyboard.press("Escape");
	await act(page, (s) => s.setTool("edit"));
	const middle = await onCanvas(page, [250, 256]);
	await page.mouse.dblclick(middle.x, middle.y);
	await page.waitForTimeout(700);
	// A little to the right of the new point, still on the line.
	await page.mouse.move(middle.x + 9, middle.y);
	await page.mouse.down();
	await page.mouse.move(middle.x + 9, middle.y + 60, { steps: 6 });
	await page.mouse.up();
	const ys = await read(page, (s) => s.doc.shapes[0].points.map((point) => Math.round(point.y)));
	expect(ys.filter((y) => y === 256)).toHaveLength(2);
});
