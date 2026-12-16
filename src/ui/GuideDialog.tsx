import { type ReactNode, useState } from "react";

import { useEditor } from "#/editor/store";
import { APP_NAME } from "#/lib/app";

import { Dialog, Kbd, TabPanel, Tabs } from "./kit";

import styles from "./GuideDialog.module.css";

type TChapter = "start" | "draw" | "look" | "animate" | "import" | "export" | "icon";

const CHAPTERS: { value: TChapter; label: string }[] = [
	{ value: "start", label: "Start here" },
	{ value: "draw", label: "Draw" },
	{ value: "look", label: "Fill & look" },
	{ value: "animate", label: "Animate" },
	{ value: "import", label: "Import" },
	{ value: "export", label: "Export" },
	{ value: "icon", label: "Make an icon" },
];

const Topic = ({ title, children }: { title: string; children: ReactNode }) => (
	<section className={styles.topic}>
		<h3 className={styles.heading}>{title}</h3>

		<div className={styles.text}>{children}</div>
	</section>
);

const StartChapter = () => (
	<>
		<Topic title="The idea">
			<p>
				A <b>shape</b> is points joined by lines, straight or curved. Wherever lines close a loop
				there's a <b>surface</b>, which can be filled. Everything about a shape (where it is, its
				colours, its line, each of its points) can change over time with keyframes, and effects make
				it move by itself.
			</p>
		</Topic>

		<Topic title="Your documents">
			<p>
				Everything you make is kept in this browser as you work, each document on its own.{" "}
				<b>File → New…</b> lists them, to open, copy or delete, and starting something new never
				replaces what's open. The note beside the document's name says where its latest changes are;
				click it, or <b>File → Save to file</b>, for a file to keep or send. Click the name to
				change it.
			</p>
		</Topic>

		<Topic title="Finding things">
			<p>
				<Kbd>Ctrl</Kbd> <Kbd>K</Kbd> searches everything that has a name: commands, switches of the
				view, starters and layers. Type a few letters and press <Kbd>Enter</Kbd>. The layers list
				and the inspector each have a search box of their own (<Kbd>Ctrl</Kbd> <Kbd>F</Kbd> for the
				layers): the list keeps the layers of that name, the inspector the settings.
			</p>

			<p>
				<Kbd>Ctrl</Kbd> <Kbd>G</Kbd> makes a <b>group</b> of the selected shapes: one row in the
				layers that folds, and hides, locks and drags everything in it. A click on the canvas takes
				the whole group; hold <Kbd>Ctrl</Kbd> to take one shape. <Kbd>Ctrl</Kbd> <Kbd>Shift</Kbd>{" "}
				<Kbd>G</Kbd> takes the group apart.
			</p>

			<p>
				A click takes the top shape. To reach one it covers, hold <Kbd>Alt</Kbd> and click again:
				each click goes one deeper. <Kbd>[</Kbd> and <Kbd>]</Kbd> do the same from the keyboard, and
				a right-click lists everything under the pointer by name.
			</p>

			<p>
				Drag a panel's edge to resize it, and double-click the edge to put it back. The layers and
				the timeline fold to their top bars with the arrow at the end of each.
			</p>
		</Topic>

		<Topic title="The screen">
			<ul>
				<li>
					<b>Left:</b> the tools. The two colour squares under them are the brush: the line and fill
					colour of what you draw next.
				</li>

				<li>
					<b>Under the menus:</b> the settings of the tool in hand, and snapping at the right end.
				</li>

				<li>
					<b>Right:</b> the layers (every shape, the top one first) and the inspector. With nothing
					selected the inspector shows the document and the brush; with a shape selected, that
					shape.
				</li>

				<li>
					<b>Bottom:</b> the timeline, and under it a line that says what the tool in hand does.
				</li>
			</ul>
		</Topic>

		<Topic title="Two ways of working">
			<p>
				With the <b>Select</b> tool <Kbd>V</Kbd> you work on whole shapes: move, turn and resize
				them, align them, restack them. Press <Kbd>Tab</Kbd> (or double click a shape) to{" "}
				<b>edit its points</b>: then you pick points, edges and surfaces. <Kbd>Tab</Kbd> again takes
				you back.
			</p>
		</Topic>

		<Topic title="Getting around">
			<ul>
				<li>The wheel zooms towards the pointer.</li>

				<li>
					Hold <Kbd>Space</Kbd> and drag to pan (a tap on <Kbd>Space</Kbd> plays and pauses).
				</li>

				<li>
					<Kbd>Ctrl 0</Kbd> fits the artboard, <Kbd>Ctrl 1</Kbd> shows it at its real size.
				</li>

				<li>Right click the canvas for the commands that apply there.</li>

				<li>
					<Kbd>?</Kbd> lists every key.
				</li>
			</ul>
		</Topic>

		<Topic title="Your work">
			<p>
				The document is kept in this browser as you work. <b>File → Save to file</b> keeps a copy
				you can open anywhere; <b>File → New</b> has a blank artboard and finished pieces to take
				apart.
			</p>
		</Topic>
	</>
);

const DrawChapter = () => (
	<>
		<Topic title="The pen">
			<p>
				<Kbd>P</Kbd>. Click for corners, press and drag for a curve. Click a point or a line that's
				already there to end on it: that's how lines connect, and a closed loop becomes a surface.{" "}
				<Kbd>Enter</Kbd> or <Kbd>Esc</Kbd> ends the line in the open. Hold <Kbd>Shift</Kbd> for
				straight angles, <Kbd>Ctrl</Kbd> to stop it snapping.
			</p>

			<p>
				While you draw you're editing that shape, so the next line joins the same shape. Press{" "}
				<Kbd>Tab</Kbd> first to start a new one.
			</p>
		</Topic>

		<Topic title="Other ways to draw">
			<ul>
				<li>
					<b>Pencil</b> <Kbd>B</Kbd>: freehand, smoothed into curves.
				</li>

				<li>
					<b>Dot</b> <Kbd>D</Kbd>: single dots, or a row of them along a drag.
				</li>

				<li>
					<b>Rectangle</b> <Kbd>R</Kbd>, <b>Ellipse</b> <Kbd>O</Kbd>, <b>Polygon</b> <Kbd>Y</Kbd>,{" "}
					<b>Star</b> <Kbd>S</Kbd>, <b>Grid</b> <Kbd>M</Kbd>: drag one out. <Kbd>Shift</Kbd> keeps
					it even, <Kbd>Alt</Kbd> draws from the middle. Corners, spokes, rows and columns are in
					the bar under the menus.
				</li>
			</ul>
		</Topic>

		<Topic title="Text">
			<p>
				<Kbd>T</Kbd>, then click where it should go. Type, choose a font (five come with the app, or
				use a TTF, OTF or WOFF file of your own), a size and a colour. The text is placed as shapes
				made of the font's outlines, one per letter unless you say otherwise.
			</p>

			<p>
				From then on a letter is a shape like any other: fill it, bend its points, give it effects
				and keyframes. The words can't be retyped afterwards, so place them again to change them.
			</p>
		</Topic>

		<Topic title="Editing points">
			<p>
				<Kbd>Tab</Kbd> on a selected shape, or the <b>Edit points</b> tool <Kbd>A</Kbd>.
			</p>

			<ul>
				<li>Drag points and edges. Drop a point on another to join them.</li>

				<li>
					<Kbd>Alt</Kbd>-drag an edge to bend it. Double click an edge for a new point, a point to
					smooth it.
				</li>

				<li>
					<Kbd>F</Kbd> connects two picked points with a line, <Kbd>U</Kbd> cuts the picked edges in
					half, <Kbd>X</Kbd> removes points but keeps the line, <Kbd>W</Kbd> welds points that
					touch.
				</li>

				<li>
					<Kbd>Ctrl A</Kbd> picks everything, <Kbd>Ctrl I</Kbd> the opposite of what's picked,{" "}
					<Kbd>Ctrl L</Kbd> everything connected to it.
				</li>
			</ul>
		</Topic>

		<Topic title="Snapping">
			<p>
				The magnet (in the bar under the menus) snaps to points and lines; the grid button snaps to
				a grid whose size is beside it. Small grids are how icons get crisp, even spacing.
			</p>
		</Topic>
	</>
);

const LookChapter = () => (
	<>
		<Topic title="Filling surfaces">
			<ul>
				<li>
					<b>Fill surfaces</b> tool <Kbd>G</Kbd>: click a surface to pour the brush's fill into it,
					drag across several. <Kbd>Shift</Kbd> empties one.
				</li>

				<li>
					Or edit the shape's points, click a surface, and set its fill in the inspector: a colour,
					a gradient, halftone dots or a hatch.
				</li>

				<li>
					The inspector's <b>Fill</b> section fills every surface of the shape that has no fill of
					its own.
				</li>

				<li>
					<b>Facets</b> shades each surface a little differently, as if lit from one side: a flat
					drawing reads as cut and folded.
				</li>
			</ul>
		</Topic>

		<Topic title="Lines">
			<p>
				<b>Stroke</b> has the width, the ends and corners, dashes, and <b>trim</b>: only the part of
				the line between the two trims is drawn, which is how a line draws itself on when you
				keyframe them. One edge can have a colour and width of its own (edit points, click the
				edge).
			</p>
		</Topic>

		<Topic title="The rest of the look">
			<ul>
				<li>
					<b>Glow</b>: a soft light around the shape, in its own colours or one you choose.
				</li>

				<li>
					<b>Dots</b>: a dot on every point, on line ends, or on the points you mark.
				</li>

				<li>
					<b>Symmetry</b>: mirrors the shape, or repeats it around its origin. Move the origin to
					move the mirror.
				</li>

				<li>
					<b>Appearance</b>: opacity, how it blends with what's under it, and a hue shift for all
					its colours at once.
				</li>
			</ul>
		</Topic>

		<Topic title="The brush">
			<p>
				With nothing selected, the inspector shows the brush: what the next shape will look like.
				The <b>Eyedropper</b> <Kbd>I</Kbd> loads a shape's look into it.
			</p>
		</Topic>
	</>
);

const AnimateChapter = () => (
	<>
		<Topic title="The loop">
			<p>
				Every document is one loop. Its <b>Length</b> and <b>FPS</b> (frames a second) are at the
				right end of the timeline's bar. <Kbd>Space</Kbd> plays it. In the editor it plays as
				smoothly as your screen allows; the film button plays it frame by frame instead, which is
				what a sprite sheet will look like. GIF and video exports choose their own frame rate.
			</p>
		</Topic>

		<Topic title="Effects: movement with no keyframes">
			<p>
				At the bottom of the inspector, <b>Effects</b> adds movement that loops by itself: pulse,
				breathe, spin, sway, float, wiggle, wave, flowing dashes, a line that draws itself on, a hue
				cycle and more. Each goes round a whole number of times per loop, so the loop never jumps.
			</p>
		</Topic>

		<Topic title="Keyframes">
			<ol>
				<li>Select a shape and put the playhead where the change should start.</li>

				<li>
					Press <Kbd>K</Kbd> (position, rotation and scale), or click the diamond beside any
					property in the inspector.
				</li>

				<li>
					Move the playhead, then change the shape. A property that has keyframes gets a new one
					whenever you change it.
				</li>
			</ol>

			<p>
				The red dot in the timeline is <b>Auto-key</b>: with it on, every change sets a keyframe,
				whether the property had any or not.
			</p>
		</Topic>

		<Topic title="Moving points">
			<p>
				Points have keyframes too. Edit a shape's points, press <Kbd>K</Kbd> to keyframe where they
				are, move the playhead, and drag them somewhere else: the shape changes form in between.
			</p>
		</Topic>

		<Topic title="The timeline">
			<ul>
				<li>Click or drag on a lane to move the playhead.</li>

				<li>
					Click a diamond to pick it (<Kbd>Shift</Kbd> adds), drag to move it in time,{" "}
					<Kbd>Delete</Kbd> removes it.
				</li>

				<li>
					<b>Ease</b> sets how the picked keyframes get to the next ones: evenly, gently, with a
					bounce, or not at all until the next one.
				</li>

				<li>
					<Kbd>,</Kbd> and <Kbd>.</Kbd> step a frame back and forward.
				</li>
			</ul>
		</Topic>
	</>
);

const ImportChapter = () => (
	<>
		<Topic title="How">
			<p>
				<b>File → Import SVGs or pictures…</b>, or drop the files on the canvas.
			</p>

			<p>
				Or paste: copy an SVG file, a picture, a screenshot, or SVG code (from a file, or out of a
				web page's HTML) and press <Kbd>Ctrl</Kbd> <Kbd>V</Kbd> on the canvas.{" "}
				<b>File → Paste SVG code…</b> is a box for the same code. Copying shapes here puts them on
				the clipboard as SVG too, to paste into anything else that draws.
			</p>
		</Topic>

		<Topic title="SVG">
			<p>
				Every path, rectangle, circle, line and polygon of the file becomes a shape of its own, with
				its fill, its line and its place, fitted onto the artboard. They're ordinary shapes from
				then on: edit their points, restyle them, give them effects and keyframes.
			</p>

			<ul>
				<li>Shapes are named after the ids in the file, where it has them.</li>

				<li>Holes stay holes: a ring is one shape whose middle surface is left empty.</li>

				<li>
					An icon is often one path with several pieces. <b>Object → Split into parts</b> makes each
					piece a shape of its own, so they can move one by one.
				</li>

				<li>
					Text and pictures inside an SVG are left out (you're told how many). Turn text into
					outlines where the SVG was made, and it comes in as shapes.
				</li>

				<li>Icons that draw in "the current colour" take the brush's line colour.</li>
			</ul>
		</Topic>

		<Topic title="Pictures">
			<p>
				A PNG, JPEG, WebP or GIF becomes one shape that carries the picture. Move, turn, resize and
				fade it like any other; it can have a glow, effects and keyframes too. It has no lines to
				edit.
			</p>

			<p>
				To trace over one: lower its opacity in the inspector, lock it in the layers so it can't be
				picked by accident, and draw on top with the pen.
			</p>

			<p>
				Pictures travel inside the document. Large ones are made smaller on the way in so the
				document stays light enough for the browser to keep.
			</p>
		</Topic>
	</>
);

const ExportChapter = () => (
	<>
		<Topic title="File → Export">
			<ul>
				<li>
					<b>PNG</b> and <b>SVG</b>: the frame at the playhead. SVG stays sharp at any size and
					opens in other drawing tools.
				</li>

				<li>
					<b>GIF</b>: the whole loop, plays anywhere. At most 50 frames a second, and large.
				</li>

				<li>
					<b>Video</b>: the whole loop as a film, up to 60 frames a second. The smoothest, and far
					smaller than a GIF.
				</li>

				<li>
					<b>Animated SVG</b>: the whole loop as vectors that play by themselves in a browser.
				</li>

				<li>
					<b>Sprite sheet</b>: every frame side by side in one PNG, for game engines.
				</li>
			</ul>

			<p>
				<b>Scale</b> multiplies the artboard's size for the formats made of pixels: a 64 × 64 sprite
				at 8× is 512 × 512. <b>Frame rate</b> is how many frames a second a GIF or a video gets,
				whatever the document's own FPS.
			</p>

			<p>
				Only what's on the artboard is exported. <b>View → Crop to the artboard</b> shows the canvas
				that way too.
			</p>
		</Topic>

		<Topic title="A see-through background">
			<p>
				With nothing selected, the inspector's <b>Background</b> has <b>See-through</b>. PNG, SVG
				and sprite sheets keep soft edges; a GIF's edges are hard, so glows are cut off.
			</p>
		</Topic>

		<Topic title="Smaller, smoother files">
			<p>
				GIFs and sprite sheets grow with the artboard's size, the scale, the loop's length and the
				frame rate. A short loop at a higher rate usually looks better than a long one at a low
				rate. For a long or busy loop, video is the one to pick.
			</p>
		</Topic>
	</>
);

const IconChapter = () => (
	<>
		<Topic title="1. An artboard the icon's size">
			<p>
				<b>File → New → Blank</b>. With nothing selected, the inspector's <b>Artboard</b> has
				presets: 64 or 128 suits an icon. Turn on <b>See-through</b> under <b>Background</b>.
			</p>
		</Topic>

		<Topic title="2. Something to start from">
			<p>
				Have the icon as an SVG? Import it and it's already shapes. Only have a picture of it?
				Import that, lower its opacity, lock it, and trace over it.
			</p>
		</Topic>

		<Topic title="3. A grid to draw on">
			<p>
				In the bar under the menus, turn on the grid button and set <b>Grid</b> to an eighth or a
				sixteenth of the artboard. Points now land on it, so spacing comes out even.
			</p>
		</Topic>

		<Topic title="4. The brush">
			<p>
				With nothing selected, set the brush's <b>Stroke</b>: a width around a twelfth of the
				artboard, round ends and corners for a friendly icon, square for a technical one. Turn its
				glow off for a clean icon.
			</p>
		</Topic>

		<Topic title="5. Draw it">
			<p>
				Rectangles <Kbd>R</Kbd> and ellipses <Kbd>O</Kbd> for the big forms, the pen <Kbd>P</Kbd>{" "}
				for the rest. End lines on points that are already there so the outline closes. Fill what
				should be solid with <Kbd>G</Kbd>.
			</p>
		</Topic>

		<Topic title="6. Make it move">
			<ul>
				<li>
					A line that draws itself: select the shape, <b>Effects → Draw on</b>.
				</li>

				<li>
					A part that turns or bobs: <b>Spin</b>, <b>Sway</b> or <b>Float</b>. Move the shape's
					origin to choose what it turns around.
				</li>

				<li>
					Something exact, like a tick that pops in: keyframe its scale from 0 to 100% and pick the
					ease that overshoots.
				</li>
			</ul>
		</Topic>

		<Topic title="7. Export">
			<p>
				<b>SVG</b> for the still icon, <b>Animated SVG</b> or <b>GIF</b> for the moving one.
			</p>
		</Topic>
	</>
);

/** Help → Guide: how the editor is used, a chapter at a time. */
export const GuideDialog = () => {
	const isOpen = useEditor((s) => s.dialog === "guide");
	const setDialog = useEditor((s) => s.setDialog);
	const [chapter, setChapter] = useState<TChapter>("start");
	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => setDialog(open ? "guide" : null)}
			title={`${APP_NAME} guide`}
			wide
		>
			<Tabs value={chapter} onChange={setChapter} tabs={CHAPTERS}>
				<div className={styles.chapter}>
					<TabPanel value="start">
						<StartChapter />
					</TabPanel>

					<TabPanel value="draw">
						<DrawChapter />
					</TabPanel>

					<TabPanel value="look">
						<LookChapter />
					</TabPanel>

					<TabPanel value="animate">
						<AnimateChapter />
					</TabPanel>

					<TabPanel value="import">
						<ImportChapter />
					</TabPanel>

					<TabPanel value="export">
						<ExportChapter />
					</TabPanel>

					<TabPanel value="icon">
						<IconChapter />
					</TabPanel>
				</div>
			</Tabs>
		</Dialog>
	);
};
