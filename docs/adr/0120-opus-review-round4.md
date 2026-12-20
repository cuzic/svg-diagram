# ADR 0120 review (Opus, round 4)

Target: docs/adr-0120-text-within-rules @ 84fb4215207f162c5e73b07e25a8098bf0a62128

## Conclusion
The round-3 Major is fixed. D1 now tests the glued unit rather than one atom, and it may break across piece joins, so a partly bold URL is broken. I found no input that makes D1-D4 as written draw a wrong figure or go against an owner decision. Three Minor findings remain. First, the new string rule that exempts D1 breaks from `text-mid-word-break` misses common D1 breaks. It also hides the warn that D2 says must show. Second, the table that U2 declares has no `inventory` hook on main, so declaring it changes the public inventory. Third, D7's list cannot show D1 coverage, although D1 points to it for that. None of these changes a decision, so the implementation PRs can settle them. converged: yes.

## Previous round
- M1 (span-cut word not split): resolved. D1 now measures the unit (atoms joined by `glue`), and break points may cross piece joins. This covers the `styledAtoms` case (`lib/layout-text.ts:66-80`, `lib/wrap.ts:93-100`).
- m1 (forced marks do not reach string callers): addressed by a different design, a rule on the line strings ((a) the line ends in a D1 symbol, (b) the line is one alphanumeric run). The rule is incomplete; see the new m1.
- m2 (deck measuring): resolved. `render-deck` falls back to `atom.length * size` (`lib/present/render-deck.ts:73`). That is wider than any Latin glyph run, so fragments break early and never cross. The PPTX deck measures whole strings with `engine.textBox` (`lib/pptx-deck-edge-core.ts:59`), so "measured directly" holds there.
- m3 (D2 push ignores symbol-first order): resolved. D2 now picks the break in D1 order, and the example `192.0.2.10:` / `8080）` is right.
- m4 (`frame` definition, non-rectangular frames): resolved. `frame` is the inner edge of the ink. Diamonds, circles and pills are declared by an inscribed rect or left out and listed.
- m5 (ascent/descent for replaced fonts): resolved. The node path already has them (`lib/node-measure.ts:8`), so making them optional on `Measured` is cheap.
- n1 (overlapping PRs): partly resolved. #629 and `lib/deck-layout.ts` were added. The "基点" line still says 314ca854, and #626 is gone with no note of what it added; see n1.

## Findings

### m1 (Minor): The string rule for D1 breaks misses D1 breaks that share a line with other text, and it hides D2's last-grapheme warn
- Evidence: on main, a Latin run is a single atom (`splitAtoms('see verylongword')` gives `['see',' ','verylongword']`, and a URL is one atom). The wrapper never splits such an atom. After U1, then, every Latin|Latin break that `wrapStyledAtoms` makes comes from D1 or from D2. D1 does not say that an overlong unit starts on a new line, so its fragments fill the current line. I stood in for D1's grapheme step with `breakOverlongAtoms` + `wrapAtoms` at 10 px per character, ran `midWordBreaks` with the source text, and applied rules (a)/(b):
  - `see verylongwordhere`, width 100: `see verylo` / `ngwordhere`. The break is flagged, and (b) fails because the line has a space, so the warn stays. Its keepWords advice cannot help.
  - A URL whose last segment is longer than a line gives lines like `ex.com/aver` / `y...` under D1's own order. The line holds symbols and ends in a letter, so (a) and (b) both fail and the warn stays.
  - In the other direction, D2 says that pushing the last grapheme (`abcdefgh）` in a line that just fits `abcdefgh`) should warn ("列が狭いことの知らせとして正しい"). The left line `abcdefg` is a single alphanumeric run, so (b) exempts it and no warn appears.
- Fix: the implementation PR can do either of the following. (1) Have D1 start an overlong unit on a new line and widen (b) to "the trailing alphanumeric run of the line starts the line or follows a D1 symbol". Exclude a next line that is one grapheme plus a `CANNOT_START_LINE` mark (D2's case). (2) Return the forced break indices next to the strings from `wrapAtoms` (as an optional second result) and keep them on the laid-out run. Add the three inputs above to U1's tests.

### m2 (Minor): table has no `inventory` hook on main, so declaring it in U2 replaces the public `whole` item
- Evidence: the ADR says the existing `inventory` hook returns text rects and frame polygons per part. Only 9 bands under `lib/bands/` define it (areas, banner, box, caption, connect, grid, group-row, group, swimlane). Table falls back to `whole` (`lib/core.ts:301`, `lib/inventory-core.ts:7-12`). `LaidOutDiagram.inventory.items` is documented in the README ("個別の目録に未対応の帯は、帯全体を表す `whole` として記録する"), and `InventoryItem` is exported from `lib/plugin.ts:7`. Adding a hook to table that returns only `framed-text` would drop the `whole` rect that consumers and the overlap checks read today. The new union member is also a type change for plugin code that switches over `kind`.
- Fix: say that a part with no detailed inventory keeps `whole` and adds `framed-text` items next to it. Note the new `kind` as an addition to a public type (README section and changelog).

### m3 (Minor): D1 sends parts that opt out (`breakLong: false`) to "D7's list", but D7 only counts `framed-text`
- Evidence: D7 decides "declared" by whether `inventory` returns `framed-text`. That is about the D3 check, not about D1 wrapping. If comic later declares `framed-text`, it drops off the list, although it still does not break long words. Cloud keeps its own `breakOverlongAtoms`, which is a second D1 path that no list shows. No wrong figure results: comic sizes the balloon to the widest unit (`lib/comic/reserve.ts:38,53`).
- Fix: either list the D1 opt-outs separately (a short fixed list in the D7 test, or a grep for `breakLong: false`), or cut the sentence from D1 and name comic in the README note.

### n1 (nit): Base line and overlap notes
- "基点" still says `main(314ca854)`. Main is now `d4443ca5` and includes #626, which measures badge word pieces in `lib/layout-table.ts`. D1's per-character table should match or reuse that, and the ADR does not say so. #631 also touches `lib/atoms.ts` (the home of `splitAtoms`, `graphemes` and `textWidth`), which D1 uses; that file is missing from the U1 file list. D3 says the browser path cannot give ascent/descent. `canvasMeasurer` already reads `fontBoundingBoxAscent`/`Descent` (`lib/web-measure.ts:55-57`) and could return them.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 1)
