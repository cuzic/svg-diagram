# PR #728 review (Opus, round 1)

Target: calib/a3-4 @ f43d389250053c54b9094c2cb920381afb3318b4

## Conclusion
The constants follow the ADR's formulas: (20,000 − 400) × 7,016 = 137,513,600 (A1-4, A2-1), and 7,016 × 1 s = 7,016,000 (A2-4). Keeping S at 9,352,800 matches the recorded owner decision. On the corpus, the new total gives the same results as the old one. I reproduced this with `parity heavy` and `parity decks`. But the new total refuses PDPC decks of 61 to 83 slides, which main draws today in 12.6 to 17.4 s of CPU time. The corpus jumps from 40 to 300 slides, so neither the PR nor the ADR mentions this, and A1-4 says to report such newly refused requests to the owner with numbers. converged: no (1 Major).

## Previous round
None (round 1).

## Findings
### M1 (Major): lowering `EDGE_TOTAL_BUDGET` refuses PDPC decks of 61 to 83 slides that the current constants draw, and the PR says nothing new is refused.
- Evidence: I ran `bench/edge-budget/calibrate.ts` with the deck counts changed to 55/60/61/65/70/80/84/85 (an uncommitted copy; plain budget mode, `EDGE_TOTAL_SAMPLE` set to each value), on this branch with #725 merged locally. At 137,513,600, PDPC 61, 65, 70, 80 and 84 are refused ("デッキが重すぎて、時間内に描けない。デッキを分ける", total about 137.51M, 14-15 s before the refusal). At 191,100,000, PDPC 61 to 80 are drawn without simplification (total 138,582,240 to 181,747,200, CPU time 12.6-17.4 s at load average about 13, all under T = 20 s), and PDPC 84 and 85 are refused. The boundary for PDPC decks moves from 84 slides to 61. Cause-tree and mixed decks up to 85 slides are drawn under both totals. The ADR (A3-4 「較正の結果」) and the PR body say the results with the new total are "すべて同じ", which holds only for the corpus (`deckJobs` counts 1-40 and 300). A1-4 says: if the new limit refuses a figure that was drawn before, report it to the owner with the numbers. A2-1's acceptance also says that requests drawn today must not be refused.
- Fix: add the measured boundary (PDPC decks: drawn up to 83 slides today, refused from 61 slides with the new total) to the A3-4 result, and either get the owner's decision on it or say why it is accepted. Also add a count in that range, for example 60/61/80, to `deckJobs` so `parity decks` shows the boundary.

### m1 (Minor): the ADR's parity comparison used a total of 137,529,280, not the committed 137,513,600.
- Evidence: docs/adr/0094-layout-work-budget.md, A3-4 result, the S bullet: 「S を変えず全部を 137,529,280 にした組」. 137,529,280 / 19,600 = 7,016.8, the unrounded r_min, while lib/layout-work-budget.ts:83 uses 137,513,600 (7,016 × 19,600). I re-ran `parity heavy` (87 jobs) and `parity decks` (81 jobs) at the committed value. The outcome is the same as the ADR reports: no `same: false`, no refusal in `heavy`, only the three 300-slide decks refused in `decks`, and no drawn job simplified by the total's reserve alone (`reserveOnly` is true only for the three refused decks).
- Fix: write the value that was actually compared, or re-run at the committed one and say so.

### m2 (Minor): r_min depends on the load, and at a little more load the A1-1 property no longer holds for the slowest request.
- Evidence: in my parity runs (two benches in parallel, load average 10.9-12.6), the final-checkpoint rates total / (ms − 400) were 6,275 for 「D6 5 枚のデッキの最初に原因ツリー 3 列」 (11,343,954 units in 2,207 ms) and 6,309 for `stress 2`. Both are below the committed 7,016. So `time ≤ total / r_min + C` is broken by about 190 ms on Node at load about 12. This is on the safe side for workerd with no load, and the owner chose to measure under load. Still, the ADR presents 7,016 as the slowest rate without saying how much it moves with load.
- Fix: in the A3-4 result, state the load band the property holds for, and note the rate seen at higher load, so that the workerd check (step 6) has a reference.

### n1 (nit): the load figures in the ADR contradict each other.
- Evidence: 「負荷平均が 7〜22 から下がらない」 and 「測ったときの負荷平均は 6.3〜10.3」 in the same bullet.
- Fix: write "usually 7-22" or similar.

### Checked, no finding
- Formulas: (20,000 − 400) × 7,016 = 137,513,600. 7,016 × 1,000 = 7,016,000. C = 234 + 88 + 70 = 392, rounded to 400. 7,016 / 11,064 = 0.634, which is at least 1/4 (A1-1). Condition 2 cannot hold: 9,352,800 + 2 × 90,873,600 = 191,100,000, more than 137,513,600. Note that S was originally exactly (old total − 2 × PDPC 40).
- Hard-coded constants: no test, the README or a bench fixture contains 191,100,000, 9,750,000 or the new values. The tests use the exported names. `node --test test/edge-work-budget.test.ts` on this head: 63 pass.
- CI on this head: `golden` and `test (3/3)` failed because `curl` got a 503 while downloading the font (scripts/golden-docker/install-noto-sans-jp.sh), not because of the code. `test (1/3)` and `test (2/3)` were still pending when I checked.
- Merge order: #725 changes no work units, and the D6 totals are the same on main and on #725. It only changes the CPU time per unit, so the constants measured with #725 are the right ones. The PR body says to merge after #725.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 2 / nit 1)
