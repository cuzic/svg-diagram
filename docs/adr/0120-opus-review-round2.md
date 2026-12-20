# ADR 0120 review (Opus, round 2)

Target: docs/adr-0120-text-within-rules @ dde670dbc10b2c3a7b2941d94429126df3d38eed

## Conclusion
Round 1 is mostly addressed: D1 now lives in `wrapStyledAtoms`, the re-measure goes through the real (shaped) measurer, D8 uses the in-process verdict, vertical wordart is in D2, and the inventory hook is reused. Three new gaps remain. The single-unit exception keeps the hang that D2 says to stop everywhere. The opening-bracket pull-forward pass overflows the next line the same way the hang does. And the proposed `framed-text` item cannot describe a line with a bold span or a centred line, so the re-measure can pass the background's own bold-cell case. converged: no.

## Previous round
- M1 (box path skips `wrapAtoms`): resolved. D1 is placed in `wrapStyledAtoms`, which `layoutBoxContent` calls directly (`lib/layout-text.ts:119`) and `wrapAtoms` wraps (`lib/wrap.ts:167-168`). New m3 covers callers that carry data in the atom.
- M2 (circular kerning check): resolved in principle. The node measurer shapes with harfbuzz, kerning included (`lib/font-metrics.ts:4, 99-105, 172-183`), and the browser measurer uses canvas/DOM widths (`lib/web-measure.ts`). Re-measuring whole lines through the same `measure` option therefore sees real advances. The item it re-measures is under-specified (new M3).
- M3 (`text-mid-word-break` collision): partly resolved. D2 now pushes units, not characters, and the exemption is stated. But the finding site has no widths to apply it (new m2).
- M4 (no D8 mechanism): resolved. `build()` returns `verdict.warnings`/`findings` (`lib/dsl/io.ts:71`), and `assertBuildOutput` fails on problems (`lib/build-verdict.ts:5-10`). D8 no longer needs data in the lint process.
- M5 (vertical wordart): resolved. `lib/wordart-vertical.ts` is named in D2 and U1.
- m1 (second hook): resolved. `framed-text` is a new `InventoryItem` kind. Table has no `inventory` today (it falls to `whole`, `lib/core.ts:301`), so U2 adds one.
- m2 (vertical near-rule volume): resolved. Counted in U2, with an owner decision.
- m3 (PPTX): resolved. Out of scope, with a pointer to ADR 0027 / #625.
- m4 (open PRs): partly resolved. #631 and #634 are named, but other overlapping PRs are not (new m5).
- n1: resolved.

## Findings

### M1 (Major): The "only one unit on the line, keep it" exception keeps the hang, which contradicts D2 ("stop hanging in every part"). Once D3 lands, it turns correct text into a check failure the author cannot fix.
- Evidence: on main, `wrapAtoms(splitAtoms('テスト）です'), {maxWidth: 42, atomWidth: 14px/char, mode: 'phrase'})` gives `['テスト）', 'です']`: a 56px line in a 42px frame. Under the ADR, `テスト` is the only unit on the line and fits, so it is neither "longer than a line" (last-character case) nor pushable, and `）` stays: the same overflow. The same happens to an IP/host word that exactly fills a row box and is followed by `）` (the background's own `192.0.2.10:8080` case: `splitAtoms('192.0.2.10:8080）')` gives `['192.0.2.10:8080', '）']`). The reason given ("送ると送り続ける") does not hold for pushing the unit's last grapheme: the line keeps at least one character, so the loop ends. Open question 2 accepts the overflow and lets D3 flag it.
- Fix: when the line holds only that unit, treat unit + mark as overlong (D1): push the unit's last grapheme, which D1's `text-mid-word-break` exemption already covers. Keep the hang only when the unit is a single grapheme. Add the repro above to U1's tests.

### M2 (Major): The second pass that pulls an opening bracket onto the next line makes that line wider than the frame. D1/D2 leave it alone, so after U2 it becomes a `text-crosses-rule` problem on ordinary Japanese, and today it is a silent overflow.
- Evidence: `lib/wrap.ts:150-158` does `must(lines[i + 1]).unshift(last)` with no width check. Ran on main (14px/char, maxWidth 70): `あいうえ（かきくけこさしす` -> `['あいうえ', '（かきくけこ', 'さしす']` (84px line); `あいうえ「かきくけこさしす` -> same (84px); `ab cd (efghi jk` -> `['ab cd', '(efghi', 'jk']` (84px); `あいうえ（かきくけこ）です` -> `['あいうえ', '（かきくけこ）', 'です']` (98px: pull-forward and hang together). All three modes (`phrase`, `char`, `bunsetsu`) behave the same.
- Fix: put this pass in U1. Either break before the opening bracket during the main loop (treat `CANNOT_END_LINE` + the next unit as one unit), or re-flow the following lines after the pull. Test that no line is wider than `maxWidth` except a single grapheme.

### M3 (Major): The proposed `framed-text` item `{lines, size, weight, font, x, y}` cannot describe what the re-measure must measure. A box line with a bold span is re-measured at one weight, and a centred or right-aligned line has no anchor, so D3 can under-measure or misplace the line and pass an overflow, including the background's "bold cell `）`" case when the bold is a span.
- Evidence: box/row/group text is wrapped as `StyledAtom {text, weight, tone}` with per-span weights inside one line (`lib/layout-text.ts:57-75`, `em()` spans). A single `weight` per item reads either 400 or 700 for the whole line. One `x, y` for several `lines` gives no per-line baseline. The existing `text` item stores a finished `rect` (`lib/types/inventory.ts:4-8`), but `framed-text` keeps only an origin, so the check must rebuild the left edge from the anchor and the re-measured width.
- Fix: declare one entry per drawn line, with `runs: [{text, weight}]`, `size`, `font`, the baseline `y`, the anchor `x` and `anchor: 'start' | 'middle' | 'end'` (as emitted). D3 measures the sum of the runs at their own weights.

### m1 (Minor): D3's vertical extent "from the font's ascent and descent" is not available through the measuring contract the check runs on.
- Evidence: `Measured` is `{w, h}` (`lib/types/core.ts:317`). The node measurer folds ascent and descent into `h` (`lib/font-metrics.ts:181`, `lib/node-measure.ts:9`), and so does the web measurer (`lib/web-measure.ts:56`). `textBox` (with ascent/descent) is node-only. Renders in the browser, the MCP worker and the VS Code preview pass their own `measure`.
- Fix: say whether `Measured` gains optional `ascent`/`descent` (a public option type; callers that omit them fall back to what?), or which approximation is used (for example `h` split by a fixed ratio, or the inventory's existing 1.0em / 0.3em).

### m2 (Minor): The `text-mid-word-break` exemption ("only when the word alone is wider than the line") has no data where the rule runs, so as written U1 still fails `check --strict` on every URL it breaks.
- Evidence: `midWordFindings` sees only `laidOut` lines and the source text (`lib/mid-word-findings.ts:17-20`), and `midWordBreaks(lines, text)` (`lib/text-rules.ts:26`) has no widths or wrap width.
- Fix: have `wrapStyledAtoms` mark forced breaks (for example a set of line indices on the laid-out run), and have the rule skip them; test it in U1.

### m3 (Minor): The D1 split happens inside generic `wrapStyledAtoms<A>`, but some callers keep width or grouping in the atom, and one wrapper measures outside core.
- Evidence: `lib/comic/reserve.ts:52` uses `atomWidth: a => a.w`, so a fragment made by spreading `{...a, text}` keeps the whole word's `w` (today `base >= widest` hides it). `lib/image.ts:79-86` sets `glue` across bracket groups, which a spread would copy onto every fragment. Deck text measures its own atoms and falls back to `atom.length * size` for anything else (`lib/present/render-deck.ts:71-73`), so D1's per-character measuring in `core.ts` does not reach it: a long URL on a slide breaks at about twice the width it needs.
- Fix: say how a fragment of type `A` is built (for example a `split(atom, text)` callback per caller, defaulting to `{...a, text}` with `glue` handled), and list the deck measure path in U1.

### m4 (Minor): Bundle budgets are not mentioned. D3's re-measure and rules go into the core every entry bundles, and `framed-text` items carry line strings, so `scripts/check-package-bundles.ts` budgets (ADR 0080/0088 practice) will move. U2 should say it re-measures and raises them, as an owner decision.
- Evidence: `scripts/check-package-bundles.ts:9, 127-128`; #626's CI failed on budgets of a few bytes.
- Fix: one line in U1/U2.

### m5 (Minor): Other open PRs touch the same code and are not named: #626 (`lib/layout-table.ts`: per-letter and per-piece badge measuring, `cutToFit`; overlaps D1's measuring and the table declaration in U2), #562 (`lib/core.ts`, `lib/band-def.ts`, `lib/layout-core.ts` where the inventory is built), #630 (`lib/layout-core.ts`).
- Evidence: `gh pr list` with file lists.
- Fix: add them next to #631/#634 in U1/U2.

### n1 (nit): "検討した案" still says D1 is placed "at the `wrapAtoms` entry", and open question 1 says the drift is checked "on U1's examples", but the re-measure that can see it arrives only in U2.
- Evidence: `docs/adr/0120-text-within-rules.md:97`, and the open questions section.
- Fix: say `wrapStyledAtoms`. Either move the drift measurement to U2, or note that the per-character sum usually over-estimates (negative kerning, ligatures), which is the safe side, for U1.

## Verdict
converged: no (Blocker 0 / Major 3 / Minor 5 / nit 1)
