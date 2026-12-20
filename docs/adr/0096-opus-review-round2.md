# ADR 0096 review (Opus, round 2)

Target: `docs/adr/0096-slide-picture-parts.md` (worktree `docs/adr-0096-slide-parts`, base 5b2b5064)

## Conclusion
The revision is a large step forward. Most round-1 findings now have a written decision, and the renames (`approval`, `actors`/`by`, `annotations`) clear up the name clashes. It is not converged for the three parts implemented first:

- **D2 mechanism.** D2 states the right goals (spec purity, small bundles, native PPTX shapes), but the mechanism it implies does not fit how the code resolves and draws icons today. The implementer would have to invent the design.
- **D4 per-part rules.** D4 is specified well for flowchart only. For steps and sequence it still leaves room and placement open, and one rule conflicts with the sequence schema.
- **D1 track sizing.** D1 still leaves part of its track-sizing rules undefined.

## Previous round

| Finding | Status | Why |
|---|---|---|
| M1 spec purity | Partly | The goal and the byte-identity test are now stated. How the bundled glyph reaches the DSL is not (see M8). |
| M2 PPTX for icons and the chip | Partly | Box and states are addressed. Swimlane and sequence go through a different path that the ADR does not mention (M9). |
| M3 cell sizing | Mostly | Cells are treated as columns, figures sit at the top and are centred across, and `fillSearch` and ADR 0085 apply. The "858px limit" is not a code constant (m9). |
| M4 slide parity | Resolved | Captions, gap 24, `columnScale`, conflicts with other fields, cover, callouts/source/notes, order, error paths, `.ts` refs and native PPTX are all decided. |
| M5 naming and limits | Mostly | Uses `parseAreaTemplate` with 12 tracks, 8 cells and 4 figure cells. Matching cells to the template and the message wording are not settled (M10, m10). |
| M6 `role` collision, tone and legend | Mostly | Renamed `actors`/`by`, key `actor:<id>`, `tone` wins, same-tone is an error, `legend:false` honoured, defined per part. Clashes across parts are still open (m12). |
| M7 `check` per part | Partly | Each part now has a field, the merge rule is "error", and swimlane has a room rule. Steps and sequence have no room rule, and sequence `label` is required by the schema (M11). |
| m1 existing icon fields | Mostly | Explicit-column swimlane steps and events/gateways are not covered (m11). |
| m2 glyph format | Partly | Fill, emoji, licence, enum and the `icons add` warning are covered. The `color`-on-`<g>` claim is wrong (m8). |
| m3 bundle placement | Partly | Stated, but it conflicts with the TS fallback (M8). |
| m4 MCP work | Resolved | The viewer image and the weight estimate for `areas` are listed in 背景. |
| m5 Q4 gating | Resolved | The ADR says "U1 の前に決める". Q4 still needs the owner's answer. |
| m6 test plan | Mostly | Byte identity, D1 errors, CPU and schema drift are added. Dark mode for icons and the PPTX path for swimlane and sequence are missing. |
| m7 D3/D7/D8/D9 | Mostly | `annotations`, continuous `value` and the bounding-box rule are in. D8 still uses `versus: true`. |
| n1 `check` name | Resolved | Now `approval`. |
| n2 fixed roles | Resolved | Now a generic `actors: [{id, label, tone}]`. |
| n3 strip band | Resolved | A text cell has no tinted band. |

## What was checked
- **Read:** the revised ADR and the round-1 review.
- **Code checked against the claims:**
  - areas: `lib/areas.ts` (`parseAreaTemplate`, the NAME regex, `AREAS_MAX_TRACKS`, the all-`.` row message); `lib/spec-parts/board-definition.ts` (template↔id and `cols`-length checks).
  - deck: `lib/deck-spec-core.ts`, `lib/deck-layout.ts` (`planColumns`, `columnWidths`, `fillSearch`, the 940 guard in `chooseColumns`, single-figure centring); `lib/deck-file.ts`; `lib/deck-render-figure.ts` (the grow pass with `column`).
  - icons: `lib/icon-svg.ts`, `lib/icon-registry.ts`, `lib/icons.ts`, `lib/icon-store.ts`; every `resolveIcon` caller (`lib/bands/box.ts`, `lib/dsl/{box,states,swimlane,sequence,…}.ts`).
  - parts: `lib/steps.ts`, `lib/states.ts` (`levelGap`, `labelBoxes`), `lib/layout-sequence.ts`, `lib/spec-parts/{flowchart,swimlane,sequence,steps}.ts`.
  - PPTX: `lib/pptx/{bands,band-fallback,svg-shapes,states-band,box-band,svg-path}.ts`.
  - legend, tones and budgets: `lib/legend-notation.ts`, `lib/cause-roles.ts`, `lib/spec-kit.ts` `BOX_TONE`, `scripts/check-package-bundles.ts`.
- **Not run:** no prototypes or builds; the findings come from reading the code.

## Findings

### M8 (Major): D2's purity and bundle rules have no mechanism, and the obvious one breaks the bundle rule
- **The DSL always resolves icons from the manifest.**
  - Every DSL icon site calls `resolveIcon(name)`, which reads the project manifest, and overwrites `iconGlyph` without checking it (`lib/dsl/box.ts:35`, `states.ts:46`, `swimlane.ts:128/313`, `sequence.ts:21`).
  - The spec builds through these same functions. A "pure function over the bundled table" in the spec layer therefore has nowhere to put its result.
  - In the MCP Worker (no fs) `resolveIcon` throws unless `icon.use()` was called.
- **Decide one of:**
  - (a) the DSL keeps a pre-set `iconGlyph` and calls `resolveIcon` only when it is absent, and the spec parts pass the bundled glyph; or
  - (b) a new option on the DSL functions.
- **The TS precedence rule conflicts with the bundle rule.** "Project wins, else bundled" in TS puts the bundled table inside `resolveIcon`. `icon-registry` is imported by `lib/bands/box.ts:84`, so it is in nearly every spec-part bundle (funnel, venn, …). That contradicts "only the parts that take `icon` load it".
- **Fix:** say where the TS fallback lives (for example, injected by `dsl.ts`/the shell entry and not by `icon-registry`), or accept the growth on every bundle.

### M9 (Major): D2/D4 PPTX ignores that swimlane and sequence are drawn through `svgShapesXml`
- **Evidence:**
  - `BAND_HANDLERS` maps `swimlane` and `sequence` to `'image'` (`lib/pptx/bands.ts`). They are converted by `svgShapesXml`, which returns null on any unknown attribute, including `transform` (`lib/pptx/svg-shapes.ts:9`, `KNOWN`).
  - `iconSvg` always emits `transform="translate… scale…"` and `data-icon`.
- **Effect:**
  - One icon on a swimlane step or a sequence actor turns the whole band into a picture. The same happens for an approval chip with its `gate` icon.
  - D2 only names `box-band.ts` and `states-band.ts`. The test plan's "各部品の PPTX(アイコンがあってもネイティブの図形)" cannot pass for these two parts as written.
- **Separate gap: `body` glyphs.** `svg-path.ts` converts a `d` string only. It cannot handle `<circle>`, `<rect>` or `<line>`, nor gradient or fixed-colour bodies from project icons.
- **Fix:**
  - Restrict bundled bodies to stroked `<path d>` elements. Specify the freeform as `noFill` plus a line width of 2×size/24.
  - Teach `svgShapesXml` to read `data-icon` groups with translate+scale, rather than changing `iconSvg` output, which would break byte identity.
  - State the fallback for project icons that cannot be converted: a picture plus a warning.

### M10 (Major): D1's track sizing still leaves guesses
- **`cols: "auto"` is allowed but not defined.** Columns' `auto` is the ADR 0061 search over a fixed `COLUMN_SHARES` table for 2–3 columns. That does not scale to 12 tracks or to the CPU cap. Either define it or allow `"auto"` for `rows` only.
- **Row `auto` with spanning or mixed cells:**
  - Is a row that a figure cell from the row above spans "text-only"?
  - An explicit `"auto"` on a row holding both figure and text cells is neither allowed nor refused.
  - **Proposed rule:** an auto row is the height of the tallest text cell confined to that row. A figure cell confined to an auto row is an error.
- **Matching cells to the template:** say that every template name needs exactly one `cells` entry, an extra key is an error, and `cols`/`rows` lengths must equal the template's track counts. The board already does this (`board-definition.ts:122-125`).

### M11 (Major): D4 still undecided for steps and sequence; one rule contradicts the sequence schema
- **sequence:**
  - `messages[].label` is required (`spec-parts/sequence.ts:16`), so "label and approval together is an error" makes an approval message impossible unless `label` becomes optional when `approval` is given.
  - The message label sits above the arrow, with the row height from `labelH` (`layout-sequence.ts:71-73`). A chip "in the middle of the arrow" is a new placement whose row height is not specified, and on a long message it would cover the lifelines it crosses.
- **steps:** the chip sits on the row's between-arrow, whose length is the row `gap`. A chip of up to 16 characters plus an icon will not fit. Say whether the gap grows to fit the chip or this is an error, as swimlane's rule does.
- **"Counted as a label (`labelBoxes`)":** `labelBoxes` exists only in `states.ts` and `layout-swimlane-auto*.ts`. Explicit-column swimlane, sequence and row (steps) have nothing equivalent. Name the check each part uses.
- **flowchart:** in `dir: 'down'` `levelGap` is a fixed 72 and ignores label width (`states.ts:99`). The chip's height, not its width, is what must fit there.

### m8 (Minor): D2's claim about `iconSvg` is wrong and its fix would change bytes
- `iconSvg` already replaces `currentColor` in `body` with the tone colour (`icon-svg.ts:23`), so a `color` attribute on the `<g>` is not needed.
- Adding it changes the bytes of every existing installed `body` icon, which breaks the ADR's own "変わらないこと" rule. Drop the sentence.

### m9 (Minor): "段の上限(858px)" is not a constant
- 858 is just the widest column at 3:1 shares. The code's thresholds are `columnSpec` (cells ≳808px are already laid out at the spec's own width) and the 940 guard in `chooseColumns`.
- **Fix:** state the switch as "cell width > 940 → wide widths allowed (`wideWidths`)". Say that the single-figure path's vertical centring is replaced by top alignment.

### m10 (Minor): `parseAreaTemplate` messages need adapting for the deck
- They are prefixed `areas(template):`; the board strips this prefix.
- The all-`.` row message advises `rowGap`, which the deck does not have. Say that both are rewritten for `slides[i].areas`.

### m11 (Minor): D2's attach points are incomplete
- `TASK_ICON` covers only `cols: 'auto'` swimlane. Explicit-column steps carry box icons (`dsl/swimlane.ts:128`), which D2 does not mention.
- Events and gateways ("id/lane/kind/title/col/row/tone only") should refuse `icon`, as flowchart diamonds and terminators do.
- The test plan needs dark and `auto` appearance for the bundled icons.

### m12 (Minor): D4 legend and tone edge cases
- **Clashes across parts:** `actor:<id>` is figure-wide, but `actors` is per part. Two parts that use `ai` with different labels or tones collide. Make that an error, or key by part.
- **Same swatch twice:** a non-actor node with the same tone as an actor still adds `tone:*`, giving two legend rows with the same swatch.
- **Undefined references:** `approval.by` with an unknown id, or with no `actors`, should be an error.
- **steps precedence:** `highlight`/`focus` versus `by` is not defined (`steps.ts` lets `focus`/`highlight` override item tones).
- **Legend source:** `usedNotation` reads tones off the bands, so the bands must carry `by` for the `tone:*` suppression to work. Say so.

### n4 (nit)
D8 still writes `versus: true` (round-1 m7). It is out of scope for U1–U3 but worth fixing in the text.

## Verdict
Not converged. D1 needs M10 written down. D2 needs a stated mechanism for spec glyph injection and the TS fallback's location (M8), plus the PPTX path for svgShapes-drawn bands (M9). D4 needs the sequence and steps rules (M11). These are still decisions, not redesigns. One more short round should close them, and Q4 still needs the owner's answer before U1.
