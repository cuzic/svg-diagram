# PR #524 review (Opus, round 3)

Target: feat/adr0088-u7-compare-highlight @ 7bec1ec6 (delta 38ffb697..7bec1ec6)

## Conclusion
The round-2 Major is fixed. The pill is back to full `lh` (18px). The badge band grows by `lh + 4`. A descender label (`Typing`) and the default `推奨` both stay inside the pill in light and dark mode, with clear space between the pill and the body rule. The new pill-fit test models the text box with a fixed em box rather than real font metrics, but it does guard the geometry bug. Every baseline and pill-height mutation tried below is killed, including the round-2 shape. The no-badge path is unchanged. Budgets match Q11. converged: yes.

## Previous round
- **M1 (descenders out of the pill): resolved.** Checked by rendering with resvg (8x crops) at size 14.
  - `Typing`: pill `M684.1,52 … 729.1,70` (18px), baseline y=66, so the descenders end around y≈69.4, inside y=70.
  - Body rule at y=72, stroke 2: about 1px of clear space between pill and rule.
  - Default `推奨`: same pill box, ink inside.
  - Dark mode is the same. `checkDiagram` reports nothing.
- **n1 (duplicate names in the alt): resolved.** `highlight: ['Option Y', 'Option Y']` gives `（推奨: Option Y）`, and a test pins `['Y', 'X', 'Y']` → `X、Y` (column order, no repeats).
- **n2 (rule wording): resolved.** ADR U7 item 7 now says the rule looks at `em` words in text bands.

## Does the pill-fit test guard the bug?
The test models the text box as baseline − round(0.88·size) to baseline + round(0.24·size), the same fallback `lib/font-box.ts:19` uses. With the test's `geom` (size 14) that gives 2px of room above the text and 1px below it. Mutations, run against the `pins a` test only:

| Mutation | Result |
| --- | --- |
| baseline +2 | killed by "推奨: text box bottom stays in the pill" |
| baseline −3 | killed by "text box top" |
| round-2 shape (pill `lh - 4`, centred in the grown band) | killed, first by the pill-top assertion; under the model its text bottom would also be +21 > +20 |

So the test catches the class of bug from round 2: pill height or text position changes with the font size held fixed. It cannot catch a font whose real bold descent is more than 0.24em, and the `Typing` case adds nothing over `推奨` because the model ignores glyph shape. In the real rendering (resvg, the bundled bold font) the `g`/`p` descenders stay visibly inside the pill in the 8x crops. That is acceptable for a layout unit test, and the ADR (U7 item 8) explains why the measured ascent (16px at 14px, a line-box maximum) cannot be used.

## Findings

### n1 (nit): the gap to the rule is about 1px
- `lib/charts-rating-table.ts:59,78`. The pill bottom is at `bodyT - 2` and the 2px rule is centred on `bodyT`, so only about 1px of space shows. It reads fine in both themes. `lh + 6` with the pill at `+3` would look a little airier, but this is a matter of taste.

### n2 (nit): the `Typing` pill-fit case is redundant under the em-box model
- `test/charts-compare.test.ts` (in `boxInPill`). The model uses the same ascent and descent for any label, so the second call checks exactly what the first does. A comment saying so, or dropping it, would avoid suggesting that glyph-specific descent is tested.

## Checks run
- `tsc -p .`: clean. `biome lint` on the touched files: clean.
- `node scripts/bundle-size.ts`: `./browser` 1,119,149 / 1,119,168. ceil64(1,119,149) = 1,119,168, matching Q11.
- `check-package-bundles`: exit 0.
  - `Vite: Spec catalog: harvey` 99,196 / 99,200 (ceil64, correct; unchanged since round 2).
  - `Vite: Spec catalog: compare` 99,827 / 103,000.
- Full `node --test "test/*.test.ts"`: only the 8 known local failures (emoji x2, Chromium atoms x2, Japanese system font, layout-budget, rich tspan lint, lint-cli examples). harvey and compare tests and goldens pass, so harvey and the no-badge path are unchanged (the delta only touches the `badge !== undefined` branch and `headH` when a badge is set).

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 2)
