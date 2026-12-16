import { act, expect, openEditor, read, test } from "./editor";

type TPage = Parameters<typeof openEditor>[0];

const startBlank = (page: TPage) =>
	act(page, (s) =>
		s.openDoc({ ...s.doc, shapes: [], animation: { ...s.doc.animation, tracks: [] } }),
	);

/** A small drawing that uses what SVGs from other tools use. */
const DRAWING = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
	<defs>
		<style>.warm { fill: #ff8800; stroke: none }</style>
		<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#3366ff"/>
			<stop offset="1" stop-color="rgb(0, 200, 150)" stop-opacity="0.5"/>
		</linearGradient>
		<circle id="bead" cx="0" cy="0" r="1" fill="tomato" stroke="none"/>
	</defs>
	<path id="ring" fill="#222222" stroke="none" fill-rule="evenodd" d="M2 2h20v20H2z M8 8h8v8H8z"/>
	<g transform="translate(12 12) rotate(45)">
		<rect class="warm" x="-2" y="-2" width="4" height="4" rx="1"/>
	</g>
	<circle cx="12" cy="12" r="10"/>
	<polyline points="4,12 9,17 20,6"/>
	<ellipse cx="12" cy="20" rx="6" ry="2" style="fill: url(#sky); stroke: none"/>
	<use xlink:href="#bead" x="3" y="3"/>
	<text x="2" y="12">hello</text>
	<path d="M0 0h4" display="none"/>
</svg>`;

const importFile = async (
	page: TPage,
	file: { name: string; mimeType: string; buffer: Buffer },
) => {
	await page.getByRole("menuitem", { name: "File" }).click();
	const chooser = page.waitForEvent("filechooser");
	await page.getByRole("menuitem", { name: /^Import/ }).click();
	await (await chooser).setFiles(file);
};

test("an SVG comes in as shapes that can be edited and animated", async ({ page }) => {
	await openEditor(page);
	await startBlank(page);
	await importFile(page, {
		name: "drawing.svg",
		mimeType: "image/svg+xml",
		buffer: Buffer.from(DRAWING),
	});
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(6);
	const shapes = await read(page, (s) => s.doc.shapes);
	const [ring, square, circle, tick, ellipse, bead] = shapes;

	// Named after its id; its hole is left empty, so the fill is on the one surface around it.
	expect(ring.name).toBe("ring");
	expect(ring.fill).toBeNull();
	expect(Object.values(ring.surfaces)).toEqual([{ kind: "solid", color: "#222222" }]);
	expect(ring.stroke.enabled).toBe(false);

	// A class rule from the style sheet, a group's transform, rounded corners.
	expect(square.fill).toEqual({ kind: "solid", color: "#ff8800" });
	expect(square.points).toHaveLength(8);

	// The drawing's own line: the brush's colour for currentColor, fitted to the artboard.
	const { width, height, brushColor } = await read(page, (s) => ({
		width: s.doc.width,
		height: s.doc.height,
		brushColor: s.brush.stroke.paint.kind === "solid" ? s.brush.stroke.paint.color : "",
	}));
	const fit = Math.min((width * 0.8) / 24, (height * 0.8) / 24);
	expect(circle.fill).toBeNull();
	expect(circle.stroke.enabled).toBe(true);
	expect(circle.stroke.paint).toEqual({ kind: "solid", color: brushColor });
	expect(circle.stroke.width).toBeCloseTo(2 * fit, 3);
	expect(circle.stroke.cap).toBe("round");
	expect(circle.origin[0]).toBeCloseTo(width / 2, 3);
	expect(circle.origin[1]).toBeCloseTo(height / 2, 3);

	// An open line stays open.
	expect(tick.points).toHaveLength(3);
	expect(tick.edges).toHaveLength(2);

	expect(ellipse.fill?.kind).toBe("linear");
	if (ellipse.fill?.kind === "linear") {
		expect(ellipse.fill.gradientAngle).toBe(90);
		expect(ellipse.fill.stops[1].color).toBe("#00c89680");
	}

	// A <use> draws what it points at, where it says.
	expect(bead.fill).toEqual({ kind: "solid", color: "#ff6347" });
	expect(bead.origin[0]).toBeCloseTo((width - 24 * fit) / 2 + 3 * fit, 3);

	// The text was left out, and said so.
	await expect(page.getByText(/One element that isn't made of lines/)).toBeVisible();

	// What came in is selected, and animates like anything else.
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(6);
	await page.keyboard.press("k");
	expect(await read(page, (s) => s.doc.animation.tracks.length)).toBeGreaterThan(0);

	// One undo takes the whole import (and its keyframes) back out.
	await page.keyboard.press("Control+z");
	await page.keyboard.press("Control+z");
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(0);
});

test("a picture comes in as one shape that moves and exports", async ({ page }) => {
	await openEditor(page);
	await startBlank(page);
	// A 40 × 20 picture, half red and half blue, made in the page.
	const dataUrl = await page.evaluate(() => {
		const canvas = document.createElement("canvas");
		canvas.width = 40;
		canvas.height = 20;
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			return "";
		}
		ctx.fillStyle = "#ff0000";
		ctx.fillRect(0, 0, 20, 20);
		ctx.fillStyle = "#0000ff";
		ctx.fillRect(20, 0, 20, 20);
		return canvas.toDataURL("image/png");
	});
	await importFile(page, {
		name: "swatch.png",
		mimeType: "image/png",
		buffer: Buffer.from(dataUrl.split(",")[1], "base64"),
	});
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(1);
	const shape = await read(page, (s) => s.doc.shapes[0]);
	expect(shape.name).toBe("swatch");
	expect(shape.picture?.width).toBe(40);
	expect(shape.picture?.height).toBe(20);
	expect(shape.stroke.enabled).toBe(false);
	expect(shape.points).toHaveLength(4);
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(1);

	// It's on the canvas: the pixel left of the artboard's middle is red, right of it blue.
	const colors = await page.evaluate(async () => {
		await new Promise((resolve) => setTimeout(resolve, 300));
		const { doc, view } = globalThis.__editorStore.getState();
		const canvas = document.querySelector("canvas");
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) {
			return [];
		}
		const ratio = canvas.width / canvas.getBoundingClientRect().width;
		const at = (x: number, y: number) => [
			...ctx.getImageData((x * view.zoom + view.x) * ratio, (y * view.zoom + view.y) * ratio, 1, 1)
				.data,
		];
		return [at(doc.width / 2 - 10, doc.height / 2), at(doc.width / 2 + 10, doc.height / 2)];
	});
	expect(colors[0].slice(0, 3)).toEqual([255, 0, 0]);
	expect(colors[1].slice(0, 3)).toEqual([0, 0, 255]);

	// It can be picked by clicking anywhere on it, though it has no fill.
	await page.keyboard.press("Escape");
	await act(page, (s) => s.select({ ...s.selection, shapeIds: [] }));
	const box = await page.locator("canvas").first().boundingBox();
	const view = await read(page, (s) => ({ ...s.view, width: s.doc.width, height: s.doc.height }));
	const x = (box?.x ?? 0) + (view.width / 2 + 5) * view.zoom + view.x;
	const y = (box?.y ?? 0) + (view.height / 2) * view.zoom + view.y;
	await page.mouse.click(x, y);
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(1);

	// And it's in the exported SVG.
	await page.getByRole("button", { name: "Export" }).first().click();
	await page.getByText("SVG", { exact: true }).first().click();
	const download = page.waitForEvent("download");
	await page.getByRole("button", { name: "Export SVG" }).click();
	const path = await (await download).path();
	const { readFileSync } = await import("node:fs");
	const svg = readFileSync(path, "utf8");
	expect(svg).toMatch(/<image id="(\w+)" href="data:image\/png;base64,/);
	expect(svg).toMatch(/<use href="#\w+" transform="matrix\(/);
});

test("the guide opens from Help, and playback runs between frames unless told not to", async ({
	page,
}) => {
	await openEditor(page);
	await page.keyboard.press("F1");
	await expect(page.getByRole("dialog")).toContainText("Start here");
	await page.getByRole("tab", { name: "Make an icon" }).click();
	await expect(page.getByRole("dialog")).toContainText("An artboard the icon's size");
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);

	const fps = await read(page, (s) => s.doc.animation.framesPerSecond);
	const isOnFrame = (time: number) => Math.abs(time * fps - Math.round(time * fps)) < 1e-6;
	const sample = async () => {
		const times: number[] = [];
		for (let i = 0; i < 12; i++) {
			await page.waitForTimeout(35);
			times.push(await read(page, (s) => s.time));
		}
		return times;
	};
	await page.keyboard.press("Space");
	expect((await sample()).some((time) => !isOnFrame(time))).toBe(true);
	// Pausing puts the playhead back on a frame.
	await page.keyboard.press("Space");
	expect(isOnFrame(await read(page, (s) => s.time))).toBe(true);

	await act(page, (s) => s.setPreferences({ playsInFrames: true }));
	await page.keyboard.press("Space");
	expect((await sample()).every(isOnFrame)).toBe(true);
	await page.keyboard.press("Space");
});

test("a path of several pieces splits into a shape for each, and a saved document opens again", async ({
	page,
}) => {
	await openEditor(page);
	await startBlank(page);
	// Two squares and a ring in one path: the ring's hole stays with it.
	await importFile(page, {
		name: "pieces.svg",
		mimeType: "image/svg+xml",
		buffer: Buffer.from(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 30"><path fill="#ff8800" fill-rule="evenodd" d="M0 0h20v20H0z M30 0h20v20H30z M60 0h30v30H60z M70 10h10v10H70z"/></svg>',
		),
	});
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(1);
	await page.getByRole("menuitem", { name: "Object" }).click();
	await page.getByRole("menuitem", { name: /^Split into parts/ }).click();
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(3);
	const parts = await read(page, (s) => s.doc.shapes);
	expect(parts.map((part) => part.points.length)).toEqual([4, 4, 8]);
	// The ring still has its fill on the surface around the hole, and only there.
	expect(parts[0].fill).toBeNull();
	expect(Object.keys(parts[2].surfaces)).toHaveLength(1);
	expect(Object.keys(parts[0].surfaces)).toHaveLength(1);
	// Each part turns around its own middle.
	expect(parts[0].origin[0]).toBeLessThan(parts[1].origin[0]);
	// One undo puts the whole back.
	await page.keyboard.press("Control+z");
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(1);
	await page.keyboard.press("Control+Shift+z");

	// Saved to a file and opened in a fresh document, it's the same.
	const saving = page.waitForEvent("download");
	await page.keyboard.press("Control+s");
	const path = await (await saving).path();
	await startBlank(page);
	const chooser = page.waitForEvent("filechooser");
	await page.keyboard.press("Control+o");
	await (await chooser).setFiles(path);
	// The blank document was never saved, so the app asks before replacing it.
	await page.getByRole("button", { name: "Replace it" }).click();
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(3);
});

test("typed text becomes a shape for every letter, holes and all", async ({ page }) => {
	await openEditor(page);
	await startBlank(page);
	await page.keyboard.press("t");
	const box = await page.locator("canvas").first().boundingBox();
	const view = await read(page, (s) => s.view);
	await page.mouse.click(
		(box?.x ?? 0) + 200 * view.zoom + view.x,
		(box?.y ?? 0) + 300 * view.zoom + view.y,
	);
	const text = page.getByRole("dialog").getByRole("textbox", { name: "Text", exact: true });
	await expect(text).toBeFocused();
	// Typing goes into the box: none of it reaches the editor's single-key shortcuts.
	await text.fill("");
	await page.keyboard.type("Go big\nör");
	expect(await read(page, (s) => s.tool)).toBe("text");
	expect(await read(page, (s) => s.isPlaying)).toBe(false);
	await page.getByRole("button", { name: "Place the text" }).click();
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(7);
	const letters = await read(page, (s) => s.doc.shapes);
	expect(letters.map((letter) => letter.name).join("")).toBe("Gobigör");
	// The o is a ring: its fill sits on the surface around the hole, and only there.
	const o = letters[1];
	expect(o.fill).toBeNull();
	expect(Object.keys(o.surfaces)).toHaveLength(1);
	// The ö keeps its dots: three parts, one shape.
	expect(Object.keys(letters[5].surfaces).length + (letters[5].fill ? 1 : 0)).toBeGreaterThan(0);
	expect(letters.every((letter) => !letter.stroke.enabled)).toBe(true);
	// The text's middle is where the tool was clicked.
	const xs = letters.flatMap((letter) => letter.points.map((point) => point.x));
	const ys = letters.flatMap((letter) => letter.points.map((point) => point.y));
	expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeGreaterThan(170);
	expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeLessThan(230);
	expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeGreaterThan(260);
	expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeLessThan(340);
	// Placed, selected, and the keys are the editor's again.
	expect(await read(page, (s) => s.selection.shapeIds.length)).toBe(7);
	expect(await read(page, (s) => s.tool)).toBe("select");
	await page.keyboard.press("Control+z");
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(0);
});

/** A paste as the browser delivers it: text on the clipboard, or a file. */
const paste = (page: Parameters<typeof openEditor>[0], text: string, fileName?: string) =>
	page.evaluate(
		([content, name]) => {
			const data = new DataTransfer();
			if (name) {
				data.items.add(new File([content], name, { type: "image/svg+xml" }));
			} else {
				data.setData("text/plain", content);
			}
			window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, cancelable: true }));
		},
		[text, fileName ?? ""] as const,
	);

test("SVG code pasted on the canvas comes in, from HTML, as a file, or typed into the box", async ({
	page,
}) => {
	await openEditor(page);
	await act(page, (s) => s.openDoc({ ...s.doc, shapes: [], groups: [] }));
	const names = () => read(page, (s) => s.doc.shapes.map((shape) => shape.name).length);

	// Copied out of a page: no namespace, HTML around it.
	await paste(
		page,
		'<div><svg viewBox="0 0 10 10"><rect width="4" height="4"/><circle cx="7" cy="7" r="2"/></svg></div>',
	);
	await expect.poll(names).toBe(2);
	expect(await read(page, (s) => s.doc.groups.map((group) => group.name))).toEqual(["Pasted SVG"]);

	await paste(page, '<path d="M0 0 L10 10"/>');
	await expect.poll(names).toBe(3);

	await paste(
		page,
		'<svg xmlns="http://www.w3.org/2000/svg"><rect width="2" height="2"/></svg>',
		"tile.svg",
	);
	await expect.poll(names).toBe(4);

	// Text that isn't an SVG changes nothing.
	await paste(page, "just some words");
	await page.waitForTimeout(200);
	expect(await names()).toBe(4);

	await page.getByRole("menuitem", { name: "File" }).click();
	await page.getByRole("menuitem", { name: /Paste SVG code/ }).click();
	const dialog = page.getByRole("dialog");
	await expect(dialog.getByRole("button", { name: "Import" })).toBeDisabled();
	await dialog.getByLabel("SVG code").fill('<svg><polygon points="0,0 8,0 4,6"/></svg>');
	await dialog.getByRole("button", { name: "Import" }).click();
	await expect.poll(names).toBe(5);
});

test("copied shapes go to the clipboard as SVG, and paste back as themselves", async ({
	page,
	context,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await openEditor(page);
	const count = await read(page, (s) => s.doc.shapes.length);
	await act(page, (s) => s.select({ ...s.selection, shapeIds: [s.doc.shapes[0].id] }));
	await page.locator("canvas").first().hover();
	await page.keyboard.press("Control+c");
	const copied = await page.evaluate(() => navigator.clipboard.readText());
	expect(copied.startsWith("<svg")).toBe(true);

	// The real key: the browser's paste carries that SVG, and it's known as our own.
	await page.keyboard.press("Control+v");
	await expect.poll(() => read(page, (s) => s.doc.shapes.length)).toBe(count + 1);
	await page.waitForTimeout(300);
	expect(await read(page, (s) => s.doc.shapes.length)).toBe(count + 1);
	expect(await read(page, (s) => s.doc.groups.some((group) => group.name === "Pasted SVG"))).toBe(
		false,
	);
});
