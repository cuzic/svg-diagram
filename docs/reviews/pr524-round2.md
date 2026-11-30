# PR #524 review (Opus, round 2)

Target: feat/adr0088-u7-compare-highlight @ 64574130 (delta 396fc319..64574130)

## Conclusion
M1 and m2 to m4 are fixed and checked by behaviour. The m1 fix created a new problem. The pill is now `lh - 4` = 14px tall, but the label is still drawn at the full 14px bold size, so the pill no longer holds the label's glyphs. Any Latin label with a descender (`y g p q j`, e.g. `Typing`) spills white ink out of the bottom of the pill, onto the pale header tint and the 2px body rule, and `check` says nothing. The default CJK label only just fits, with no padding. That is a Major ("a specific input draws a wrong diagram while `check` passes"). converged: no.

## Previous round
- **M1 resolved.** `node scripts/bundle-size.ts` gives `./browser` 1,119,119, and ceil64 of that is 1,119,168 = `bundle-budget.json:2`. ADR U7 item 5 has the same numbers.
- **m1 resolved, but caused M1 below.** The pill is `M484.5,52 … 514.5,66` and the body rule is at y=68, so there is a 2px gap now. The no-badge path is unchanged: only the badge branch changed, and the harvey and compare tests and goldens pass.
- **m2 resolved.** The `<desc>` now ends `…（推奨: Plan B）`, and nothing is added without `highlight`. Exact-string tests cover the default label and a custom label.
- **m3 resolved.** These mutations are now killed: the badge at the column's left edge (1 fail), the pill with `op: 0.5` (1 fail), and the pill drawn at full band height again (1 fail).
- **m4 resolved.** ADR U7 item 1 no longer names R2.
- **nits:** the a11y test was dropped and documented (item 7). The code-point vs UTF-16 counting was documented (item 3). README and `charts.md` now give the default and the 6-character limit. All are acceptable.

## Findings

### M1 (Major): label glyphs spill out of the shrunken pill (regression from the round-1 m1 fix)
- Evidence: `lib/charts-rating-table.ts:78-80`.
  - The pill spans `y = g.y + headH0 + 2` to `+ lh - 4`: 14px tall at the default size 14.
  - The text is `c.text(badge, …, c.mid(y + h / 2), …, {bold: true})` at the full chart size 14.
  - With `highlightLabel: 'Typing'`, the pill is `M676,52 … 725,66` and the text baseline is y=64, font-size 14.
  - The descenders of `y p g` reach about y=67. Rasterised with resvg at 8x, they cross the pill's bottom edge as white strokes over the light tint, and the `g` touches the black body rule at y=68.
  - `checkDiagram` reports no findings and no problems for this diagram.
  - The default `推奨` fills the pill's whole height, with its ink at y≈52–66 and no padding at all.
  - In round 1 the pill was `lh` tall (bottom at 68) and held these descenders. Only the bottom gap was wrong.
- Fix: make the pill hold the text, not just clear the rule. Either:
  - keep a full-`lh` pill and grow the badge band by `lh + 4` (2px gap above and below), or
  - draw the label smaller (e.g. ~0.8x size, as tags do) inside the `lh - 4` pill.

  Then add a test that a descender label's text box (baseline + descent) stays inside the pill. The current test pins `pillTop = bodyT - 16` and `pillBottom = bodyT - 2` but never relates them to the text.

### n1 (nit): duplicate highlight names repeat in the alt
- `highlight: ['Y', 'Y']` is accepted (as in harvey) and gives `（推奨: Y、Y）`. `compareAlt` (`lib/charts-compare.ts:73`) could list `s.cols.filter(k => s.highlight.includes(k))` instead, which also puts the names in column order.

### n2 (nit): ADR U7 item 7 misdescribes the rule
- Item 7 says `a11y-color-only-emphasis` looks at "影つきの文". It looks at `em`-emphasised words in text bands (`lib/legacy-core.ts:157`).

## Checks run
- `tsc -p .`: clean. `biome lint` on the touched files: clean.
- `test/charts-compare.test.ts`: 21/21 pass.
- `bundle-size`: see M1 under Previous round.
- `check-package-bundles`: exit 0.
  - `Vite: Spec catalog: harvey` 99,196 / 99,200. Only 4 bytes are left, so the M1 fix will probably need this budget raised to the new ceil64.
  - `Vite: Spec catalog: compare` 99,793 / 103,000.
- Full `node --test "test/*.test.ts"`: only the 8 known local failures.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 0 / nit 2)
