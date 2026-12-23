# ADR 0130 review (Opus, round 1)

Target: docs/adr-calendar @ e6b69e8c (`docs/adr/0130-calendar.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, the ADR, ADR 0125 (implemented) and ADR 0126 (decided), the round-1 review of 0126 for the format, and item 2 plus the shared wishes of the original request. I did not open the request's attachment folder.

Code read to check the claims:

- Lint: `lib/svg-lint.ts` (check 1 contrast 125-160, check 4 text-out-of-box 186-210, check 5 cover 212-230), `lint-svg.ts` (emoji 183-210, coordinate-grid 212-240)
- PPTX: `lib/pptx/svg-shapes.ts` in full (`closedShape` 85-101, `read` 102-130, text into boxes 183-209), `lib/pptx/bands.ts`
- Core and band hooks: `lib/band-def.ts` (`PublicEnv` 35-48), `lib/core.ts` (canvas scale and pads 130-145, 325-345; public band `layout` call 274-290), `lib/layout-core.ts:141` (`originOf`)
- Tones: `lib/tokens.ts` (`PALETTE`, `DARK_PALETTE`, `COLOUR_TONES`, `TONES` 158-174, `geometryScaleOf` 377), `lib/verify-gray-tones.ts`
- Other: `lib/calendar-axis.ts` (`timelineDay`), `lib/badge.ts:25` (`inkBaseline`), `lib/layout-util.ts` (`LINE_HEIGHT_EM`, `stampLineH`), `lib/spec.ts` (`assemble` 88-110), `lib/spec-parts/route-strip.ts`, `lib/schema-files.ts`, `check-diagram.ts:566`, ADR 0052 D1 and ADR 0057 D4

I ran code on this checkout. Scratch scripts were kept outside the repo. This worktree has no `node_modules`, so text was measured by the repo's Chromium fallback. The `harfbuzzjs` font path was not used, so widths can differ from the Docker golden by a fraction of a pixel.

1. **Widths** (`measureAll`, 14px, weight 400):
   - Japanese: 説明会 42.0, 休館 28.0
   - English and numbers: Wed 28.7, 4/30 29.0, Apr 30 41.5
   - Overflow labels: ほか 2 件 56.0, +2 more 53.4, +2 15.8
   - Number chips: 12 15.8, 1 7.8
   - Every Japanese character is exactly 1 em, also at 24px.
2. **svg-lint check 4.** I hand-wrote SVGs of one calendar week as D4, D5 and D9-2 describe them:
   - cells drawn as `line`, the off day as a `polygon` or a `rect`, a span `rect rx=4` with a 168px label over the off day, chips, all text last.
   - I ran `node lint-svg.ts --strict` on each.

   | case | row h | cell area | span area | polygon | rect |
   |---|---|---|---|---|---|
   | 940, 1 chip line, 5-cell span | 76 | 9728 | 12640 | pass | **fail** (overflows by 24px) |
   | 940, 3 chip lines, 5-cell span | 124 | 15872 | 12640 | pass | pass |
   | 940, 3 chip lines, 7-cell span | 124 | 15872 | 17760 | pass | **fail** (24px) |
   | 440, 3 chip lines, 5-cell span | 124 | 6944 | 5440 | pass | pass |

   - Chips with h = `ceil4(round(1.4·s))`, w = `ceil4(tw+8)` and an `inkBaseline` baseline pass at s = 14, 18, 24 and 28, light and dark.
   - By algebra, the worst vertical spill is `4 − 0.135·s` ≤ 3 for every s ≥ 7.4.
3. **Grid on canvases.** I rendered `table` and `gantt` on canvases 1280×720@24, 1920×1080@20, 1280×720@14 and @18, and on the document width. I printed the band origins and linted the output:
   - All pass `--strict` today.
   - `env.x` is 34 / 29 / 20 / 26, so not always a multiple of 4.
   - A public band (`routeStrip`) gets an unsnapped y:
     - placed first: `y34` (1280@24) and `y29` (1920@20);
     - after a box: `y116.6` (document) and `y149.4` (1920@20).
   - The mock week placed at y = 116.6 fails `coordinate-grid`: "only 61% / 66% / 67% of … shape coordinates are on a 4px grid".
4. **Contrast** (lint luminance, threshold 70; light / dark):
   - muted on code: 144 / 125
   - chip text on the tone fill, theme blue:
     - plain 223/204, accent 147/120, muted 144/125, danger 180/103
     - c1 190/201, c2 154/184, c3 125/169, c4 107/132, c5 143/116, c6 181/145
   - Teal and amber accent: 145/114 and 116/123.
   - All pass.
   - The off-day fill against the page is only 7.4 / 8.2 (L* 97.5 vs 100).
5. **PPTX.** I ran `svgShapesXml` on the mocks:
   - `rect rx=4` becomes `roundRect` holding its text.
   - Each `line` becomes `straightConnector1`.
   - The small triangle becomes a freeform (`custGeom`).
   - The 4-point axis-aligned off-day `polygon` becomes a `prst="rect"` **box**. In the 1-chip-line case it takes the span label (see M2).
   - Adding `data-part` to the off-day fill and to the span fixes it (verified).
6. **Grey tones.** I ran `checkDiagram` with two boxes per pair: plain + accent and accent + c1 each give `gray-tone-collision` (warn, L* 100 vs 92 and 92 vs 90). Plain + c1, c1 + c2 and plain + danger give none.
7. **Integration.** I ran `git diff --stat` on the merges of #675 (40 files) and #676 (19 files) and compared the lists with D10.
8. **Glyphs.** `EMOJI_RE.test` is false for ▶ ◀ ► ◄, and for ▶ followed by U+FE0F.

I changed nothing in the repo except this file.

**Privacy check.** The ADR names no person, customer, place or trip:
- The dates (April 2031), 説明会・休館・合宿 and the API sketch come from the request's own fictional example.
- 見学会・懇親会・締め切り・当番・研修 and 年末年始 are marked as the ADR's own inventions (line 13).
- 「旅程を図にしている利用者」 and 「手作りの HTML の 1 枚」 (line 28) identify no one.
- The commit message of e6b69e8c holds only the title and the trailers.

Nothing to report.

## Conclusion

**No Blocker. Three Majors, seven Minors, five Nits.**

The overall design is right:
- a new band, rather than stretching `table` or `gantt`;
- `events` / `off` / `spans` arrays instead of the request's `days` map (the reason given about duplicate JSON keys is correct);
- per-week lanes with continuation marks;
- "+N" and a numbered list instead of an error;
- the shared PPTX path.

The off-day `polygon` trick for lint check 4 is sound: the polygon passed in every geometry. The chip and span sizes pass check 4 at every note size. Every text/fill pair passes contrast in light and dark. The widths in D6 are right (説明会 42 → 52 > 48; 合宿 fits 272).

It is not ready to approve, for three reasons:

- The 4px-grid promise holds for x but not for y. A public band gets an unsnapped `env.y`, so the calendar fails `build()` on every slide canvas and after most bands (M1).
- In PowerPoint, the off-day polygon becomes a rectangle box that can take a span's label (M2).
- `verify.tones` with the default tones (`plain` events, `accent` spans) raises a `gray-tone-collision` warning on the ADR's own example, which fails `check --strict` (M3).

Every point of request item 2 is covered: the weekday-aligned table, month-crossing in one table, wrapped spans with marks, the overflow policy, ja / en, and the 440 short-chip + list combination. The shared wishes are covered too: spec / MCP (U2), widths 440 and 940, light and dark. The 3-occurrence question is stated honestly ("not reached", line 45) and left to the owner (decision 1).

## Findings

### Major

**M1 D7 (lines 220-223), D9-2 (line 267): only x is moved onto the grid; `env.y` is not on it, so `coordinate-grid` fails `build()` on every canvas and after most bands.**

What is wrong:
- Core snaps the y of internal bands (`originOf`, `lib/layout-core.ts:141`). A public band's `layout` gets the raw `ctx.y` (`lib/core.ts:280`).
- Measured:
  - a `routeStrip` placed first gets y = 34 on 1280×720@24 and y = 29 on 1920×1080@20;
  - after a box it gets y = 116.6 (document width) and y = 149.4 (1920@20).
- `coordinate-grid` counts x, y, x1, y1, x2, y2, width and height of `rect` / `line` (`lint-svg.ts:228-240`). A calendar is mostly lines (up to about 250, line 327), so an off-grid y puts half of each line's numbers off the grid.
- My mock week at y = 116.6 scored 61-67% and failed `--strict`. `build()` runs that lint and throws (`lib/dsl/io.ts:63-69`).
- The test at line 397 ("on a canvas the coordinates stay multiples of 4 and `build()` passes") would fail against the design as written.
- The existing bands pass on canvases today only because core snaps them (table) or they snap themselves (`ganttBarGeometry`, `lib/emit-gantt.ts:8`). So the claim matters.

Fix:
- D7: `y0 = ceil4(env.y)` next to `x0 = ceil4(env.x)`.
- The returned `h` includes `y0 − env.y`, so that the next band does not move up into the calendar.
- In the test plan, run the grid test with a box above the calendar on document width and on the default canvas.
- State that the band does not rely on core to snap it.

**M2 D11 (lines 321-326): the off-day `polygon` becomes a rectangle box in PPTX and can take a span's label out of its rounded rect.**

What is wrong:
- `svg-shapes.ts` turns a filled 4-point axis-aligned polygon into `{kind: 'box', geom: prstGeomXml('rect')}` (lines 96-97).
- Every text then goes to the smallest box that holds it (line 198). "Holds" is judged on an estimated width of `chars × size × 0.55` (line 193): 92px for a 12-character Japanese label whose real width is 168px.
- With one chip line, the cell box (128×76 = 9728) is smaller than the span (632×20 = 12640). The converted output was:

  ```
  box rect  <- 4 | 春の合同合宿と見学会の週 | 休館
  ```

  The span label left its `roundRect` and became text of the off-day cell. In PowerPoint it sits at the cell's anchor and width.
- So "either is fine" (line 326) is wrong: the polygon avoids lint check 4 but not the PPTX converter's own smallest-box rule.
- It is the same failure mode as the lint, in another place. The test at line 402 would catch it only if the PPTX example has one chip line and a span over an off day.

Fix:
- Give every drawn item a `data-part` (ADR 0054; `KNOWN` includes it, line 28), for example `off-3`, `span-2/seg-1`, `event-5`.
- `fellow()` (lines 184-187) then keeps a text out of another part's box. I verified this: with `data-part` on the off-day fill and on the span, the label stays in the `roundRect` and the off-day box keeps only `4 | 休館`, while lint still passes.
- Add to D11: "the off-day fill and every chip and span carry their part".
- Add a PPTX test: one chip line, a span of 5 or more cells over an off day, and the span label inside the `roundRect`.

**M3 D9-3 (lines 284-285): `verify.tones` / `layoutTones` with the default tones raise `gray-tone-collision` on the ADR's own example.**

What is wrong:
- Event chips default to `plain` (fill `bg`, L* 100). Spans default to `accent` (fill `soft`, L* 92 in blue).
- `grayToneFindings` flags any two non-quiet, same-dash fills closer than L* 10 (`lib/verify-gray-tones.ts:12-13, 39`).
- Running `checkDiagram` with a plain and an accent box gives `warn: … plain・accent(L* 100 と 92)`. accent + c1 (92 vs 90) gives the same.
- The background example, `examples/calendar.ts` and the U2 deck all use both defaults. They would warn, and `check-diagram --strict` (CI, `check-diagram.ts:566`) fails on a warning.
- The test at line 400 ("problems 0") would pass while CI fails, because a warning is not a problem.
- The collision is also not a real one here. Chips and spans are told apart by position and shape (a full-width lane against a small chip), not by fill.

Fix:
- Either drop `verify.tones` / `layoutTones`, as ADR 0126 did (0126 D9).
- Or feed only the tones the author wrote (not the defaults), so the example is clean and the author's own choices are still compared.
- Add a test: the background example gives no `gray-tone-collision`.

### Minor

**m1 Test plan (lines 394-396, 407-408): two of the named mutations would not make a test fail with the default geometry.**

- "Off-day fill as `rect` fails":
  - Check 4 picks the smallest rect that holds the text's centre. It skips a rect smaller than the text (`lib/svg-lint.ts:204`).
  - The off-day cell wins only when its area is below the span's. Measured: it fails with 1 chip line and a 5-cell span, and with 3 lines and a 7-cell span. It passes with 3 lines and a 5-cell span (the default `maxPerDay` 3), and at width 440.
- "Removing `ceil4` fails the grid test":
  - At note 14, `round(14 × 1.4)` = 20 is already a multiple of 4, and x0 = 20 at width 940.
  - At the default size, removing `ceil4` changes nothing.

Fix:
- Pin the geometry of the rect mutation: one chip line (at most one item a day) and a span of at least 5 cells across an off day, at width 940.
- Run the `ceil4` mutation at note 18 or on a canvas, and with a box above the calendar (M1).

**m2 D4 (line 167), D9-2 (line 271): the off-day fill (`code`) can hardly be seen against the page.**

- Lint luminance of `code` against `bg` is 7.4 light and 8.2 dark (L* 97.5 vs 100).
- The text label saves the meaning, as D4 line 176 says. But "灰色のマス" does not read as grey on a projector or in print.
- A `muted` chip (fill `code`, chip outline `border`) on an off day is code-on-code; only a faint outline remains (`border` on `code` = 33).

Fix: either fill with `border` (`#e0d6c5`; 39.9 / 42.7 from the page, and `muted` text on it is 111.8 / 90.2, which passes), or stop calling it grey and say so. Add a test for the contrast pair that is chosen.

**m3 D2 (lines 132-133), owner decision 9 (lines 470-472): row height is not bounded by `maxPerDay`. Span lanes are unbounded.**

- Lanes are added per week, and every row takes the tallest week's height (D4 line 169).
- Up to 30 spans (D1) can overlap in one week. Then every one of 15 rows is about 28 + 31 × 24 ≈ 770px tall.
- "高さの上限は `maxPerDay` で決まる" is the premise of decision 9, and it is false.

Fix: choose one, and make it its own owner decision with a recommendation.
- (a) Cap the lanes (for example 3). Spans past the cap go to the list with numbers, and the week shows "+N".
- (b) Keep it unbounded, state the real bound, and warn (`calendar-tall`) above some height.

I recommend (a). It is the same policy as D6.

**m4 D4 (lines 169-173): the row-height formula counts items, but number chips pack several to a line.**

- "札の段の数 = max(1, 最多の件数)" reserves one line per item. Number chips flow and wrap (line 172).
  - At 940, five 1-digit chips fit on one line.
  - At 440, two 1-digit chips (16 + 4 + 16) fit on a line, but 2-digit chips do not (24 + 4 + 24 = 52 > 48).
- With `labels: 'list'`, most reserved lines stay empty.
- The cap is also missing from the formula.

Fix:
- Define the chip lines of a day as the lines its packed chips take.
- Define the row's chip lines as `min(maxPerDay, max over days)`.
- Or say plainly that the formula is an upper bound and accept the waste.
- Either way, add a test with `labels: 'list'`.

**m5 D8 (lines 236-237, 249), D12 (lines 343-347): the claim "DSL and spec give the same text" holds for dates, not for enum values. Some errors are missing.**

- D12 puts `weekStart`, `labels` and `tone` in the schema as values. `assemble` returns the schema's generic message and never calls `check` (`lib/spec.ts:91-92`). So the D8 row "`weekStart`・`labels`・`tone` が決まった値でない" reads differently in JSON.
- Missing errors:
  - an empty or blank `label` (an empty chip);
  - `maxPerDay: 1` with an off day that has events. Then `maxPerDay − 1` = 0 items are shown, the off-day name goes to the list, and that contradicts D4 line 176 ("an off day always has its name").

Fix:
- Say which D8 rows the schema answers first in JSON.
- Add `label` minLength 1 / non-blank.
- Either always show the off-day name first (it does not count against the cap), or make `maxPerDay` start at 2.

**m6 D10 (lines 291-310): compared with what #675 / #676 actually touched, some files are missing and one is extra.**

Missing:
- `lib/schema-files.ts`: #676 added `routeStrip` to `EDITOR_ONLY` for the time `pattern`, and D12 line 344 relies on the same for dates.
- `examples/out/calendar*.svg` and `examples/out/pptx-golden.json`: #675 refreshed the PPTX golden through the workflow (commit bdeba8d1). Say that U1 needs that run.
- `test/calendar.test.ts`, `test/spec-calendar.test.ts` and `test/spec-selective.test.ts`: the last one is in the test plan but not in D10.

Not needed: `lib/web.ts`. It re-exports `dsl-pure.ts` (line 16), and #675 did not touch it.

Fix: correct the table.

**m7 Test plan (lines 397-398, 414): the canvas and deck items do not match ADR 0057 and are unlikely to hold.**

- "canvas(デッキの 1 枚、`fit: 'content'`)" cannot be: a deck figure may not carry `canvas` (ADR 0057 D4). It means a DSL or spec figure with `canvas`.
- "5 weeks × 3 items fits the height" is false on the default canvas (1280×720, minText 24). My estimate:
  - scale 1.72, so note 24, line height `ceil4(34)` = 36 and gaps 8;
  - row = 8 + 36 + 8 + (1 + 3) × 44 = 228, so 5 rows = 1140px, more than 720;
  - on 1920×1080@20 it is about 1070px, borderline.
- The U2 deck puts a calendar beside a route strip in `columns`. Drawn at 940 and shrunk into half a slide, its 14px text falls below `MIN_TEXT_PT` 9 (`lib/deck-layout.ts:22`).

Fix:
- Name the canvas (1920×1080, minText 20) and put the computed row height in the ADR.
- Make the fitting test one span lane and 2 items.
- Draw the deck figure with `width: 440`, and assert that there is no small-text warning.

### Nit

**n1 D6 (line 214): "番号の札(「1」、`ceil4(8 + 8)` = 20)".** `ceil4(16)` is 16. "1" measures 7.8px, so the chip is 16. A 2-digit chip ("12", 15.8px) is 24.

**n2 D5 (lines 187-188): ▶ / ◀ do not trigger `emoji-missing-class`.** `EMOJI_RE` is false for ▶ ◀ ► ◄, with or without U+FE0F. The reason that holds is the renderer's emoji presentation; drop the lint reason.

**n3 D3 table (line 149), D6: at width 440 the long forms never fit.** 「ほか 2 件」 is 56.0px and "+2 more" is 53.4px, both over the inner 48. So at 440 it is always "+N". Say so, and test it at 440.

**n4 D4, D5, D9-2: use the existing helpers and say what scaling does to the constants.**
- The baseline rule is `inkBaseline` (`lib/badge.ts:25`).
- n is `stampLineH` (`lib/layout-util.ts:68`).
- With `ceil4` after scaling (D7), D5's mark reserve of 10 becomes 12 even at gs = 1. Write 12, or leave it out of `ceil4`.

**n5 D2 (line 125), D9-2 draw order (line 270): the month boundary is drawn before the spans.** A span that crosses months hides the boundary in its lane. Say this is intended, or draw the boundary after the spans: texts are still last, so check 5 is not affected.

## On the points asked

- **API**: `events` / `off` / `spans` is better than the `days` map. The reasons (duplicate JSON keys; an off day is a state of the cell, not a tone) are correct. The skill text should show the mapping from the request's `days` example.
- **Lane assignment and marks (D5)**: sound. The sort order is deterministic, and the 3-week case and the case starting before the period are tested.
  - Say whether a span's number is a chip inside the lane or plain text.
  - At 440 a 1-cell continuation leaves (56 − 8) − 8 − 10 = 30px for its label, and 合宿 (28px) fits, just.
- **Overflow policy (D6)**: right; no error. Only m4, m5 and n3 apply.
- **3-occurrence judgement**: honest. There is one real instance, and the other uses are labelled hypothetical. The minimal alternative is costed. The recommendation is reasonable as long as decision 1 stays a real choice.
- **Owner decisions**: each of the 12 stands alone and has a recommendation.
  - Decision 9's rationale needs m3.
  - If M3 is fixed by changing the default tones, that becomes a 13th decision.
