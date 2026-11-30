# PR #520 review (Opus, round 3)

Target: feat/adr0088-u2-group-icon-stroke @ 2d96c2b77d7410628a3bea2de8058f07affc737a

## Conclusion
All round-2 findings are resolved, and I checked each one by its behaviour. The merge of origin/main (87b4771a, #519 U1) at 78f1419c loses nothing: the ADR keeps both 実装との差 sections, and the U1 code and tests are byte-identical to main. Every budget this PR sets equals ceil64 of the merged measurement, `./browser` included, and CI is green. Only two nits remain. converged: yes.

## Previous round
- M1 resolved. `lib/html-selective.ts:26` now builds the tone env through `strokeEnvDefOf(placed.bands)?.strokeEnv?.(…) ?? toneEnv(…)`, as the SVG core does. A new test, `selective HTML: a {light, dark} group stroke recolours on a dark figure`, calls `renderBandsHtml` with the `group`/`caption`/`box` HTML adapters. In dark it asserts `#9bc53d`, no `#7aa116` and `fallbacks []`, and in light it asserts the reverse. Mutant: I reverted line 26 to `toneEnv(placed.tones)`, and the new test fails. The other 8 local failures under the mutant are the same 8 that fail on the unmutated head (see Other checks).
- m1 resolved. ADR 0088 実装との差 (U2) item 6 now names the bundles. `compose/selective/versus` lost the registry, and the spec catalog `versus` keeps it, which matches round 2's metafile.
- n1 resolved (guard dropped). `captionHtml` accepts `titleIcon` again, so the title stays native HTML while the group falls back to the SVG overlay for the frame and the icon. The test asserts `<div class="sd-t" …>Outside</div>`. I checked that the two layers line up for `titleAlign` left, center and right, with a 1-line and a 2-line title. The title `div` spans the narrowed `x`/`w` (57/847 for content 36/868). The icon is at 36, 430.7 and 825.4. For the centred one-line title, the text starts 6px after the icon ends (445.7 → 451.7), and the right-aligned text ends at the content edge (904). Each title is in the HTML exactly once, with no duplicate SVG text.
- n2: documented behaviour, no change asked. It is unchanged.

## Merge with main
- The merge commit's diff against main touches only U2 files. I ran `git diff 87b4771a HEAD` on `lib/connect-rules.ts`, `lib/types/verdicts.ts`, `lib/verify-caption.ts`, `lib/verify-connect-geometry.ts`, `test/adr0088-u1-messages.test.ts`, `test/selective-bands.test.ts` and `docs/reviews/pr519-*`, and it is empty. `git diff d0026be1 78f1419c -- lib test` lists exactly those U1 files, so the merge brought U1 in whole and changed no U2 code.
- The ADR keeps `## 実装との差（U1）` (items 1–8, unchanged from main) and adds `## 実装との差（U2）` (items 1–10) after it.
- U1 × U2 interplay: I ran the U1 C2 repro (`b:right -> c:left` across nested group titles) with `icon: 'monitor'` and `stroke` on every group. The title overlaps are still reported with U1's `route: 'elbow'` + `bend: 'auto'` guidance. The overlap widths grow by 21px (107→128, 52→73), which is the icon plus its 6px gap. That is right, because the icon is part of `inkBox`.

## Budgets (after the merge)
- `pnpm bundle-size`: `./browser` is 1,115,725 bytes. The limit is 1,115,776 = ceil64(1,115,725).
- `pnpm build && node scripts/check-package-bundles.ts` exits 0. I matched each value this PR changes against the run's output (`git diff 87b4771a HEAD -- scripts/check-package-bundles.ts`). That is 45 sides across 16 spec catalog entries (affinity, bars, bowtie, chevron, cloud, cycle, decision-ladder, harvey, histogram, mindmap, pareto, range-bars, sankey, timeline, tree, versus), Comic ×2, `./html/bands`, the Selective HTML caption and banner, the Selective PPTX Banner and Tree, Composer Arrow and Affinity, Selected table spec on Edge, Box, Grid, `./measure/node` and the Node selective assert (120,812 → 120,832). Every one equals ceil64(measured), and each `(measured …)` comment matches the run. The shared `bracket`/`callout`/`branch` Vite limit, 147,264, is ceil64 of their maximum (callout 147,212). Bracket and branch alone would round lower, which is expected for a shared limit.
- Interference: PR #521 (U3) also changes `bundle-budget.json` (`./browser`) and ADR 0088. Whichever PR merges second needs a merge of main and a re-measure of `./browser`. That is the same procedure as here, so it is not a finding against this PR.

## Findings

### n1 (nit): the ADR status line still says the PR is not yet open
`docs/adr/0088-arch-frames-and-compare-cells.md:3`: 「U2 は実装済み（本ブランチ。PR は依頼側が開く）」. The PR is #520, and the wording will be wrong on main after the merge. Suggest 「U2 は実装済み（PR #520）」.

### n2 (nit): two budget comments no longer match the values
- `cloud` (`scripts/check-package-bundles.ts`) still says 「room for U3」, but the limit is now tightened to ceil64 (74,496 / 96,384), so the room is gone. ADR 0087 U3 is already on main, so the limit is right. Only the comment is stale.
- ADR item 6 says the `./browser` growth includes 「U1 と round 3 の M1 ぶん」. On main, "round 3" means PR #519's round 3, but this PR's own reviews also have rounds, so the reference is ambiguous. 「U1（#519。round 3 の x 分離判定を含む）」 would be clearer.

## Other checks (no finding)
- `node --test test/group-icon-stroke.test.ts`: 19/19 pass.
- Full local `node --test test/*.test.ts` on the head: 4,388 pass and 8 fail. The failures are emoji and Japanese system fonts, the Chromium atom comparisons, and the examples lint / layout-findings budgets, all of which depend on the host's fonts and Chromium. All 8 pass in CI on the same SHA (test 1/3–3/3), so they are environmental, not caused by this PR.
- CI on 2d96c2b7 (run 46442319386): golden (examples/out) pass, ooxml-xsd pass, test (1/3) pass, test (2/3) pass, test (3/3) pass.
- Privacy: fictional labels only (Outside, Cache, Edge, VPC, Cluster).

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 2)
