# TODO

Planned work that has been discussed but not built yet, roughly in order within each section. Tick an item when it ships, and say what is still open. A change to how editing works or to the document format gets a short decision record when it starts (a few paragraphs: what, why, what was turned down); there are none yet.

## Interface

- [ ] **Groups, next.** Groups are in: Ctrl+G and Ctrl+Shift+G, a row to fold, name, hide, lock and drag, a click on the canvas takes the whole group (Ctrl+click one shape), copies of a whole group are a new group, an imported SVG comes in as one, and Neon Street is grouped. Still to do: groups inside groups; an SVG's own `<g>` groups kept on import; a group's opacity, blend and effects applied to it as one; folding a group's tracks together in the timeline; finding a group from the command palette.
- [ ] **Jump from the palette to a setting.** The command palette (Ctrl+K) runs commands and selects layers; it doesn't yet find an inspector setting and scroll to it (the inspector's own search does that for the shape in hand).
- [ ] **Panels that move (owner's idea, 2026-12-16):** the layers sit over the inspector in one fixed column today. Let panels be dragged apart and docked where they're wanted (left, right, under each other, as tabs in one place), each folding to its title, with the arrangement remembered and a way back to the default. Resizing and folding the layers and the timeline are done.
- [ ] **Fold the side panel away entirely**, to a strip at the window's edge, and the same for the tool rail on a small window.
- [ ] **Type in the interface (owner's note, 2026-12-16):** small all-capitals monospace labels (panel titles, section titles, the mode tag, the status bar) are everywhere and read as a stock look. Decide where a monospace face earns its place (numbers, keys) and set the rest in the interface face, in sentence case.
- [ ] **A pass over the whole interface for density.** With this much on screen: what is shown by default and what is folded away, how sections of the inspector are ordered and remembered, spacing and alignment of fields, what every panel looks like when it's narrow, what the empty and the many-selected states say.
- [ ] **Layers list at scale.** Drawing only the rows in view and keeping the selected shape's row in view are done. Still to do: show which rows have keyframes or effects without a row per track.
- [ ] **Timeline at scale.** Show only the selected shapes' tracks by default, with a switch for all; fold a shape's tracks; search there too.

## Starting and saving

- [ ] **A first screen (owner's idea, 2026-12-16):** opening the app with nothing in progress should ask what to make, not drop into a starter: a blank artboard (with sizes to pick from), a starter, an SVG or picture to bring in and animate, a description for AI to draw from, and what was open last. The New dialog holds part of this today. Later, not now.
- [ ] **Bring in an SVG and animate it, as a way in of its own (owner's idea, 2026-12-16):** importing an SVG and giving it motion works well and is unlike what other tools offer. Give it a place on the first screen and a guided path: drop the file, see its parts as layers, pick effects or let AI propose the motion.
- [ ] **The saving flow (owner's idea, 2026-12-16):** work is autosaved to this browser, and Save to file writes a file, but nothing says which of those has happened. Design it whole: a save status by the document's name (saved here, saved to a file, changes not in the file), several documents kept in the browser with a way to pick between them, naming on first save, saving back to the same file where the browser allows it, and what closing the tab with unsaved changes says.

## AI

- [ ] **Describe it, and AI draws it (owner's idea, 2026-12-16):** the Neon Street starter was written by AI as a document, and it holds up. Offer that to everyone: a description becomes a document (shapes, paints, glow, effects, keyframes) that is then edited like any other. Needs: a compact, documented way to write a document that a model can produce reliably (the starters' drawing kit is a start), checking and repairing what comes back (`repairDoc`), somewhere on a server to call the model from, and a way to pay for it or bring a key.
- [ ] **AI on what's already there:** animate the selection from a sentence ("make the sign flicker, then steady"), restyle (a palette, a line weight), name and group the layers of an imported SVG, tidy a traced drawing.
- [ ] **Let outside agents drive the editor:** the same commands the palette runs, described so an agent can call them, so a document can be built or changed from a chat.

## On the server

- [ ] **Pictures without a browser (owner's question, 2026-12-16):** `doc/` has no React and no DOM, so the Worker can already turn a document into SVG and animated SVG. A PNG needs a rasteriser that runs there (an SVG renderer compiled to WebAssembly); what to check first is that glow, blend modes and gradients come out the same as on the canvas, and the time it takes on a busy document. GIF could follow from PNG frames within a Worker's limits for short loops; video can't be made there (no encoder). First uses: a picture for a shared link's preview, thumbnails of saved documents, and an endpoint that takes a document and returns a picture.
- [ ] **Sharing by link:** a document kept on the server under a short id, opened read-only or as a copy. Needs storage (the app has no bindings today) and limits on size, since pictures travel inside the document.

## Selecting

On a par with the professional drawing and motion tools. A click takes the top shape today, and nothing reaches what's under it.

- [ ] **Click through.** Alt+click the same spot to take the next shape below, and again to go deeper, wrapping back to the top. Keys for "next shape below" and "next shape above" in the stack.
- [ ] **A list of what's under the pointer.** Right-click on the canvas lists every shape there by name, top first, to pick from; hovering a name outlines that shape.
- [ ] **A right-click menu on the canvas at all**, with the commands that apply to what was clicked.
- [ ] **Work inside a group only.** Double-click a group to step in: everything else dims and can't be picked until you step out. Needs groups first.
- [ ] **An outline view.** Fills off, every path a thin line, so anything can be clicked by its edge whatever covered it.
- [ ] **Lock and hide by key**, for the selection and for everything but the selection, with one key each to unlock all and show all.
- [ ] **Solo.** Show only the selected shapes, and switch back.
- [ ] **Select by what shapes share**: the same fill, stroke, glow or effect as the selected one.
- [ ] **Hover feedback.** Outline the shape a click would take before clicking, so a miss is seen before it's made.

## Canvas

- [ ] **Crop to the artboard** is in (View menu, options bar). Consider dimming what's off the artboard instead of removing it, as a third state.
- [ ] **A camera.** If the artboard is to pan or zoom over a larger scene during the loop, that is a new animatable thing (the artboard's position and size), not a view setting.

## Exports

- [ ] **Video** is in (MP4 where the browser can make it, WebM elsewhere). Still to do: a quality choice, how many times the loop repeats, and checking the result in a browser that makes MP4.
- [ ] **Animated SVG at a chosen frame rate**, as GIF and video have.

## Checked only in headless Chromium so far

- [ ] Playback speed and the look of glow in a browser with a graphics card.
- [ ] Video export where the browser has an H.264 encoder.
