# AGENTS.md

Guide for AI agents (and humans) working in this repo.

## What this is

**Linework** is a 2D editor for line, spline and dot art, in the browser. You draw lines and curves between points; where lines close a loop, the **surface** between them can be selected and filled (a colour, a gradient, halftone dots, a hatch). Shapes glow, mirror and repeat, move by keyframes and by looping effects, and export as PNG, GIF, video, SVG, animated SVG or a sprite sheet. It's a full editor, not a toy: a menu bar, a tool rail, object and edit modes, a layer list, an inspector and a timeline.

## Read first

- `src/doc/schema.ts`: the document, which is the single source of truth. Everything drawn, exported or animated comes from it.
- `src/doc/topology.ts`: how surfaces are found between lines (a planar graph's faces), and how their fills survive edits.
- `src/doc/displayList.ts`: the one place a document becomes things to draw. The canvas (`render/drawCanvas.ts`) and SVG (`doc/svg.ts`) both draw that list, so the editor, PNG, GIF and SVG always agree.

## Commands (pnpm)

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server on http://localhost:3100 |
| `pnpm test` | Vitest unit tests (`src/**/*.test.ts`) |
| `pnpm e2e` | Playwright end-to-end tests (`e2e/*.spec.ts`) against the dev server |
| `pnpm typecheck` | Generate routes + `tsc --noEmit` |
| `pnpm check` / `pnpm check:fix` | Biome lint + format + JSX spacing check (`scripts/jsx-spacing.mjs`); `:fix` repairs what it can |
| `pnpm build` | Production build |
| `pnpm deploy` | Build, then `wrangler deploy` to Cloudflare |

Before finishing a change, run `pnpm check && pnpm typecheck && pnpm test`, and for UI changes look at it in a real browser (see *Verifying visually*), adding or updating tests for what changed.

## Hosting

Cloudflare Workers (`wrangler.jsonc`). The Worker is TanStack Start's own server entry: it only answers with the page's shell (the editor's route is `ssr: false`), and Cloudflare serves the client build as static assets. There are no bindings: the app keeps everything in the browser. `@cloudflare/vite-plugin` runs the dev server in the Workers runtime too; it's kept on its 1.x line, which reads `wrangler.jsonc`.

## Layout

```
src/
  lib/        the app's name, vectors and matrices, colours, file downloads (no React)
  doc/        the document: Zod schema, bezier maths, surfaces between lines, animation (keyframes, effects), the display list, SVG, shape makers, starters (no React, no DOM)
  editor/     Zustand store (history/undo, selection, view), commands, tools, hit testing, snapping, keyframe writing (animate.ts, change.ts), persistence, importing (SVGs, pictures), shortcuts, toasts, questions (ask.ts)
  render/     the canvas: draws the display list, the editor's overlay (handles, guides), the Viewport component, decoded pictures, exports (PNG, GIF, video, SVG, sprite sheet)
  ui/         DOM UI: the kit in `ui/kit/` (Button, fields, Menu, Dialog, Tooltip, ColorPicker, toasts) and the app's own panels (AppShell, AppMenuBar, OptionsBar, ToolRail, LayersPanel, Inspector, Timeline, StatusBar, the dialogs, the guide)
  routes/     TanStack Start file routes (index = the editor, ssr: false; template.$id = a link to a starter; kit = dev-only UI kit page)
  styles.css  design tokens + base styles
scripts/      repo tooling (jsx-spacing check, bake-lettering)
e2e/          end-to-end tests (Playwright) and their shared helpers (editor.ts)
```

Dependencies point downward: `ui` → `render` → `editor` → `doc` → `lib`. `doc/` must stay free of React and the DOM so it stays testable and could run on a server (exporting SVG needs no browser).

## Conventions

- **Naming (lint-enforced):** type aliases `TName`, interfaces `IName`. Zod schemas are `NameSchema`, with inferred types `type TName = z.output<typeof NameSchema>`. Props interfaces are named after their component (`IColorFieldProps`); a generic `IProps` is rejected.
- **Biome ≥ 2.6 is the only linter and formatter.** Tabs, double quotes, line width 100. Run `pnpm check:fix` and let it order imports. Key rules: no `any`, no global `React.*` (import types directly), no unused variables or imports, `Number.parseFloat` over `parseFloat`. `useExhaustiveDependencies` is **off**, so don't add suppressions for it; unused `biome-ignore` comments fail the check.
- Import order (auto-fixed): packages → `#/` aliases → `../` → `./` → stylesheets last, with a blank line between groups.
- **Layout:** every `if`/`else`/loop body is braced with the body on its own line (Biome `useBlockStatements`). Sibling JSX children (elements, fragments, `{expressions}`) are separated by a blank line, single-line ones included; inline text runs are exempt, and a `{/* comment */}` sits directly on top of the block it describes. Enforced by `scripts/jsx-spacing.mjs`, which is part of `pnpm check`, and fixed by `pnpm check:fix`.
- **Functions and exports:** define every function as a `const` arrow function and use named exports only. No `function` declarations (not lint-enforced, so follow it by hand; Biome only catches function *expressions*), and no `export default` except in `*.config.*` files. Exception: route files in `src/routes/` keep `export const Route` first, followed by a hoisted `function` component. Arrow functions aren't hoisted, so define helpers before top-level code uses them, and write `<T,>` for unconstrained generics in `.tsx`.
- Imports use the `#/` alias for `src/`.
- **Keyboard:** all shortcuts go through `@tanstack/react-hotkeys` (`useHotkey` / `useHotkeys`). Editor-wide ones live in `src/editor/useShortcuts.ts`; widget-specific ones use `target: ref`. Never add `keydown` listeners or `onKeyDown` props (not lint-enforced, so follow it by hand). Register `Shift+X` variants explicitly, and give each hotkey `meta: { name }`. Modifier keys held during a drag (Shift to constrain, Alt to copy) are read from the pointer event, not from key listeners.
- The product name lives in one constant, `APP_NAME` (`src/lib/app.ts`). Never hard-code it in runtime code; derive variants from it (e.g. `APP_NAME.toLowerCase()`).
- Styling: CSS Modules next to the component, using **only tokens** from `src/styles.css`. No colour, radius or shadow written out in a module. **The interface is flat: nothing in it glows or casts a shadow** (state is shown by fill, outline and colour). Glow is a setting of a shape (`shape.glow`), never a look of the app.
- **The look (keep to it; details in the comments of `src/styles.css`):** neutral grey chrome around a darker canvas, with panels, bars and headers on one surface, parted by hairlines and by a dark seam (`--divider`) between panels. Colour means something or isn't there: blue (`--accent`) is selection, focus and the one main action; amber is keyframes; red is the playhead, recording and deleting. Never colour a title or a label with the accent. Labels are quiet (11px, muted), values and names are loud (12px, `--text`); `--text-faint` is for disabled and decorative marks only. States are solid, not tints: hover is a 6% text tint, a pressed control is `--control-on`, a selected row is `--selected`, the highlighted item of a menu or list is solid accent. Controls come in three heights: 28px in the bars and dialog footers, 24px in panels and dialogs, 20px for a row's own affordances; every panel and bar has a 10px gutter. No monospace in the chrome (only where code is typed), no key-cap boxes (shortcuts are plain text), no pills, no icon on section headings or menu items, no boxes inside boxes. A field explains itself in a tooltip on its label (`hint`), not in a line under it; a visible `<Hint>` is for warnings and empty states.
- **UI kit:** build every panel, bar and dialog from the kit in `src/ui/kit/`. Its parts wrap Base UI (`@base-ui/react`); don't import Base UI outside the kit, and don't style `<button>`s or inputs by hand (the exceptions are things that are no kit part's job: a layer's row, a keyframe's diamond). Icons come from `Icon` (`ui/kit/Icon.tsx`), the only file that imports `lucide-react`. No `title` tooltips, `window.confirm` or `window.alert`: use `Tooltip`, `ask()` (`src/editor/ask.ts`, shown as a `ConfirmDialog`) and `notify()` (`src/editor/toasts.ts`). After changing the kit, check `/kit` (dev only).
- **Names say what they hold (fields, keys, identifiers, labels):** a single noun reads like an object, so never use one for a switch, a colour or an amount. Switches state something about their owner, in the third person (`loops`, `snapsToGrid`, `showsGrid`), or with `is` for a state (`isLocked`, `isHidden`, `isOpen`); a feature's own on/off switch is `enabled`; never an imperative. Colours say whose colour (`patternColor`), amounts say what they measure (`dashLength`, `trimStart`, `cornerCount`). Settings that only apply together share a group or a prefix. Avoid words that could mean many things or collide with a later feature. The same goes for inspector labels. Ask "what exactly is this, and could a future feature want this name?"
- **The document's vocabulary:** a **shape** is one drawn thing in the layer list: a network of **points** joined by **edges** (straight, or curved by a handle at each end, stored as an offset from its point), with a **surface** wherever edges close a loop. A surface is named by the edges around it (`surfaceKeyOf`), so its fill survives moving points. A **paint** is what fills or strokes: `solid`, `linear`, `radial`, `dots` (halftone), `hatch`. A shape's `transform` moves, turns and resizes it around its `origin`; its points stay in the shape's own space. A **group** (`doc/groups.ts`) is shapes kept together in the layer list: a shape names its group (`groupId`), a group names the group it's in (`parentId`), the document lists them (`groups`), and `tidyGroups()` (run by every `commit()` and by `repairDoc()`) keeps everything in a group, however deep, together in the drawing order and drops groups left empty, so no command has to. Ask `membersOf()` for everything in a group and `pathOfGroup()` for the groups around one; never compare `groupId`s to find a group's shapes. A group with `isClipped` is a **clipping mask**: its bottom shape is the mask, and `masksOf()` gives the shapes that mask a shape. The scene carries them (`IPosedShape.masks`), the display list turns them into `IDrawGroup.clips`, and hit testing leaves out what a mask cuts away. Which groups are open in the list is the editor's state (`unfoldedGroupIds`), not the document's. **Effects** loop by themselves (`pulse`, `spin`, `wiggle` …) a whole number of times per loop, so every animation loops seamlessly; **tracks** hold keyframes for one property of one shape (a point's position is the property `pt:<id>`). A feature with an on/off switch and settings of its own is a group with `enabled: boolean` (`stroke.enabled`, `glow.enabled`, `dots.enabled`).
- **Wording:** interface text uses the short standard terms of drawing and animation tools, in sentence case and American spelling: "Flip horizontal", "Rotate 90° clockwise", "Center origin", "Distribute horizontally", "Add keyframe", image, template, selected, saved. A label names the thing in one to four words and never explains itself after a colon; a hint or description is one plain sentence. One idea has one name everywhere it shows (menus, the options bar, the context menu, shortcuts, the Guide): before adding text, search for how the same thing is already called and reuse it; when renaming one, rename all.
- **Colours are never the only signal:** pair state shown by colour with text, an icon or a shape (a keyframe that's set is a filled diamond, not only an amber one).
- **Don't hide what isn't available yet:** show menu items and options whose precondition is missing greyed out, not gone. Hidden options can't be discovered.
- All document mutations go through the store's `commit()` (or commands built on it, `editor/commands.ts`). Pass `{ coalesce: "<stable key>" }` for continuous edits (typing, sliders, drags) so they become a single undo step.
- **Animated values are written through `writeAnimated` (`editor/animate.ts`; from UI code, `changeAnimated` in `editor/change.ts`):** a property with a track gets a keyframe at the playhead instead of a new base value (and with Auto-key on, any animatable property does). Never write an animatable property straight into the document from UI code, or the edit vanishes on the next frame. Panels show a shape as `poseShape(doc, shape, time, false)` has it: its keyframes applied, its effects left out.
- Never store runtime/UI state (selection, the view, the playhead, the tool) in the document.
- **Playback:** in the editor the playhead runs between frames (`setTimeBetweenFrames`), so motion is as smooth as the screen; pausing, scrubbing and exports are on whole frames (`setTime`). The `playsInFrames` preference plays frame by frame instead, to preview what a GIF or sprite sheet will look like.
- Module-level runtime state that mounted components fill is made with `keepOnHotReload(key, create)` from `lib/hot.ts`, so it survives a hot reload in development.
- **A shape that glows, fades or blends is drawn on a spare canvas first** (`render/drawCanvas.ts`), one no larger than the shape reaches: drawing from a canvas costs by its whole size, so never give a group a canvas the size of the view.
- **Everything drawn goes through the display list** (`doc/displayList.ts`). A new look (a paint, a stroke option, an effect) is built there from paths, so the canvas, PNG, GIF and SVG all get it. Never draw artwork straight to the canvas; only the editor's own overlay (handles, guides, the grid) is drawn directly (`render/overlay.ts`).
- **Changing the document format:** edit `schema.ts` with defaults for new fields, so every document ever saved keeps opening. Rename by converting on load (`doc/repair.ts`), never by dropping. Untrusted JSON (files, storage, paste) goes through `repairDoc()` before anything reads it.
- **Where the work is:** every document has a slot of its own in the browser's IndexedDB (`editor/library.ts`), written as it changes by the autosave in `editor/persistence.ts`; which one is open is a key in `localStorage`, beside the preferences. Starting anything (`startDoc()`: a starter, a blank artboard, a file) leaves the document in hand in its slot, so nothing asks before "replacing". A starter or blank artboard gets no slot until it's changed (`isFresh`). The store holds the document as a file last had it (`docOnFile`) and whether the browser managed to keep the last change (`isKeptInBrowser`), which the status at the top right reads (it opens a menu; it never saves by itself). A browser with nothing open last is shown the first screen (`ui/NewDialog.tsx`, also File → New), which lists the kept documents; the end-to-end helper `openEditor()` closes it unless asked not to.
- Never discard user work. A stored document that fails to load stays in its slot and the user is told. Deleting a kept document asks first (`deleteKeptDoc()`).
- **Zustand selectors return what's in the store, never something built:** `useEditor((s) => s.doc.shapes.filter(…))` makes a new array every time and loops forever. Select the pieces and derive in the component.

## Common tasks

**Add a tool:** its id in `TToolId` (`editor/store.ts`), a file in `src/editor/tools/` exporting an `ITool` (its name, key and hint, pointer handlers that read and write the store, a cursor, optionally what it draws on the overlay), listed in `TOOL_RAIL` (`editor/tools/index.ts`), with its icon in `TOOL_ICONS` (`ui/ToolRail.tsx`) and its settings, if any, in `ui/OptionsBar.tsx`. The tool rail, the shortcut, Help → Keyboard shortcuts and the status bar's hint pick it up.

**Add a paint kind:** its schema in `PaintSchema` (`doc/schema.ts`), how it resolves to paths or a gradient in `doc/paint.ts`, and its fields in `ui/PaintField.tsx`. Canvas and SVG need nothing if it's built from paths and gradients.

**Add an effect:** its kind in `EffectKindSchema`, its name, description and defaults in `EFFECTS` (`doc/effects.ts`), and what it does to a posed shape there. It must come back to where it started after one loop: drive it with `loopPhase(effect, time, duration)`, never with raw time.

**Add an animatable property:** list it in `ANIMATABLE` (`doc/animatable.ts`) with how to read and write it on a shape. The inspector's keyframe button, the timeline and playback pick it up. What paints is keyframed whole: a keyframe of `fill`, `strokePaint` (`PAINTS`) or `surface:<key>` (one surface's own fill) holds a paint, and `mixPaints()` (`doc/mixPaint.ts`) blends two of a kind, or a colour with a gradient; other pairs change over at the second keyframe. A surface's track follows it when an edit renames the surface (`surfaceTrackRenames`, run by `commit()`).

**The timeline (`ui/Timeline.tsx`):** the ruler scrubs; on a lane a click moves the playhead and a drag boxes keyframes (each diamond names its keyframes in `data-key-ids`). Copy takes the keyframes picked there before it takes shapes (`copySelectedKeys()`), and Paste gives back whichever was copied last. A keyframe's `ease` is a named one or `custom` with its own `easeCurve` (two handles of a curve from 0,0 to 1,1, `easeAlongCurve()` in `doc/easing.ts`), edited in `ui/EaseDialog.tsx`. Keyframes past the end of a shortened loop stay in the document; `keysPastEnd()` counts them and `fitKeysToLoop()` squeezes all keyframes into the loop.

**Add a starter:** a `create…Doc()` in `src/doc/starters/`, listed in `STARTERS` (`doc/starters/index.ts`). The schema test validates every starter. Each has a link, `/template/<id>` (`routes/template.$id.tsx`), which opens it without asking and lands on `/`; an unknown id just lands on `/`. A starter is plain data made without a browser, so it can't load a font: signs in one are spelled with the letter outlines in `starters/lettering.ts`, which `node scripts/bake-lettering.mjs` writes from two of the app's fonts (run `pnpm check:fix` after). `starters/streetKit.ts` holds what Neon Street is drawn with: a street in one-point perspective measured in metres, flat patches, neon tubes, lettering, katakana as single strokes.

**Importing (`editor/importing.ts`):** File → Import and files dropped on the canvas go through `importFiles()`. An SVG is read by `shapesFromSvg()` (`editor/importSvg.ts`, which walks the file's elements on an inert document: styles, groups, transforms, `<use>`, gradients) on top of the pure geometry in `doc/svgPath.ts` (path data, arcs, transform lists, subpaths → points and edges; unit-tested, no DOM). Pasting is a third way in: the shell's `paste` listener hands the clipboard to `importFromPaste()` (copied files, or SVG code found in text or HTML by `svgInText()` in `doc/svgText.ts`), and Ctrl+V (`pasteSoon()`) pastes the shapes copied here only when that took nothing. Copy also puts the selection on the system's clipboard as SVG, and a paste of that same text is known as the editor's own (`isOwnCopy()`). A picture becomes a rectangle shape with `picture` set (`PictureSchema`): the display list puts it over the box around the shape's points, `render/pictures.ts` decodes and caches it, and exports wait for `loadPictures()`.

**Text (`editor/text.ts`, `ui/TextDialog.tsx`):** text is a shape that keeps its words (`shape.text`, `TextSchema`: content, font, size, spacing, alignment). Its points and edges are the letters' outlines (`filledShapeFromPathData` in `doc/svgPath.ts`, the same path reader and fill rule as SVG import), kept in the document so drawing and exporting need no font, and drawn again by `changeText()` whenever the words or their setting change. So a text shape's points are never edited: the store's `select()` won't go into one, Flip turns its transform instead of its points, Apply transform skips it, and joining, splitting or combining it makes it a plain shape. `convertTextToShapes()` gives each letter as a plain shape in a group. The inspector's Text section changes it in place; a double click or the Text tool opens the dialog on it (`editText()`). A letter's holes are surfaces kept empty: `surfaces[key] = null` leaves a surface unfilled whatever the shape's fill is (`paintOfSurface()`), which is also how an imported icon's holes and a cut-out from Subtract are held. `text.boxWidth` wraps lines between words, and `text.onPath` (curves in the shape's own space, set by `putTextOnPath()`) lays one row of letters along a line instead, each turned to it (`layoutOnPath`). Fonts are read with `opentype.js`, fetched only when text is first used; the built-in ones are the `.woff` files of the `@fontsource/*` packages listed in `BUILT_IN`.

**Exports (`render/exports.ts`):** every format draws the display list, cropped to the artboard. GIF and video are made at a frame rate picked in the export dialog (`frameRatesOf`), not the document's: frames are spread evenly over the loop, a GIF's on whole hundredths of a second (50 a second at most). Video is encoded by the browser's own `VideoEncoder` and wrapped by `mediabunny`, loaded only when a video is made: MP4 (H.264) where the browser can, WebM otherwise. A still (PNG, SVG) is of the frame picked in the dialog, which starts at the playhead. In the editor, the `cropsToArtboard` preference draws the canvas as an export would.

**Rounded corners (`doc/corners.ts`):** a point where exactly two edges meet at an angle is rounded by its own `cornerRadius`, or by its shape's when that's null. The document keeps the corner; `cornersOf()` gives each shortened edge and each corner's arc, the shape's index carries them (`IShapeIndex.corners`), and everything that walks edges to draw or hit-test (`pathOfSurface`, `polygonsOfSurface`, the stroke chains in the display list) takes them. Code that works on the outline itself calls `bakeCorners()` first (combining shapes does). While editing, each selected corner shows a ring to drag (`editor/cornerHandles.ts`).

**Combining shapes (`doc/boolean.ts`):** Unite, Subtract, Intersect and Exclude work on the areas shapes enclose (their filled surfaces, or all of them when none is filled). `combineShapes()` puts every shape's edges into one network, cuts them wherever two shapes cross or touch (curves are cut exactly, never flattened), asks of each piece of the plane which shapes it lies in, and keeps the edges with the result on one side only. The command (`combineSelection()`) works the shapes' transforms into their points first; the bottom shape keeps its id and look and takes the outline.

**Stroke outlines and offsets (`doc/stroker.ts`):** Outline stroke and Offset path walk a line down one side and back up the other (`strokeLoops`: each curve moved sideways in small pieces, joins at corners, caps at loose ends), then make one clean outline of loops that overlap themselves with `resolveNetwork()` from `doc/boolean.ts`, which keeps what the nonzero rule calls inside (`windingAt`). An offset adds the shape's own area to that band, or takes the band out of it. Both work on the shape as drawn (corners baked first) in its own space, so its transform still applies.

**Add a menu command:** a function in `editor/commands.ts` that works on the store, a line in the menu it belongs to (`ui/AppMenuBar.tsx`), and its key in `editor/useShortcuts.ts` if it has one. A command that can't apply right now is shown disabled.

**The command palette (`editor/palette.ts`, `ui/Commands.tsx`):** Ctrl+K lists every shortcut in `useShortcuts.ts` (they are one list, `shortcuts()`, read by both the keys and the palette), the commands without a key listed in `palette.ts`, and the layers whose names match. A new shortcut shows up there by itself; a command with no key is added to `withoutKeys()`.

**Preferences (`ui/PreferencesDialog.tsx`, Edit → Preferences):** every preference is listed there too, on a page, in a group, with keywords for its search, in the kit's `SettingsDialog`; their defaults are `DEFAULT_PREFERENCES` in the store, which the resets put back. A new preference gets a default there and a row in the dialog (and its page's key list, so the page's reset covers it).

**Panels:** their sizes and folds are preferences (`sidePanelWidth`, `layersHeight`, `timelineHeight`, `isLayersFolded`, `isTimelineFolded`), dragged by a kit `ResizeHandle` on the panel's edge (double-click resets it). A panel is searched by wrapping it in the kit's `PanelFilter`: every `Section` and `Field` inside hides itself unless its title or label matches, so new settings are searchable without doing anything. The layers list draws only the rows in view (`ROW_HEIGHT` in `ui/LayersPanel.tsx` must match the row's height in its stylesheet).

## Verifying visually

Unit tests don't cover drawing. UI changes are checked in a real browser with Playwright's headless Chromium (`pnpm e2e`). It uses the dev server on http://localhost:3100 if one answers, else starts one. The dev server keeps the store on `globalThis.__editorStore`, so tests set things up and check results through it rather than in pixels (`e2e/editor.ts`: `openEditor`, `act`, `read`).

**A quick look while working.** Write a temporary `e2e/debug.spec.ts` with the same helpers (`page.screenshot({ path })` into your scratchpad), run it with `pnpm e2e e2e/debug.spec.ts`, look at the picture, and delete the file afterwards (it's git-ignored).

On a bare WSL/Ubuntu machine Chromium may miss `libnspr4`, `libnss3` and `libasound2t64`: without sudo, `apt-get download` them, `dpkg -x` each into a scratch dir, and run with `LD_LIBRARY_PATH` pointing at its `usr/lib/x86_64-linux-gnu`.

## Commits and PRs

Never add AI attribution: no `Co-Authored-By: Claude …` (or any other AI) trailer, no "Generated with Claude Code" line in commit messages or PR descriptions. Commit as the configured git user only. Don't hard-wrap commit message bodies; use one line per bullet. Never commit or push without the owner's explicit go-ahead, every time.

## Known gaps / next steps

`TODO.md` holds what's planned next, in order.

- `<text>` in an imported SVG is left out. WOFF2 font files can't be read. A font brought in from a file is kept in the browser it was added in (`editor/fontStore.ts`), not in the document: opened elsewhere, its text keeps its outline and asks for the file again to be retyped.
- Text on a path keeps the line as it was when put on it (`text.onPath`); changing the line afterwards means putting the text on it again.
- Imported SVGs lose what shapes here can't hold: masks, patterns, filters, clip paths measured in an element's own box, and a gradient's exact placement (its direction and stops are kept, spread over the shape).
- Pictures travel inside the document as data URLs, which makes documents with several large ones heavy to keep and to save.
- A mask is a shape's outline: nothing fades by a mask's brightness, and a mask can't be feathered.
- Animated SVG is frame by frame (parts that don't change are shared), so long loops of busy artwork make large files.
- Touch: the editor is built for a mouse and keyboard.
