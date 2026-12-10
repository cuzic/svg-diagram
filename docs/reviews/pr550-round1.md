# PR #550 review (Opus, round 1)

Target: perf/lazy-routes @ 82b606be1167764e924992a5e97f548089274215 (base: main @ 176e9a3652b30e5f5faff2be3d50c3e80362700c)

## Conclusion
Converged: yes. No output difference from main was found in 8,188 differential cases, about half of them misses or errors, and the early return follows from the old branches.
The saving is real and equals the earlier trial's on the same figures. One Minor: the new early return's width guard is not pinned by a test.

## Previous round
None (round 1).

## Findings
### m1 (Minor): no test fails when the early return drops its width condition
- Evidence: in `pick0` (`lib/layered-route.ts`), `if (!plain.fits && !cand.fits && !narrower) return plain;` was changed to `if (!plain.fits && !cand.fits) return plain;`. The two changed test files pass, and so do 68 related test files (1,030 tests pass, 0 fail; cause, toc, fit, states, classes, flow, layered, outer lanes, spec). Not run: the rest of the suite and the golden check.
- Effect of that mutation: 10 of 700 random figures differ from main. All 10 differ in text only: the widths in "the figure does not fit", or the `auto-fit-applied` finding (for example `536→422px` becomes `589→422px`). The SVG was the same in the two figures that were drawn. The PR itself gives main's result in all 700.
- The narrower-miss branch had no such test on main either (the mutated output is what main would give without it). The PR adds a second place that depends on it, and the new test covers only misses of equal width.
- Fix: add a case to `test/layered-attempt.test.ts` where both candidates miss, the straightened one is narrower and better, and assert that its size is returned.

## Checked, no finding
- **Early return.** With both candidates missing and `cand.size.w >= plain.size.w`, the old code had three ends: more loose ANDs -> `sharing(plain)`; more piercings -> `sharing(plain)`; `!plain.fits` -> `sharing(cand.fits || cand.size.w < plain.size.w && better(cand, plain) ? cand : plain)`, which is `sharing(plain)`. `sharing` returns its argument when `!a.fits`, so all three end in the same object `plain`.
- **The merged last line of `pick0`.** Both fit: `selectAttempt`, as before. Both miss: only a narrower `cand` gets there, and `better(cand, plain)` was the same `selectIndex` over `[plain, cand]`. One fits: that one. Same result in all four cases.
- **Build time or read time.** `laneHeads` is copied at build, and so are `place(size)`, `aside`, `laneShare`, `opts` and every option read from `o`. `routeLayered` does not write to `lay`. `forceRows.took` and `rowSearch.result` are written by the layout, which still runs at build. The closures `looseOf`, `groupOf` and `round` in `lib/toc.ts` read only values fixed for that attempt.
- **Errors.** `looseOf` and `routeLayered` can throw only from `must()` (a broken invariant). Such an error would no longer appear for an attempt whose routes are never read. No input was found that causes one.
- **Places that spread an `Attempt`.** `lib/classes.ts` and `lib/states.ts` still spread it, so they still route every rejected attempt (the trial does too). `apartOf` spreads after its routes are read. `planFit` reads only `size`, `lay` and `score`. The result of `build` in `lib/toc.ts` no longer has `routes`, `loose` and `fits`; nothing reads them (`tsc` passes).
- **Options in `lib/toc.ts`.** `space: 1`, `tracks: false`, `straighten: true`, `detour: false`, `aside: true` and `apart: false` are each read as their absent value was.
- **Byte-saving refactors.** `placedInteriors` and `groupedHeads` do the same work as the code they replace.

### Differential runs against main (same process or same script, whole results compared)
| Input | Cases | Differences |
| --- | ---: | ---: |
| `layeredAttempt` directly: random graphs, groups, returns, lanes, folds, scales, `looseOf`, six widths around the natural one (3,205 misses, 204 errors, 462 with outer lanes) | 7,200 | 0 |
| Figures through the browser entry, 70 each: causeTree, pdpc, relationDiagram, whyWhyTree, stateDiagram, flowchart, classDiagram, dependencyNetwork, causalLoop, pert (561 drawn, 139 refused; widths 300-1200, canvas, compact, keepWords) | 700 | 0 |
| Specs through the edge entry and one-slide decks (random CRTs, canvas, declared returns; 219 drawn, 31 decks) | 288 | 0 |

### Mutations (the two changed test files)
Killed: routing at build; no memo; `laneHeads` read late; `<` to `<=`; early return removed; spread restored in `toc.ts`; `score` read eagerly in `toc.ts`; always `cand` when only one fits; `noDetour` ignored.
Survived: the width condition dropped (m1); `aside: true` whatever `plainRoutes` is. No product caller passes `plainRoutes: true`, so the second is not a finding.

### Performance
Node 26.13.0, TypeScript source, main -> PR -> trial interleaved, 3 rounds of 3 iterations on a loaded machine. Least CPU time (user + system) of the 9; the count is the `routeLayered` calls of one run. All three gave the same output hash on every row.

| Figure | main | PR | trial | calls main -> PR -> trial |
| --- | ---: | ---: | ---: | --- |
| draw c20 | 2,697 ms | 1,006 ms (-63%) | 1,048 ms | 152 -> 28 -> 28 |
| draw c25 | 2,303 ms | 738 ms (-68%) | 745 ms | 132 -> 20 -> 20 |
| draw c10 | 232 ms | 268 ms | 279 ms | 24 -> 24 -> 24 |
| deck c20 | 4,982 ms | 2,208 ms (-56%) | 2,111 ms | 336 -> 92 -> 92 |
| deck c25 | 5,677 ms | 2,109 ms (-63%) | 1,999 ms | 398 -> 64 -> 64 |
| deck c10 | 517 ms | 507 ms | 515 ms | 72 -> 72 -> 72 |

- The PR saves as much as the trial: the call counts are equal and the times are within 6%, which is inside the noise.
- The PR body reports less (-14.8% and -29.3%; 74 -> 52 and 202 -> 148 calls) because its figure is another one, where fewer of the routings belong to misses. That figure is not in the PR, so those numbers were not reproduced.
- c10 fits at once, so nothing is skipped. Its draw time differs by about 36 ms with the same call count; the trial shows the same. This run cannot tell that from noise.

### Other checks
- `tsc -p .`, lint on the four changed files, and the two changed test files pass. `pnpm bundle-size` logic: `./browser` 1,139,940 B of 1,140,224 B. `scripts/check-package-bundles.ts` was not run.
- CI at the reviewed head: the three test shards, `golden (examples/out)` and `ooxml-xsd` pass.
- No other open PR touches `lib/layered-route.ts` or `lib/toc.ts`.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 0)
