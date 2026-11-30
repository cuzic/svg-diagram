# PR #522 review (Opus, round 1)

Target: feat/adr0088-u6-legend-collision @ 695331c79d0671a76d0390f658bdc5c53f5edc75

## Conclusion
The check does what D7 asks. `legend-swatch-identical` compares the same fields that `renderLegend` draws: shape, fill, frame colour, frame width, dashes and doubling. It does this after tone overrides, theme and paint. It skips line, edge and FTA samples. It names both entries and says how to fix it. `accept` turns it into an info. It reaches `check`, `build`, JSON spec (`renderSpec`) and deck (`renderDeckSpec`) findings. The selective and full entries give the same verdict for light, dark, auto and accept. All six U6 acceptance cases pass. The schema, README and skill are updated, and both budgets are exactly ceil64 of the measured size. CI is green. One gap blocks convergence: the paint for `appearance: 'dark'` has no test. A mutant that always compares the light paint survives the new test and every test file that combines a legend with dark.
converged: no

## Previous round
First round.

## Findings
### M1 (Major): no test covers `appearance: 'dark'`; a mutant that always compares the light paint survives
- Evidence (ran): in `lib/verify-legend-swatch.ts:42`, change `paintOf(ctx.tones, ctx.appearance)` to `paintOf(ctx.tones, 'light')`. Then run `node --test` on `test/legend-swatch.test.ts`, `rule-locations`, `comic-selective`, `diagnostics-hints`, `dark-theme`, `spec-selective`, `spec-edge`, `legacy-core`, `pptx-edge`, `charts*`, `semnet` and `quadrant`. Result: 0 failures (313 pass). The behaviour of the PR head is correct: `diagram({theme: 'blue', appearance: 'dark', tones: {new: {fill: '#111111', dark: {fill: '#222222'}}, accent: {fill: '#333333', dark: {fill: '#222222'}}}})` with a legend of new/A and accent/B warns once. The mutant drops that warning. The `auto` tests do not cover this, because `auto` goes through the other branch (`:43-46`).
- Fix: add a test with the same dark-only override under `appearance: 'dark'`. It should expect one warning, with no `暗い配色` suffix. The same diagram under `appearance: 'light'` should give none.

### m1 (Minor): the ADR's U6 section is inserted in the middle of U3's list
- Evidence (read): `docs/adr/0088-arch-frames-and-compare-cells.md:402-412`. The new `## 実装との差（U6）` (items 1–6) is placed before U3's item 8, `8. **試し（spike）は U3 にかかるものがない** …`. That U3 item now reads as U6's item 8, and U6 has no item 7. Also, the PR body says "ADR 0088 U6（D6…）", but the decision is D7 (B1). D6 is the 20-row limit.
- Fix: move U3's item 8 back above the U6 heading. In the PR body, write D7.

### m2 (Minor): the fix in the message cannot be followed in a JSON spec or deck, or for cause-tree roles that share a tone
- Evidence (ran): this spec `{"version":1,"title":"T","legend":"auto","parts":[{"type":"causeTree","nodes":[{"id":"a","label":"甲","role":"de"},{"id":"b","label":"乙","role":"io"}],"links":[{"from":"a","to":"b"}]}]}` gives the following through both `renderSpec` and `renderDeckSpec`: `凡例の『望む結果(DE)』と『中間目標』の見本が同じに見える。片方のトーンを替えるか、diagram({tones}) で色を替える`. The spec schema has no `tones` (top-level keys: `version … canvas, parts`). The two roles map to the same tone (`lib/cause-roles.ts:9,13`, both `new`), so retuning `new` changes both swatches. Other role pairs share a look in the same way: root/goal/start, injection/action/measure, and effect/step. For these inputs, neither fix in the message applies.
- Fix: when an item is a `role` swatch, say that the two roles are drawn alike, and that the fix is a different role or `accept`. For spec renders, either drop the `diagram({tones})` clause or also name `.svg-diagram.json` `"tones"`. Add one test for the role wording.

### m3 (Minor): the accept-hint registration is untested
- Evidence (ran): remove `'legend-swatch-identical'` from `documentAcceptHint` (`lib/document-findings.ts:64`). Then run `node --test` on `test/legend-swatch.test.ts`, `test/rule-locations.test.ts`, `test/comic-selective.test.ts` and `test/diagnostics-hints.test.ts`. Result: 0 failures. Without that entry, the line `→ 許容するなら … check --explain legend-swatch-identical` disappears from the CLI and spec output. It does appear today (ran: `svg-diagram check` on a new/accent legend).
- Fix: assert `documentAcceptHint('legend-swatch-identical')` includes `check --explain legend-swatch-identical`, as `comic-selective.test.ts:86` does for the comic rules.

### n1 (nit): solid and dashed solid are not flagged
- Evidence (ran): a legend of `{tone: 'solid', label: 'A'}` and `{tone: 'solid', dashed: true, label: 'B'}` gives no warning. This follows the letter of D7, because the dashed field differs. However, the README's `gray-tone-collision` text says a `dashed` frame on `solid` / `solid-danger` "は見分けにならない", because the frame has the fill's colour. Under that reading, these two swatches look the same.
- Fix: optional. Either treat `dashed` as no difference when the stroke equals the fill, or note the exception in D7 / README.

### n2 (nit): `.toLowerCase()` in the key is untested
- Evidence (ran): removing all three calls survives the 4 test files listed in m3. The colours in the tests are already lowercase. A `tones` override written in uppercase (`#FFFFFF`) against a lowercase built-in colour would go through this path.
- Fix: optional. Add one case with an uppercase override.

## What was checked and holds
- **D7 / U6 acceptance (ran)**: these warn: new/A with accent/B, a role `de` against tone `new`, and an auto legend. These stay quiet: new/changed, two entries with the same label, a `tones` override of `new`, two line samples, edge samples, FTA samples, `role: obstacle` (hexagon) against plain, `role: root` (double) against accent, `mark: core` against plain, and `role: trim` (dashed) against changed. A collision on the dark side only, under `auto`, warns with `(暗い配色)`. A collision on both sides warns once, with no suffix.
- **Same tone listed twice on purpose (ran)**: `{tone:'new', label:'新規'}, {tone:'new', label:'追加'}` warns. D7 intends this: the labels differ and the looks are the same. `accept` lowers it to info with the reason.
- **Icons / line swatches**: `LegendItem` has no icon field. Line, edge and FTA samples return `undefined` from the key, in the same order as `renderLegend` (`lib/emit-legend.ts:20-55`).
- **Text colour (new vs accent)**: the legend swatch draws no text in the tone's colour, so the two swatches are identical pixels. The U6 acceptance requires a warning here, and that agrees with README's `gray-tone-collision` note that new/accent share a fill. Overriding `accent`'s text colour still warns (ran), which is correct.
- **Tones via `diagram({tones})` and `.svg-diagram.json`**: both clear the warning when they change the fill (ran: CLI with a config `tones`).
- **Nesting**: a legend inside `row([...])` or `group([...])` is still checked (ran).
- **Reach (ran)**: `check` (`a.ts:2:152: [legend-swatch-identical] …` plus the accept hint), `build` (on stderr), `renderSpec`, `renderDeckSpec`. Selective `renderBands` and full `renderInBrowser` give identical findings for light, dark, auto and accept.
- **Rules / schema / README / skill**: `RULE_DOCS`, `RULE_LOCATION` (`band`), the rule-locations fixture and the expected scope, `config.schema.json` `accept` (the staleness test passes), the README rule list, and `skills/svg-diagram/references/workflow.md`.
- **Budget (ran)**: `pnpm bundle-size` gives `./browser` 1,117,750, with the limit 1,117,760 = ceil64. `pnpm build && node scripts/check-package-bundles.ts` exits 0. `esbuild (Node): Selected table spec` is 120,838, with the limit 120,896 = ceil64.
- **Tests (ran)**: `pnpm test`: 4424 tests, 8 failures. All 8 are the known local ones: emoji ×2, Chromium atoms ×2, the Japanese system font, layout-budget, rich tspan lint, and lint-cli examples. Mutants killed: the `mark` width, `double`, the hexagon branch, the FTA skip, the line/edge skip, the same-label skip, the dark-only branch, the `seen` dedupe, and the trim dashes.
- **Golden**: unchanged (CI `golden (examples/out)` pass).
- **Privacy**: the tests, the fixture, the ADR and the commit message use invented wording only (`A`, `B`, `本文`).
- **Interference**: no other open PR touches `lib/rules.ts`, `lib/bands/legend.ts` or `bundle-budget.json`.
- **CI**: `gh pr checks 522`: test 1/3, 2/3 and 3/3, golden, and ooxml-xsd all pass.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 3 / nit 2)
