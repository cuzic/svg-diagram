# ADR 0130 review (Opus, round 3)

Target: docs/adr-calendar @ 8cb7fa2c (`docs/adr/0130-calendar.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, the ADR, the round-1 and round-2 reviews, ADR 0125 (D7, D10) and ADR 0126 (D4, D11). From the request file I read item 2 and the shared wishes. I did not open the request's attachment folder.

Since round 2 only the ADR text changed: `git diff --stat b8980c67 HEAD` touches only `docs/adr/0130-*`. So the round-2 runs of `lib/` still hold.

Code read to check the round-2 fixes:

- Parts: `lib/parts.ts` (`partStep`, `partAttr`, `partsOn`, `withParts`), `lib/emit.ts:37-43`, `lib/core.ts:274-290`, `lib/pptx/image-band.ts:9`, `lib/pptx/selective.ts:47`.
- Public bands that already write parts: `lib/emit-gantt.ts:13` and `lib/emit-bowtie.ts:14`. Their definitions in `lib/bands/` have no `internal: true`.
- PPTX: `lib/pptx/parts-group.ts` (`assembleParts`, `partName`), `lib/pptx/svg-shapes.ts:20-30, 145-210`, `test/pptx-groups.test.ts:105-140, 267-273`.
- Lint: `lint-svg.ts` (coordinate-grid). Also `lib/spec-parts/r3.ts`, `test/spec.test.ts:770` and `lib/types/index.ts:47-69`.

I exported HEAD with `git archive` into a scratch folder and symlinked the main checkout's `node_modules` there, read-only. Then I reused round 2's mock generator, with three changes:

- the row height has no "− 4" (n3);
- normal day numbers carry no part (M1);
- the span's `partStep` part spans two weeks: a continuation segment with ◀ and a ▶ triangle on the first segment.

What I ran:

1. **`partStep` / `parsePart` / `partName` / `partAttr`** on the three steps D11 prescribes:
   - `partStep('off', 3, '休館')` → `off:#3|休館`, parsed as kind `off`, key `#3` (index), label `休館`;
   - `partName` → `off: 休館`;
   - `partAttr(false, …)` → `''`, and `partAttr(true, …)` → ` data-part="off:#3|休館"`.
   - `span` and `event` behave the same way.
2. **`svgShapesXml`** on the new mocks: width 940, one span lane, 3 and 6 chip lines, an event and "ほか 2 件" on the off day, and a span that starts on the off day and continues into the next week. I listed the groups, the shapes and their order.
3. **`lint-svg.ts --strict`** on the 6-chip-line mock: 0 errors.
4. **The catalog-wide invariance of `test/pptx-groups.test.ts:109`.** I converted with and without `data-part`, compared the shapes with the test's own normaliser, and did this for three mocks.
5. **Arithmetic** by hand (`canvasFontScale`, `stampLineH`, gs from round 2's `env` table):
   - the row-height formula and the two canvas figures;
   - the D5 and D6 pixel examples;
   - decisions 6 and 13;
   - the 15-row bound.

I changed nothing in the repo except this file.

**Privacy check.** 8cb7fa2c renames the files and edits the ADR. It adds no person, place or trip:
- the examples are still the fictional April 2031 ones;
- the commit message has only the title and the trailers.

The new number 0130 is not used on `origin/main` or any remote branch. The only nearby number is 0134, on `feat/site-keep-going`.

## Conclusion

**No Blocker. No Major. Two Minors, six Nits.**

Every round-2 finding is resolved. I found no new contradiction that would make an implementation that follows the ADR fail CI, lint or PPTX, or depart from the request or ADRs 0125 and 0126. The two Minors are a CI test the ADR does not mention (m1) and one grid gap left in the list (m2). Either can be fixed in a line, and the implementer would likely trip over both and fix them anyway.

Verdict: **ready for the owner's decisions**, after (or with) the two one-line fixes below.

### Round-2 fixes, checked

| Round 2 | Now | Verdict |
|---|---|---|
| M1 `data-part` format and opt-in | D11: `partAttr(partsOn(band), partStep('off' / 'span' / 'event', i, 名前))`. No parts on normal day numbers or cell lines | **Resolved.** See the notes after this table. |
| M2 hidden spans and "ほか" | D5 line 188-189, D6 line 208-209 and decision 13: a day that a hidden span passes always gets "ほか N 件". D4 line 170 counts that line among the chip lines | **Resolved.** See the notes after this table. N is left implicit (n1). |
| m1 mutation geometry | Test plan lines 426-427: "休みの日から始まる 5 マス以上の帯", one chip line, width 940. The PPTX check says the label "is the text of the `roundRect`" (437-438) | **Resolved** |
| m2 `ceil4` scope | D7 lines 236-238: gaps and paddings × gs then `ceil4`; line widths and triangle sizes × gs only | **Resolved** |
| m3 heading, weekday and list pitch | D7 lines 231-233: heading `ceil4(body line)`, weekday `ceil4(n) + 8`, the 12 gap, list pitch `ceil4(n)`, wrapped items × lines | **Resolved** for y. The list's x is still open (m2 below). |
| n1 baseline | D9-2 now says `inkBaseline`, centre + 0.375 em | Resolved |
| n2 six chips | D4 line 171 and test plan 421 (`maxPerDay: 6`) | Resolved: 6 × 16 + 5 × 4 = 116 ≤ 120 |
| n3 bottom padding | D4 line 173 has no "− 4", and the last chip line leaves a bottom 4 | Resolved. See the arithmetic notes after this table. |
| n4 stale numbers | D7 line 228 gives 34, 116.6 and 149.4. The test plan gives 228 and 1140 | Resolved |
| n5 "usually" | D11 lines 350-351 | Resolved. My 6-line mock shows the free-text case: `GROUP off: 休館` holds the fill and the texts `8` and `休館` |
| n6 chip outline | D4 line 167: `chipStroke ?? stroke`, `danger` dashed | Resolved |
| n7 28px boundary | D5 line 197: tests and the golden do not rely on it | Resolved |

**M1 notes (parts):**
- The grammar round-trips (run 1).
- The opt-in is the established path for a public band. `withParts` spreads `parts: true` onto every laid-out band, including a public band's `laid`, and `renderBandWith` hands that object to `def.emit`. `gantt` and `bowtie` are public bands, and their emitters read `partsOn(b)` exactly as D11 now says. Both PPTX paths go through `withParts`: `image-band.ts:9` and `selective.ts:47`.
- `test/pptx-groups.test.ts:267` (an ordinary SVG has no `data-part`) therefore holds.
- PPTX (run 2):
  - the span's segments in both weeks, with their triangles, become one group, `span: 春の合同合宿と見学会の週`;
  - the off group comes before the span group, so in PowerPoint the span stays drawn over the off fill;
  - the event chip on the off day comes after the off fill;
  - in the 3-line row the off box takes `8 | 休館 | ほか 2 件` as its text. "ほか" has no part, and a text with no part may go into any box (`fellow`). This is harmless.
  - Grouping did not reorder anything visibly.

**M2 notes (hidden spans):**
- The rule is internally consistent. Hidden spans count toward the day's total. So when the total is at most `maxPerDay`, events ≤ `maxPerDay` − hidden ≤ `maxPerDay` − 1. All events plus the "ほか" line then fit in `maxPerDay` lines, and the row-height bound (off name + `maxPerDay`) still holds.
- The 5-span test (line 417) now agrees with D6.

**n3 notes (row height):**
- At gs = 1 and note 14: the number row is 4 + 20 + 4, and each line is 24. The last chip's bottom is 4 above the row line.
- 1920×1080@20 (note 20, n = 28, gs 1.43, gap `ceil4(5.72)` = 8): 8 + 28 + 8 + 3 × 36 = **152**. 5 rows are **760**.
  - Heading `ceil4(28)` = 28 plus weekday row 28 + `ceil4(11.44)` = 40 makes 68, so the ADR's "約 80" is fine.
  - The total, about 828, is under 1022.
- 1280×720@24 (n = `ceil4(34)` = 36, gs 1.72, gap `ceil4(6.88)` = 8): 8 + 36 + 8 + 4 × 44 = **228** (1 lane + 3 chip lines). 5 rows are **1140**, against a usable 652, so it does not fit. Both figures in the test plan are right.
- Decision 6: 15 × (4 + 20 + 4 + 4 × 24) = 15 × 124 = 1860 plus the heading, so "約 1900" holds.
- Decision 13: 4 + 20 + 4 + 31 × 24 = 772, so "約 770" holds.

## Findings

### Major

None.

### Minor

**m1 D11 / D12 (U2) against `test/pptx-groups.test.ts:109-139`: the D11 parts deliberately change the PPTX conversion, but a CI test requires every catalog example to convert to the same shapes with or without parts. Only `combo` is exempt.**

What is wrong:
- The test is "with or without the parts, the converter puts the same texts in the same boxes … (every catalog example)". `ALLOWED_DIFFERENT` holds only `combo`.
- At U2, `calendar` joins `partCatalog()`, and its handler is `'image'`, so the test converts the calendar's catalog example both ways.
- D11's reason for the parts (round 1 M2) is exactly such a difference: a span that starts on an off day, in a week with one chip line, has its label in the `roundRect` with parts and outside it without.
- Run 4 with the test's own normaliser:

  | mock | result |
  |---|---|
  | span from the off day, 1 chip line | **DIFFERENT** |
  | 3 chip lines | SAME |
  | 6 chip lines | SAME |

- The D12 example as written (off 4/9, span 4/14-4/18) does not have that shape, so U2 passes today. But nothing in the ADR warns against it. The test plan pins exactly this shape for the U1 tests, so it is a natural one to copy into the catalog example or a later richer example. U2 would then fail CI with an assertion that does not point to the cause.

Fix: one line in D11 (or D12). Either:
- "add `calendar` to `ALLOWED_DIFFERENT` in `test/pptx-groups.test.ts`, with the ADR 0054 D3 reason (as for `combo`)"; or
- "keep the catalog example free of a span that starts on an off day in a one-chip-line week".

The first is more honest, because the difference is intended. List the test file in D10 if it is touched.

**m2 D6 lines 216-218 against D7 lines 231-233 and test plan line 412: the list's column x is not on the 4px grid, so number chips in the 2nd and 3rd columns are off it.**

What is wrong:
- D6 sets the column width to "一覧のいちばん長い項目", a measured text width such as 187.3, and the gap between columns to 24 × gs.
- D7 puts the list's y on the grid (12 gap, `ceil4(n)` pitch), but says nothing of its x.
- A chip in column k sits at x0 + k × (column width + gap), so for k ≥ 1 its x is generally not a multiple of 4.

Consequences:
- `lint-svg` still passes, because coordinate-grid needs only 70% and the table's lines dominate. I estimated about 92% even for a one-week, 40-item `labels: 'list'` case.
- But the test plan's "`rect` と `line` のすべての座標が 4 の倍数" fails on any figure whose list has two or more columns. At 940 an item of about 150px gives 3 columns, and the 440 golden's items of about 110px give 3 columns too.

Fix: in D7's grid list, add "the list's column width (`ceil4`) and the gap between columns (`ceil4(24 × gs)`)".

### Nit

**n1 D6 line 207: with hidden spans, which items are "the first `maxPerDay − 1`", and what N is, are left to inference.**
- A hidden span cannot be "written", so the first items must be events.
- N is "everything not written" (hidden spans plus events not shown).

Say both in a clause: "events come first; hidden spans are never written; N = hidden spans + events not shown". The arithmetic already works (see the M2 notes above).

**n2 D5 line 189: "その帯は図の下の一覧に、日付の範囲つきで載せる".**
- Which range: the whole span, or the hidden week's segment?
- Is it listed once when it is hidden in several weeks?
- If the same span is drawn with a number in other weeks, does the list entry keep that number?

Suggested reading: one entry per span, with its whole range, carrying its number if it has one.

**n3 D9-3 line 292: the `calendar-listed` example message counts two causes**, "名前がマスに入らない" and "1 日に入りきらない". A span hidden by the 3-lane cap is a third. Add "段に入らない帯 N 件", or fold it into the second, and say which.

**n4 D11: whether the list's number chips carry the event/span/off part is not said.**
- With the part, an event's group spans from its cell to the list (allowed, and `assembleParts` handles distance).
- Without it, the list chips stay loose.

Either is fine. Pick one so the PPTX golden is stable.

**n5 D11 against ADR 0125 D10 (line 322-326):**
- 0125 says which *attributes* `svg-shapes.ts` reads (anything else sends the band back to a picture) and bans `dominant-baseline` by name.
- 0130 constrains only the elements.

The baseline via `inkBaseline` avoids the trap already, and the PPTX test ("画像でなく図形") would catch a stray attribute. Still, one sentence keeps the two sister ADRs parallel: "attributes only from `KNOWN` in `svg-shapes.ts`; no `dominant-baseline`".

**n6 D1 line 82 / D8 line 257: "from から 93 日まで" can be read as `to − from ≤ 93` (94 days).**
- D2's "93 日は 13 週と 2 日" implies `to − from + 1 ≤ 93`.
- The 15-row bound holds either way: a 94-day period from a Saturday is 1 + 13 × 7 + 2 = 15 rows.

The error check needs one reading: say "両端を含めて 93 日".

## On the points asked

- **D11 `partAttr` / `partsOn` / `partStep` against `lib/parts.ts`, and how other public bands get `parts`:**
  - Correct. The grammar round-trips, and nothing is written unless `parts` is on.
  - Public bands get the flag from `withParts` on the laid-out figure, as `gantt` and `bowtie` already do.
  - In PPTX, the off and span groups are named, ordered and filled as intended.
  - One CI interaction is unstated (m1).
- **D5 / D6 hidden-span "ほか":**
  - Consistent across D4, D5, D6, decision 13 and the test plan.
  - The row bound holds.
  - The ordering and N are implicit (n1, n2).
- **D7 `ceil4` scope:** gaps and paddings are rounded to 4, while line widths and triangles are only scaled. The heading, the weekday row, the 12 gap and the list pitch are all on the grid in y. The list columns' x is not (m2).
- **Row height without "− 4", and the canvas figures:** 152 / 760 and 228 / 1140 are right, and so are decisions 6 (about 1900) and 13 (about 770).
- **Fresh pass:** no new Blocker or Major.
  - D10 matches the existing integration points: `r3`, `IN_NO_SPEC_YET`, the `Band` / `LaidOutBand` unions, `BAND_HANDLERS`.
  - `calendar` does not collide with any public name or spec `type`.
  - D12's `off` as one object with `check` doing the combinations is sound against `assemble`.
  - The request's points are all answered: one continuous table across months, wrapped spans with continuation marks, "ほか N 件" against an error (with a recommendation), `lang` for weekdays and months, and short chips plus a list at 440. The decision to split `days` into `events` / `off` is explained.
