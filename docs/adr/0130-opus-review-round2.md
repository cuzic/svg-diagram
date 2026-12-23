# ADR 0130 review (Opus, round 2)

Target: docs/adr-calendar @ 077f9c2f (`docs/adr/0130-calendar.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, the ADR, the round-1 review, ADR 0125, ADR 0126 and ADR 0054 D1/D2. From the request file I read item 2 and the shared wishes. I did not open the request's attachment folder.

Code read to check the claims:

- PPTX: `lib/pptx/svg-shapes.ts` (`fellow` 184-187, text into boxes 191-210), `lib/pptx/parts-group.ts`, `lib/pptx/image-band.ts`, `lib/pptx/band-fallback.ts`
- Parts: `lib/parts.ts` (`partStep`, `partAttr`, `partsOn`, `parsePart`), `test/pptx-groups.test.ts:267-273`
- Lint: `lib/svg-lint.ts` (contrast 125-160, check 4 186-210, `INK_TOP` / `INK_BOTTOM` 31-32), `lint-svg.ts` (coordinate-grid 212-240)
- Core: `lib/core.ts` (public band `layout` call 274-290, spacing 335-345), `lib/tokens.ts` (`canvasFontScale`, `geometryScaleOf`, `TONES` 159-174), `lib/layout-core.ts:170`, `lib/canvas-findings.ts`
- Helpers: `lib/layout-util.ts:68` (`stampLineH`), `lib/badge.ts:21-27` (`INK_MID`, `inkBaseline`), `lib/table-badge.ts:16` (`chipStroke`)
- Integration: `git diff --stat` of the merges of #675 and #676, compared with D10

The worktree has no `node_modules`. I exported HEAD with `git archive` into a scratch folder and symlinked the main checkout's `node_modules` there, read-only. Text was measured by the repo's fallback measurer, not the Docker fonts. Scratch scripts stayed outside the repo.

What I ran:

1. **`env` of a public band.** I wrapped `routeStripDefinition.layout` and rendered with `renderDiagram`. It printed `env`:

   | figure | x | y | w | gs | note |
   |---|---|---|---|---|---|
   | document width, after a box | 20 | 116.6 | 900 | 1 | 14 |
   | 1280×720@24 | 34 | 34 | 1212 | 1.72 | 24 |
   | 1920×1080@20 | 29 | 29 | 1862 | 1.43 | 20 |
   | 1920×1080@20, after a box | 29 | 149.4 | 1862 | 1.43 | 20 |

2. **Mock weeks for lint.** I hand-wrote SVGs of two calendar weeks at width 940, as D4, D5, D9-2 and D11 describe:
   - cw 128, n = `stampLineH` = 20, row height by the D4 formula, baselines by `inkBaseline`;
   - an off day drawn as a `polygon`, or as a `rect` for the mutation;
   - cell lines with no part, and a 5-cell span with a 168px label;
   - event chips, the off-day name, and "ほか 2 件";
   - `data-part` three ways: none, the ADR's ids (`off-0`, `span-0`, `event-<i>`, `day-<date>`), and the `partStep` grammar.

   I ran `node lint-svg.ts --strict` on each, in light and dark, with `y0` 116 and 117. The dark mocks were recoloured by hand. That gives an `off-token-color` advisory, which is an artefact of the mock and not a finding. No other dark advisory appeared.

3. **PPTX.** I ran `svgShapesXml` on the same mocks and listed each shape, its geometry, its name and its text.
4. **Parts.** I ran `parsePart` and `partName` on `off-3`, `day-2031-04-03`, `span-2/seg-1` and on `partStep('off', {index: '3'}, '休館')`.
5. **Arithmetic** (by hand, against `canvasFontScale`, `stampLineH` and `inkBaseline`):
   - the canvas row height in the test plan;
   - packing of number chips;
   - check-4 vertical spill at note 13 to 34.

I changed nothing in the repo except this file.

**Privacy check.** The changes since round 1 add no person, customer, place or trip:
- Every example is still the fictional April 2031 one.
- The added text cites only code, ADRs and the round-1 review.
- The commit message of 077f9c2f has only the title and the trailers.

Nothing to report.

## Conclusion

**No Blocker. Two Majors, three Minors, seven Nits.**

Round 1's findings are mostly fixed, and I confirmed most of the fixes by running code.

- **M1 (grid in y).** `y0 = ceil4(env.y)` is right, and the numbers the ADR quotes are real (`env` table above). A mock at `y0` 117 fails `coordinate-grid` with 54%, and at 116 it passes. Gaps remain in the heading, the weekday row and the list pitch on the 1280×720 canvas (m3).
- **M2 (PPTX).** With `data-part`, the span label stays in its `roundRect` and the off-day number and name go to the off-day box. Day numbers and part-less grid lines are unaffected: numbers stay free text boxes and lines stay connectors. The part *format* the ADR prescribes is the problem (M1 below).
- **M3 (tones).** Dropping `verify.tones` / `layoutTones` matches ADR 0126 and is sound.
- **m2 (off-day fill).** `muted` on `border` passes contrast: lint luminance 111.8 light and 90.2 dark (threshold 70). The full dark mock had no contrast finding, and neither did "ほか 2 件" on the off fill.
- **Helpers.** `stampLineH` exists and gives 20 at 14px and 28 at note 20. `inkBaseline` exists.
- **Canvas row height.** The test plan's arithmetic holds:
  - 1920×1080@20 gives note 20 and gs 1.43;
  - n = 28, gaps `ceil4(5.72)` = 8;
  - row = 8 + 28 + 8 + 3 × 36 − 8 = 144;
  - 5 rows = 720, against a usable 1080 − 2 × 29 = 1022.
- **D10.** It now matches what #675 and #676 touched.

It is not ready to approve, for two reasons:

- The `data-part` values in D11 do not follow ADR 0054. They are written always, not only for the PowerPoint export, and give one part per day number. Implemented as written, U2 fails `test/pptx-groups.test.ts` and PowerPoint shows garbled group names (M1).
- The new 3-lane cap (round-1 m3) sends hidden spans to "ほか N 件". D6 writes "ほか" only when a day's count is over `maxPerDay`, so on most days a hidden span shows nothing, and the test plan's own case cannot pass (M2).

## Findings

### Major

**M1 D11 (lines 339-344): the `data-part` values break ADR 0054. They are written always, use a format `parsePart` cannot read, and give one part per day number.**

What is wrong:
- **Grammar.** ADR 0054 D2 and `lib/parts.ts` fix a step as `kind:key|label`, written with `partStep` and `partAttr`. The ADR's ids have no colon, so `parsePart` misreads them (it takes `slice(0, -1)`):
  - `off-3` → kind `off-`, key `off-3`;
  - `day-2031-04-03` → kind `day-2031-04-0`.

  `partName` then names the PowerPoint groups `off- [off-3]` and `day-2031-04-0 [day-2031-04-03]`. These names are what a user sees in the selection pane. My converted mock showed exactly these names. `kindOf` in `parts-group.ts` also reads the kind, so each day becomes a kind of its own.
- **Opt-in.** Parts are written only when the band is drawn with `parts: true` (`partsOn(band)`). Only the PowerPoint path sets that (`image-band.ts:9`, `emitSvg(…, {parts: true})`).
  - D11 says "描くものすべてに `data-part` を付ける", with no condition.
  - `test/pptx-groups.test.ts:267` ("an ordinary SVG carries no data-part", over `partCatalog()`) fails as soon as U2 adds `calendar` to the spec catalog.
  - Every golden SVG would also carry the attribute.
- **One part per day number** (`day-<日付>`, up to 105) is the kind of group ADR 0054 D1 rules out ("軸の目盛り1つずつのようなグループは作らない").
  - It is also not needed. A normal day's number lies in no box, so it stays a free text box with or without a part. My mock gave the same output for "none" and "adr".
  - The off-day number must carry the off part, and the ADR already gives it one.

What does work (verified): with the parts in either format, the span label is the text of its `roundRect`, and the off box holds `8 | 休館`. Lint passes in light and dark.

Fix:
- D11: "drawn with `partAttr(partsOn(band), …)`, so only for the PowerPoint export (ADR 0054 D2)".
- Write the steps with `partStep`: `partStep('off', i, label)`, `partStep('span', i, label)` and `partStep('event', i, label)`.
- Drop the parts on day numbers. The off day's number and name take the off part.
- Add to the test plan:
  - the SVG of `build()` has no `data-part`;
  - the PPTX group names read `off: 休館`, `span: 合宿`.

**M2 D5 (lines 188-190) against D6 (lines 206-208), test plan line 410: a span hidden by the 3-lane cap is said to appear in "ほか N 件", but D6 writes "ほか" only when a day's count is over `maxPerDay`.**

What is wrong:
- D5: "4 段目が要る切れ端は…その切れ端が通る日の「ほか N 件」に数える(D6。その日の札の段に「ほか N 件」を書く)".
- D6: the count (events plus hidden spans) must exceed `maxPerDay` (default 3) before "ほか" is written.
- So a hidden span over a day with 0–2 events gives a count of 1–3. No "ほか" is written, and the cell shows nothing of the span. The span is in the list, but the reader of the table has no cue to look there.
- The test plan's case "同じ週に重なる 5 本で、段は 3 で止まり、残る 2 本が通る日に「ほか」があり" has 2 hidden spans and no events. That is a count of 2, under D6 no "ほか", so the test contradicts D6.
- This was introduced by the round-1 m3 fix. The implementer would have to choose, which AGENTS.md says not to do in implementation.

Fix (recommended): in D6, "a day that a hidden span passes always gets the 'ほか N 件' line".
- N = hidden spans + events not shown.
- The events shown are `min(events, maxPerDay − 1)` when that line is present, else all of them.
- State that the line counts toward the row's chip lines (D4).
- Alternative: draw a hidden span under the cap as a chip with its number. That is more geometry, so I do not recommend it.
- Either way, keep the 5-span test and add one with a hidden span over an empty day.

### Minor

**m1 Test plan lines 418-420 and 430-431: the pinned geometry for both mutations is still not enough. The span must *start on* the off day, not just pass it.**

What is wrong:
- Check 4 picks the rect holding the label's *centre*. A 168px label starts 4px into the segment, so its centre sits in the segment's first cell.
- `svg-shapes.ts` puts a text in a box only if the text's estimated left edge is inside that box (line 197).
- I moved the same 5-cell span to start one day *before* the off day ("休みの日を通る"):
  - the `rect` mutation passes `lint-svg --strict` (✓ 0);
  - without any `data-part`, the label stays in its `roundRect`.
  - Both mutations survive.
- With the span starting on the off day:
  - the `rect` mutation fails ("overflows container by 52px");
  - without parts, the label leaves the `roundRect`.

Fix:
- Pin the geometry as: width 940, one chip line, a span of 5 or more cells whose segment starts on the off day.
- Phrase the PPTX assertion positively: "the label is the text of the `roundRect`". Without parts it may become a free text box instead of the off box's text, depending on `boxTextFits`. My mock showed the free text box.

**m2 D7 (lines 233-234): line widths and triangle sizes are put through `ceil4`. That makes every grid line 4px thick, even at gs = 1, and contradicts D2, D4 and D5.**

What is wrong:
- The sentence reads: "間と余白(4・8・10・12・24…)、線の太さ、三角の大きさは gs 倍にしてから `ceil4` する". It also notes that 10 becomes 12 at gs = 1, so `ceil4` applies off a canvas too.
- Read literally:
  - the cell lines (D4, 太さ 1) become 4px;
  - the month boundary (D2, 太さ 2) becomes 4px;
  - the triangle (D5, 6×8) becomes 8×8.
- `stroke-width` and `polygon` points are not counted by `coordinate-grid`, so nothing requires the rounding.

Fix: "gaps and paddings: × gs, then `ceil4`. Line widths and triangle sizes: × gs, not rounded to 4". ADR 0125 D7 scales line widths the same way, without rounding to 4.

**m3 D2, D6, D7: the grid promise covers the table rows but not the heading, the weekday row or the list pitch. On 1280×720@24 those are 34px, and everything below them leaves the grid.**

What is wrong:
- D7 lists what is on the grid: lines, rects, `cw`, `x0`, `y0`, and the D4 heights. The heading (D2, one line of `body`), the weekday row and the list (D6, "1 項目 1 行(折り返す)") have no stated height.
- At note/body 24, a line is `round(24 × 1.4)` = 34.
- If the heading and weekday rows are one line each, the first row starts at `y0 + 34 + …`. Every cell line's y is then off the grid.
- Each list line moves the next list chip by 34 as well.
- At 14 and 20 the line heights are 20 and 28, so the problem only shows on the default canvas.
- The test plan asserts "すべての座標が 4 の倍数" on 1280×720. That test would fail.

Fix: say that the heading, the weekday row, the 12 gap and every list line pitch are `ceil4`'d.

### Nit

**n1 D4 (line 159-160) against D9-2 (line 279): two different baseline rules.**
- D4 uses `inkBaseline`: baseline = cy + 0.375 em (`INK_MID`).
- D9-2 describes the lint's ink box: the middle of 0.88 / 0.25, that is cy + 0.315 em.

Keep D4's rule (the shared helper) and reword D9-2. The vertical spill at note 14 is about 2.75px (2.875 with quarter-pixel rounding) against the limit of 3. It passes in the mock, but narrowly. Keep a check-4 test at note 14.

**n2 D4 (line 171), test plan line 414: at 940, six 1-digit number chips fit on a line, not five.** 6 × 16 + 5 × 4 = 116 ≤ 120. The 440 counts (2 and 1) are right. To see a full line under `labels: 'list'`, the test also needs `maxPerDay` ≥ 6. With the default 3, only 2 chips are shown before "ほか".

**n3 D4 (line 173): a row has no bottom padding.** The trailing "− 4" puts the last chip's bottom edge on the row's grid line. In the mock, the chip's y + h equals the row's bottom. If that is not intended, drop the "− 4", or add a bottom 4.

**n4 D7 (line 227), test plan line 424-425: two stale numbers.**
- "既定の canvas で最初の帯が 34、箱の後で 116.6": 116.6 is the *document-width* case. After a box on 1920@20 the value is 149.4.
- "約 1140px" is round 1's estimate with the old formula. With the current formula a row on 1280@24 is 8 + 36 + 8 + 4 × 44 − 8 = 220, so 5 rows are 1100 plus the heading. The conclusion (it does not fit) stands.

**n5 D11 (lines 343-344): "休みのマスの番号と名前は、その塗りの四角の中の文字になる" holds only for short rows.**
- In a tall row (6 chip lines) with an event chip on the off day, the off box frames another box and is taller than its text block + 40. `svg-shapes.ts:206` then treats it as a background.
- In the mock, the number and the name became free text boxes. This is harmless.
- Reword to "usually", or leave this claim out of the tests.

**n6 D4 (line 167): chip outline and dashes.**
- The ADR draws chips with `TONES[tone].stroke`. The existing chips (`table-badge.ts:16`, wireframe pills) use `chipStroke ?? stroke`: `plain` → `muted`, `muted` → `border`.
- `danger` has `dashed: true`.

State which applies, so the calendar's chips match the table's state chips.

**n7 D5 (line 197): at 440, 「合宿」 (28.0px) fits the 28px left in a 1-cell continuation exactly.** The Docker font can differ by a fraction of a pixel and flip it to a number. Do not make a test or the golden depend on this boundary. Use a 1-character label, or a 2-cell segment.

## On the points asked

- **(a) `data-part`:**
  - Verified to keep the span label in its `roundRect` and the off-day number and name in the off box, when the segment starts on the off day.
  - Day numbers with parts and part-less grid lines change nothing else: numbers stay free text boxes and lines stay `straightConnector1`.
  - The format and the opt-in are wrong (M1).
  - The tests need the "starts on the off day" geometry (m1).
- **(b) Contrast:**
  - `muted` on `border`: 111.8 light, 90.2 dark; it passes.
  - The off fill against the page is now 39.9 / 42.7, so it can be seen.
- **(c) Arithmetic:**
  - `y0` snapping is needed and enough for the table: 116 passes and 117 fails at 54%.
  - The heading, weekday row and list pitch must also be on the grid (m3).
  - 1920×1080@20: 144 per row and 720 for 5 rows are correct, and fit in 1022.
- **(d) Helpers:**
  - `stampLineH(roles)` = `round(note × 1.4)`: 20 / 28 / 34 at 14 / 20 / 24.
  - `inkBaseline(cy, size)` = cy + 0.375 × size, on the quarter pixel. It does what D4 says, but not what D9-2 says (n1).
- **Owner decisions:** the 13 decisions each stand alone and have a recommendation.
  - Decision 13 should say that a hidden span always shows "ほか" (M2).
  - Decision 6's "約 1900px" matches the current formula (15 × 120 + heading).
