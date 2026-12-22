# ADR 0120 review (Opus, round 1)

Target: docs/adr-0120-text-within-rules @ 0d07086171881ef036fe6ef2cab950ce02afe8a3

## Conclusion
The direction (declared frames rather than SVG inference, one shared wrapper fix) fits the codebase, and the stages are mostly cut sensibly. But the design does not carry out D1 for the main box path (box / row / group text goes through `wrapStyledAtoms`, not `wrapAtoms`), the kerning safety net for D1 is circular, D1/D2 collide with the existing `text-mid-word-break` rule, D8 has no workable mechanism in the build lint, and D2 misses a second hanging implementation. converged: no.

## Previous round
none

## Findings

### M1 (Major): D1 placed "at the `wrapAtoms` entry" does not reach box / row / group / caption / banner text, so the row-box example in the background is not fixed and U2 then turns it into a check failure the tool cannot repair.
- Evidence: `lib/layout-text.ts:119` (`layoutBoxContent`) calls `wrapStyledAtoms` directly; `lib/layout-row.ts:59,82` and `lib/bands/box.ts` use `layoutBoxContent`; `lib/wrap.ts:167-168` shows `wrapAtoms` is only a thin wrapper over `wrapStyledAtoms`, and the ADR's open question 3 limits U1 to `wrapAtoms`. Ran `wrapAtoms(splitAtoms('ホスト https://example.com/very/long/path'), maxWidth 80)` on main: the URL stays one overlong line (as expected today); after U1 the same text in a box would still do so. Table cells are covered (`lib/seq-table-text.ts:9` -> `wrapAtoms`), boxes are not. D1/D4 say all parts.
- Fix: do the overlong split inside `wrapStyledAtoms` (per glued unit, keeping each piece's weight/tone), so `wrapAtoms` and every styled caller get it in U1; otherwise move the box declaration out of U2 until the box path breaks long words.

### M2 (Major): The ADR says the kerning drift of the "sum of character widths" fallback "is caught by D3's 2px check", but D3 measures text with the same table-based `widthOf`, so it sees the same approximate width and cannot detect the drift.
- Evidence: D1 "引くとき" and D3 both go through `lib/core.ts:318-319` `widthOf`; a line of fragments is re-split by `textWidth` (`lib/atoms.ts:30-33`) into atoms that hit the same fallback. Only the SVG-side check (`lib/svg-lint.ts` check 4, using shaped widths from `lib/font-metrics.ts` `textBox`) sees real advances. Open question 1 ("confirm on U1 examples") therefore has no tool behind it.
- Fix: state the real safety net (compare each emitted fragment line against the shaped width from `font-metrics`/svg-lint in a U1 test over `examples/`, or measure emitted lines whole in a second pass), and drop the claim that D3 catches it.

### M3 (Major): D1's grapheme breaks and D2's "push the previous character" both trigger the existing `text-mid-word-break` warn, which fails `check --strict` with advice ("keepWords: true") that cannot help; the ADR does not mention the rule.
- Evidence: `lib/mid-word-findings.ts:27` (warn, advice text), `lib/text-rules.ts:26-50`, used by `lib/legacy-core.ts:294` and `lib/spec-selective.ts:140`. Ran `midWordBreaks(['https://exa','mple.com'], 'https://example.com')` -> one break (`word: 'example'`). On main `wrapAtoms(splitAtoms('あいうえテスト）です'), maxWidth 98, 14px/char)` gives `['あいうえテスト）','です']` (112px line, the hang); a literal D2 ("move the previous character") gives `あいうえテス / ト）です`, and `midWordBreaks` reports `word: 'テスト'`. In phrase/bunsetsu mode the katakana run is one glued unit (`lib/wrap.ts:35-43, 89-91`), and span `glue` keeps Latin words whole.
- Fix: say that D2 pushes the previous breaking unit (glued run / span-glued word), not a character, with "only one unit on the line" as the keep-in-place exception; and say how `text-mid-word-break` treats a word wider than the line (exempt it, or give advice that matches D1).

### M4 (Major): D8 has no workable mechanism: the build lint is a separate `lint-svg.ts --strict` process that only has the SVG file, and telling "declared" text from undeclared text in the SVG needs exactly the per-part marks D5 rejected.
- Evidence: `lib/dsl/io.ts:63-69` runs `node lint-svg.ts <out> --strict` (default `lint: true`, advisories fail the build); `lib/svg-lint.ts:138-160` check 4 works on SVG geometry only; `lib/lint-browser.ts` is the same five checks in Chromium and `test/svg-lint.test.ts` keeps the two equal; `lib/geometry-checks.ts` and `lib/spec-edge-core.ts` also call `lintGeometry`.
- Fix: choose and write down the mechanism (for example: run the D3 rules in-process in `finishBuild` from the laid-out frames and pass the declared text boxes to `lintGeometry` as an exclusion set, keeping svg-lint and lint-browser in step), or drop "the same rule name in build" until that exists.

### M5 (Major): D2 ("stop hanging in every part") is not carried out for vertical wordart, which has its own hanging implementation outside `lib/wrap.ts`.
- Evidence: `lib/wordart-vertical.ts:16-18, 88-106` (marks "hang below a full column", `hung = hangs = true`); `lib/cloud.ts:42` documents that a line may run one character past the edge for kinsoku.
- Fix: list `wordart-vertical.ts` in U1 (push out there too), or record it as an exception for the owner to approve.

### m1 (Minor): D5 adds a new hook and `lib/text-frames.ts` although band definitions already have an `inventory` hook that returns owned text rects and frame polygons, with a `whole` fallback for undeclared bands, and box/grid/group/group-row/swimlane/caption/banner already implement it.
- Evidence: `lib/band-def.ts:164`, `lib/types/inventory.ts` (`text` rect = 1.0em above / 0.3em below + 0.125em sides, `frame` poly), `lib/core.ts:299-301`.
- Fix: extend the inventory items with "frame this text belongs to + which sides are ruled" and derive D7's list from it, or say why a second hook and a second text-box definition (D3 uses ascent/descent) are needed.

### m2 (Minor): D3's vertical test with the font's ascent/descent is likely to flag `text-near-rule` (warn, fails `--strict`) on every dense table and table badge, which is not called out next to the U2 count.
- Evidence: `lib/layout-table.ts:24,28` (`padYDense: 4`, `TABLE_BADGE.padY: 3`); `lib/font-metrics.ts:162-167` ascent/descent rounded from the font (larger than the em box for CJK fonts).
- Fix: say whether top/bottom edges are checked in U2 and with which box, and include dense tables in the U2 count.

### m3 (Minor): The PPTX output is not covered: D1/D2 change the lines it receives, but D3 only judges SVG layout and PPTX re-flows with PowerPoint's own wrap and an estimated width.
- Evidence: `lib/pptx/text.ts:27-33` (laid-out lines joined with `<a:br>`), `lib/pptx/prims.ts:93-108` (`estimatedWidth`, `wrap="square"`).
- Fix: one line stating PPTX is out of scope for D3, or which PPTX test asserts the fragment lines are kept.

### m4 (Minor): Open PR #631 edits `lib/svg-lint.ts` check 4 and chip text boxes, and #634 edits `lib/core.ts`; both overlap D8 and the D1 `widthOf` change.
- Evidence: `gh pr list` / `gh pr diff 631`.
- Fix: note the dependency so U1/U3 rebase on them.

### n1 (nit): The background says build "shows a note" for text out of its box, but build runs `lint-svg.ts --strict`, where advisories fail the build.
- Evidence: `lib/dsl/io.ts:34-36, 63-69`; `lint-svg.ts:12, 298`.
- Fix: reword to "build fails (lint --strict) while check passes".

## Verdict
converged: no (Blocker 0 / Major 5 / Minor 4 / nit 1)
