# PR #728 review (Opus, round 2)

Target: calib/a3-4 @ 5e79657dd62eb95121528c8b69c9717569559745

## Conclusion
Against main, the code change is now only `EDGE_HEAVY_UNITS` 9,750,000 → 7,016,000 plus a comment. `EDGE_TOTAL_BUDGET` and S are byte-for-byte the same as main, so no request is refused or simplified differently from main, and round-1 M1 is gone. `heavy` has no consumer in either repo yet, so lowering it changes only the reported flag. Two places in the rewritten ADR text are still wrong or out of date: the claim that a request at the limit fits in the 30 s `cpu_ms`, and the rationale for keeping S. converged: yes (no Blocker or Major).

## Previous round
- M1: resolved. `git diff origin/main -- lib/` shows `EDGE_TOTAL_BUDGET` unchanged at 191,100,000, so PDPC decks of 61-83 slides are handled as on main. The owner's decision and the measured boundary (84 → 61) are recorded in A3-4 「全部の上限」 and in the PR body. The suggested `deckJobs` counts were not added (n1).
- m1: resolved. The text now says 「約 1.375 億」 and 「この一覧では」 instead of the wrong exact value. Since TOTAL was not lowered, that comparison no longer decides anything.
- m2: resolved in substance. The ADR now gives the load-12 rate (6,275 units/ms) and leaves the check to workerd. But the conclusion drawn from it is wrong (m1 below).
- n1: resolved. The text now reads 「負荷平均が 2 未満に下がらない(12-27 の朝は 7〜22)… 測ったときの負荷平均は 6.3〜10.3」.

## Findings
### m1 (Minor): The ADR and the PR body say a request at the total limit 「MCP の `cpu_ms` 30 秒には収まる」, but the ADR's own load-12 rate puts it over 30 s.
- Evidence: docs/adr/0094-layout-work-budget.md:432. With the m2 rates in the same bullet: 191,100,000 / 6,275 + 400 = 30,854 ms, and 191,100,000 / 6,309 + 400 = 30,690 ms. Both are over `cpu_ms` 30,000. That is cuzic/svg-diagram-mcp-plugin `wrangler.jsonc` on main 520ff3fa; #43 was merged 2026-12-23. Only the 7,016 estimate (27.6 s) fits. A2-2's invariant "core time limit < deployed `cpu_ms`" is therefore not shown to hold, only estimated at moderate load. Line 433 says workerd is slower than Node, which makes this more likely, not less. Two other estimates in A2-3 (line 281) also assume T = 20 s and are not updated. The worst case for the viewer's PPTX re-render was 2 × T = 40 s; at 27.6-30.9 s per render it is 55-62 s, against the MCP SDK's 60 s default wait. Behaviour is unchanged from main, because main has the same TOTAL. So this is a documentation inaccuracy, not a regression.
- Fix: write 「負荷平均 6〜10 の見積もりでは収まる(27.6 秒)が、負荷平均 12 の速さでは約 30.9 秒で超える」. Make the workerd `cpuTime` check of decks near the limit a gate before the MCP vendors this version. Also note that A2-3's 2 × T = 40 s becomes about 55-62 s.

### m2 (Minor): The owner's rationale for keeping S still says A2-1 condition 2 is broken, which is no longer true for the constants actually shipped.
- Evidence: docs/adr/0094-layout-work-budget.md:422 and :429 (「条件 2 は式の上では破れるが…」) reason about 137,513,600. The shipped TOTAL is 191,100,000, and 9,352,800 + 2 × 90,873,600 = 191,100,000 exactly, so condition 2 holds with equality at the live values. A reader of A3-4 is told the live S violates its own rule when it does not.
- Fix: add one sentence: with the kept total 191,100,000, condition 2 holds exactly (S + 2 × 90,873,600 = 191,100,000). The 「破れる」 discussion applies only to the formula value.

### n1 (nit): `parity decks` still jumps from 40 to 300 slides, so the PDPC boundary (refused from 84 slides at the kept total) is still not in the corpus.
- Evidence: round-1 M1's fix suggested adding counts such as 60/61/80/84 to `deckJobs` in `bench/edge-budget/calibrate.ts`. That file is unchanged in this PR.
- Fix: add 83/84 (and 61) PDPC decks to `deckJobs` so the next calibration shows the boundary.

### Checked, no finding
- References to 137,513,600: only at ADR lines 418 and 422 and in the code comment (lib/layout-work-budget.ts:81). All three present it as the formula value, not the live one. It does not appear in README, skills, tests or fixtures.
- Status line (ADR line 3): it matches the code (S and TOTAL unchanged, only `EDGE_HEAVY_UNITS` set to 7,016,000).
- Effect of `EDGE_HEAVY_UNITS`: its only use is `reportEdgeWork` (lib/layout-work-budget.ts:92), which sets `work.heavy` on the results and refusals of `renderSpecEdge`, PPTX and deck. It is re-exported from `lib/spec-edge.ts` and `lib/spec-selective-edge.ts` and documented in README:244. Nothing in this repo reads `heavy` (`worker/` does not). GitHub code search of cuzic/svg-diagram-mcp-plugin finds no use of `heavy`/`EDGE_HEAVY_UNITS`, so the A2-4 heavy-request rate limit (U2) does not exist yet. Once it does, requests with a total from 7,016,001 to 9,750,000 move into the 10/min bucket. That is stricter, which is the safe side, and it matches A2-4's 「`r_min` × 1 秒」 definition.
- Tests: `node --test test/edge-work-budget.test.ts` on this head: 63 pass, 0 fail. Tests use the exported names, so no value is pinned. CI on this head: `ooxml-xsd` pass. `test (1-3/3)` and `golden` were pending at review time.
- Other open PRs touching `lib/layout-work-budget.ts` or ADR 0094: none.
- Parity benches not rerun: TOTAL and S equal main, so drawing and refusal are identical to main by construction.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 1)
