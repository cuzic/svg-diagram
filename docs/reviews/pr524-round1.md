# PR #524 review (Opus, round 1)

Target: feat/adr0088-u7-compare-highlight @ 65dabaaca52ce0fd2efb1ff0142e8fec12c19d8f (base main d6886e93)

## Conclusion
The feature works as ADR 0088 D5 asks. The highlighted column gets harvey's exact tint and frame, the badge sits under the column name, and the header grows by one `lh` only when there is a badge. Label, column and width errors are raised in both TS and spec. The no-highlight path is unchanged: `headH0 == headH` and every other call site reads `headH0`, and harvey's and compare's existing tests and goldens all pass. One budget is not what Q11 asks for: `./browser` is set one 64-byte step above the ceiling of the measurement. That is a Major by the severity table ("violates an ADR decision"), but the fix is one line. The rest is minor: the badge sits flush on the body rule, the `<desc>` does not say which column is recommended, and a few tests do not check enough. converged: no.

## Previous round
None (round 1).

## What was checked
- Full `node --test "test/*.test.ts"`: only the known local failures (Chromium atoms x2, emoji x2, Japanese system font, layout-budget, rich tspan lint, lint-cli examples). The harvey and compare tests and the goldens pass.
- `node scripts/bundle-size.ts`: `./browser` 1,119,029 bytes (matches the PR's own figure).
- `tsc -p tsconfig.build.json` + `check-package-bundles.ts`: exit 0. `Vite: Spec catalog: harvey` 99,188 (budget 99,200 = ceil64, correct). `Vite: Spec catalog: compare` 99,696 / 103,000, `Vite: compare` 80,542, `Vite: Harvey` 81,347. All within budget.
- Rendered light/dark/two-highlight cases with invented text and rasterised them with resvg. The frame and tint match harvey, the badge is centred, and `check` reports nothing.
- Mutations (`test/charts-compare.test.ts`):

  | Mutation | Result |
  | --- | --- |
  | drop badge from `compareTexts` | killed (4 tests fail) |
  | drop the width `fail` | killed |
  | head baseline from `headH` instead of `headH0` | killed |
  | drop spec "needs highlight" | killed |
  | header growth `lh + 4` | killed |
  | badge on the non-highlighted column | killed |
  | badge x at the column's left edge | **survives** |
  | pill `op: 0.5` | **survives** |

## Findings

### M1 (Major): the `./browser` budget is not ceil64(measured) as Q11 requires
- Evidence: measured 1,119,029 (`node scripts/bundle-size.ts`, same as the PR text). ceil64(1,119,029) = 17,485 x 64 = **1,119,040**. `bundle-budget.json:2` sets 1,119,104 (= 17,486 x 64), one step too high. The ADR text `docs/adr/0088-arch-frames-and-compare-cells.md:424` says "64 バイト切り上げ 1,119,104", which is the same arithmetic slip. The earlier units (U6: 1,117,979 -> 1,118,016) got it right. The harvey per-part value (99,188 -> 99,200) is correct.
- Fix: set `./browser` to 1,119,040 in `bundle-budget.json` and in the ADR's U7 item 5. Re-measure after merging main if #523 lands first.

### m1 (Minor): the badge sits flush on the body rule
- Evidence: `lib/charts-rating-table.ts:59,78`. The pill spans `y = g.y + headH0` to `g.y + headH0 + lh`, which is exactly `bodyT`. The 2px body rule is drawn at `bodyT` after the pill, so it covers the pill's bottom 1px. In the rendered SVG the pill is `M486.5,50 … 512.5,68` and the rule is `M20,68 L920,68` with stroke-width 2. The gap is ~6px above the badge and 0 below, so it looks pinned to the line. `check` does not flag it.
- Fix: grow the header by `lh + 6` (or similar) and keep a few px between the pill's bottom and `bodyT`. Or make the pill `lh - 4` tall and centre it in the band.

### m2 (Minor): the recommendation does not reach the accessible description
- Evidence: `lib/charts-compare.ts:71`. `compareAlt` is unchanged (ADR U7 item 4). The root `<svg>` is `role="img" aria-labelledby="svg-title svg-desc"`, so the badge `<text>` is not read. The `<desc>` lists every cell but not which column is 推奨. harvey's highlight is only emphasis, but this badge is a stated claim, so the argument "harvey doesn't either" does not carry over.
- Fix: append e.g. `（推奨: Plan B）` with `highlightLabel` and the highlighted column names to `compareAlt` when `s.badge` is set. harvey's output does not change.

### m3 (Minor): tests do not pin where the badge sits horizontally or how the pill looks
- Evidence: in `test/charts-compare.test.ts:244-266`, moving the badge text to `left + j * colW` (the column's left edge) survives. So does giving the pill `op: 0.5`. The test only checks the badge's y order and `fill`.
- Fix: assert `badge.x` equals the column centre (and the pill's bbox is centred and within `colW - 16`). Assert the pill has no `op`.

### m4 (Minor): ADR U7 item 1 attributes the pillSvg decision to "R2 (spike)"
- Evidence: `docs/adr/0088-arch-frames-and-compare-cells.md:420` says "R2（spike）の結論: `pillSvg` は使わず". In this ADR, R2 (`:265`) is the U4 spike about adding headings to `bend: 'auto'` avoidance. D5 (`:192`) only says "ADR 0081 の `pillSvg`". The decision itself (Canvas primitives, because `pillSvg` returns an SVG string) is sound.
- Fix: drop "R2" and call it "D5 の `pillSvg` の代わり" (or similar).

### n1 (nit): the a11y test can never fail
- `a11y-color-only-emphasis` (`lib/legacy-core.ts:157`) looks only at `em` words in text bands. It can never fire on a chart, so the U7 test passes whatever the table draws. That is fine to keep as the ADR asked, but it proves nothing about the badge.

### n2 (nit): the TS has no 3-item cap (D5 says 3)
- This is a documented deviation (U7 item 3) and matches harvey's TS, so it is acceptable. The spec caps it at 3.

### n3 (nit): TS and spec count characters differently
- `resolveCompare` counts code points (`[...label].length`). The spec validator counts UTF-16 units (`lib/spec-validation.ts:21`). A 6-character label with an astral character passes TS and fails the spec. This is the shared spec-kit convention, so a note is enough.

### n4 (nit): docs omit the default and the limits
- README `:351` and `skills/svg-diagram/references/charts.md:27` do not say the default 推奨, the 6-character limit, or the column-width error. The signature cell still reads `{corner}`.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 4 / nit 4)
