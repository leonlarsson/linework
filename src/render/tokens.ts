/** The design tokens the canvas draws its own chrome with, read from the page once. */
export interface ICanvasTokens {
	bg: string;
	accent: string;
	amber: string;
	hot: string;
	text: string;
	muted: string;
	surface: string;
}

let known: ICanvasTokens | null = null;

export const canvasTokens = (): ICanvasTokens => {
	if (known) {
		return known;
	}
	const style = getComputedStyle(document.documentElement);
	const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
	known = {
		bg: read("--bg", "#050608"),
		accent: read("--accent", "#2ff0b4"),
		amber: read("--amber", "#ffb224"),
		hot: read("--hot", "#ff4d3d"),
		text: read("--text", "#dbe6e3"),
		muted: read("--text-muted", "#7d8b88"),
		surface: read("--surface", "#0b0d11"),
	};
	return known;
};
