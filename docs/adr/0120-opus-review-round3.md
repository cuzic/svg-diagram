# ADR 0120 review (Opus, round 3)

Target: docs/adr-0120-text-within-rules @ e965b7333efa9ac8c647143484f7f7893b0d9744

## Conclusion
All three Majors from round 2 are fixed. A line holding only one unit now pushes that unit's last grapheme. Opening brackets are broken before during the main loop. `framed-text` now describes each drawn line, with its runs and its anchor. One Major remains, and it is in D1 itself. The overlong test and the fragment rule apply to a single atom. A word that a bold or colour span cuts into glued pieces is never split, because no piece is wider than a line on its own. The wrapper places the glued unit whole, as it does on main, so a partly bold URL still crosses the frame (D1: "1 行より長い語は折る"). The other findings are Minor: two round-2 fixes rest on a wrong or partial reading of the code (deck measuring, forced-break marks), and a few details can be settled in the implementation PRs. converged: no.

## Previous round
- M1 (single-unit line keeps the hang): resolved. D2 pushes the unit's last grapheme and keeps only a one-grapheme line, which D3 then flags. New m3 is about where that break falls.
- M2 (opening-bracket pull-forward overflows): resolved. The second pass (`lib/wrap.ts:150-158`) is removed, and the main loop breaks before `CANNOT_END_LINE`.
- M3 (`framed-text` cannot carry bold spans or anchors): resolved. Each line now has `x, y, anchor` and `runs: {text, weight, font}[]`, and D3 sums the runs at their own weights.
- m1 (ascent/descent not in `Measured`): resolved, with a caveat (new m5).
- m2 (no data for the mid-word exemption): partly resolved. `forced` line indices reach only callers that keep the atom lines. Most parts go through `wrapAtoms`/`wrapText`, which return strings (new m1).
- m3 (fragment construction, pre-measured atoms, deck): partly resolved. Fragment construction is now specified, and comic opts out with `breakLong: false`. That is safe: `reserveAtoms` sets the wrap width to at least the widest unit, and chat already breaks per character, `lib/comic/reserve.ts:38,53`. The new sentence about the deck is wrong (new m2).
- m4 (bundle budgets): resolved.
- m5 (overlapping PRs): resolved for this round's list. The list is now out of date (nit n1).
- n1: resolved.

## Findings

### M1 (Major): D1 splits only an atom wider than a line. A word that a span boundary cut into glued pieces is still placed whole and crosses the frame. That goes against owner decision D1, on the background's own kind of input (a bold part inside a cell's URL).
- Evidence: `styledAtoms` (`lib/layout-text.ts:66-80`) cuts a Latin atom at each span boundary into pieces. Every piece after the first has `glue: true`. `wrapStyledAtoms` keeps glued pieces together even when the unit is too long (`lib/wrap.ts:93-100`: "span-glued pieces still stay together"). I ran it on main with a made-up run `https://ex.com/a/b/c/d/e/f`, with `https://ex.com` bold, at 10 px per character and `maxWidth: 150`. The atoms were `https://ex.com` (140 px, bold) and `/a/b/c/d/e/f` (120 px, glued), and the output was one line of 260 px. The ADR says "1 行より長い原子は、`{...atom, text: 断片}` を並べたものに置き換える" and gives `glue` only to the first fragment. Both rules act on one atom, and neither atom here is wider than the line, so D1 changes nothing. Once D3 is in, this becomes a `text-crosses-rule` problem. The author cannot fix it except by removing the bold.
- Fix: apply the overlong test to the glued unit (the atoms that `glue` joins), not to each atom. When the unit is wider than a line, break it at the D1 points across the pieces: symbols first, then graphemes. Spans may still split a piece, and each fragment keeps its piece's weight and tone. Allow breaks at the piece joins too. Add the repro above to U1's tests.

### m1 (Minor): `forced` reaches `midWordFindings` only through callers that keep atom lines. Most parts wrap through `wrapAtoms`/`wrapText`, which return `string[]`. In those parts, every grapheme-level D1 break of a Latin word becomes a new `text-mid-word-break` warn that tells the author to use keepWords.
- Evidence: `wrapAtoms` maps lines to strings (`lib/wrap.ts:167-168`). It is called by tree, swimlane (3 layouts), timeline, quadrant, fta, pyramid, wireframe, sequence tables, charts, flow, wordart and the stamp chip (see the `grep wrapAtoms|wrapText` hits). `midWordBreaksIn` checks any `lines: string[]` in the laid-out tree (`lib/text-rules.ts:97-98`). Two Latin letters on either side of a break count as a mid-word break (`sameWord`, `lib/text-rules.ts:11, 46-47`). Breaks after a D1 symbol are not flagged. Only step 2 (graphemes) is.
- Fix: say how the marks travel through the string API. For example, `wrapAtoms` could return the forced indices next to the lines (or a variant could), and the layouts could keep them on the laid-out object. Alternatively, U1 could list those parts as "warn still shown" and give them a different `MID_WORD_FIX` message.

### m2 (Minor): The fix for round 2's m3 says deck text "measures strings directly, so fragments are measured too". It does not. A fragment on a slide falls back to `length × size`, so a long URL on a slide is broken at about half the width it needs.
- Evidence: `renderDeck` measures `splitAtoms` of each slide text in one batch. Its `widthOf` is `measured.get(key(atom, size, weight))?.w ?? atom.length * size` (`lib/present/render-deck.ts:70-74`). `deck-layout.ts` wraps with that width (`lib/deck-layout.ts:88-95`). D1's per-character measuring is added in `core.ts` and does not reach this path.
- Fix: in U1, add per-grapheme requests for multi-character atoms in `renderDeck` (and in the `pptx-deck` path that mirrors it), and make the fallback sum them, as in core.

### m3 (Minor): For "only one unit on the line", D2 pushes the unit's last grapheme. It ignores D1's symbol-first order, so it gives a mid-word warn where a clean break exists.
- Evidence: the background's own row-box case: `splitAtoms('192.0.2.10:8080）')` is `['192.0.2.10:8080', '）']` (ran it). When the address just fits, D2 gives `192.0.2.10:808` / `0）`. `midWordBreaks` flags this as `0/0` (Latin on both sides, `lib/text-rules.ts:46-47`). D1's step 1 would give `192.0.2.10:` / `8080）` and no warn.
- Fix: when the unit has to be split for a closing mark, treat unit + mark as overlong and use D1's order (break after a symbol first, then before the last grapheme).

### m4 (Minor): D5's `frame: Rect` does not say whether the rect is the stroke's centre line or the inner edge of the ink, and it cannot describe a frame that is not a rectangle.
- Evidence: D3 judges against "the ink of the rule", but the item has no stroke width, so a centre-line rect shifts both thresholds by half a stroke. U3 includes flowchart and state shapes (`shape?: 'box' | 'circle' | 'diamond' | 'pill'`, `lib/types/diagrams.ts:99`). Text near a corner of a diamond is inside its bounding rect but crosses the edge.
- Fix: define `frame` as the inner edge of the ink. For shapes that are not rectangles, say which one applies: declare the inscribed rectangle (on the safe side), add a `poly` frame, or leave them undeclared and listed under D7.

### m5 (Minor): The vertical extent uses the ascent/descent ratio of the bundled font, but `fonts` in the config can replace the family, so the ratio may belong to another font.
- Evidence: `resolveFonts`/`configureMeasure(cfg: Pick<Config, 'measure' | 'fonts'>)` (`lib/config.ts:40-47`, `lib/measure.ts:123`).
- Fix: when `fonts` is set, read the ratio from that font where the node measurer can, or say that the bundled ratio is used and that U2's vertical count covers only the bundled font.

### n1 (nit): The list of overlapping PRs in U1 is out of date. #626 was merged after the base (`d4443ca5`). It measures every piece of a badge word, up to 12 letters, in `lib/layout-table.ts`, which D1's per-character measuring should match or replace. #629 (`lib/deck-layout.ts`, bunsetsu wrapping of titles through `wrapBalanced`/`longestUnitWidth`) is open and not named.
- Fix: rebase the "基点" line, drop #626 from the open list (mention what it added), and add #629.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 5 / nit 1)
