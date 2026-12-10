# PR #562 review (Opus, round 2)

Target: feat/edge-work-budget @ e5b81b91443a4817672bc3c6ca00971c83df6977 (base main @ 651482cb)

## Conclusion

Every round 1 finding is fixed. Each one is now covered by a test that a mutation fails.

The new module layout keeps output byte-identical to `main` when the budget is unlimited, on every edge and Node entry I re-ran. At the real budget, every result that differs from `main` now carries the simplified marker. The plans that had no marker in round 1 now return `[layout-budget-reached]` in `findings`.

Two new items remain, neither of them blocking:
- The two Vite PPTX edge bundles now sit 8 B and 27 B under their limits.
- The plan marker is placed at the opposite end of `findings` from the SVG's.

## Previous round

| Round 1 | Status | Evidence |
| --- | --- | --- |
| M1 (Major): D2's `base` in simple mode is untested | Fixed | `simp-no-base` (`pickFinal(first, [])`) is now killed by `1920 canvas の簡易描画は base を比較に入れる (CRT #79/#104)`. `simp-base-rows` (row search on for `base` in simple mode) is killed by `簡易の描画は順序と行を探索しない`, which now reads the new `rowSearchCalls` counter. That counter is bumped inside the row search itself, so a search whose result is never used still counts. |
| M2 (Major): the after-draw `exceeded` re-check is untested | Fixed | `entry-no-recheck` is killed by `中断せず上限を超えた単体 PPTX と plan は簡易描画を返す` (both normal and selective). The test sets the limit to W − 1 and asserts that the draw returns normally with `exceeded` true. It then requires the entries to return the simplified PPTX with the warning, and the simplified plan with the marker. |
| m1 (Minor): simplified plans carry no marker | Fixed | `planEdgeWithBudget` appends `[layout-budget-reached] <message>` to `findings`. In the 600-case random set at the real budget, the 23 plan/splan rows that changed since round 1 are exactly the ones that gained the marker. All 178 differences from `main` are now marked (round 1: 155 of 174). The `plan-no-marker` mutant is killed. |
| m2 (Minor): D6 was not measured with a late-crossing input at the real budget | Fixed | The round 1 2560 canvas (three 30/29 chain bands and one 18/29 AND band) is row 3 of `bench/edge-budget/stress.jsonl`. The PR body reports it crossing at 66,132 units and taking 2.696 s median / 2.900 s max on Node. That matches my round 1 estimate of roughly 1.2× the 3840 canvas. The workerd 3.5 s decision is to use this corpus. |
| n1 (nit): no test pins the unit weights | Fixed | Pinned by `行の探索の手数を数える` (282,145 units), `D12/D13 の試行は矢印数に応じて数える` and `A* の歩数を数える` (193 units). |
| n2 (nit): `@internal` `*WithWork` functions are exported from public modules | Fixed | `planFigureWithWork` moved to `lib/pptx-edge-plan.ts`, and `planSelectedFigureWithWork` moved to `lib/pptx-edge-core.ts`. Neither is in an `exports` entry. In the built declarations, `pptx-edge.d.ts`, `pptx-selective-edge.d.ts` and the two deck entries no longer mention `LayoutWork` or the `*WithWork` functions. A runtime test (`公開入口は計数器を取る計画関数を公開しない`) checks both entries. |

### Mutation re-run (new head, `test/edge-work-budget.test.ts` only)

37 of 38 mutants are killed. All 28 round 1 mutants were re-applied, plus 10 new ones:
- `plan-no-marker`;
- `plan-no-budget` and `splan-no-budget`, where the stand-alone plan bypasses `withEdgeBudget`;
- `astar-w3`, A* steps × 3;
- `rows-x2`, row-search moves × 2;
- `aside-plus1`, D12/D13 trial units + 1;
- `order-w30`, order forecast 40 → 30;
- `routel-w100`, `routeLayered` 120 → 100;
- `place-w30`, placement forecast 40 → 30;
- `trial-unit0`, a band trial start costs 0.

The only survivor is `draw-swallow`. That catch in `drawEdgeResult` stops rethrowing the abort, and the mutant is equivalent, as noted in round 1, because `withEdgeBudget` still sees `exceeded`. An unmutated run passes.

### Differential re-run against main (651482cb)

| Set | Unlimited budget vs main | Real budget vs main | Other |
| --- | --- | --- | --- |
| 600 random cause trees (SVG, PPTX, plan, Node, normal and selective) | 0 diff | 178 diff, 178 marked simplified | Limit 400: 240 results cross. The 211 SVG/PPTX/Node results equal the simplified-from-start drawing, as in round 1. The other 29 are plans, changed only by the marker. |
| 40 decks (normal and selective) | 0 diff | 26 diff, all simplified; identical to round 1 | Limit 400 and simplified-from-start: identical to round 1 |
| found39 (9 calls, 18 results) | 0 diff | 11 diff, all simplified; identical to round 1 | Limit 400 and simplified-from-start: identical to round 1 |
| pdpc / relationDiagram / stateDiagram (60) | 0 diff | n/a | n/a |
| Catalog examples at limit 0 (201) | n/a | n/a | Only `causeTree` and `whyWhyTree` differ from main (3 results each); identical to round 1 |

### Bundles and CI

- `scripts/check-package-bundles.ts` exits 0, with Vite `./pptx/edge` at 1,824,454 B and `./pptx/deck/edge` at 1,872,997 B.
- `scripts/bundle-size.ts` exits 0, with `./browser` at 1,140,484 B against a limit of 1,140,736.
- The PR body's figures match these.
- No limit changed in round 2, so every raise is still the round 1 raise the owner approved.
- CI passes on all 5 jobs at e5b81b91, and GitHub reports the PR as mergeable.

## Findings

### m1 (Minor): the round 1 changes used up the PPTX edge bundles' headroom

- Evidence:
  - Since round 1, the module move and `planEdgeWithBudget` added 292 B to Vite `./pptx/edge` (1,824,162 → 1,824,454 B) and 273 B to `./pptx/deck/edge` (1,872,724 → 1,872,997 B).
  - Their limits, set in round 1 as measured size + 300 B, were not re-sized. That leaves 8 B and 27 B of headroom.
  - The checks still pass and the limits are within the owner's approval. But the next unrelated change to the shared layout will fail `check-package-bundles` on these two entries.
  - esbuild grew by only 41 B and 40 B, so the cost is in the Vite/Rollup output.
- Fix: Do one of these:
  - Re-size the two Vite limits to the current size + 300 B: 1,824,754 for `./pptx/edge` (+1,522 B over the pre-PR limit) and 1,873,297 for `./pptx/deck/edge` (+1,937 B over the pre-PR limit). Both stay within the 2 KB the owner approved, though the deck has only 63 B to spare.
  - Find what the Vite output now keeps from the move, for example by comparing the two Rollup chunks.

  Either way, record the measured size in the limit comments as the other entries do.

### n1 (nit): the simplified marker is at opposite ends of `findings` for SVG and plans

- Evidence:
  - `drawEdgeResult` adds `layout-budget-reached` with `findings.unshift`, so it comes first.
  - `planEdgeWithBudget` adds it with `findings.push`, so it comes last.
  - The test pins the plan order (`[...simple.findings, marker]`).
  - A client that reads only the first finding, or truncates the list, sees the marker for SVG but not for plans.
- Fix: Put the marker first in plans too, or note in ADR D2 that only its presence is part of the contract, not its position.

## Verdict

Blocker 0, Major 0. Round 1's two Majors and four smaller findings are fixed and covered by tests. Output is byte-identical to `main` when the budget is unlimited, and every difference at the real budget is marked. The remaining Minor is about bundle headroom, not behavior.

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
