# PR #688 review (Opus, round 1)

Target: `feat/slide-lists` @ `d48b75da` (ADR 0127 U1)

## Conclusion

The core is right and the three render paths agree. `withLists` puts the plain text in `text` after `withTrails`, so every place that decides "figure or text" by `c.text === undefined` (render-deck, plan-node, edge core, `figureRooms`, `rowShares`, `deck-chart-no-message`) treats a list as text. `columnBody` sends lists to `columnList` and leaves `columnText` alone. `chooseColumns` measures list columns by block extent, and text columns keep the old formula.

D7 holds. I rendered `areas-deck`, `forest-deck`, `route-strip-deck`, `video-deck` and a synthetic deck through `renderDeck` (SVG hash per slide, alt text) and `renderDeckPptxEdge` (`.pptx` hash, issues, warnings, findings). The synthetic deck had blank lines at the ends of text, 3 columns, an `auto` row of cells and an over-long text column. I ran this on an `origin/main` export and on this branch. Everything is byte-identical. The only difference is the intended `deck-text-wall` info on the synthetic deck's 200-character line and its 40-line column (owner decision 5).

Measuring does not leak. I laid out 3 narrow list columns and a 2×2 cell grid (numbered past 10, a wrapping emphasis with sub-items, a `- ` string with English words) with a `TextWidth` that records every atom not in `deckTexts`, at width factors 0.6, 0.9 and 1.1, and also through `chooseColumns`. Nothing was missing.

The no-room messages are the same in serve, CLI (`planDeckFile`) and edge for fixed columns, auto columns and cells with numeric rows. Cells get "cell" through `cellPaths`. Validation messages and places match D2. `test/deck-lists.test.ts` (11), the 46 deck/pptx/present/site/slides test files (481 pass, 0 fail), the purity and band-literal guards, `pnpm typecheck` and `pnpm lint` all pass.

There is one Major. With the ADR's own one-column form (`areas: ["main"]`, and in general any row that holds only text or list cells, because `rowShares` makes it `auto`), a list that is too long never gets the D5 `…list[k]` message. It fails as `slides[i].rows` instead, a field the author never wrote. The test is written to accept either result. The rest are test-strength gaps and small things.

converged: no

## Previous round

None.

## Findings

### M1 (Major): a list in an `auto` row never reaches D5. Its overflow is said at `slides[i].rows`, and the test accepts that
- `lib/deck-layout.ts:181` (`gridError` from `planCells(...).short`) and the `autoH` / `short` computation in `planCells` (`lib/deck-layout.ts:462`–`:467`). Test: `test/deck-lists.test.ts:151`.
- Evidence: `{title: 'T', areas: ['main'], cells: [{area: 'main', list: <16 rows of head+text>}]}`, which is the shape of D9 example 2 and of slides.md's "1 段なら `areas: ["main"]`". Serve and edge both give `slides[0].rows: the text of the cells needs 308px more height than the heading, lead, callouts and source leave: shorten it, or split the slide`. The author never wrote `rows`, the message does not say which cell or item, and D5's `slides[0].cells[0].list[k]: the text does not fit the cell: shorten the items or split the list into two slides` never appears. With `rows: [3, 1]` written, all three paths do give `cells[1].list[2]`, so the D5 code itself works. It just can't be reached from the default row sizing. README l.78 promises the `list[k]` message for cells (「セルでは cell」). The serve assertion at `:151` is `/^slides\[0\]\.(cells\[0\]\.list\[\d+\]: …|rows: )/`, which passes on the `rows:` branch and hides this.
- Fix: when `planCells` gives a `short` for an `auto` row whose tallest cell is a list, place it on that list's first item past the height the row can have. `columnBody(...).ends` already gives the item, using `left` and the other rows' heights. Use the D5 text, so it reads `slides[i].cells[k].list[m]: the text does not fit the cell: …` after `cellPaths`. Keep `rows` for text cells (pre-existing, documented in README). Then make `:151` assert the `cells[0].list[\d+]` form only.

### m1 (Minor): the item that D5 names is never pinned by a test. Two mutations survive
- `lib/deck-layout.ts:368` (`noRoomItem`) and `:758` (`missed.set`: the item at the largest share).
- Evidence: in a scratch copy of the branch, I changed `noRoomItem` to return `findIndex(...) - 1` (the item *before* the one that overflows), and then separately made `missed` keep the item of the *last* candidate instead of the largest share. `node --test test/deck-lists.test.ts` stays 11/11 green for both. The tests only check `0 < noRoomItem < 16` (`:131`), compare `slideIssues` against the layout's own `noRoomItem` (self-consistent), check `chosen.item !== undefined` (`:139`), and match `list\[\d+\]` on the edge.
- Fix: build a list where the overflowing index can be known without running the code. For example, give every row a known height with `width = (t,s)=>[...t].length*s` and a fixed column width, and compute `k` from the room. Assert that exact `k` in `planDeckLayout`, `slideIssues`, the edge and `chooseColumns`. For `chooseColumns`, add a case where the widest share fits more items than a narrower one, and assert the item from the widest.

### m2 (Minor): the D7 regression tests the ADR asks for are not there
- ADR D7: add to `test/deck-columns.test.ts` / `test/pptx-deck.test.ts` that a column without `list` gives the same `ColumnPlace` as before, compared on the current text examples. The PR's stand-in, `test/deck-lists.test.ts:117`, checks only block names and line text (no `x`/`y`/`width`/`pitch`). Its `chooseColumns` half compares two branch outputs with each other, not with a recorded baseline.
- Evidence: my main-vs-branch probe (Conclusion) shows D7 holds today, but nothing in the suite would catch a later change to `columnText`'s placement through the new `columnBody` dispatch. Example: making `columnBody` pass `c.text ?? ''` trimmed.
- Fix: snapshot the full `ColumnPlace` (positions included) of a 2-column text slide and a cell grid with an `auto` row, as literal expected values in `test/deck-columns.test.ts`. Also add one `.pptx` slide XML equality for a text-column slide in `test/pptx-deck.test.ts`.

### m3 (Minor): the renderer comparison checks only the rectangles' geometry, not the text blocks
- `test/deck-lists.test.ts:181`. For `list number` / `list head` / `list text`, it checks only that a part with that name exists. Sub-items (`list sub`, `list sub bullet`) are not checked at all. The ADR's test plan asks that the coordinates, sizes and colours match across SVG, PowerPoint and Claude's Slides.
- Fix: for each `TextBlock` of the layout, find the read-back part by name and `(x, y)` and compare `w`/`h` (with the `WRAP_SLACK_PX` growth for wrapping boxes) and the run colour. Include a row with `sub` in the slide.

### n1 (nit): `figureRooms` still decides "figure" by `c.text === undefined` alone, unlike `chooseColumns`
- `lib/deck-layout.ts:703` (`figure: c.text === undefined ? {w: 1, h: 1} : undefined`, and the `columns` result). `chooseColumns` (`:752`) uses `c.text === undefined && !c.list`.
- This is correct today because every caller passes a prepared deck. A caller that passes an unprepared deck (library or MCP plugin code) would get a figure room for a list column. Use the same `&& !c.list` (and `?.list === undefined` for the result), so the function does not silently depend on `withLists` having run.

### n2 (nit): a string item that is only a bullet (`"・"` or `"- "`) draws an empty row
- `lib/deck-lists.ts:14` (`bare`). The schema's `minLength: 1` accepts `"・"`, and `bare` makes it `''`, so the slide gets a lone `・` (or a number) with no text. Either say it in `contentIssues` (`…list[k]: is empty once its ・ is taken off: write the row's text`), or check `bare(x).length` there.

### n3 (nit): small cleanups
- `lib/deck-layout.ts:415`: `isEmphasis(it) && typeof it === 'object'`. Make `isEmphasis` a type guard (`item is ListRow`) and drop the second test.
- `test/deck-lists.test.ts` checks the `deck-text-wall` line-length boundary only at 61 characters. Add the 60-character pass, as for the other thresholds.
- README l.78 heads the rule list with 「検査（情報。…）」 but two of the rules are 警告. Write 「検査（デッキの `accept` で許容できる）」.
- ADR D8 says the example deck goes into "the PowerPoint golden". `examples/out/pptx-golden.json` covers only the `.ts` diagrams, not decks, so this cannot be done as written. `test/deck-lists.test.ts` drawing `examples/lists-deck.json` with no error, warning or finding is the practical stand-in. Say so in the ADR's 「実装で決めたこと」.

## Response (author)

- M1: fixed. In `planCells`, when every row is `auto` and the text is too tall, the last row that can absorb the overflow and whose tallest cell is a list gives up that height, so the list reports `cells[k].list[m]` (D5). Rows whose tallest cell is text keep the `rows` message. The serve assertion now accepts only the `cells[0].list[k]` form, and a layout assertion checks that `gridError` is absent and the item is the expected one.
- m1: fixed for `noRoomItem`: the overflowing item is computed from fixed row heights (46px per item + 10px) and asserted exactly in the layout, `slideIssues` and the all-`auto` cell. The `noRoomItem - 1` mutation now fails. The largest-share choice in `chooseColumns` is not pinned (left as is).
- m2: fixed: a test hashes the `planDeckLayout` of a text-column slide and of an `auto`-row cell grid, and the `.pptx` slide XML, against values recorded on `origin/main`.
- m3: not done (Minor). The rectangles are compared by geometry; text blocks only by presence.
- n1: fixed (`figureRooms` also checks `list`). n2: fixed (`is only a bullet: write the row's text`). n3: README wording fixed; the PowerPoint golden note added to the ADR. `isEmphasis` became a type guard in U2 (#691).
