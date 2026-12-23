# ADR 0127 review (Opus, round 3)

Target: docs/adr-slide-bullets @ 92a34f28 (`docs/adr/0127-slide-lists.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, rounds 1 and 2, and both "レビューで直したこと" tables (lines 398-421). I checked each round-2 fix against the code at this commit:

- Layout: `lib/deck-layout.ts`
  - `STYLE` 33-40, types 42-61, `LINE` 25, callouts 166-176
  - cover pitch 259-289, `planColumns` 319-343, `columnText` 346-359
  - `planCells` 375-405, `deckTexts` 408-432, `figureRooms` 611-616, `chooseColumns` 647-692
- Drawers:
  - `lib/present/slide-svg.ts` 27-48, 87-91
  - `lib/pptx/deck.ts` 87-108, 154-180, 262-280
  - `lib/pptx/xml.ts:13` (`WRAP_SLACK_PX`), and the repo's model of PowerPoint's exact spacing (`lib/pptx/shapes.ts:30-33`, `lib/pptx/table.ts:33-34`)
  - `lib/slides/read.ts:84`, `lib/slides/write.ts:60`, `:121-125` (Claude's slides, ADR 0122)
- Metrics: `lib/font-metrics.ts:161-168` (`textBox` rounds ascent and descent)
- Preparation: `lib/deck-prepare.ts`, `lib/deck-refs.ts` 88-110, `lib/deck-items.ts`, `lib/deck-sections.ts`, `lib/deck-question.ts`
- Callers and checks:
  - `lib/present/render-deck.ts` 62-172
  - `lib/pptx-deck-edge-core.ts` 50-187
  - `lib/deck-plan-node.ts` 28-107
  - `lib/deck-file.ts` 60-98, 140-167
  - `lib/deck-spec-core.ts` 155-175, 336-380
  - `lib/deck-rules.ts` 31-33, 146-200

I computed the font's box with the repo's own `textBox` (Noto Sans JP, the font on this machine) to check the baseline claim. I changed nothing except this file.

**Privacy check.** The names and careers in D9 are still marked 架空. Nothing new.

## Conclusion

**No Blocker. 1 Major, 3 Minor, 5 nit.**

Most round-2 fixes are correct:
- **M2**: `text` columns keep line 664-665's measure, and only `list` columns use the block bounds. D7's test is in place. Correct.
- **m1, m2, m3, m4, m6 and n1-n7** are applied as asked. The cited lines are right (`deck-prepare.ts:13`, `deck-spec-core.ts:160-162`/`:170`/`:172`/`:370`, `pptx/deck.ts:100`/`:160`/`:169`/`:273-274`, `deck-layout.ts:289`/`:690`, `render-deck.ts:101`/`:146-147`/`:172`, `pptx-deck-edge-core.ts:54`/`:145`/`:186`, `deck-plan-node.ts:73`/`:105`).

**`withLists` last (n3)** is safe:
- `withItems`, `withMaps`, `withQuestions` and `withTrails` never read a column's or cell's `text`.
- Map and "here" slides refuse `columns` and `cells` (`deck-sections.ts:95`).
- None of these steps adds or removes slides, so `written.slides[i]` still lines up with the prepared `slides[i]` in `deckFindings`.
- `withRefs` resolves every string through `mapStrings` (`deck-refs.ts:97-100`), so the `list` strings are resolved before `withLists` reads them.
- Nothing validates the prepared deck again. `validateDeck` runs only on the written deck (`deck-load.ts:10`, the Edge `services.validate(input)`). So a plain `text` over 600 characters, or "text and list both present", can never be reported against the author.

**Reading `list` from the prepared deck (m4)** is consistent with the code:
- Every caller passes the prepared deck as the first argument and the written deck as the third (`render-deck.ts:172`, `pptx-deck-edge-core.ts:54`/`:186`, `deck-plan-node.ts:105`, where the local `written` is `loaded.deck`, the prepared deck per `deck-file.ts:166`).
- `written` defaults to `deck`, and `withLists` keeps `list`. A caller that leaves `written` out still skips `list` holders for `deck-text-wall`.
- The D30, `deck-chart-no-message` and `text-two-sentences` readers behave as D4.1 says.

**`ColumnPlace.text: Block[]`.** The only reader outside the drawers is `chooseColumns` (`deck-layout.ts:664-665`). It needs a `kind === 'text'` narrowing on the unchanged `text` branch, which is trivial.

**The round-2 M1 fix (same `y`, same `pitch` for the unit box) is not correct.** It holds only on a drawer whose baseline is a fixed fraction of the pitch. Of the three drawers the ADR names:
- one (Claude's slides) is not such a drawer;
- one (the SVG) is only close to it;
- the third (PowerPoint) has been measured only at a pitch of about 1.3 × size.

See M1. The emphasis band that hugs its text adds one PowerPoint wrapping risk (m1).

## Findings

### Major

**M1 D4.4 (lines 205-209), decision 6 (lines 388-390): one shared 52px pitch does not put the 19px unit on the number's baseline. Claude's slides are off by about 9px and the SVG by about 1px. Give each box its own pitch and offset the unit's `y`.**

The ADR claims that every drawer puts the baseline at `y + pitch · a/(a+d)`, so the ratio is independent of size. That is true of none of the drawers exactly, and false for one of them:

1. **Claude's slides (ADR 0122), which D4 lists as an output.**
   - They read `spcPts` back as a px pitch (`lib/slides/read.ts:84`) and write it as CSS `line-height: <pitch>px` with the run's `font-size` (`lib/slides/write.ts:60`, `:125`).
   - CSS uses half-leading: baseline = top + (L − (A+D))/2 + A. This is not proportional to L.
   - With Noto Sans JP (ascender 1.16 em, descender 0.288 em) and L = 52:
     - number, 40px: (52 − 57.9)/2 + 46.4 = **43.4**;
     - unit, 19px: (52 − 27.5)/2 + 22.0 = **34.3**.
   - So the unit floats about 9px above the number's baseline, about halfway up the digits. This is the "PowerPoint と HTML で同じ基準線" promise of decision 6, broken in the one output that is HTML.
2. **The slide SVG** (`slide-svg.ts:33-34`) takes `a` and `d` from `textBox`, which rounds each to a whole pixel (`font-metrics.ts:166-167`). So the ratio depends on the size. Computed with the repo's `textBox`:
   - 40px: 46/(46+12) = 0.7931, so the baseline is at y + 41.24;
   - 19px: 22/(22+5) = 0.8148, so the baseline is at y + 42.37.
   - The unit sits 1.1px low. That is small, but it is not "仕組みとしてそろう".
3. **PowerPoint.** The repo's model is "the baseline sits ~0.8 of the pitch below the line's top" (`pptx/shapes.ts:30-31`, `pptx/table.ts:33`). It was measured on real PowerPoint, but every text in the code base has pitch ≈ 1.2-1.3 × size (`LINE`, `COVER.title.line`).
   - A 19px run in a 52px exact line (2.7 × size) has never been checked.
   - If PowerPoint puts the whole surplus above the ascent, as LibreOffice's fixed line spacing does, the unit lands about 6px low.

Fix: stay in the regime that all three drawers already agree on, pitch ≈ 1.3 × size.
- Give the unit box its own ordinary pitch: `textBlock` at 19px, so `pitch = round(19 · LINE) = 25`.
- Set `y_unit = y_number + 0.8 · (pitch_number − pitch_unit)`. 0.8 is the repo's existing PowerPoint constant, so no font metrics enter the layout, which was round 2's objection.
- Check, with Noto Sans JP, how far the unit lands from the number's baseline (the number's pitch is 52, so `y_unit = y_number + 21.6`):

  | Drawer | Unit's offset from the number's baseline |
  |---|---|
  | SVG | +0.7px |
  | Claude's slides (CSS) | −1.0px |
  | PowerPoint (0.8 model) | 0 |

- Rewrite D4.4's third bullet and decision 6 to match. Replace the mutation at line 353 with "単位の `y` の 0.8 の差を落とす".
- Add a test that draws one stat tile through SVG and through `.pptx` → `read` → `write`, and asserts the two baselines within 1.5px in each.

### Minor

**m1 D3 (line 145): the emphasis band that hugs its text makes a one-line emphasis wrap in PowerPoint when the viewer's font is a little wider. Keep the band's text from wrapping again.**
- In the SVG the hugging band is exact. In PowerPoint, the text box is `b.width + WRAP_SLACK_PX` (10px, `pptx/xml.ts:13`) wide with `wrap="square"` (`pptx/deck.ts:96-100`).
- Today a short column line sits in a box as wide as the column, so a slightly wider font never wraps it.
- With a box that hugs the text, every emphasis line is "full": a font 3% wider (the CLI measures Noto, and a viewer may substitute) wraps the last word.
- The band rect is one line tall, so the second line spills out under the band, over the next item.
- Fix: for a band whose text fits on one line, set the text block's `wrap: 'none'`. The field exists, and the cover and the source use it already (`deck-layout.ts:59`). Then only the rect hugs. A wrapped emphasis (column-wide) keeps `square`.
- Say this in D3 or D4.

**m2 D6 (line 244): `deck-list-stat-text` warns (a "fix this" severity) on ordinary stats.**
- "数字で始まらない" flags `+15%`, `−3 割`, `¥3億`, `$5M`, `約 200`, `No.1`, `〜2020`. These are common in the very slides the ADR targets: KPI, results.
- Fix: test for a digit **anywhere** in the stat (`/[0-9０-９]/`), not at its start. This still refuses 「多数」「十分」「一流」, which is the rule's purpose.
- Alternatively, allow a leading sign, currency or 「約」.
- Add the boundary examples to the test plan.

**m3 D4.4 and the test plan: the stat tile's baseline claim has no test that reaches the third drawer.**
- The test plan's renderer test compares SVG and PowerPoint coordinates (line 349). Those agree by construction, so the test cannot fail for the reason M1 describes.
- Fix: add Claude's slides (`.pptx` → `lib/slides/read.ts` → `write.ts`) to the "描き手" test for the stat tile, as in M1. Also add the `roundRect` and `a:ln` check that line 214 already promises for the flow and chip boxes.

### nit

- **n1** D4.5 (line 210): the emphasis band is two rects (fill and 4px bar), as a callout is (`callout box`/`callout bar`, `deck-layout.ts:171-172`). Only `list band` is named. Add `list bar`. Say which of the chip and flow rect and text take `list chip`/`list flow`, for example `list chip` for the rect and `list chip text` for the text.
- **n2** D6 (line 253): `text-two-sentences` names only `…list[k].head` / `.text`. A string item's path is `…list[k]`, and a `sub` line's is `…list[k].sub[m]`. Say whether those are checked.
- **n3** D6: the length rules count on the prepared `list`, which still holds the leading `・`/`- ` that D1 strips before drawing. Count after the same strip, or "62 字" is one more than what is drawn.
- **n4** D3 (lines 152-153): "同じ中身を `text` から `list` に移しても背が伸びない" holds for `・` lines only. A plain `text` line (no bullet) becomes a string item drawn *with* `・` and its indent, so it can wrap one line more. Say "`・` の行どうしは".
- **n5** D5 (line 228): "いちばん幅の広い候補" is ambiguous with two `list` columns that both fail: [3,1] is widest for column 0, [1,3] for column 1. Say "for each column that fails in every candidate, the item it fails at in the candidate that gives that column the largest share".

## Round-2 fixes: verdict

| Round 2 | Verdict |
|---|---|
| M1 | Not correct. Same pitch does not hold across the drawers: about 9px in Claude's slides, 1px in the SVG, and unmeasured in PowerPoint at 2.7 × size (M1). Own pitch with the 0.8 offset fixes it |
| M2 | Correct |
| m1 | Correct |
| m2 | Correct. The candidate rule needs a word for two failing columns (n5) |
| m3 | Correct |
| m4 | Correct, checked against all four callers and the `written` default |
| m5 | Correct as a design. PowerPoint needs `wrap: 'none'` for a one-line band (m1) |
| m6 | Correct. The "背が伸びない" sentence is for `・` lines only (n4) |
| n1-n7 | Applied. n3 (`withLists` last) checked: no step in between reads column text |

## Owner decisions: comments

- 1-5, 7, 8: no change. Agree.
- 6: agree with the small unit on the number's baseline. Implement it as in M1 (own pitch, 0.8 offset), not as one shared pitch.
