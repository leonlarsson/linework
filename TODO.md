# To do

Next up, roughly in order. Nothing here is started.

## Interface

- **The right-hand panel is cut off.** Its fields run past its right edge (the last column of Size, Origin, Scale, the Ends buttons, the palette's note), in both the document view and a shape's. Find what makes the content wider than the panel and fix it before anything else here.
- **Resizable panels.** Drag the edges of the layers list, the inspector and the timeline to resize them; double-click an edge to reset it; remember the sizes in the preferences. The layers list is too short for a document with hundreds of shapes.
- **Search the layers.** A search field over the layers list that filters by name as you type, with the count of matches, and a way to select all of them. With 400 shapes, scrolling is not a way to find one.
- **Search for a setting or a command.** One palette (a key opens it) that finds any menu command, tool, inspector setting or view option by name and runs it or jumps to it.
- **Groups in the layers list.** Fold shapes together (a sign's board, tubes and halo), name the group, hide, lock and move it as one. The flat list doesn't scale.
- **A pass over the whole interface for density.** With this much on screen: what is shown by default and what is folded away, how sections of the inspector are ordered and remembered, spacing and alignment of fields, what every panel looks like when it's narrow, what the empty and the many-selected states say.
- **Layers list at scale.** Only draw the rows in view; keep the selected shape's row scrolled into view; show which rows have keyframes or effects without a row per track.
- **Timeline at scale.** Show only the selected shapes' tracks by default, with a switch for all; fold a shape's tracks; search there too.

## Selecting

On a par with the professional drawing and motion tools. A click takes the top shape today, and nothing reaches what's under it.

- **Click through.** Alt+click the same spot to take the next shape below, and again to go deeper, wrapping back to the top. Keys for "next shape below" and "next shape above" in the stack.
- **A list of what's under the pointer.** Right-click on the canvas lists every shape there by name, top first, to pick from; hovering a name outlines that shape.
- **A right-click menu on the canvas at all**, with the commands that apply to what was clicked.
- **Work inside a group only.** Double-click a group to step in: everything else dims and can't be picked until you step out. Needs groups first.
- **An outline view.** Fills off, every path a thin line, so anything can be clicked by its edge whatever covered it.
- **Lock and hide by key**, for the selection and for everything but the selection, with one key each to unlock all and show all.
- **Solo.** Show only the selected shapes, and switch back.
- **Select by what shapes share**: the same fill, stroke, glow or effect as the selected one.
- **Hover feedback.** Outline the shape a click would take before clicking, so a miss is seen before it's made.

## Canvas

- **Crop to the artboard** is in (View menu, options bar). Consider dimming what's off the artboard instead of removing it, as a third state.
- **A camera.** If the artboard is to pan or zoom over a larger scene during the loop, that is a new animatable thing (the artboard's position and size), not a view setting.

## Exports

- **Video** is in (MP4 where the browser can make it, WebM elsewhere). Still to do: a quality choice, how many times the loop repeats, and checking the result in a browser that makes MP4.
- **Animated SVG at a chosen frame rate**, as GIF and video have.

## Checked only in headless Chromium so far

- Playback speed and the look of glow in a browser with a graphics card.
- Video export where the browser has an H.264 encoder.
