# PR #718 review (Opus, round 1)

Target: feat/edge-work-budget-a3-2 @ e4015e9f882a22a7113cd1b0158c101b8af11ffa

## Conclusion
The PR implements ADR 0094 A3-2 and A3-5, and the owner's decisions 1 and 2 of 2026-12-23. The fillWidth search and wideSearch go into `used`. Simplified decks stop the width search for causeTree/whyWhyTree after a successful `width: null` drawing and keep searching when that drawing fails. fillWidth and the state-diagram hint are skipped after simplification. The future reserve counts figures after `prepareDeck`/`withAreaColumns` and excludes fillWidth. The stage-1 review items m1, n1 and n3 are fixed. Every decision I tried to break held, and every mutation I applied by hand was caught by a test. converged: yes. What remains is one reporting gap (the 95 % point A3-2 asks for) and documentation nits.

## Previous round
(PR #699 round 1, the stage-1 items handed to this stage)
- m1 (`withOuterHint` swallows the budget signal): resolved. `lib/states.ts` rethrows `LayoutBudgetReached`. I removed the rethrow by hand and `0094 A3-2 m1: 状態遷移図のヒントの中断後は次の帯の作業量を足さない` fails.
- n1 (warning range counts the trailing slides that have no figure): resolved. `lastFigure` is computed on the prepared deck. I reverted it to `deck.slides.length - 1` and `0094 A3-2 n1` fails.
- n2 (warning returned with issues): kept as decided in the Issue. Not a finding.
- n3 (`Promise.allSettled` left over): resolved. With a counter the columns now run in a sequential loop, and an engine error still takes precedence. I forced the parallel `Promise.all` path with a counter and `0094 D3: 列を順に描き直し…` and `0094 A1: 共有の計数器で列を並べ直す順…` fail.

## Method
- CI on e4015e9f: test 1/3–3/3, golden, and ooxml-xsd all pass. Typecheck, lint and check-diagram run inside the test jobs. golden is unchanged.
- `node --test test/edge-work-budget.test.ts`: 63/63 pass.
- `node bench/edge-budget/parity.ts --examples` (A3-5 (ii) without a limit): 231 examples and 17 decks (8 example decks + 9 `a3.jsonl`) give equal hashes. The 5 image examples fail with the same error on both sides.
- `EDGE_BUDGET_CASE='^A3 ' node bench/edge-budget/calibrate.ts parity decks`: all 9 cases are `same: true` and none is simplified. `fillWidth search` uses 7,824,237 of S (9,352,800), so it sits near S as A3-5 asks.
- Break attempt on decision 1 ("today's main draws it, so it must not be refused"): I made 200 random CRTs (`test/helpers/random-crt.ts`) into single-slide `fill` decks and drew each without a counter and with `new LayoutWorkBudget(Infinity, Infinity, true)`. 119 draw without a counter and 119 draw simplified. None draws on main but is refused in simplified mode.
- Mutations applied by hand (all reverted, none committed). Each one fails at least one test in `test/edge-work-budget.test.ts`:
  - Hint not suppressed after simplification (`!env.budget?.simplified` removed): 2 tests fail.
  - `acceptDefault` not passed to `chooseColumns`: 1 test fails.
  - `acceptDefault` not passed to the single-figure `fillSearch`: 1 test fails.
  - whyWhyTree dropped from `acceptDefault`: 1 test fails.
  - `if (work?.simplified) return;` removed from `fillWidth`: 1 test fails.
  - The `width !== undefined ? 0` slot in `figureReserve` removed: 1 test fails.
  - The PR's own five mutations are listed in its body. I did not repeat them.
- Other open PRs (#719, #716, #715, #714, #555, and older docs PRs): none touches `lib/deck-layout.ts`, `lib/pptx-deck-edge-core.ts`, `lib/edge-deck-work.ts`, `lib/layout-work-budget.ts`, `lib/states.ts`, `lib/layout-core.ts`, `bench/edge-budget/` or `test/edge-work-budget.test.ts`. There is no interference.

## Findings
### m1 (Minor): The 95 % point of the written-width causeTree deck group, required by A3-2, is not reported
- Evidence: ADR 0094 A3-2 says 「A1-2 の 95% の測定に、`width` を書いた原因ツリーの図(デッキ)の組を足し、その組の 95% の点も PR に書く」. The PR body has no 95 % figure. `bench/edge-budget/calibrate.ts` has no such group either: `a3.jsonl` holds three written-width cause trees, which are boundary fixtures, not a distribution. It is reasonable to measure this with the stage-3 calibration (A3-4 step 4 uses it for S), but neither the PR nor the Issue says that it is deferred.
- Fix: Add the group and its 95 % point, or record in the PR body or Issue #698 that it moves to stage 3 together with S.

### n1 (nit): The ADR 0094 status line still names only Issue #698 for stage 2
- Evidence: `docs/adr/0094-layout-work-budget.md` line 3 reads 「段階 2(A3-2)は Issue #698」. Stage 1 (PR #699, 13dd0cef) updated this line with its PR number.
- Fix: Write 「段階 2 は PR #718(Issue #698)で実装した」 in the status line.

### n2 (nit): The optional `sameAsDefault` check of A3-2 is not reported
- Evidence: A3-2 「作り直しとは別に確かめること」 asks whether the edge deck's `fillWidthNote` can be passed `sameAsDefault` when a spec's `width` equals 940. That would cut 4 plans to 3 with the same output. Neither the PR body nor the README mentions it.
- Fix: State the outcome in one line, or say that it is left for later.

### n3 (nit): The `phrase retry` fixture triggers the retry through the cycle part, not through the cause tree's own title
- Evidence: `bench/edge-budget/README.md` says the cycle part's label 「申請書の内容を…」 is what fails bunsetsu wrapping. A3-5 describes 「題が文節で収まらず `lay('phrase')` の再試行が走る原因ツリーの図」. The whole figure, cause tree included, is laid out again (the test sees `passes === 2`), so the cost path under test is the same. Only the wording differs from the ADR.
- Fix: Note in the README that any part of the figure triggers the whole-figure retry. Optionally, give the cause tree its own long title instead.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 3)
