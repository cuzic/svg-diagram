# PR #552 review (Opus, round 1)

Target: perf/drop-before-routing @ 8b488859135e932abecf14392e688f6e8f31e070 (base: main @ 9330e1fc95dcf9f2eb34e042f84b5679ee8913a5)

## Conclusion
Converged: no, because of one missing test. The code is right as far as I can tell: 8,168 differential cases against main show no difference, and the `drop` rule follows from the old branches.
But one guard of the new cut, `plain.fits` in `pick0`, can be deleted without any test I ran failing, and the drawn SVG then changes. The fix is a test only.
The PR saves as much as the trial.

## Previous round
None for this PR (round 1). PR #550 round 1, m1 (the `!narrower` guard): resolved. Dropping `!narrower` now fails `layeredAttempt: keeps a better, narrower straightened candidate when both miss`.

## Findings
### M1 (Major): no test fails when the new cut also applies to a plain layout that misses the width, and the drawn figure changes
- Evidence: `lib/layered-route.ts`, `pick0`. Change `if (plain.fits && o.drop?.(plain) && (!cand.fits || o.drop(cand))) return plain;` to `if (o.drop?.(plain) && (!cand.fits || o.drop(cand))) return plain;`.
- The mutant passes everything I ran: the PR's three test files, 32 related files (474 tests) and 23 more that use a cause tree (691 tests). The 13 examples with a cause tree give the same SVG. Not run: the rest of the suite.
- Effect: the SVG differs for figures #20 and #39 of `randomCrts(90)` (`test/helpers/random-crt.ts`), drawn as a `causeTree` spec with `width: 800`, `dir: 'auto'` and `tree: 'crt'` (#20) or `'nbr'` (#39). These are 2 of 826 specs. In another random tree the figure grows from 1,080 to 1,280 px tall. main and the PR agree on all of these.
- Why: a plain layout that misses is returned where the straightened one fits. The placement read only for its rows (`layers: []`) then counts as not fitted, so the second row search is skipped (in the random tree: `rowSearches` 2 -> 1, `rowsWon` 1 -> 0).
- The guard has its own comment in the code, so it is known to matter. The issue asked for the conditions of the cut to be pinned by mutations; the PR's table has the height budget, `wanted` and the layer comparison, but not this one.
- Fix: add a test where the plain layout misses, the straightened one fits and `drop` is true for both, and assert that the fitting one is returned (or pin #20 or #39 above).

### n1 (nit): the meaning of the `Score` fields is no longer written down
- Evidence: the comment that explained `cross`, `par`, `real` and `touch` (what each counts, ADR 0070 D2) was removed when `scoreOf2` moved to module level. One sentence on `cross` is left.
- Fix: put the comment back on `type Score`.

## Checked, no finding
- **`drop` against `inFrame`.** `drop` is true only for a placement within the height budget whose layer ranks differ from `baseRank`. `inFrame` rejects any such figure, whatever its `loose`, score or fits are, so ties and the pool never see it. `sharing`, `aside` and `apartOf` change routes, not layers. The ranks come from the same `rectsOf` and the same axis (`band.dir`) as the final figure, with the badge room, so the numbers are the same floats.
- **Which of the two is returned.** When `plain` fits and is dropped, and `cand` misses or is dropped too, main ended in one of the two, and that one fitted and was out of the frame. The fitting stops at the same attempt. When `cand` is too tall, `drop(cand)` is false and the normal path runs.
- **Fit order, `NoFit` and messages.** A dropped figure still counts as fitted in `planFit`, so no narrower width or fold is tried that main did not try. The empty `failure` text cannot reach a user: only the search passes `layers`, and it discards every `NoFit`.
- **Returns.** With `wanted` set there is no `drop`. Without it there are no outer lanes, so `layeredAttempt` ends at `far`.
- **Counters and state.** `searchStats` (all counters) and the number of `tallerSeen` calls are the same as main's in every band-level case below. `forceRows.took` and `rowSearch.result` are equal in the direct runs.
- **`regap`.** `levelGap` is read only for the along-axis positions, so rows, folds, outer lanes and across-axis positions do not depend on it. `searchLayerRows` does not write to the rows it is given. The old code skipped the search in the second placement; the PR has no second one.
- **`scoreOf2`.** Same conditions as `runsOfPath` + `crossingsOfRuns`, `runsTogether`, `endToEnd` and `beside`, including points and slanted segments. `crosses(u, v) || crosses(v, u)` counts one where the old code added two counts, but both can hold only for points, whose strict intervals are empty.
- **`crossingsAt`.** Rows are always in `pos` order when it is called (sweeps, swaps, forced rows), links of one source are not compared, and only entries written in this call are read from `seen`.

### Differential runs against main
| Input | Cases | Differences |
| --- | ---: | ---: |
| `layoutCauseBand` directly: random trees with and without ANDs, cycles, declared returns, every `dir`, `returns`, `fold`, `maxNodeW: 'auto'`, `tree`, badges, `density`, `keepWords`, line scales, canvas-bound or not, height budgets around the figure's own height (1,114 drawn, 994 refused; 867 searched an order, 344 row wins). Figure or message, all counters | 2,108 | 0 |
| `layeredAttempt` directly, about half with a row search and then its rows forced in | 4,200 | 0 |
| Figures through the browser entry, 80 each: causeTree, pdpc, relationDiagram, whyWhyTree, stateDiagram, flowchart, classDiagram, dependencyNetwork, causalLoop, pert (634 drawn, 166 refused) | 800 | 0 |
| Specs through the edge entry, and one-slide decks (531 drawn, 295 refused), AND trees, canvases, `maxNodeW: 'auto'` | 826 | 0 |
| Every part's catalog example (SVG and deck), and `maxNodeW: 'auto'` trees on low canvases | 234 | 0 |

### Mutations
Run against the three changed test files and `cause-layer-order-gates`; the ones marked * also against 32 related files.
- Killed: height budget removed; `wanted` removed; layers inverted; axis swapped; cut not used in the loop; `pick` without `drop`; `!narrower` removed; `regap` with the old gap; `crossingsAt` with `>=`; `scoreOf2` with a 5px gap, a 1px end line, or points not skipped; `fitted` never set*.
- Survived, output changes: M1*.
- Survived, output changes, but the expression is main's: the `y` left out of the canvas height budget* (6 of 440 cases differ; main had no test for it either).
- Survived, no difference in 330-440 random cases each: `read.fitted` ignored*; `drop(plain)` alone*; `cand.fits && drop(cand)`* (only less is skipped); `need > levelGap`* (every caller of `layoutWithLanes` that I found writes `levelGap`).
- Survived, only slower: the row-read placement routed as before.

### Performance
Node 26.13.0, TypeScript source, main -> PR -> trial interleaved, 3 rounds of 3 iterations, with another process of mine running. Least CPU time (user + system). The count is the `routeLayered` calls of one run. All three gave the same output hash on every row.

| Figure (nodes / links / ANDs) | Output | main | PR | trial | calls main -> PR -> trial |
| --- | --- | ---: | ---: | ---: | --- |
| v-andauto (28 / 22 / 14, `dir: auto`) | draw | 2,196 ms | 965 ms | 956 ms | 58 -> 15 -> 15 |
| | deck | 6,301 ms | 2,877 ms (-54%) | 2,987 ms | 280 -> 100 -> 100 |
| heavy-and, 1st of `xm` (20 / 22 / 6) | draw | 1,518 ms | 810 ms | 827 ms | 78 -> 24 -> 24 |
| | deck | 5,387 ms | 3,180 ms (-41%) | 3,090 ms | 317 -> 161 -> 161 |
| heavy-and, 2nd of `xm` (20 / 18 / 10) | draw | 1,854 ms | 949 ms | 990 ms | 83 -> 21 -> 21 |
| | deck | 5,191 ms | 3,016 ms (-42%) | 3,127 ms | 340 -> 170 -> 170 |
| heavy, 1st of `x` (22 / 40 / 0) | draw | 1,003 ms | 764 ms | 826 ms | 8 -> 8 -> 8 |
| | deck | 3,025 ms | 1,722 ms (-43%) | 1,918 ms | 80 -> 44 -> 44 |
| heavy, 1st of `r` (18 / 45 / 0) | draw | 1,472 ms | 838 ms | 838 ms | 44 -> 20 -> 20 |
| | deck | 2,390 ms | 1,378 ms (-42%) | 1,577 ms | 68 -> 40 -> 40 |
| c20 (20 / 32 / 0) | draw | 966 ms | 532 ms | 516 ms | 28 -> 10 -> 10 |
| | deck | 2,267 ms | 1,450 ms (-36%) | 1,341 ms | 92 -> 50 -> 50 |
| c25 (25 / 32 / 0) | draw | 739 ms | 464 ms | 474 ms | 20 -> 10 -> 10 |
| | deck | 2,208 ms | 1,506 ms (-32%) | 1,577 ms | 64 -> 30 -> 30 |
| c10 (10 / 16 / 0) | draw | 224 ms | 221 ms | 232 ms | 24 -> 24 -> 24 |
| | deck | 584 ms | 519 ms | 485 ms | 72 -> 72 -> 72 |

The PR and the trial make the same number of calls on every row. Their times differ by up to 13%, in both directions, which I take as noise. The figures in the PR body are other ones and were not reproduced.

### Other checks
- `tsc -p .`, lint on the six changed files and the PR's three test files (23 tests) pass. `./browser` is 1,139,851 B of 1,140,224 B. `scripts/check-package-bundles.ts` was not run.
- CI at the reviewed head: the three test shards, `golden (examples/out)` and `ooxml-xsd` pass.
- No other open PR touches `lib/toc.ts`, `lib/layered-route.ts` or `lib/graph-layout.ts`.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 0 / nit 1)
