# ADR 0127 review (Opus, round 1)

Target: docs/adr-slide-bullets @ 841e27e1 (`docs/adr/0127-slide-lists.md`, base `origin/main` b8980c67)

## Method

I read `AGENTS.md`, the ADR, ADR 0095 (C3–C6, O1, O2, O10, D9), ADR 0003 §1, and ADR 0110's schema (`lib/deck-items.ts`). I then checked the ADR's claims against the code at this commit:

- Layout: `lib/deck-layout.ts` (types 53-61, `columnText` 346-359, `planColumns` 319-343, `planCells` 375-405, `deckTexts` 408-432, `figureRooms` 611-616, `chooseColumns` 647-692)
- Drawing: `lib/present/slide-svg.ts` (all), `lib/pptx/deck.ts` 19-20, 87-108, 154-180, 262-280, `lib/present/svg-allow.ts` 19-45
- Spec and pipeline:
  - `lib/deck-spec-core.ts`: schema 74-112, `deckIssues` 167-207, `areaIssues` 234-268, `withoutBreaks` 307-318, `rowShares` 225-231, `withAreaColumns` 348-359, `cellPaths` 365-380
  - `lib/deck-prepare.ts`, `lib/deck-refs.ts`, `lib/deck-file.ts` 33-100 and 138-167, `lib/spec-validation.ts` 61-84
- Callers: `lib/present/render-deck.ts` (all), `lib/pptx-deck-edge-core.ts` 40-187, `lib/deck-plan-node.ts` 28-107
- Rules: `lib/deck-rules.ts` (all), `lib/rule-ids.ts` 28-31
- PPTX reader: `lib/slides/read.ts` 59-90 and 160-180

I ran no repository code. I changed nothing except this file.

**Privacy check.** The ADR names no session, person, customer or project. 「青木 遥」 is marked 架空 at both places it appears (lines 227, 233). The careers, companies and numbers in D9 are generic inventions. The qualifications (中小企業診断士, 統計検定, QC 検定) are public, generic names, not tied to anyone. The commit message carries only the standard trailers. Nothing to report.

## Conclusion

**No Blocker. 4 Major, 9 Minor, 6 nit.**

The overall shape is right:
- a structured `list` beside `figure` / `text`, with no string notation;
- opt-in per column, so the existing `text` path is untouched;
- one `Block` list drawn by the two existing drawers;
- rules that count only characters and items, as ADR 0095 C4 requires.

Most file:line claims check out:
- `columnText`, `BULLET` 88, `deckTexts` 408 / 421, `MIN_COLUMNS` 23, the schema text 85 / 95, the message 202;
- the `c.text === undefined` sites, the four `ColumnIn` builders, `withAreaColumns` running after `prepareDeck` on all three paths;
- `withRefs` walking every string (`lib/deck-refs.ts:29-39`), and `read.ts` reading `roundRect` (177) and per-run `sz` (77).

`rx`, `stroke` and `stroke-width` are already on the slide SVG allowlist (`lib/present/svg-allow.ts:24,31`), so D4's SVG side needs no allowlist change.

The ADR is not ready to approve, for four reasons:
- The "put a plain `text` in" trick in D4.1 makes the new `deck-text-wall` rule fire on every long `list`. It also makes the existing error paths and messages name a `.text` the author never wrote (M1, M2).
- D8 misses several places that must change. The loader's stand-in for `.ts` figures would report the wrong error (M2).
- `Run.size` puts mixed sizes on one PowerPoint line, which is the one thing the HTML/PNG/PPTX parity cannot test. The ADR's own fallback avoids it and should be the design (M3).
- The measuring list in D4.3 is incomplete. A missing entry silently desynchronises the CLI/`serve` layout from the Worker/MCP layout (M4).

## Findings

### Major

**M1 D6 (line 195), D4.1 (lines 147-152): `deck-text-wall` fires on every `list` column, because `deckFindings` reads the prepared deck, which D4.1 gives a `text`.**

What is wrong:
- `deckFindings(deck, accept, written)` is called with the *prepared* deck on every path:
  - `lib/present/render-deck.ts:172` (`loaded.deck` = `prepareDeck(...)`, `lib/deck-file.ts:166`);
  - `lib/pptx-deck-edge-core.ts:54` and `:186` (`prepared`);
  - `lib/deck-plan-node.ts:105` (`written` there is the prepared `loaded.deck`).
- D4.1 makes `withLists` put a plain `text` on every `list` column, with one line per item and lines like 「・見出し: 説明」 up to 40 + 2 + 120 characters.
- So with D6 as written, `deck-text-wall` (7 non-empty lines, or a line over 60 characters) fires on:
  - any `list` of 7 or more items, doubling `deck-list-many`;
  - any row whose head + text is over about 58 characters.
- Its message then tells the author to switch to `list`, which they already did.
- The same applies to any future rule that reads `h.text` (`lib/deck-rules.ts:164-165`).

Fix:
- In D6, say that `deck-text-wall` and the `deck-list-*` rules judge by the *written* holder: `written.slides[i].columns[j]` / `.cells[k]`, the third argument `deckFindings` already receives. Equivalently: `deck-text-wall` skips holders that have `list`.
- Say which existing rules *should* see the plain text, and that this is intended:
  - D30 term variants (`:165`);
  - `deck-chart-no-message` (`:171`): a `list` column then counts as "文の段", consistent with ADR 0095 O2.
- Add a test: a 7-item `list` gives `deck-list-many` once and no `deck-text-wall`.

**M2 D8 (lines 209-223): places that must change are missing, and two of them would report wrong errors.**

1. `lib/deck-file.ts:95-96`: for a column or cell whose figure is a `.ts` file, the loader checks a stand-in `{...c, text: '-'}`.
   - A column written as `{figure: "x.ts", list: [...]}` is then validated as text + list. D2's new check says "has both text and list", about a `text` the author never wrote.
   - `lib/deck-file.ts:157` reports "has both figure and text" only for `text`, so figure + list through a `.ts` file is never reported as such.
   - Fix: list `deck-file.ts` in D8. Make the stand-in skip columns that have `list`, and make `:157` also report `list` ("has both figure and list: write one of them").
2. Validation: `deckIssues` at `lib/deck-spec-core.ts:202` and `:253` is `has('figure') === has('text')`. A list-only column is refused as "needs a figure or text".
   - D2 shows only the new text + list message.
   - Fix: state the three-way rule: exactly one of `figure` / `text` / `list`; message "needs a figure, text or list". List both lines. Also update `areaIssues`' messages "one entry {area, figure | text}" (`:242`, `:266`), and the schema descriptions "Write either figure or text" (`:84-85`, `:94-95`).
3. Error path and message when a list does not fit:
   - The `noRoom` message is produced in two places: `lib/present/render-deck.ts:146-147` (cited by D5) and `slideIssues` in `lib/pptx/deck.ts:273-274` (not cited), which `pptx-deck`, the Worker and MCP use.
   - Both put the error at `slides[i].columns[j].text`. After D4.1 every `list` column has `text`, so a list that does not fit is reported at `.text`, a field the author did not write.
   - The kind passed to `slideIssues` is `'figure' | 'text'`, built from `c.text === undefined` (`lib/pptx-deck-edge-core.ts:174`, `lib/deck-plan-node.ts:101`). Add `'list'` there.
   - `cellPaths` rewords only messages that start with `the text does not fit the column` (`lib/deck-spec-core.ts:370`). D5's new wording must keep that start or extend the regex, otherwise cell messages keep saying "column".
4. `lib/pptx/deck.ts:19`: `DeckColumnIn` needs `list` (and `numbered`) for `planColumnSlide` (`:155`) to pass it on. D8 lists `pptx/deck.ts` only for `roundRect` / `a:ln` / `sz`.
5. `lib/rule-ids.ts:29-31` `DECK_RULE_IDS`: a second registry of deck rule ids, used to validate `accept`. Without the new ids, `accept: {"deck-list-many": …}` in a config is an unknown id. The skill text `skills/svg-diagram/references/workflow.md:26` lists the deck rules too (ADR 0095 C3).
6. `chooseColumns` (`lib/deck-layout.ts:664-665`) reads `last.lines.length * last.pitch` of the column's last block.
   - Once `ColumnPlace.text` is `Block[]`, that last block can be a chip's or a flow's `RectBlock`. The code then does not compile, or with a cast throws.
   - D4.2 says `chooseColumns` only needs `list` passed in, which is not enough. Example 3 (two `list` columns, shares left to choice) goes through exactly this code.
   - Fix: have `columnText` / `columnList` return `bottom` (they already do) and keep it on `ColumnPlace` (e.g. `contentBottom`), and use that in `chooseColumns` instead of the last block.

**M3 D4.4 (lines 163-166), decision 6: per-run `size` on one PowerPoint line is untestable for parity. Make the ADR's fallback (separate `TextBlock`s) the design and drop `Run.size`.**

What is wrong:
- Today the SVG baseline is placed by the same rule PowerPoint uses for exact line spacing: `base = top + pitch · ascent / (ascent + descent)`, a comment at `lib/present/slide-svg.ts:33`. This holds because every `TextBlock` has one `size` and one `pitch` (`lib/pptx/deck.ts:100`, `spcPts` = pitch).
- With a 40px run and a 19px run in one block:
  - `pitch` comes from `TextBlock.size`, so the block's `size` must be the largest run's. The ADR does not say this.
  - The SVG x-advance (`slide-svg.ts:37,42`) and `<text font-size>` (`:41`) must switch to the run's size.
  - Where PowerPoint puts the shared baseline of mixed runs under exact spacing is not specified anywhere in this repo.
- The verification proposed is "LibreOffice の描画で確かめる". LibreOffice is not PowerPoint, and its exact-spacing layout differs from PowerPoint's. The PPTX golden (`examples/out/pptx-golden.json`) compares structure, not pixels. So a mismatch would ship unseen.
- The fallback the ADR already describes needs no new `Run` field and stays inside the guarantee that already holds:
  - the unit is its own 19px `TextBlock`;
  - its `y` is `y_stat + (pitch40 − pitch19) · a/(a+d)`;
  - its `x` is `x_stat + width(stat, 40, bold)`.

Fix:
- Replace D4.4's third bullet with the separate-block layout and the formula above.
- Drop `Run.size` from D4, D8 and decision 6. Decision 6 then becomes only "unit smaller than the number: yes / no".
- Block widening is then two changes (`ColumnPlace.text: Block[]`, `RectBlock.radius/stroke`), which also matches the heading of D4 ("2 か所だけ").

**M4 D4.3 (line 157): the list of measured texts is incomplete, and a gap makes the CLI/`serve` layout differ from the Worker/MCP layout without any error.**

What is wrong:
- On the CLI and `serve`, an atom not registered by `deckTexts` is measured as `atom.length * size` (`lib/present/render-deck.ts:79`, `lib/deck-plan-node.ts:47`), with no error.
- The Worker measures every call directly (`lib/pptx-deck-edge-core.ts:74`).
- So any text the list layout measures but `deckTexts` forgets is placed differently by `pptx-deck` / `serve` than by MCP's `render_deck`. That breaks the "same in HTML, PNG and PPTX" goal across paths.
- D4.3's list ("19 太字・16・16 太字・40 太字・19 太字") repeats 19 bold and leaves out:
  - the 19px `→` of a flow (its weight is also unspecified in D3);
  - the 16px `–` of `sub`;
  - the number marks `1`, `2`, … of `numbered`;
  - the 19px regular plain-string rows;
  - the emphasis band's text, whose size D3 does not give (see m5).

Fix:
- Do not hand-maintain a second list. Either:
  - have `deckTexts` call the list layout with a recording `TextWidth` (lay out at a nominal width and collect every `(text, size, bold)` asked for); or
  - keep the list, but add a test that lays out each D9 example with a width function that throws on any `(atom, size, weight)` `deckTexts` did not register.
- State the arrow's weight in D3.

### Minor

**m1 D2 (lines 96-111): how the schema expresses the six kinds is left open, and the obvious `oneOf` gives poor errors.**
- `validateOneOf` (`lib/spec-validation.ts:81`) picks the first object branch whose `required` fields are all present.
- The plain "row" branch has no required field, so placed first it captures every object. An item `{stat, when}` matches the `stat` branch and reports `when` as an unknown field, not D2's "has both stat and when".
- 「head か text の少なくとも 1 つ」 cannot be said with this validator.
- Fix:
  - Order the branches `stat`, `when`, `flow`, `chips` (each `required` on its key) and then the row branch.
  - Run the "two kinds" and "head or text" checks in `deckIssues` before or instead of the schema message.
  - Say this in D2, and add the "two kinds" case to the test plan (it is there) together with its exact path.

**m2 D5 (line 177): `list[k]` in the "one word too wide" error has nowhere to come from.**
- `ColumnPlace.noRoom` is a boolean (`lib/deck-layout.ts:55`).
- Under `chooseColumns` such a column is just skipped (`:656`), and the slide ends with the generic "no shares of the columns fit their text and figures" (`:690`).
- Fix: add `noRoomItem?: number` to `ColumnPlace`. Use it in both messages (M2.3), and report it before the share search gives up, as is done for figure failures (`render-deck.ts:101`).

**m3 D1 (line 76), D3 (line 119): a string item that already starts with `・` or `- ` draws two bullets.**
- Authors converting existing `text` will paste 「・…」 lines.
- Fix: strip a leading `BULLET` match from string items (and from `sub`), or refuse it with "write the line without ・".

**m4 D3 (line 115) says "色は今のスライドの色だけを使う", but `F3F6FA` and `C9D3DF` (chips) appear nowhere in `lib/`.**
- Fix: either reuse existing values (e.g. the progress track `E5E7EB`, `lib/deck-layout.ts:200`, for the chip border), or drop the sentence and add the two colours to `STYLE` with their contrast stated.

**m5 D3 (line 123): the emphasis band leaves sizes open, and it looks the same as `callouts`.**
- The text size inside the band (16 as callouts, or 19 as rows?) is not given.
- The band reuses `callouts`' exact look. On a slide that also has bottom `callouts`, two identical bands mean different things. `deck-list-emphasis-many` (line 188) counts only `emphasis`, so 1 emphasis + 3 callouts gives no finding.
- Fix:
  - state the size (19px bold, so it reads as part of the list);
  - count `callouts` in `deck-list-emphasis-many`, or explain why not;
  - consider dropping the box fill and keeping only the bar, so it differs from a callout.

**m6 D1 (line 89), D3 (line 120): `numbered` is under-specified.**
- Not stated:
  - which kinds take a number and whether stat/when/flow/chips/emphasis items skip a number or break the count;
  - the hanging indent once numbers reach `10`, which is wider than `1`;
  - what `numbered` means on a column with `text` instead of `list` (error or ignored).
- Fix: number only row items, consecutively, skipping others. Indent by the widest number of that list. Make `numbered` without `list` a located error.

**m7 D6 (line 197): applying `text-two-sentences` to list items needs its doc and path changed.**
- `DECK_RULE_DOCS['text-two-sentences']` says 「デッキの図の 1 つの箱」 (`lib/deck-rules.ts:18`).
- The current loop reads only `specTexts` of figures (`:161-163`).
- Fix: say in D6 that the doc text becomes 「図の箱か一覧の項目」 and the path is `…list[k].head|text`.

**m8 D6 (line 182): "セルは `cellPaths` で `cells[k]` に戻す" is not how `deckFindings` places things.**
- `deckFindings` runs on the deck *before* `withAreaColumns` and already writes `slides[i].cells[k]` itself (`lib/deck-rules.ts:157-160`).
- Fix: say the list rules use the same `holderAt`-style path, `cells[k].list[m]` directly.

**m9 Background (line 41), D4 (line 170): the PNG path for MCP is left as "check in the implementation PR".**
- The user asked for identical HTML, PNG and PPTX.
- If MCP's images come from the `.pptx` through a third renderer, the two new things (rounded rects with a stroke, and mixed sizes if M3 is not taken) are exactly where renderers disagree.
- Fix: make "find out how `render_deck` makes its PNG" a precondition of U2 (where `radius` / `stroke` arrive), not a note. Record the answer in the ADR.

### nit

- **n1** Line 151: `slideText` (`lib/present/slide-svg.ts:87-91`) produces the `<img alt>` text. The slide SVG has no `<title>` / `<desc>`. Say "the slide's alt text".
- **n2** The heading of D4 says Block is widened "2 か所". The list under it says "この 3 つだけ". After M3 it is 2.
- **n3** D2 says "6 種類" of objects, but the table has a string and five object kinds. Decision 3 counts "6 つ" differently again (行・数字・時・流れ・チップ + 強調と入れ子). Use one count.
- **n4** `deck-list-stat-text` (line 190) treats 「三」「百」 as not a number. Either include kanji numerals or say they are intentionally steered to digits.
- **n5** D4.1: state that `withLists` returns the deck object unchanged (`===`) when no slide has `list`, as the other `with*` steps do (e.g. `replaceRefs`, `lib/deck-refs.ts:99`). This keeps D7's "byte-identical" claim obvious, and the `serve` cache key (`render-deck.ts:72`) stable.
- **n6** `lib/deck-spec-core.ts:5` imports a schema helper named `list`. A new field also named `list` in that file is a readability trap for the implementer (`col['list']` vs `list(...)`). Worth a one-line note in D8.

## Owner decisions: comments

- 1 (structure only, no string notation): agree. ADR 0003 §1 made the same call for the same reasons, and the sugar in option A can come later without changing the drawing or the rules.
- 2 (no slide-level `list`): agree.
- 3 (all kinds, in U1/U2): agree. U1 already needs `ColumnPlace.text: Block[]` for the emphasis bar, so say so in U1.
- 4 (thresholds): agree in principle. Per ADR 0095 O10, record in the implementation PR which example decks the values were measured on.
- 5 (`deck-text-wall` on today's `text`): agree, but only after M1 is fixed.
- 6 (smaller unit): agree on the look. Implement it as separate blocks (M3).
- 7 (no grouping in PPTX): agree.
