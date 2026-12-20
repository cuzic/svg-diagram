# ADR 0096 review (Opus, round 1)

Target: docs/adr-0096-slide-parts @ 5b2b5064 (`docs/adr/0096-slide-picture-parts.md`)

## Conclusion
Not ready to implement. The direction holds up: a named-area slide layout, bundled icons that make a spec self-contained, and a checkpoint chip plus role colours on the arrows. But D1, D2 and D4 are each about a paragraph long, and they leave many choices to whoever implements them. Several of those choices touch existing behaviour:

- **D2 spec purity.** D2 promises that the spec alone fixes the picture. Today's icon path reads the project manifest from the working directory even when it is called from the spec.
- **PPTX.** Both icons and the checkpoint chip run into the current PPTX writer. It skips icons on boxes, and it turns a whole flowchart into a picture when it has an icon.
- **D1 sizing.** D1 does not say how cells interact with the deck's existing machinery: fit search, the 940 px layout limit, captions, `auto` shares, the `.ts` figure keys and the MCP-side viewer.
- **D4 colours and legend.** D4's `role` uses a name and a legend key family (`role:*`) that cause trees already own. It does not say how role colours relate to tones or to `legend: 'auto'`.

## What was checked
- **Read:** the ADR, and ADR 0058 (columns), 0069 D3/D4 (areas) and 0094 (CPU budget). In code:
  - deck: `lib/deck-spec-core.ts`, `lib/deck-layout.ts`, `lib/deck-file.ts`, `lib/pptx-deck-edge-core.ts`, `lib/pptx/deck.ts`, `lib/present/slide-svg.ts`
  - areas: `lib/areas.ts`, `lib/dsl/areas.ts`, `lib/layout-areas.ts`, `lib/spec-parts/board-definition.ts`
  - icons: `lib/icons.ts`, `lib/icon-registry.ts`, `lib/icon-store.ts`, `lib/icon-svg.ts`, `lib/emit-box.ts`, `lib/dsl/{box,states,swimlane,sequence}.ts`, `lib/steps.ts`
  - spec parts and legend: `lib/spec.ts`, `lib/spec-schema.ts`, `lib/spec-parts/{flowchart,swimlane,sequence,steps}.ts`, `lib/states.ts`, `lib/legend-notation.ts`, `lib/cause-roles.ts`
  - PPTX: `lib/pptx/{box-band,states-band}.ts`
  - budgets: `scripts/check-package-bundles.ts`
- **Not run:** no prototypes, no measurements, no MCP repository (it is private). The findings come from reading the code.

## Findings

### M1 (Major): D2 says "the spec alone fixes the picture", but the only icon path, `box({icon})`, reads `svg-diagram.icons.json` from the current directory, including when the spec calls it
- **Evidence:**
  - `lib/spec.ts:9` builds from `dsl-pure`, whose `box` is `textBands.box` (`lib/dsl-pure.ts:31`).
  - `lib/dsl/box.ts:35` calls `resolveIcon`, which reads `findManifest()` from `process.cwd()` (`lib/icon-registry.ts:22-41`).
  - Every other icon site does the same: `lib/dsl/states.ts:46`, `swimlane.ts:128`, `sequence.ts:21`, `bpmn.ts:25`, `group.ts:31`.
  - D2 also says "the project icon wins when it has the same name" (ADR l.79).
- **Effect:** together these mean `svg-diagram build x.json` in a project that installed `person` draws a different picture from MCP for the same JSON. That breaks the reason D2 gives for allowing `icon` in specs (l.33, l.78).
- **Fix:**
  - Have the spec builders pass a resolved `iconGlyph` from the bundled table, or call a pure resolver that never looks at the manifest. Say that the precedence rule applies to TS sources only.
  - Add a test: a spec with `icon: 'person'` renders byte-identically with and without a project manifest that defines `person`.
  - Update the comments that say "svg-diagram ships no icons" (`lib/icons.ts:3`, `lib/icon-store.ts:3`). Extend `icon.has` (`lib/icon-registry.ts:55`) with a `bundled` kind.

### M2 (Major): icons and the checkpoint chip have no PPTX mapping; today they are dropped, or they turn the whole figure into a picture
- **Evidence:**
  - Boxes: `lib/pptx/box-band.ts:23` says "the icon glyph is not drawn yet": box icons are left out of the slide.
  - Flowcharts: `lib/pptx/states-band.ts:8` returns `undefined` (falls back to a picture) when `band.icons.length`. A flowchart with one icon stops being editable shapes.
- **Gap:** the ADR's goal is slides, and Q3 ships them through `render_deck` to .pptx. D2 and D4 never mention PPTX. D1 says only "one picture per cell" (see M4).
- **Fix:** decide per part what PPTX gets:
  - icons as `custGeom` freeforms from the path (`lib/pptx/svg-path.ts` exists), or the documented picture fallback with a warning;
  - the check chip as a native rounded rect plus text over the connector.
- Add PPTX cases to the test plan for steps, flowchart, swimlane and sequence, with and without icon/check/role.

### M3 (Major): D1 does not say how a cell's figure is sized; the column machinery it reuses rejects a full-width cell
- **Evidence:**
  - Column figures are laid out at the column's width (ADR 0059, `columnSpec` in `lib/deck-spec-core.ts:180-184`), then searched by `fillSearch`.
  - `chooseColumns` explicitly refuses widths over `DOC_LAYOUT_WIDTH` 940 ("a column's room is under 940 (at most 858)", `lib/deck-layout.ts:490-491`), because `{...spec, width}` cannot pass 940 (`SPEC_WIDTH.max`).
  - The ADR's own example, a `strip strip` cell, is 1168 px wide and only `rows` 1/4 tall.
- **Undecided:**
  - which width a cell figure is laid out at (cell width, clamped to 940; or a wide layout as for a single `figure`);
  - whether `fit: fill|width` and the ADR 0085 grow pass apply per cell;
  - how a figure sits inside a taller or wider cell. Columns align it to the top (ADR 0058 D2). Areas could centre it or align it top-left.
- **Fix:** say a cell is treated exactly as a column of width `cellW` and height `cellH`, with the 940 clamp. Or define the wide case. Name the alignment, and say which of `fit`, grow and the small-text warning (ADR 0085) apply.

### M4 (Major): D1 underspecifies the slide around the cells and the parity with `columns`
- **Missing decisions:**
  - **Captions:** do cells take `caption`, as columns do (`DeckColumn.caption`, `lib/deck-spec-core.ts:21`)? "the same as a column" (l.55) suggests yes, and the example has none.
  - **Defaults clash with columns:** in `columns`, an omitted `width` means `auto` (the ADR 0061 search). In D1, omitted `cols`/`rows` mean equal shares. Equal `rows` makes the example's strip half the slide. Say whether there is an `auto`, and whether a text-only row takes its content height (as rows do in `areas()`, `lib/layout-areas.ts:14`).
  - **Gaps:** neither gap is given. Columns use `COLUMN_GAP` 24 (`lib/deck-layout.ts:73`); `areas()` uses 16.
  - **Scale field:** what is the `columnScale` equivalent called, `columnScale` or a new name?
  - **Other slide fields:** do `figure`+`areas` and `areas`+cover conflict? `NOT_ON_COVER` (`lib/deck-spec-core.ts:24`) and the message "needs a title, a figure or columns" (`:140`) must change.
  - **Callouts:** what do `callouts` and `source` do with areas? The bottom strip duplicates the existing callout band; say why a text cell is needed in its place.
  - **Order:** cells are keyed by name, so define their order: template order (first appearance). It drives PPTX shape and id renumbering (`renumberShapes`, `lib/pptx/deck.ts:120`), SVG id prefixes (`c${j}` in `lib/present/slide-svg.ts:77`), reading order in `slideText` and the slide-name fallback (`lib/pptx/deck.ts:151`).
  - **Error paths:** say how they read, e.g. `slides[i].cells.main.figure.parts[0]`.
  - **`.ts`/`.json` figures in cells:** `figureKey(i, j)` and the `text: '-'` stand-in (`lib/deck-file.ts:18-68`) are column-indexed.
- **PPTX:** "one picture per cell" (l.59) contradicts ADR 0058 D5. There, column figures are native, editable shapes, with ids renumbered. Say "native shapes, as in columns".
- **Fix:** add these to D1 explicitly. Most can be "as columns, with cell = column".

### M5 (Major): D1 naming and limits diverge from the `areas()` it says it copies
- **Evidence:**
  - Names: D1 allows lowercase letters, digits and `-` (l.55). `parseAreaTemplate` takes `/^[A-Za-z][A-Za-z0-9_-]*$/` (`lib/areas.ts:9`).
  - Limits: D1 allows 6 tracks per axis. `areas()` and the board allow 12 (`AREAS_MAX_TRACKS`, `lib/areas.ts:7`). The board's `cols` range is 0.1–100 (`board-definition.ts:46`).
- **No cell cap:** 6×6 gives 36 cells. Each figure cell runs a fill search (up to 8 widths, `FILL_WIDTHS`, `lib/deck-layout.ts:352`), and each try is a full layout, all on the single deck counter of ADR 0094 D1. Nothing bounds the work per slide.
- **Fix:**
  - Reuse `parseAreaTemplate` and its messages, and state its name rule, or justify the narrower one.
  - Cap figure cells per slide, e.g. 4, in line with columns' 3. The test plan's "MCP CPU" item then has something concrete to check.

### M6 (Major): D4's `role` collides with the cause tree's `role`, and its interplay with `tone` and `legend: 'auto'` is undefined
- **Evidence:**
  - `role` is already a node field with its own legend keys, `role:ude`, `role:root`… (`lib/legend-notation.ts:24-25`, `lib/spec-parts/cause-tree.ts:15`).
  - `DEFAULT_LEGEND_LABELS` is `satisfies`-typed over `role:${CauseRole}`, so `role:ai`/`role:human` would need a new key family.
  - Precedent: a cause role gives a default tone that an explicit `tone` overrides (`lib/cause-roles.ts:4`).
- **Gaps in D4:**
  - It says neither whether `role` or `tone` wins nor which tone vocabulary `roles.ai` takes. Flowchart allows `solid`/`solid-danger`; steps and sequence use `BOX_TONE`.
  - If `ai: 'accent'`, `legend: 'auto'` would list both 強調 (`tone:accent`) and AI の作業.
  - "Added to the legend automatically" ignores `legend: false` and `lang: 'en'` (`lib/spec.ts:101-102`, `LEGEND_EN`).
  - "Changeable by `roles`" creates a second label mechanism next to `legendLabels`.
- **Fix:**
  - Rename the key (`actor`/`by`) or use a distinct legend key family (`actor:ai`).
  - Rule that an explicit `tone` wins and that role-coloured nodes do not add a `tone:*` entry.
  - Restrict role tones to a named set. Make two roles with the same tone an error.
  - Honour `legend: false`, and give English defaults.
  - Say whether `roles` sits at the spec's top level (it then applies to all parts) or on each part.

### M7 (Major): D4 `check` does not fit two of its four parts, and placement and room are undecided
- **steps:** has no edges and no ids. Arrows are implicit between `items` (`lib/spec-parts/steps.ts:10`), and `loopBack` has its own arrows. Where does `check` go: `items[i].checkAfter`, a `checks: [{after}]` list, or on `loopBack`? "Nodes with a role" also has no meaning here; items are not nodes.
- **sequence:** messages already put their label on the arrow. There are self calls and notes; actors, not nodes, would carry `role`. Say whether the chip replaces the label, sits beside it, or is refused on self calls.
- **swimlane:** with `cols: 'auto'`, flows accept only from/to/label/line (`lib/spec-parts/swimlane.ts:8`). With explicit columns, "a label rarely fits between two touching steps" (same file). A chip is larger than a label, so either the gap grows (`colGap`) or this is an error.
- **flowchart:** labels are chips at the middle of the arrow or the nearest free spot (`lib/states.ts:150-190`). The layer gap is computed from the widest label (`lib/states.ts:69`).
- **D4 leaves open:**
  - whether a check and a `label` on one edge merge into one chip;
  - that chip size, including the icon height, must enter the gap computation;
  - that the chip must register as a label (`labelBoxes`), not a node. Otherwise "the arrow passes through the chip" would trip the arrow-through-node and connect-label checks.
- **Fix:** specify each part's field and placement, the merge rule, the room rule (grow the gap, or error), and the checks it counts as. Also give the default colour when `roles` is absent, `label` length and required-ness, and the default icon (`gate`?).

### m1 (Minor): the ADR does not say that the DSL already places icons in the D2 parts
- **Evidence:** existing placements are steps items (`lib/steps.ts:58`), flowchart/states (`STATE_ICON` 24, `lib/states.ts:17`), swimlane-auto tasks (`TASK_ICON` 20), sequence actors (`SEQ_ICON` 20) and box icons (`renderBoxIcon`, `lib/emit-box.ts:22`), coloured by `iconTone`/`tone`.
- **Fix:** say "D2 exposes the existing icon fields". This fixes size and placement per part. Also:
  - say whether `iconTone` is exposed;
  - decide decision diamonds, terminators, events and gateways (allowed, or refused);
  - drop "versus, quadrant, D5 cards" from U2, since they belong to the deferred U5/U6;
  - decide whether board boxes get `icon` (board `FIELDS.box` has no `icon`, `board-definition.ts:29`) and why sequence actors are omitted.

### m2 (Minor): the bundled glyph format and its names need pinning down
- **Fill:** `iconSvg` wraps `body` in `<g fill=color>` (`lib/icon-svg.ts:23`). An unfilled line icon must therefore set `fill="none"` itself.
- **Clashes with emoji:** six names (`person`, `folder`, `key`, `mail`, `calendar`, `clock`) are also emoji names (`lib/icons.ts:15`). The docs must keep `icon.emoji('key')` apart from the bundled `key`.
- **Licence:** record the bundled entries' licence the way the manifest does (`license: 'local'`?).
- **Fix:** state the `IconGlyph` form (`body` with stroke `currentColor`, `fill="none"`). Say `icons add <bundled-name>` warns that it shadows the bundled icon. Make the schema an enum of the 14 names.

### m3 (Minor): bundle impact needs a placement rule
- **Evidence:** per-part spec bundles have tight, owner-approved budgets (`scripts/check-package-bundles.ts:181` steps, `:183` swimlane).
- **Fix:**
  - Say the glyph table lives in its own module, imported only by the parts that take `icon`. Then parts without icons stay the same size.
  - Say budget raises follow the existing "owner approval" practice.

### m4 (Minor): the MCP section understates the MCP-side work
- **Evidence:** l.42 says MCP needs only a core bump. ADR 0058 D7 shows that `columns` also needed the plugin's per-slide viewer image and its weight estimate (it counts figures) to change in the MCP repo.
- **Fix:** list those items for `areas`, and for icons in the viewer, under Q3.

### m5 (Minor): Q4 is still open but gates U1
- **Fix:** get the owner's decision before U1 starts, or mark U1 as blocked on it.

### m6 (Minor): test plan gaps
- **Byte-identity:** existing decks and specs must not change: `figure`/`columns` decks byte-identical, as ADR 0058 D8 required, and specs without `icon`/`role`/`check` unchanged.
- **Modes:** dark and `auto` appearance for role fills, chip borders and icons; `lang: 'en'` and `legend: false`.
- **Spec purity:** see M1.
- **PPTX:** per part; see M2.
- **D1 errors:** name, track and cell limits; areas+figure, areas+cover, cell figure+text; error paths for cells.
- **Generated schema:** regenerate `schema/deck.schema.json` and check it for drift.
- **CPU:** a worst-case areas slide measured against the ADR 0094 budget.

### m7 (Minor): D3, D5–D9, briefly
- **D3 `notes`:** "notes" already means speaker notes on a deck slide (`lib/deck-spec-core.ts:76`). A figure-level `notes` inside `slides[i].figure` would be confusing; consider `annotations`. Also, "whatever `connect` can point at" is narrower than it sounds: only parts with `anchors` (flowchart nodes, swimlane steps) expose ids. Steps and quadrant items have none.
- **D7:** say whether `value` is continuous or an integer step.
- **D8:** `versus: true` reuses a part's name as a flag; rename it (e.g. `separator: 'vs'`).
- **D9:** the checks use axis-aligned rectangles. "Checked with the rotated frame" needs a stated approach (for example, the rotated rectangle's bounding box) and its false-positive cost.

### n1 (nit): the field name `check` reads as the CLI `check` command and `PartDef.check`
- **Fix:** `gate` or `approval` would be clearer in errors such as `edges[2].check.label`.

### n2 (nit): D4 hard-codes two roles (`ai`/`human`)
- **Fix:** a generic `roles: [{id, label, tone}]` costs about the same and covers "AI / human / customer". Otherwise, say that the fixed pair is deliberate.

### n3 (nit): the D1 example's cell name `strip` versus "帯"
- **Fix:** if a text cell is meant to look like a band (tinted), say so. Otherwise it draws as plain 19 px text, as column text does (ADR 0058, "実装で決めたこと").

## Verdict
Can be accepted after fixes. M1–M7 are all decisions to write down, not reversals of the design. Fix them, chiefly:
- spec icon purity;
- PPTX mapping for icons and checks;
- cell sizing and parity with columns, including caps;
- a new key for roles, plus the tone and legend rules;
- per-part placement of `check`.

Then settle Q4 before U1.
