# PR #522 review (Opus, round 2)

Target: feat/adr0088-u6-legend-collision @ 0cc7e645063000a2c2e3840285fdd63df95a2a8e

## Conclusion
The round-1 Major is fixed. The `appearance: 'dark'` test now kills the always-light mutant. m1 and m3 are fixed. n1 is kept on purpose and recorded in the ADR. The n2 behaviour is now pinned by a test. The new two-way advice is right for `role` pairs. However, one part of round-1 m2 is still open. When a JSON spec or deck legend has two *different* tones that look the same, the warning still ends with `diagram({tones})`. The commonest case is `new` / `accent` in a spec `mindmap` with `legend: 'auto'`. ADR U6 item 7 says this cannot happen in spec renders, and that claim is false. This is Minor: the first clause of the advice ("片方のトーンを替える") can still be followed in a spec. Budgets equal ceil64 of the measured size, the per-part check passes, and CI is green.
converged: yes

## Previous round
Round 1 (`docs/reviews/pr522-round1.md`, at 695331c7): Major 1 / Minor 3 / nit 2. The fixes are in 0cc7e645.

| Round 1 | Status | Evidence (ran) |
|---|---|---|
| M1 dark paint untested | fixed | `paintOf(ctx.tones, 'light')` mutant: `test/legend-swatch.test.ts` + rule-locations + comic-selective + diagnostics-hints → 102 pass / **1 fail** (the new `appearance dark, without a suffix` test). |
| m1 ADR list order, D6→D7 | fixed | U3 item 8 is back under `## 実装との差（U3）`. U6 is now numbered 1–8, with no gap. The sections run U1, U2, U3, U6 at the end of the file. The PR body says D7. |
| m2 advice for spec/deck/roles | partly fixed → new m1 | Same-tone pairs (`role`/`role`, `role`/its tone, `mark`/`mark`) now get `別の role かトーンにするか、見分けが要らないなら accept する`. Round 1's cause-tree spec repro (`de`/`io`) now gives that text through `renderSpec`. Mutants that force either branch (`false` / `true` for `ca.tone === cb.tone`), or that key the tone by label, give 2 fails each. Different-tone pairs in specs: see m1 below. |
| m3 accept-hint registration | fixed | Remove the id from `documentAcceptHint`'s list (`lib/document-findings.ts:64`) → **1 fail** (`the rule is registered for the accept hint`). |
| n1 solid vs dashed solid | kept, recorded | ADR U6 item 8 says this is outside D7 as written. Acceptable. |
| n2 `.toLowerCase()` | test added, calls redundant | See n3 below. |

## Findings
### m1 (Minor): different-tone collisions in a JSON spec or deck still advise `diagram({tones})`, and ADR U6 item 7 says they cannot happen
- Evidence (ran): `renderSpec({version:1,title:'T',legend:'auto',parts:[{type:'mindmap',root:{label:'R',children:[{label:'A',tone:'new'},{label:'B',tone:'accent'}]}}]})` gives `凡例の『新規』と『強調』の見本が同じに見える。片方のトーンを替えるか、diagram({tones}) で色を替える`. It gives the same text with and without `theme: 'blue'`. `renderDeckSpec(sameSpec, {legend: 'auto'})` gives the same text in `verdict.findings` and `verdict.warnings`. The spec schema has no `tones` key. The spec `tone` enum on `flowchart`, `causeTree`, `decisionLadder`, `valueChain` and `mindmap` nodes allows both `new` and `accent`, so other parts can reach this too. Only `mindmap` drew the tone entries in the auto legend in this quick test. ADR `0088 … U6` item 7 says `spec・デッキの描画で起きるのは role 由来の組なので、diagram({tones}) の出ない文になる`. The mindmap case disproves that. The test `a spec cause tree with same-tone roles points to accept` covers only the role case.
- Fix: have the different-tone wording name a route that works in a spec too. One option is `片方のトーンを替えるか、tones（diagram({tones}) か .svg-diagram.json の "tones"）で色を替える`. Round 1 confirmed that a config `tones` clears the warning. Alternatively, drop the `diagram({tones})` clause. Correct ADR U6 item 7. Add one spec test with the mindmap `new`/`accent` input above, and assert that the advice can be followed there.

### n1 (nit): `check --explain` and README give only the tones advice
- Evidence (read): `lib/rules.ts:48` (`RULE_DOCS`) and `README.md:1617` still say only `片方のトーンを替えるか、diagram({tones}) で色を替える`. They do not mention the same-tone, role-pair route (`別の role` / `accept`) that the message now gives.
- Fix: optional. Add half a sentence to both: "同じトーン由来（role どうし等）は別の role にするか accept".

### n2 (nit): the PR body's test counts are stale
- Evidence (ran): `test/legend-swatch.test.ts` now has 15 tests (`node --test` → `tests 15`). The PR body still says `新しいテスト … 9 件` and `変異: 当てた 11 件`.
- Fix: optional. Update the counts in the PR body.

### n3 (nit): the three `.toLowerCase()` calls in the key are redundant; the new uppercase test passes without them
- Evidence (ran): remove every `.toLowerCase()` from `lib/verify-legend-swatch.ts`. The 4 test files still give 103 pass / 0 fail, including `an uppercase override matches a lowercase built-in`. The reason is that `lib/tokens.ts:159` already lowercases `tones` overrides, and `paintOf` (`:79`) looks colours up in lowercase. The test still pins the end-to-end behaviour, which is what matters.
- Fix: none needed. Optionally drop the calls (a few bytes).

## What was checked and holds
- **Advice split (read + ran)**: `swatchCell` returns the source tone together with the key. `role` swatches carry their mapped tone (`CAUSE_ROLES`), and `mark` without a swatch tone is `plain`. Same-tone pairs therefore cover role/role (`de`/`io`, `goal`/`start`, `injection`/`action`/`measure`), role/its tone, and mark/mark. In every same-tone pair, retuning that tone moves both swatches, so the accept/role advice is correct. An explicit `{tone:'new'}` ×2 with different labels also gets the role/accept wording, which still makes sense ("別の…トーンにする"). The override case (`changed` retuned to `new`'s colours) keeps the tones advice, which is correct.
- **ADR placement (read)**: `## 実装との差（U6）` is the last section, after U3. Items 1–8 are contiguous, and U3's items 1–8 are whole again. The budget figures in U6 item 5 (1,117,979 measured, +229 from round 1, limit 1,118,016) match the measurement.
- **Budget (ran)**: `pnpm bundle-size` gives `./browser` 1,117,979, with the limit 1,118,016. ceil64(1,117,979) = 17,469 × 64 = 1,118,016 ✓. `pnpm build && node scripts/check-package-bundles.ts` exits 0. `esbuild (Node): Selected table spec` is 120,838 ≤ 120,896 = ceil64 ✓, and Vite is 115,645. The only per-part change in the PR is that line.
- **Merge state (ran)**: `git merge-tree` with `origin/main` is clean. With #523 (`feat/adr0088-u4-auto-elbow`) it conflicts in `bundle-budget.json`, the ADR's tail sections and `scripts/check-package-bundles.ts`. That is expected, because both PRs raise the same budgets and append to the same ADR. Whichever PR merges second must re-measure `./browser` and the per-part sizes on the combined tree and set ceil64 again, rather than pick either side's number. It should keep both `実装との差` sections (U3 → U4 → U6, or in merge order).
- **Mutants (ran)**: M1 light-only, the accept-hint entry, branch forced either way, and the tone keyed by label (on swatch and on plain items) are all killed.
- **Privacy**: the new tests and the ADR text use invented wording only (`A`, `B`, `First`, `Second`, `本文`).
- **CI (ran)**: `gh pr checks 522` at 0cc7e645: golden, ooxml-xsd, and test 1/3, 2/3, 3/3 all pass.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 3)
