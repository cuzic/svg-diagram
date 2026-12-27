# PR #562 review (Opus, round 1)

Target: feat/edge-work-budget @ baa4ff59216df3531f4aa614c108c10c2d74540a (base `main` 651482cb). Spec: Issue #561 and the [codex] comment on the PR. Design: ADR 0094 (D1–D6, U1).

## Conclusion

Not converged: two Majors, both gaps in the tests.

The implementation follows the ADR, and every output check I ran passed:
- With the budget unlimited, every edge entry and both Node entries give output byte-identical to `main`.
- Slides finished before the crossing are byte-identical to `main`.
- An abort part-way through gives the same figure as drawing in simple mode from the start.
- The result does not depend on the order of requests within one process.
- Non-cause diagrams never abort.
- The bundle raises stay within the owner's approval.

The gaps:
- **M1.** Two D2 details of simple mode can be broken without any test failing: `base` taking part in `pickFinal`, and `base` being built without the row search. One of the two mutations changes output.
- **M2.** Removing the entry's after-draw `exceeded` check also fails no test. That check is load-bearing: in 3 of 60 random trees, a PPTX plan finishes normally at a budget of W − 1 without any abort.

The Minors and nits concern:
- `planFigureEdge`, which returns a simple-mode plan with no marker;
- the D6 search, which did not look for inputs that cross late at the actual budget;
- the unit weights, which no test pins;
- the `@internal` exports.

## Previous round

None. This is round 1.

## What I checked

I used my own worktrees of this head and of `main` 651482cb, with the same Noto Sans JP and HarfBuzz text engine as the PR's tests. My test harness swaps the `exceeded` getter of `LayoutWorkBudget` to change the limit. It leaves the entry code as it is.

**Differential checks against `main`:**
- The entries: `renderSpecEdge`, `renderPptxEdge`, `planFigureEdge` and `renderDeckPptxEdge`, each in its normal and selective form; plus Node `renderSpec` and selective Node `renderSpec`.
- PPTX results are compared after removing the new empty `warnings: []`.

| Corpus | Budget unlimited vs `main` | Actual budget 60,000 vs `main` |
| --- | --- | --- |
| 600 random cause trees (`randomCrts`, 120 figures × width 1800 explicit dir / `dir: 'auto'` / 1920 canvas / 1280×620 canvas / compact with `tree` kinds), spread over all ten entries | 0 differences (361 drawn) | 174 differ: 155 carry `layout-budget-reached`, and the other 19 are `planFigureEdge` / `planSelectedFigureEdge` results (m1) |
| 40 decks (normal and selective, with auto columns and canvas slides) | 0 differences | 26 differ, all with the deck warning |
| `found39`, all 9 inputs (decks normal and selective, SVG and Node) | 0 differences | 11 differ, all simplified; the Node rows are identical |
| Catalog example of every part type (67 types × SVG, PPTX and deck) at limit 0 | — | Only `causeTree` and `whyWhyTree` count and simplify. The other 195 results, including stateDiagram, pdpc and relationDiagram, equal `main` |

**Abort part-way, then simple mode:**
- At limit 400, all 211 results that crossed are byte-identical to drawing in simple mode from the start (`renderEdgeResult`, `renderPptxEdgeWith` and the plan functions with `SIMPLIFIED_LAYOUT`).
- At the actual budget, all 155 simplified single figures are identical too.
- So nothing from the aborted draw leaks into the redraw, on the legacy path or on the selective path (whose prepared bands are reused).

**Decks that cross late:**
- I built 16 decks (normal and selective): three small slides, then a heavy one, then a small one.
- In 13 of them, every slide before the first simplified slide is identical to `main` in its `slideN.xml`: 41 of 41.
- In the other 3, the deck never crossed and is identical throughout.
- The warning's path and range ("4〜5 枚目") match the first slide that crossed.

**Determinism:**
- The 600 random cases at the actual budget, run in reverse order in one process, give identical hashes.
- I found no module-level state: each entry, and the deck core, creates its counter through a default parameter on every call.

**Catches on the abort's path:**
- `atBand` rethrows the same instance.
- `fitLineScale`, bunsetsu-soft, `drawEdgeResult` and the two plan functions rethrow.
- `fillSearch`, `chooseColumns` and `growFigure` have no catch.
- In the deck, `allSettled` lets other errors win over the budget signal.
- Even where a signal is swallowed, the sticky flag means every entry still sees the crossing:
  - the six public entries and `planFigureEdge` / `planSelectedFigureEdge` go through `withEdgeBudget`;
  - the deck core checks `work.exceeded` after each slide.

  Making `drawEdgeResult` swallow the signal changes nothing, which confirms that the rethrow only saves time.
- `searchRoute`'s change, which moves the over-budget early return after the loop, is equivalent: `over` breaks out, then `goal < 0` returns undefined.

**D2 (simple mode):**
- `rowSearchOn` is false, `base` is built without the row hook, and the result is `pickFinal(first, [base], frame, …)` with the same frame that `pickTwoStage` uses.
- `aside` and `apart` are off only for the bands that count. pdpc and relation bands return `first` before the search, as on `main`.
- `detour`, the `layoutCauseBand` retries, `fitLineScale` with `drop = 0` / U7, bunsetsu-soft and the deck loops are unchanged.

**Counting:**
- Units are added only inside `trial`, which runs only for:
  - order candidates, their forecasts and the row candidates;
  - the second row search;
  - the final detour placements;
  - D12/D13 and D14;
  - the row search itself.
- Bands with `base` (pdpc and relation) pass no budget.

**Bundles:**
- `pnpm bundle-size`: `./browser` is 1,140,436 B, up 700 B on `main`'s 1,139,736 B. The limit went from 1,140,224 to 1,140,736 B (+512).
- `check-package-bundles` after `tsc -p tsconfig.build.json` exits 0. Its measurements match the PR's table, for example Vite `./pptx/deck/edge` 1,872,724 B and `./spec/edge` 1,704,034 B.
- I diffed the 72 budget lines in `scripts/check-package-bundles.ts`:
  - each raise is between 301 and 1,883 B, so within 2 KB;
  - every raise is more than 300 B, so every raised entry did exceed its old limit;
  - spot checks show that new limit = measured + 300 (Selected Edge PPTX deck 252,975 → 253,275; Selected table spec on Edge 160,121 → 160,421).

**CI at baa4ff59:** tests 1/3, 2/3 and 3/3, `golden (examples/out)` and `ooxml-xsd` all pass. The PR is mergeable.

## Mutations (`test/edge-work-budget.test.ts`, 18 tests)

Killed (21):
- `exceeded` always false;
- `>` changed to `>=`;
- the check moved to after the trial;
- one counter shared across requests;
- a new counter for each deck `plan` call;
- every `add` counted, including outside trials;
- the deck redraws the slides finished before the crossing;
- the deck does not roll back its lists;
- the start checks removed from both plan functions;
- the start check removed from `layoutCauseBand`;
- simple mode drops `detour`;
- the selective deck passes no counter;
- the normal deck passes no counter;
- no `layout-budget-reached` finding;
- no PPTX warning;
- `fitLineScale` swallows the signal;
- bunsetsu-soft swallows the signal;
- `Promise.all` instead of `allSettled`;
- no deck warning;
- D14 not counted;
- pdpc and relation bands counted.

Survived (7):
- **Equivalent:** `drawEdgeResult` swallows the signal. The sticky flag catches it at the entry.
- **M1:**
  - simple mode with `pickFinal(first, [])`;
  - simple mode with the row search left on for `base`.
- **M2:** `withEdgeBudget` returns the result of a successful draw without checking `exceeded`.
- **n1:** row-search moves not counted; D12/D13 trial units not counted; A* steps not counted.

## Findings

### M1 (Major): D2's handling of `base` in simple mode has no test that catches a change

- Evidence:
  - **Dropping `base` from the pick.** Replacing `pickFinal(first, [base], frame, exchange, viewOf)` with `pickFinal(first, [], …)` passes all 18 tests. It is not equivalent: over the 600 random cases drawn in simple mode, it changes the SVG of `R79` and `R104` (1920 canvas).
  - **Leaving the row search on for `base`.** Setting `rowSearchOn` back to its value on `main` in simple mode also passes all 18 tests.
    - `base` then runs `searchLayerRows`, at full cost, and the result is never used.
    - Output is the same, but simple mode costs more: `found39` #7 went from 1,065 to 1,328 ms of CPU.
    - This is the cost the D6 bound relies on.
    - The test `簡易の描画は順序と行を探索しない` cannot see it, because `searchStats.rowSearches` is incremented only after the order search, which simple mode returns before reaching.
- Fix:
  - Pin a simple-mode figure in which `base` wins over `first`, for example random tree #79 or #104 on a 1920×1080 canvas.
  - Assert that simple mode never calls the row search: for example, check that `search1.result` stays unset, or count the calls to `searchLayerRows` through a test hook.

### M2 (Major): no test catches the removal of the entry's after-draw `exceeded` check

- Evidence:
  - Changing `withEdgeBudget` so that it returns `{result, simplified: false}` after any successful draw passes all 18 tests.
  - The check is load-bearing.
    - `add()` increases `used` without checking, so the last counted units of a draw can push it over the limit after the last `trial` has started.
    - In that case the draw finishes normally.
    - In 60 random cause trees (`dir: 'auto'`) drawn with `planFigureWithWork` at a budget of W − 1, 3 finished with `exceeded === true` and no abort (#1, #12, #14). The other 57 threw.
  - With the mutation:
    - `renderPptxEdge`, the selective `renderPptxEdge` and `planFigureEdge` would return the unsimplified figure for those inputs, with no warning, which breaks D5's rule that W − 1 gives the simple drawing.
    - Any future `catch` that turns the signal into a result would go unnoticed. That is the case the ADR's round 3 M1 asked the entry check to cover.
  - The SVG entries are covered by `drawEdgeResult`'s own `work.check()`, but the PPTX and plan entries are not.
  - The PR's boundary test uses a figure whose last increment is a `trial` start, which throws, so it does not reach this path.
- Fix: add a unit test of `withEdgeBudget` (or of `renderPptxEdgeWith`) whose draw crosses without throwing, or which catches `LayoutBudgetReached` and returns a result. Assert that the redraw is in simple mode and carries the warning. Alternatively, use random tree #1 at W − 1 through `renderPptxEdgeWith`.

### m1 (Minor): `planFigureEdge` and `planSelectedFigureEdge` return a simple-mode plan with no marker

- Evidence:
  - Both are public entries (D3). They call `withEdgeBudget` and return only `.result`, dropping `simplified`.
  - `FigurePlan.findings` gets no `layout-budget-reached` entry either.
  - At the actual budget, 19 of the 600 random cases were plans that differ from `main` with nothing to tell the caller (for example R87 and R95, selective `planSelectedFigureEdge`).
  - D2 asks for the info on every simplified figure, and for a warning where there are no findings.
- Fix: when `simplified` is true, add `[layout-budget-reached] …` to `findings`, in the same string form as `planFindings` uses. Alternatively, document that the plan entries do not report the simple mode.

### m2 (Minor): D6 was measured at W − 1, not as the latest crossing at the actual budget, and a heavier input exists

- Evidence:
  - The PR's D6 rows give 43.0 s at W − 1 (with the budget raised to 14.7 M) and 2.45 / 3.34 s at 60,000. At 60,000, its canvas crosses at 62,561, early in its work.
  - I searched about 280 inputs at the actual budget, with:
    - 2 to 4 cause bands, each of up to 30 nodes and 45 links, on 3840, 2560, 1920 and 1280 canvases;
    - compact and normal density;
    - chain-only bands, which count little and so delay the crossing;
    - mixes of chain-only bands with one AND band;
    - five-slide decks with a three-column slide first or last;
    - single figures.
  - The heaviest input I found:
    - A 2560×1440 canvas with three 30-node, 29-link chain bands with long labels, followed by an 18-node, 29-link AND band.
    - It crosses at 66,132.
    - It took 4.15 / 4.17 / 3.90 s of Node CPU.
  - In the same interleaved run, the PR's own D6 canvas took 3.77 / 3.24 / 3.47 s, and `found39` #0 took 3.65 / 3.33 / 3.38 s.
  - So this input is about 1.2× the PR's worst. On the PR's machine, where #0 measured 2.45 s, that is roughly 3 s.
  - All of these timings were taken with load average 6 to 8 from other jobs, so only the ratios mean much.
  - No input I found approached the 43 s of the W − 1 scenario: at the actual budget the crossing comes early, and what remains is uncounted work plus the simple drawing.
- Fix:
  - Add an input like this one (chain bands first, then the band that searches, on a large canvas) to `bench/edge-budget/stress.jsonl`.
  - Have the workerd measurement include it.
  - State the D6 figure at 60,000, not only at W − 1.

### n1 (nit): no test pins the unit weights

- Evidence: these three mutations survive:
  - not counting the row search's moves;
  - not counting the D12/D13 trial units;
  - not counting the A* steps.

  The weights are provisional calibration, so this is expected.
- Fix: optionally, pin `used` for one fixed figure so that a change to the weights is deliberate.

### n2 (nit): `planFigureWithWork` and `planSelectedFigureWithWork` are exported from the public entry modules

- Evidence:
  - They are marked `@internal`, but `tsconfig.build.json` has no `stripInternal`.
  - So `LayoutWork` appears in the published `.d.ts` files of `svg-diagram/pptx/edge` and `svg-diagram/pptx/selective/edge`.
- Fix: none required. Optionally, move them to an internal module that the two deck entries import.

## Node numbers at the actual budget (CPU time, loaded machine)

| Input | Crossed at | CPU (ms) |
| --- | ---: | ---: |
| Mixed: 2560 canvas, 3 chain bands (30/29) + an AND band (18/29) | 66,132 | 4,151 / 4,166 / 3,903 |
| PR D6: 3840 canvas, 4 × 30/45, project settings | 62,561 | 3,771 / 3,239 / 3,467 |
| `found39` #0: one-slide deck, 27/15/13 | 78,075 (an overshoot of 18,075, the PR's maximum) | 3,645 / 3,330 / 3,381 |
| 1920 canvas, 4 × 30/45, compact (fails to fit with and without the budget) | 64,740 | 3,810 median, 3,931 max |
| Five-slide deck, 30-node slides (fails to fit with and without the budget) | 63,228 | 3,112 median |
| `found39` #7: four trees on a 3840 canvas, 21/31/3 | 63,639 | 2,323 – 2,496 |

The first three rows were run interleaved, three rounds, so they compare directly. The other rows come from separate runs under similar load.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 2 / nit 2)
