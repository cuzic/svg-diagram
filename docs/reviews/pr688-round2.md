# PR #688 review (Opus, round 2)

Target: `feat/slide-lists` @ `e3c7ac2d` (ADR 0127 U1)

## Conclusion

The round-1 Major is fixed. In `planCells`, when every row is `auto` and the text runs past the room, the last row whose tallest cell is a list and that can absorb the overflow gives it up. The list then reports `cells[k].list[m]` (D5). Serve (`renderDeck`), CLI (`planDeckFile`) and edge (`renderDeckPptxEdge`) give the same path and message in every case I tried:

- one cell (`areas: ["main"]`), with and without a caption
- a list on top of a text row
- two list rows (the last one is named)
- a list and a text in one row
- a rowspan list
- an overflow too large for any list row, which still gives `rows`
- `rows: ["auto", 1]`, which still gives the old `"auto" rows takes …` message

No regression for decks without lists. `giver` needs a list, so nothing changes for a deck with none. I reran the round-1 probe on the `origin/main` export (`324072f0`, the merge base; the deck files are identical to it). I added 5 cell slides with no lists: an all-`auto` 2-row grid that fits, an all-`auto` 2-row grid that overflows (`rows` message), a rowspan grid, a rowspan grid that overflows (`cells[0].text`) and a one-cell overflow. The slide SVG hashes, alt text, `.pptx` hash, issues and errors are byte-identical. The only difference is the intended `deck-text-wall` info. The m2 hashes in `test/deck-lists.test.ts` give the same values on the main export (`0f9e282be51da0c8`, `879e12fa4e311eed`, `7306b3dd5e10d103`), so they really were recorded from main.

The "is only a bullet" check works for top-level strings (`'・'`, `'- '`, `'・ '`). `'　'` still gets the existing `must not be empty`, and `'-'` and `'・・'` are accepted as text. 46 deck/pptx/present/site/slides test files pass: 482 pass, 0 fail, 4 skipped. `pnpm typecheck` and `pnpm lint` are clean.

What is left: the new `giver` rule is covered by only one test path. Four mutations of it survive and change what the author is told (m1). The round-1 items the author left open (m1's `chooseColumns` half, m3) are carried as they are. Small doc and edge items are listed as nits.

converged: yes

## Previous round

- M1: **fixed.** Verified on serve, CLI and edge (see Conclusion). The serve assertion now requires `cells[0].list[\d+]`, and a layout assertion checks `gridError === undefined` and the item.
- m1 (`noRoomItem`): **fixed.** `item()` at `test/deck-lists.test.ts:135` computes the index from fixed row heights, so the `- 1` mutation fails. The `chooseColumns` largest-share half was not done (author's choice): **open**, carried as m2 below.
- m2 (D7 tests): **fixed.** The hashes were checked against the main export. They only cover a `rows: ["auto", 1]` grid, but `test/deck-areas.test.ts:179` covers the all-`auto` text `rows` message. The "any row gives up" mutation fails there.
- m3 (text blocks compared by presence only): **open**, not done (author's choice). Carried as m3 below.
- n1 (`figureRooms`): **fixed.**
- n2 (bullet-only string): **fixed** for list items. Sub-items are not covered (n2 below).
- n3: **fixed** (README wording, ADR note on the PowerPoint golden). `isEmphasis` as a type guard is deferred to U2 (#691), which is fine.

## Findings

### m1 (Minor): the rule that picks which row gives up the height is mostly untested. Four mutations survive and change the message
- `lib/deck-layout.ts:469` (`tallest`) and `:470` (`giver`).
- Evidence: in a scratch copy, `node --test test/deck-lists.test.ts test/deck-areas.test.ts` stays 22/22 green under each mutation below. Each one changes what serve, CLI and edge say:
  - `findLastIndex` changed to `findIndex`. With two list rows (`areas: ['a','b']`, two lists of 7 head+text rows), `cells[1].list[3]` becomes `cells[0].list[3]`. The ADR note says "last row".
  - The absorb check `(autoH[row] ?? 0) + left >= 0` dropped. A list of 4 over a text of 25 lines goes from `slides[0].rows: … needs 381px more …` to `cells[0].list[0]: … shorten the items`. Shortening that list cannot fix the slide.
  - `tallest` changed to pick the last cell, not the tallest. A row with text (26 lines) written before a 3-item list goes from `rows` to `cells[0].text: … give its area more room`.
  - `&& c.cell.rs === 1` dropped from `tallest`. Not observed in my decks, but nothing pins it either.
  - Only "any row gives up" is caught, by `test/deck-areas.test.ts:179`.
- Fix: add three layout assertions next to the new one at `test/deck-lists.test.ts:158`. Use the fixed `width`, so the heights are known.
  1. Two all-`auto` list rows: `gridError` is undefined, row 1 has `noRoomItem` and row 0 has none.
  2. A short list over a text taller than the room: `gridError` matches `/needs \d+px more height/`, and no column has `noRoomItem`.
  3. One row with the text written first and taller than the list: `gridError` is set.

### m2 (Minor, carried from round 1 m1): `chooseColumns` naming the item at the largest share is not pinned
- `lib/deck-layout.ts` `missed.set(...)` in `chooseColumns`. The author left it as is. The mutation "keep the last candidate's item" still survives.
- Fix as in round 1: build a case where the widest share fits more items than a narrower one, and assert that item.

### m3 (Minor, carried from round 1 m3): the SVG, `.pptx` and Slides comparison checks text blocks by presence only
- `test/deck-lists.test.ts` renderer-comparison test. `list sub` and `list sub bullet` are still not checked. The fix is unchanged from round 1.

### n1 (nit): with all rows `auto`, the list row is named even when a text row is what overflows, and a text cell in the shrunk row gets a second error
- `lib/deck-layout.ts:470`.
- Evidence (all three paths agree):
  - `areas: ['a','b']` with 16 text lines over a 3-item list gives `cells[1].list[1]: … shorten the items`. The text is the bulk of the overflow, but the message names the list. The message is still actionable: removing the items from `m` on does make the slide fit, because the list row's new height is the room that is left.
  - A list (14 items) and a text (23 lines) side by side in one `auto` row gives two errors: `cells[0].list[10]` and `cells[1].text: … give its area more room (cols / rows)`. On main this was one `rows` message.
- Both follow the ADR note ("the last row … whose tallest cell is a list") and are defensible. Consider one sentence in the ADR's 実装で決めたこと saying the list is named even when the text is taller elsewhere. No code change needed.

### n2 (nit): a sub-item that is only a bullet still draws an empty sub row
- `lib/deck-spec-core.ts:241` checks top-level strings only. `lib/deck-layout.ts` `subs()` draws `bare(s)`, and `bare` strips `・` and `- ` (`lib/deck-lists.ts:12`).
- Evidence: `{list: [{head: 'a', sub: ['・', '- ']}]}` validates and renders with no error: two `–` dashes with nothing after them.
- Fix: run the same check over `sub[m]` and report `…list[k].sub[m]: is only a bullet: write the row's text`.

### n3 (nit): two descriptions still say every all-`auto` overflow is a `rows` error
- The `planCells` doc comment (`lib/deck-layout.ts:456`: "(every row 'auto') their text runs past the room").
- README l.77, the `areas` entry: 「すべての行が `"auto"` なら、文がスライドからはみ出すとき）は、…`slides[i].rows` の誤り」.
- Add 「（一覧の行が吸えるときは、一覧の `list[m]` で言う。ADR 0127）」 to the README, and the same clause to the doc comment.

## Response (author)

(empty)

## Response (author)

- m1: tests added for the giver rule: two `auto` rows of lists (the last row is named), a text cell taller than the list in its row (the `rows` error stays), and overflow larger than any row can give up (the `rows` error stays).
- m2, m3: not done (Minor, carried over; noted in the PR).
- n2: fixed (a sub-item that is only a bullet is an error at `…sub[m]`). n3: the `planCells` comment and README's areas section now say when a list is named instead of `rows`. n1: left as the ADR decided.
