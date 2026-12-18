# TODO

Planned work that has been discussed but not built yet, roughly in order within each section. Tick an item when it ships, and say what is still open. A change to how editing works or to the document format gets a short decision record when it starts (a few paragraphs: what, why, what was turned down); there are none yet.

## Interface

- [ ] **The look, next.** The interface was redrawn in neutral greys with colour kept for selection, keyframes and the playhead, plain standard wording, three control heights and one gutter, after several rounds of outside critique of screenshots. Still to do: the same critique of the states it hasn't covered since (colour and paint popovers, toasts, the text and paste dialogs, grouped layers), a light theme, and the dev-only `/kit` page, which still shows the old palette in its samples.
- [ ] **Groups, next.** Groups are in: Ctrl+G and Ctrl+Shift+G, a row to fold, name, hide, lock and drag, a click on the canvas takes the whole group (Ctrl+click one shape), copies of a whole group are a new group, an imported SVG comes in as one, and Neon Street is grouped. Groups hold groups, a group can be a clipping mask, and an imported SVG keeps its own groups and clip paths. A group fades, blends and takes effects as one. A group's opacity, position, rotation and scale take keyframes. Still to do: folding a group's tracks together in the timeline; finding a group from the command palette.
- [ ] **Jump from the palette to a setting.** The command palette (Ctrl+K) runs commands and selects layers; it doesn't yet find an inspector setting and scroll to it (the inspector's own search does that for the shape in hand).
- [ ] **Panels that move (owner's idea, 2026-12-16):** the layers sit over the inspector in one fixed column today. Let panels be dragged apart and docked where they're wanted (left, right, under each other, as tabs in one place), each folding to its title, with the arrangement remembered and a way back to the default. Resizing and folding the layers and the timeline are done.
- [ ] **Fold the side panel away entirely**, to a strip at the window's edge, and the same for the tool rail on a small window.
- [ ] **A pass over the whole interface for density.** With this much on screen: what is shown by default and what is folded away, how sections of the inspector are ordered and remembered, spacing and alignment of fields, what every panel looks like when it's narrow, what the empty and the many-selected states say.
- [ ] **Layers list at scale.** Drawing only the rows in view and keeping the selected shape's row in view are done. Still to do: show which rows have keyframes or effects without a row per track.
- [ ] **Timeline at scale, next.** The timeline lists the selected shapes (all that move when nothing is selected, or by its switch), folds a shape's tracks under its row, and searches shapes and tracks. Still to do: drawing only the rows in view, as the layers list does.

## Making something big by hand

Reviewed 2026-12-18 by building the Solar System's kinds of parts with only the editor (mouse and keys, in a real browser). The template is 252 shapes in 44 groups (11 of them clipping masks), 4,803 points, 23 texts, 96 effects, and 49 tracks holding 2,143 keyframes, 972 of them with an ease curve worked out by code. Verdict: the drawing can be made by hand, slowly; the motion can't.

What already works by hand: a planet (a disc, bands across it, grouped, masked by the disc) took 12 actions; gradients, glow, width profiles, text on a line, clipping masks, group effects (the sun's spin) and group opacity are all within reach of the panels. A duplicated or pasted group now keeps its own keyframes (it lost them until this review).

In order of what to build:

- [ ] **Move along a path.** The one thing the template is made of that a person can't do. Each orbit is two tracks (across, down) with a keyframe at every turning point and a custom ease between, repeated for every turn: Earth alone is 4 turns. By hand, eight drags a turn with Auto-key gives a path of straight pieces that stops at each keyframe, and there's no way to say "again, 3 more times". Wanted: pick a shape or group and a line, and it rides the line a whole number of times per loop, at an even speed or the line's own, upright or turned to face where it's going (the comet's tail needs that), with a start offset. Stored as one thing on the shape (like an effect), not as keyframes, so the line can be reshaped after.
- [ ] **A selected shape moves when dragged from inside its box.** Found in the first minute: a small circle with no fill can't be moved by dragging. Its inside is empty, so the press starts a selection box; its edge at that size is under the resize handles, so the press resizes it. Wanted: with one or more shapes selected, a press inside their box that hits nothing else moves them (a press outside still boxes), and handles of a shape smaller than about 40px on screen sit outside its box.
- [ ] **Work on many keyframes at once.** Selected keyframes can be moved, copied and given an ease, but not stretched (make these 2 seconds into 3), reversed, or repeated to the end of the loop. A track also can't repeat by itself. Wanted: a stretch handle on a box of selected keyframes, Reverse, Repeat to fill the loop, and a per-track "repeats" switch.
- [ ] **Scatter.** The asteroid belt, the Kuiper belt and the stars are several hundred dots. The Dot tool places one per click, each its own undo step (30 clicks, 30 steps, one shape). Wanted: scatter a count of dots along a selected line or inside a selected shape, with spread, size variation and a seed to reshuffle; and a drag with the Dot tool that sprays.
- [ ] **Repeat a group.** Radial symmetry repeats one shape, not a group, and nothing repeats along a line. The sun's ten beams, a ring's bands and a planet's moons were each placed by code. Wanted: Repeat (count, around a point or along a line or by an offset) for whatever is selected, live until expanded.
- [ ] **Linked copies.** Eight planets share a build (disc, shading, bands, label, period) but each is its own shapes; changing the shading means doing it eight times. Wanted later: a group used many times, changed once.
- [ ] **Names that tell shapes apart.** Three rectangles drawn in a row are all "Rectangle". Wanted: "Rectangle 2", "Rectangle 3", and renaming several selected layers at once (a base name and a number).
- [ ] **Alt+drag copies leave keyframes behind (seen in the code, not tried by hand):** Duplicate and Paste copy a shape's tracks, a copy dragged out with Alt doesn't. Decide which is meant and make them agree.

Not found wanting at this size: finding and selecting among 252 layers (search, groups that fold, pointing at a row outlines it, Zoom to selection, Alt+click and the right-click list for what's underneath), and changing the look of many shapes at once.

## Starting and saving

- [ ] **The New screen, next.** Shown when nothing was open last, and by File → New: a blank artboard from a size list or a custom width and height, an SVG or image to import, a document file to open, the templates, and the recent documents. Still to do: a way in for drawing with AI, once that exists (see AI below); nothing is shown for it until then.
- [ ] **Bring in an SVG and animate it, as a way in of its own (owner's idea, 2026-12-16):** importing an SVG and giving it motion works well and is unlike what other tools offer. Pasting is in: Ctrl+V on the canvas takes SVG code (alone or inside HTML), a copied SVG file, a picture or a screenshot, and File → Paste SVG code is a box for it. Still to do: a guided path (see its parts as layers, pick effects or let AI propose the motion), an address to fetch an SVG from, and `<text>`.
- [ ] **The saving flow, next.** Several documents are saved in the browser, each in its own slot: the New screen lists them to open, duplicate or delete, and starting something new never replaces what's open. A status at the top right says where its latest changes are and opens a small menu to save to a file; the name is renamed by clicking it. Save writes back to the file a document was opened from or last saved to where the browser allows it (Save as picks another), and remembers that file between visits. Still to do: remembering between visits whether a file has the document, a warning when the browser's storage is nearly full, and moving documents between browsers without files (needs the server).

## AI

- [ ] **Describe it, and AI draws it (owner's idea, 2026-12-16):** the Neon Street starter was written by AI as a document, and it holds up. Offer that to everyone: a description becomes a document (shapes, paints, glow, effects, keyframes) that is then edited like any other. Needs: a compact, documented way to write a document that a model can produce reliably (the starters' drawing kit is a start), checking and repairing what comes back (`repairDoc`), somewhere on a server to call the model from, and a way to pay for it or bring a key.
- [ ] **AI on what's already there:** animate the selection from a sentence ("make the sign flicker, then steady"), restyle (a palette, a line weight), name and group the layers of an imported SVG, tidy a traced drawing.
- [ ] **Let outside agents drive the editor:** the same commands the palette runs, described so an agent can call them, so a document can be built or changed from a chat.

## On the server

- [ ] **Pictures without a browser (owner's question, 2026-12-16):** `doc/` has no React and no DOM, so the Worker can already turn a document into SVG and animated SVG. A PNG needs a rasteriser that runs there (an SVG renderer compiled to WebAssembly); what to check first is that glow, blend modes and gradients come out the same as on the canvas, and the time it takes on a busy document. GIF could follow from PNG frames within a Worker's limits for short loops; video can't be made there (no encoder). First uses: a picture for a shared link's preview, thumbnails of saved documents, and an endpoint that takes a document and returns a picture.
- [ ] **Sharing by link:** a document kept on the server under a short id, opened read-only or as a copy. Needs storage (the app has no bindings today) and limits on size, since pictures travel inside the document.

## Selecting

On a par with the professional drawing and motion tools. Reaching what's under another shape is done: Alt+click goes one deeper each time, `[` and `]` step down and up through what's under the pointer, the right-click menu lists it by name, and the shape a click would take is outlined under the pointer.

Outline view (Alt+O), Solo (Alt+S), hiding and locking by key (the selection, everything else, and all back), Select same (fill, stroke, glow, effects) and outlining a shape from the right-click list are in.

- [ ] **Select same, further:** the same font, the same stroke width alone, the same group depth.

## Canvas

- [ ] **Crop to the artboard** is in (View menu, options bar). Consider dimming what's off the artboard instead of removing it, as a third state.
- [ ] **A camera.** If the artboard is to pan or zoom over a larger scene during the loop, that is a new animatable thing (the artboard's position and size), not a view setting.

## Exports

- [ ] **Video** is in (MP4 where the browser can make it, WebM elsewhere). Still to do: a quality choice, how many times the loop repeats, and checking the result in a browser that makes MP4.
- [ ] **Animated SVG at a chosen frame rate**, as GIF and video have.

## Checked only in headless Chromium so far

- [ ] Playback speed and the look of glow in a browser with a graphics card.
- [ ] Video export where the browser has an H.264 encoder.

- [x] **Width profiles.** A stroke's width can change along each line: tapers, a lens, a wedge, a pinch, or stops dragged by hand in the inspector. Dashes, gradients, glow, trim, exports and Outline stroke all follow it. Still to do: keyframes for a profile, a profile per edge, and a pen's pressure writing one.
