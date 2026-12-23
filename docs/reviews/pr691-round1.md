# svg-diagram PR #691 (ADR 0127 U2, stat / when / flow / chips and rounded frames) — round 1 review

Head e1507c15 (U2 diff `d48b75da..HEAD`). Local: `pnpm typecheck` clean; `node --test test/deck-*.test.ts test/pptx-deck*.test.ts test/slides*.test.ts test/schema-files.test.ts`: 322 tests, 321 pass, 0 fail.
Scratch probes (not committed) under `/tmp/claude-1002/s/413198009743/scratchpad/review-u2/`: `b.ts` (flow arrow edge sweep), `fuzz.ts` / `fuzz2.ts` / `fuzz3.ts` (1500 random slides each, strict `TextWidth` that records unregistered atoms), `c.ts` (targeted leaks), `d.ts` (refs, accept, schema errors), `e.ts` (stat tiles with the Noto Sans JP metrics).

Verdict: **not converged. 1 Major (a flow's arrow can run past the column's right edge, into the gap or the next column, with `noRoom` false), 3 Minor, a few nits.** Schema order, the mixed-kind error and its filter (columns and cells), D6 thresholds and paths, plain text formats, `{ref:…}` inside the new kinds, D7 (rect strings without radius/stroke), roundRect adj / 9525 EMU line / Claude Slides read-back are all sound.

## Major

### M1. A flow's arrow is placed after a box that already ends at the column's right edge: it sticks out by up to about 26px
- `lib/deck-layout.ts:429` (`frames`) and the `between` callback of the flow branch (~`:487`). For step `i > 0`, `between(cx, yy)` first pushes the arrow right after the previous box, then the break check `cx + bw > right` only moves the *next box*. Nothing checks that the arrow itself fits: when the previous box ends at or near `right`, the arrow block spans `right + 6 … right + 6 + w('→')`.
- Evidence (`b.ts`, 2 columns 1:1, test width function): steps `['あ'×19, 'い'×12, 'う'×5]` give a `list arrow` block whose right edge is 649.9 against the column's right edge 628 (21.9px over; the next column starts at 652). The worst case is `2·arrowGap + w('→')` ≈ 26px, more than `COLUMN_GAP` (24), so the arrow can touch the next column, or run into the right margin in the last column. `c.noRoom` is false in all of these, so nothing reports it.
- The same happens with no break at all when a single step is almost as wide as the column (box fits, `tooWide` passes, arrow overflows).
- Not caught by tests: `test/deck-lists-kinds.test.ts:110` checks that each arrow sits right after a box on the same line ("never starts a line"), and the right-edge assertion covers boxes only.
- Fix: for every step but the last, reserve the arrow: break before box `i` when `cx + bw + (i < n − 1 ? 2·arrowGap + arrowW : 0) > right + 0.5`, and use the same `bw + arrowRoom` in `tooWide` for non-last steps. Add `assert.ok(arrows.every(a => a.x + a.width <= c.x + c.width + 0.5))` to the flow test, plus one case built so a box ends exactly at the edge.

converged: no

## Minor

### m1. A `when` too wide for its column is reported at the first event of the run, not at the event with the wide date
- `lib/deck-layout.ts:476`: `tooWide(k, whenW, width)` uses the run's widest date, and the first item of the run reaches it first, so `wide` is always the run's first index.
- Evidence (`a.ts`): `[{when: '1', head: 'a'}, {when: '2026年12月23日', head: 'b'}]` in a 1/7 cell gives `noRoomItem 0`; the item to shorten is `list[1]`. The test "a word wider than its column" puts the wide event alone after a string, so it cannot see this.
- Fix: `tooWide(k, w(it.when, st.size, st.bold), width)` per item (the run's width only decides the column). Add the two-event case to the test.

converged: no

### m2. Narrow tiles and the date column make the "word longer than a line" measuring gap common
- `lib/deck-layout.ts:604` (`listTexts`) records the atoms the list asks for at width 1176. The ADR (D4 3) accepts that a word longer than its line is cut into pieces that are not recorded, as for `text`. In U2 the boxes are much narrower: a stat tile in a 3-column slide is `(373 − 48) / 4 ≈ 81px`, and the event text box is the column minus the date column.
- Evidence: `c.ts`, 4 stats with `text: 'Salesforceを導入'` in a 3-column slide: the layout fits, and 9 single-letter atoms at 16px were never recorded. `fuzz3.ts` (counting only slides that fit): unrecorded `Kickoff+`, `15%` and single Latin letters at 16 and 19px. With Japanese-only words (`fuzz2.ts`) the only misses are `D`/`X` from `DX推進` in very narrow boxes, so every leak is this one class. The CLI and `serve` then guess 16px per letter (`lib/present/render-deck.ts:79`) where the Worker measures, so the two can wrap the tile text differently.
- Fix (cheap and closes it for lists): in `listTexts`, also record each character (`[...text]`) of every recorded text at its size and weight. Add a random test (a seeded mix of kinds, Latin words, 2–3 columns, random shares) with the throwing `TextWidth`.

converged: no

### m3. Four numbers in a narrow column fail as "does not fit" instead of taking two rows
- `lib/deck-layout.ts:455`: `perRow = min(4, run length)` is fixed, and a tile narrower than its number and unit is a `wide` item.
- Evidence (`e.ts`, Noto Sans JP): `['120','15','3','40']` with `unit: '社'` in the first of 3 equal columns (373px): `noRoom: true, noRoomItem: 0` (`120社` needs about 95px, the tile is 81px). The same list fits at 2 columns. Flows and chips wrap where the column ends, so numbers are the one kind that gives up, and the message ("shorten the items or split the list") does not point at the real fix.
- Fix: choose `perRow` as the largest number ≤ 4 at which every tile of the run fits (fall back to 1, and only then `wide`), and record that in the ADR's U2 notes. Or keep it as it is and say in the ADR (and `slides.md`) that 4 numbers need about 100px each.

converged: no

## Nits
- `docs/adr/0127-slide-lists.md:3` and `:457`: the placeholder `#U2PR` should be `#691`.
- `README.md` (the `list` paragraph) still says only "強調の行は数えない" for `numbered`. Numbers, events, flows and chips are not numbered either (the schema description says so). Add them.
- `lib/deck-spec-core.ts:245`: the filter finds mixed-kind items by matching the end of the English message. If the wording changes, the filter breaks without warning. Put the message in a shared constant (or return the paths from `contentIssues`).
- `lib/deck-layout.ts` (when branch): when `whenW + gap` is close to the column's width, `bw` is close to or below 0 and the head wraps one character per line. That only counts as noRoom if it also runs out of height. Treat `bw < one character` as `wide` too.
- `skills/svg-diagram/references/slides.md`: "流れ（5 段まで）"/"札（10 個まで）" are the check's suggested limits, while the schema allows 8 and 16. Say "目安" so a writer does not read them as hard limits.

## Checks done (no finding)
- Schema: kinds come before the row in `oneOf`. Mixed kinds give one message at `…list[k]` in columns and in cells, and the schema errors under that item are dropped. A `when` with neither head nor text is an error, and the limits match the D2 table. Typo fields (`{stats: …}`) give the U1 two-message behaviour, which comes from U1.
- Layout: tile rows, gaps (16 where the kind changes, 0 inside a tile row, 10 between tile rows) and run boundaries for stat and when are right. `ends` holds one entry per item, including the tiles of a row, so `noRoomItem` indexes line up. Chips wrap without overflowing. The unit baseline formula matches D4 4.
- D6: thresholds (>4, >5, >6, >10), severities and paths are as in the table. Runs are counted separately. `accept` turns them into info. `text-two-sentences` reads `unit`, `text`, `head`.
- Renderers: the SVG `rx` / `stroke` / `stroke-width="1"` are emitted only when set, and unset rects are byte-identical. The PPTX `roundRect` adj is `r / min(w,h) · 1e5`, capped at 50000, with `a:ln w="9525"`. `lib/slides/read.ts:177` reads the radius back, and `:62` reads the stroke as 1px. Chip adj is exactly 50000.
- `{ref:…}` resolves inside `stat`, `when`, `flow[]` and `chips[]`, and is reported at those paths.
- Plain text matches the U2 notes ("120社 研修を担当", "2011 見出し: 説明", "見出し: a → b", "資格: A、B").

## Response (author)

- M1: fixed. `frames` keeps room for the arrow after every frame but the last, so a frame whose arrow would pass the column's edge goes to the next line (a first frame that cannot hold its arrow is "too wide"). Tests: no arrow passes the column; a constructed flow whose second frame ends under 16px before the edge (the test fails without the fix).
- m1: fixed: a too-wide date is said at its own item. Test added.
- m2: fixed: `listTexts` also records each character of every text it is asked to measure. Test: a date in a 1/7 cell beside "Salesforceを導入" laid out with a strict TextWidth (fails without the fix).
- m3: fixed: tiles per row drop below 4 until every number and its unit fits its tile. Test added (fails without the fix).
- n1: fixed (#691). n2: README says numbers, events, flows and chips are not numbered. n5: slides.md says 「目安」.
- n3, n4: left as they are (the message is matched only within this module; a date column near the column's width is already a no-room case for the date itself).
