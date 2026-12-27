# svg-diagram PR #691 (ADR 0127 U2, stat / when / flow / chips and rounded frames) — round 2 review

Head b5df9a09 (fix commit for round 1; 5e028a2f before it merged PR #688's later fixes). Local: `pnpm typecheck` clean, `biome lint` clean on the changed files; `node --test test/deck-*.test.ts test/pptx-deck*.test.ts test/slides*.test.ts test/schema-files.test.ts`: 325 tests, 324 pass, 0 fail (one skipped, as in round 1).
Scratch probes (not committed) under `/tmp/claude-1002/s/413198009743/scratchpad/review-u2-r2/`: `fuzz.ts` (2 × 3000 random lists of every kind in 2–4 columns with random shares: every block inside its column when `noRoom` is false, and the layout re-run with a strict `TextWidth` that throws on any atom `deckTexts` did not record), `b.ts` (the round-1 flow cases), `c.ts` (stat rows, y and `noRoomItem`), `d.ts` (a date nearly as wide as its cell), `d7.ts` (byte comparison of decks without lists).

Verdict: **converged: yes. No Blocker or Major. Every round-1 finding is fixed. 1 Minor (the round-1 nit n4, now with evidence: a date that fits but leaves no room beside it overflows silently), 1 nit.**

## Round-1 findings

- **M1 fixed.** `frames` (`lib/deck-layout.ts:430`) adds `tail = arrowGap + w('→')` to every step but the last, both in the break check and in `tooWide`. The arrow's right edge is `cx + arrowGap + arrowW`, so this tail is exact. The previous box was placed with its tail, so the arrow drawn before a break always fits. The round-1 case `['あ'×19, 'い'×12, 'う'×5]` now keeps every arrow inside (the farthest arrow ends 222px before the edge). The fuzz found no arrow or frame past the edge on any slide that fits.
- **M1 follow-on (first step fits, its arrow does not → "too wide") is reasonable.** `['あ'×34, 'い']` in a 1:1 column: the box ends 8px before the edge, so `noRoom: true, noRoomItem: 0`. An arrow never starts a line, so the only other choice would be an overflow. This is the same `wide` path as any other too-wide word, so `roomOf` reports the item, and `chooseColumns` (`:843`) treats it as noRoom and tries a wider share, as for a wide chip. The message (`LIST_NO_ROOM`, "shorten the items") still points at the right fix.
- **m1 fixed.** `tooWide(k, w(it.when…), width)` per item (`:483`). The run's widest date still sets the column. The new test `[{when:'1'}, {when:'2026年12月23日'}]` gives `noRoomItem 1`.
- **m2 fixed.** `listTexts` also records each distinct character at the asked size and weight. Both callers (`lib/deck-plan-node.ts:45`, `lib/present/render-deck.ts:77`) put atoms in a `Map` keyed by atom/size/weight, so the larger `deckTexts` array adds at most one request per new character. No other caller depends on its length. The fuzz with the throwing `TextWidth` gave no unmeasured atom on 5292 fitting slides (with Latin words like `Salesforce`, `Implementation`, `15%` in narrow tiles and beside dates).
- **m3 fixed.** `perRow` is computed from the whole run (`first..last`), so every tile of the run gets the same value, and the `(k − first) % perRow` early return is consistent. `ends` gets one entry per tile when the row's first tile is placed. y adds 0 between tiles of a run and `L.gap` before each later row. Checked in `c.ts`: 5 tiles `120社…` in the first of 3 columns go 2/2/1 to a row at y 108/191/274 (text bottom 181 + 10), the row after them at 363 (+16 kindGap + text). Adding 12 to 40 rows after them gives `noRoomItem 16` every time (the first row that runs past the bottom), so the indexes line up.
- n1/n2/n5 done. n3 was left as it is, which is acceptable.

## Decks without lists
- `d7.ts` (examples `areas`/`forest`/`route-strip`/`video` plus the U1 synthetic deck, served SVG, plain text, Edge .pptx): **byte-identical to the U1 branch tip 7d39e471**. Against the U1 reviewer's origin/main export (`review-u1/main`), the SVG, text and .pptx hashes are identical too. The only difference is the `deck-text-wall` warnings, which come from U1 (the U1 tip has them as well), not from this PR.

## Minor

### m1. A date that fits its column but leaves less than one character beside it: the head is drawn past the column's edge, with `noRoom` false
- `lib/deck-layout.ts:483–487`: `tooWide` checks only the date (`w(it.when) ≤ width`). Then `bx = x + whenW + gap` and `bw = width − whenW − gap`, and `bw` can be ≤ 0 or narrower than one character. `put` then wraps one character per line at `bx`, beyond the edge or overhanging it. This was round-1 nit n4. The author's answer ("already a no-room case for the date itself") does not hold in the window `width − gap − 1 char < whenW ≤ width`.
- Evidence (`d.ts`, `cols [1, 6]`, a 163.4px cell, test width function, `{when: '2'×n, head: 'あ'}`): n = 8 (date 159.6px, so it fits) puts the head block at x = col + 171.6, **8.2px past the edge**, with `noRoom false` and no `noRoomItem`. At n = 7 (bw 11.7px < 'あ' 19px) the box stays inside, but its glyph overhangs by about 7px, also silently. n ≥ 9 is reported, as m1 intended.
- The window is narrow (about 12px + one character), so this is Minor. But it is the one case left where D5's "every overflow is reported at its item" does not hold.
- Fix: give the date room for a gap and one character beside it: `tooWide(k, w(it.when, st.size, st.bold) + (it.head || it.text ? st.gap + L.head.size : 0), width)`. When another item's wider date is what narrows `bw`, that item reports itself under the same rule, because `wide` keeps the first. Add n = 8 from `d.ts` to the "wide date" test.

## Nits
- `docs/adr/0127-slide-lists.md` (U2 notes, the M1 line): add that a step whose frame fits but whose arrow does not is "too wide" (the D5 message), so a reader of the ADR knows a 2-step flow fails ~25px sooner than its words alone suggest. Also, the stat `perRow` loop compares `tilesOf(n) < need` with no `+0.5` slack while `tooWide` allows 0.5. That is harmless (it only drops a tile earlier), but the two rules differ.

## Checks done (no finding)
- Chips are unchanged (`tail` 0). The break and `tooWide` thresholds agree for every step (`need` against `right + 0.5` / `width + 0.5`). A step after a break starts at `x`.
- The rest of `git diff d48b75da..HEAD -- lib`: the `kindOf` / `isNumbered` numbering, the plain text, the D6 rules and their ids in `rule-ids.ts`, the mixed-kind filter, the only-bullet string/sub errors, the roundRect / `a:ln` and the SVG `rx`/`stroke` emitted only when set. Nothing new beyond round 1.

converged: yes

## Response (author)

- m1: fixed: a date is too wide unless the date, the gap and one character of the head fit the column.
- nit: the ADR now says a frame that fits but cannot hold its arrow is a no-room case, and the same for a date with no room beside it. The 0.5px slack difference in the tile count is left as is.
