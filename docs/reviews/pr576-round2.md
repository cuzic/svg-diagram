# PR #576 review (Opus, round 2)

Target: feat/accepted-findings @ a3624844e8b315c15cb9cfe20fd257af92f33a31

## Conclusion
All round 1 findings are fixed, and I checked each fix by running it. `check --docs` now splits text output into warnings, notes and accepted findings. The page line shows `受け入れ済み n`, and baselined findings count as accepted. `locateVerdict` copies `accepted`, and both the Edge path and the Node spec path go through it. Only the entry that went over its budget was raised, and it was rounded up correctly. CI is green (5/5). A mutation of the docs accepted count makes `test/docs-check.test.ts` fail. The test updates in `test/cli-usability.test.ts` and `test/fixtures/side-effects.json` do not weaken those tests. What remains is three Minors and one nit about how `--docs` text output reads and about merge coordination with #578. converged: yes.

## Previous round
- M1: resolved. I ran a two-page project with an accepted `doc-svg-no-source` rule, then ran it again with `--write-baseline` and `--baseline`. Page lines read `△ docs/one.md（図 2、受け入れ済み 2）`, and after baselining they read `✓ docs/one.md（図 2、受け入れ済み 3）`. With `--verbose`, the order is ⚠ → ℹ → ◦. To test the tests, I changed `acceptedCount` (check-diagram.ts:352) to count `severity === 'info'`. `check --docs text separates …` then fails, so the tests catch it.
- m1: resolved. I read `lib/spec-result.ts:141-144`. The callers are `spec-edge-core.ts:70` and `spec-node-result.ts:27`, and both use `locateVerdict`. `test/spec.test.ts` covers this with `renderSpec keeps the acceptance reason on the located finding`.
- m2: resolved for this PR. Only `Selected table spec on Edge` Vite went over. It measured 158959, which rounds up to 158976 (2484 × 64), and that matches the owner's rule. `./browser` (1139918 of 1140224) and esbuild (124528 of 124544) stay unchanged. The merge with #578 is still open (see m3).
- n1: resolved. Accepted lines read `   ◦ [rule] 受け入れ済み: 理由`, and a reason that contains newlines is folded into one line (check-diagram.ts:183-185).
- n2: resolved. The export now sits with the function exports (`lib/dsl-pure.ts:185`).

## Findings
### m1 (Minor): In `check --docs --verbose`, accepted lines have no file or line, so they cannot be traced to a page or figure.
- Evidence (ran): I used two pages and three static SVGs, with `.svg-diagram.json` `{"accept":{"doc-svg-no-source":"手描きの図"}}`. The verbose output ends with three identical lines, `   ◦ [doc-svg-no-source] 受け入れ済み: 手描きの図`. After `--baseline`, a `   ◦ [doc-alt-empty] 受け入れ済み: ベースライン済み` line also appears, and it does not say which page or image it is about. In figure mode these lines print under their figure's `✓/△ src` line, so the context is there. In docs mode, all details print after all page lines (check-diagram.ts:367-374), so the context is lost. In round 1, the line had `docs/page.md:3`. JSON and SARIF still carry the location, and the line shape follows the n1 spec, so this is Minor.
- Fix: In `--docs` mode, prefix `◦` lines with `detail`'s `file:line` (`◦ docs/one.md:3 [doc-svg-no-source] 受け入れ済み: …`), or print each page's details under its page line.

### m2 (Minor): `check --docs` without `--verbose` no longer prints unaccepted info such as `doc-png-has-svg` and `doc-notes-mismatch`, and nothing says they were hidden.
- Evidence (read and ran): On the base, `check-diagram.ts` printed every docs finding by default (`for (const f of findings) say(...)`). Now `note` prints only under `verbose` (check-diagram.ts:371-373). `test/cli-usability.test.ts` now needs `--verbose` to see `doc-png-has-svg`. `doc-png-has-svg` carries the "replace with the SVG" hint, and users who don't pass `--verbose` no longer see it. Figure mode already behaved this way, so the change is consistent with C1. Still, the README docs paragraph ("`--verbose` は下記の図の検査と同じ順序・記号で指摘を表示する") does not say that notes are now hidden by default.
- Fix: Add `参考 n` to the page line (or note in one line that `--verbose` shows notes), and say in the README that docs notes are shown only with `--verbose`.

### m3 (Minor): The PR conflicts with #578 on the `Selected table spec on Edge` budget line, and the merged size must be measured again.
- Evidence (ran): A trial `git merge --no-commit origin/feat/text-placeholder` stops with a conflict in `scripts/check-package-bundles.ts`, on the same `spec-selective-edge.js` line. That PR sets `{esbuild: 125376, Vite: 160320}`, and this PR sets Vite 158976. Taking either side as it is does not show whether the combined bundle fits. `./browser` is fine: #578 sets 1140544 in `bundle-budget.json`, which covers both changes, about 1140369.
- Fix: Whichever PR merges second should measure again and apply the 64-byte rounding to the combined size.

### n1 (nit): The budget comment on `spec-selective-edge.js` (scripts/check-package-bundles.ts:760) does not record `Vite 158912 -> 158976 (measured 158959, ADR 0095 C1, owner-approved 2026-12-10)`. Every earlier raise on that line is recorded there.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 1)
