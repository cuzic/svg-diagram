# PR #518 review (Opus, round 1)

Target: fix/pack-color-lint-narrow-wrap @ fb25eb020b3310b9bd4562304bece52dd85bc8ac

## Conclusion
Both changes do what they claim. `stripFixedIcons` removes fixed-colour icon groups (nested groups and self-closing `<g/>` included) on the light side and on the dark side of an `auto` figure, and a colour written outside the icon is still `off-token-color` in light, dark and auto figures. `text-narrow-wrap` fires on narrow columns, names the id (title when there is none), carries a `file:line:col`, is silenced by `accept` (`check --strict` exits 0), and reaches `check`, `build`, deck rendering and `specFindings()`. No example fires it, and it does not double-report with `shrink-narrow-text`. The findings below are test gaps and one false negative, so this round converges: converged: yes.

## Previous round
None (round 1).

## Findings
### m1 (Minor): the dark-side strip in lint-svg has no test
- Evidence: mutating `lint-svg.ts` `stripFixedIcons(autoSides(src).dark)` → `autoSides(src).dark` leaves all 170 tests in `text-narrow-wrap`, `lint-fixed-icons`, `rule-locations`, `spec-selective` passing. The behaviour itself is correct: I rendered a fixed icon (nested `<g>`, `<g/>`, fill+stroke vendor colours) inside `group > row` with `appearance` `auto` / `dark` / `light`. `lint-svg` reports no `off-token-color` for any of them, and reports exactly one when a `#123abc` rect is injected outside the icon.
- Fix: add an `appearance: 'auto'` case to `test/lint-fixed-icons.test.ts`: no dark-side `off-token-color` for the vendor colours, and a colour outside the icon is still reported.

### m2 (Minor): the `specFindings()` path of `text-narrow-wrap` has no test
- Evidence: removing `...narrowWrapFindings(diagram)` from `specFindings()` in `lib/spec-selective.ts` survives the tests above. It works today: a `steps` spec part with 6 long items at width 320 gives 6 `text-narrow-wrap` findings with `...specFindings()` and none without it.
- Fix: extend the existing `renderSpec reports document findings only when the caller passes specFindings` test (or add one) to assert `text-narrow-wrap` too.

### m3 (Minor): an authored `\n` anywhere in a run exempts the whole run (false negative)
- Evidence: `lib/narrow-wrap-findings.ts` skips any run whose `text` includes `'\n'`. `node({sub: '<short head>\n<15-char sentence>'})` in a `cols: [1, 15]` column wraps the second paragraph one character per line, but nothing is reported. The same text without the `\n` gives `1.0 字、15 行`.
- Fix: judge each authored paragraph's wrapped lines on its own, or document in `RULE_DOCS` / README that a run containing `\n` is not checked at all.

### m4 (Minor): "one finding per box" is not tested
- Evidence: deleting the `break;` in `narrowWrapFindings` survives the tests. A box with a narrow title and a narrow body currently gives one finding, as intended.
- Fix: add a boundary case with two narrow runs in one box and assert a single finding.

### n1 (nit): the Edge budget comment mixes two reasons
- Evidence: `scripts/check-package-bundles.ts` reads `122040 -> 123000 esbuild (122907 with text-narrow-wrap ...; was 122057): the shared rule catalog grows (ADR 0086's bpmn-deprecated)`. The raises are small (headroom of 93 B on Edge and 44 B on Node, with CI green), and the `./browser` budget and `bundle-budget.json` are unchanged.
- Fix: write the two steps separately (122100 for bpmn-deprecated, then 123000 for the text-narrow-wrap rule doc and message).

Checked and fine:
- Nested `<g data-icon-fixed>` handling: the depth mutation fails a test.
- Self-closing `<g/>` inside an icon.
- Malformed input stops stripping safely.
- Mutating the light-side strip fails 2 tests, as the PR says.
- Mutating `NARROW_WRAP_MAX_AVG` and dropping the `\n` skip both fail tests.
- With `bpmn fit:'shrink'`, only `shrink-narrow-text` fires; there is no duplicate.
- `text-mid-word-break` can fire on the same box. The two are complementary: that one names the word and this one names the box.
- `check --format json examples/*.ts` gives 0 `text-narrow-wrap`.
- `pnpm test`: the 8 failures are exactly the known main failures (emoji ×2, Chromium atoms ×2, Japanese system font, layout-budget, tspan lint, lint-cli examples). PR CI is green.
- No other open PR touches these files.
- Privacy: tests, docs and the commit message use only generic wording and demo colours.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 4 / nit 1)
