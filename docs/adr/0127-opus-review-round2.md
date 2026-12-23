# ADR 0127 review (Opus, round 2)

Target: docs/adr-slide-bullets @ 18409b69 (`docs/adr/0127-slide-lists.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, the round-1 review, and the ADR's table "レビューで直したこと(1 巡目)" (lines 371-388). I checked each fix against the code at this commit:

- Layout: `lib/deck-layout.ts`
  - types 53-61, `textBlock` 125-126, callouts 166-173
  - `planColumns` 319-343, `columnText` 346-359, `planCells` 375-405, `deckTexts` 408-432
  - `figureRooms` 611-616, `chooseColumns` 647-692
- Measuring and wrapping: `lib/wrap.ts` 78-80, 288-319, 344; `lib/atoms.ts` 33-37
- Drawing:
  - `lib/present/slide-svg.ts` 27-48, 78, 87-91
  - `lib/pptx/deck.ts` 19, 87-108, 154-180, 262-280
  - `lib/slides/read.ts` 59, 77-84, 173-179
- Callers:
  - `lib/present/render-deck.ts` 62-172
  - `lib/pptx-deck-edge-core.ts` 50-187
  - `lib/deck-plan-node.ts` 28-107
- Spec and checks:
  - `lib/deck-spec-core.ts` 5, 82-96, 166-207, 236-268, 307-318, 348-380
  - `lib/spec-kit.ts` 80, `lib/spec-validation.ts` 5, 81
  - `lib/deck-file.ts` 89-98, 150-167, `lib/deck-prepare.ts`
  - `lib/deck-rules.ts` 9-19, 146-200, `lib/rule-ids.ts` 29-31

I ran no repository code. I changed nothing except this file.

**Privacy check.** The fictional names and careers are still marked 架空 (lines 266, 272). Nothing new to report.

## Conclusion

**No Blocker. 2 Major, 6 Minor, 7 nit.**

Most round-1 fixes are correct:
- **M1**: D6 reads the written deck, and `deck-text-wall` skips `list` holders. The three call sites at lines 165-166 are right.
- **M2**: all six places are now named, with correct lines (`deck-file.ts:95-96`/`:157`, `deck-spec-core.ts:202`/`:253`/`:242`/`:266`/`:84-95`/`:370`, `slideIssues` `:273-274`, kinds `:174`/`:101`, `DeckColumnIn` `:19`, `DECK_RULE_IDS`).
- `withAreaColumns` runs on the prepared deck, so `rowShares`' `cells[k]?.text !== undefined` (`deck-spec-core.ts:356`) sees the stand-in text, as D4.1 says.
- **m3, m6–m9 and n1–n6** are applied.

`ColumnPlace.text: Block[]` is safe for its readers:
- `slide-svg.ts:78` already calls `blockSvg`, and `pptx/deck.ts:175` already calls `blockShape`.
- The two tests that read it use only `name`, `x` and `y` (`test/deck-columns.test.ts:61-62`, `test/deck-areas.test.ts:96`).

Two of the fixes are not yet correct:
- The unit box formula of M3 needs the font's ascent and descent, which the pure layout does not have. A simpler layout needs no metrics at all (M1 below).
- The `contentBottom` of M2.6 is *not* the same value as today's expression for every text column, so `chooseColumns` can pick different shares for a deck with no `list`. That breaks D7's byte-identical promise (M2 below).

The recording `TextWidth` plan (round-1 M4) is sound in principle. On the CLI, every recorded string is split by `splitAtoms` (`render-deck.ts:77`, `deck-plan-node.ts:45`), and `textWidth` measures by the same atoms (`atoms.ts:33-37`), so recording whole strings or atoms both work. Three conditions are still missing; they are m1.

## Findings

### Major

**M1 D4.4 (lines 187-189), decision 6 (lines 364-366): the unit box's `y` uses `a / (a + d)`, but the layout cannot know it. Give the unit box the number's pitch instead.**

What is wrong:
- `a` and `d` come from the font. Only the drawer has them: `textSvg` measures `box('あ', …)` at render time (`lib/present/slide-svg.ts:33-34`).
- The layout is pure. It receives only `TextWidth = (text, size, bold) => number` (`lib/deck-layout.ts:42`), and nothing in `deck-layout.ts` reads an ascent.
- PowerPoint takes the ratio from whatever font it draws with, and the configured fonts differ between the CLI and the Worker.

Doing D4.4 as written forces one of two things:
- widen the measuring port on all three paths;
- hard-code a ratio, which brings back the baseline mismatch M3 removed.

Fix: needs no metrics, and already has a precedent.
- Make the unit `TextBlock` `{size: 19, pitch: <the number's pitch, 52>, y: <the number's y>}`.
- `TextBlock.pitch` is a field, not derived. The cover already sets its own pitch (`lib/deck-layout.ts:289`).
- Both drawers place the baseline at `y + pitch · r`, where `r = a/(a+d)` does not depend on the size (both runs bold, same font). So the two baselines meet by construction:
  - the SVG at `slide-svg.ts:33-34`;
  - PowerPoint by `spcPts` = pitch at `pptx/deck.ts:100`.
- Rewrite:
  - D4.4's third bullet: "単位の箱は数字の箱と同じ `y` と `pitch`(52)で、大きさだけ 19";
  - decision 6's sentence the same way.
- The mutation in the test plan (line 329, "単位の箱の `y` の式から基準線の比を落とす") becomes "単位の箱の `pitch` を 19px のものに戻す".

**M2 D4.2 (line 172), D7 (lines 241-244): `contentBottom` is not "今の段の文字では同じ値". `chooseColumns` can then choose other shares for a deck without `list`.**

What is wrong:
- Today `chooseColumns` measures a text column as `last.y + last.lines.length·last.pitch − text[0].y` (`lib/deck-layout.ts:664-665`): from the first *block* to the end of the last *block*.
- `columnText` returns `bottom = yy − 4` (`:358`). Each blank paragraph adds `pitch/2` to `yy` with no block (`:350`).
- So the values differ when the text has blank lines at either end.
  - A trailing blank line (`"・a\n・b\n"`) makes `bottom` 13px below the last block.
  - A leading one makes `text[0].y` 13px below `contentTop`.
  - Whitespace-only text has no block, so `used` is 0 today.
- The text schema allows `\n` (`spec-kit.ts:80`; `withoutBreaks` flattens column text, `deck-spec-core.ts:315`). An LLM writing `"…\n"` is ordinary input.
- A different `used` changes `empty`, and the comparison `cand.empty < best.empty − 1` (`:687`) can then pick another share. So a deck with no `list` changes its layout.
- D7's planned test compares `ColumnPlace` "except `contentBottom`". It would not see this, because the difference shows only in the chosen shares.

Fix:
- Define the measure from blocks, not from the cursor:
  - `contentTop` = the least `y` of the column's blocks;
  - `contentBottom` = the greatest bottom (`y + lines·pitch + 2·inset.y` for text, `y + h` for a rect);
  - zero when there are no blocks.
  - For `text` columns this equals line 665 exactly; for `list` columns it covers band rects too.
- Alternatively keep line 665 for `text` columns and use `contentBottom` only for `list`.
- Add to D7's tests: `chooseColumns` on two text columns with a leading and a trailing blank line picks the same shares as on `main`.

### Minor

**m1 D4.3 (lines 176-181): the recording plan needs three conditions to be complete as claimed ("漏れない").**

The three conditions:
1. **No early exit.** `columnList` must lay out every item even after one does not fit (the one that becomes `noRoomItem`). At the recording width the dummy widths are not the real ones: an item may "not fit" while recording and fit when laid out for real. If the layout stops there, the following items are never recorded.
2. **The recording width.** "決まった幅" is not given. Use one that never breaks a word: `Infinity`, or the widest column, `SLIDE_W − 2·MARGIN_X`.
3. **Overlong words.** `wrapStyledAtoms` cuts a unit wider than the line into grapheme pieces and measures those (`lib/wrap.ts:80`, `:288-319`). Those pieces depend on the width, so no single recording run can collect them.
   - This gap already exists for `text` today: `deckTexts` registers only the paragraph's atoms (`deck-layout.ts:421`).
   - So the "throw on any unregistered atom" test holds for D9's examples, but not for, say, a long URL in a `text` row.
   - Either register every grapheme of each atom longer than one character (cheap, and it closes the gap for `text` too), or say in D4.3 that the gap is the same one `text` has.

**m2 D5 (lines 205-207): `noRoomItem` has no way to reach two of its three reporters.**
- `slideIssues` reads `PlannedSlide.columns[j]`, built at `pptx/deck.ts:160`/`:169` as `{scale, minTextPt, noRoom}`. Without `noRoomItem` there, `pptx-deck`, the Worker and MCP cannot say `…list[k]`.
- `chooseColumns` returns only `{ok: false, why}` (`deck-layout.ts:690`). Its callers write it at `slides[i].columns` (`render-deck.ts:101`, `deck-plan-node.ts:73`, `pptx-deck-edge-core.ts:145`).
- Not specified: which item to name when every candidate fails. Name the one that fails at the widest candidate, since narrower ones fail more.
- Fix: in D4.2/D8:
  - add `noRoomItem` to `PlannedSlide.columns[]`;
  - make the failure `{ok: false, why, column?: number, item?: number}`;
  - say which candidate it comes from.

**m3 D2 (lines 113-117): "スキーマの文より先に `deckIssues` で調べ" is not how validation runs. The author gets both messages.**
- `deckIssues` puts the schema's issues in first (`validateAgainst(SHAPE, flat)`, `deck-spec-core.ts:172`) and appends its own after. Nothing runs "first" or replaces anything.
- With the branch order of D2, `{stat, when}` is matched by the `stat` branch, whose `additionalProperties: false` (`spec-kit.ts:82`) reports `…list[3].when` as not allowed. D2's own "has both stat and when" then follows it.
- Fix: say that schema issues under `…list[k]` are dropped when `deckIssues` reports a kind error for that same item. Filter them as `stringCalloutIssues` does with callout issues (`:160-162`, `:172`).
- Test: exactly one issue for a two-kind item.

**m4 D4.1 (lines 165-167), D6 (line 211): reading the *written* deck means `{ref:…}` is not resolved, so lengths and digits are counted on the reference token.**
- `deck-list-long`, `deck-list-emphasis-long`, `deck-list-stat-text` and `deck-text-wall` would count `{ref:…}` (ADR 0111) as written.
  - A `stat` of `{ref:…}` has no digit, so it warns.
  - A line's length is the token's, not the page text's.
- `deckIssues` itself checks lengths on `replaceRefs(written)` (`deck-spec-core.ts:170`), so the two places would disagree.
- Fix, simpler than the written deck:
  - read `list` from the *prepared* deck. `withLists` keeps `list`, and `withRefs` has resolved it there.
  - use the written deck only to decide whether a holder has `list` (for `deck-text-wall`): `written.slides[i].columns[j].list !== undefined`.

**m5 D3 (line 134): in a full-width cell, the emphasis band is drawn the same as a callout. Only the text size differs.**
- The band's style is the callout's:
  - fill `EEF4FB`, a 4px bar `1F5FA8`, padding 16/8, text `1A2A3A` bold;
  - the callout is drawn at `deck-layout.ts:171-173`, its style at `:38`.
- The ADR's distinction is "置き場所と大きさ". In example 2 (`areas: ["main"]`, line 288) the cell is the full content width:
  - its last item, the emphasis band, sits at `x = MARGIN_X` with the callouts' exact width;
  - if the slide has callouts, it lies directly above one;
  - the two then differ only by 19px against 16px text.
- The band itself stays (the owner asked for a coloured band). It just needs one visible difference from a callout. Owner's choice, recommended order:
  - (a) the band hugs its text (width = text + padding), not the column;
  - (b) no left bar, the fill only;
  - (c) a `deck-list-emphasis-callout` info finding when a slide has both.
- State the choice in D3. The text "置き場所で見分けられる" is not true for a full-width cell.

**m6 D1 (line 89), D3 (line 130): string items are unclear twice.**
1. **Numbers.** `numbered` numbers "行の項目だけ". D2's table calls a string "行(文字列)", but D3 draws it with `・` like `columnText`. Whether `"手順 1"` in a `numbered: true` list gets a number is undefined. Say "文字列の項目も行の項目として番号を振る" (the natural reading).
2. **Spacing.** "今の `columnText` の 1 行と同じ" holds for one row, not for a list of them. `columnText` puts 4px between paragraphs (`:356`), and D3 puts 10px between items (line 141).
   - So a `list` of plain strings is taller than the same `text`. An author who converts 10 lines gets 60px more and may get "does not fit".
   - Either keep 4px between consecutive string items, or say that strings are spaced as items, not as `text`'s lines.

### nit

- **n1** Line 184: the drawers already call `blockSvg`/`blockShape` for column text (`slide-svg.ts:78`, `pptx/deck.ts:175`). "呼ぶ関数を替えるだけ" is "変えなくてよい".
- **n2** Line 221: counting kanji numerals as numbers makes `deck-list-stat-text` pass 「十分」「一流」「万全」. Require the stat to *start* with a digit or kanji numeral, or keep kanji out and say so.
- **n3** Line 158: "`withRefs` の後" puts `withLists` before `withItems`/`withMaps`/`withQuestions`/`withTrails` (`deck-prepare.ts:13`). Put it last, before `withPageNumbers`, so a slide that a later step makes or rewrites still gets its plain text.
- **n4** Line 173: `figureRooms` blanks text for non-grid columns on purpose (`text: s.grid ? c.text : ''`, `deck-layout.ts:613`). Pass `list` only when `s.grid` is set, the same way. Otherwise every call lays out each list for nothing.
- **n5** D3 line 136 and D4.4: the gap between the number and the unit is not given. The sample (line 149) shows 「120 社」 with a space, while `x = 数字の x + 数字の幅` gives none. Give the gap in px, or none.
- **n6** D3 line 138: flow boxes are only fill `EEF4FB` on white, about 1.1:1 against the page. They nearly vanish on a projector. Give them the chips' 1px stroke too (U2 brings `stroke` anyway).
- **n7** D2: list strings cannot hold a line break. The control-character check refuses it (`spec-validation.ts:5`), because `withoutBreaks` flattens only `text` (`deck-spec-core.ts:315`). That is the right behaviour; say it in D2 so the implementer does not extend `withoutBreaks`. Also, `deck-file.ts:155` has a local `const list` beside the one n6 of round 1 named (same trap).

## Round-1 fixes: verdict

| Round 1 | Verdict |
|---|---|
| M1 | Correct. Reading `list` should move to the prepared deck (m4) |
| M2 | Correct and complete for the six items; `noRoomItem` plumbing is missing (m2) |
| M3 | The direction is right; the formula cannot be computed in the layout (M1). Same pitch fixes it |
| M4 | Sound; needs no early exit, a stated width, and the overlong-word note (m1) |
| m1 | Branch order right; "先に" is not how it runs (m3) |
| m2 | Partly (m2) |
| m3, m4, m6–m9 | Correct (m6 adds string numbering) |
| m5 | Size stated, `callouts` reason stated; in a full-width cell the two bands look the same (m5) |
| n1–n6 | Applied |

## Owner decisions: comments

- 1–5 and 7: no change from round 1. Agree.
- 6: agree. Implement it as in M1 above (same `y` and `pitch`); it is then exact on both drawers with no new port.
- New (m5): how the emphasis band differs from a callout. Recommend (a), a band that hugs its text.
