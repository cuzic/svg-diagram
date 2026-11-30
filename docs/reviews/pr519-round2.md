# PR #519 review (Opus, round 2)

Target: fix/adr0088-u1-messages @ 1b26ee8a1d5ebca00e9155b356d140f570d0dd1d

## Conclusion
All three round-1 Majors are fixed. CI is green on all 5 jobs. Vertical lines keep the loop guidance. All 13 mutants of `endGap` / `pathHint` / `sideOf` are killed. The budgets are re-measured and rounded per Q11.
converged: no. One new Major: `across()` checks only the side names. It does not check that the other end lies on the facing side, which is the second half of ADR D2 condition 3. A straight line *backward* (`right` → `left` with the target to the left) that crosses a group title now gets the elbow advice. That advice is false: the elbow still crosses the title. Before this PR the line got the correct `loop-under` advice.

## Previous round
- M1 (CI red on the `bracket` Vite budget): resolved. The `bracket` / `callout` / `branch` Vite budget is now 146752, which is the max measured 146690 rounded up to 64 bytes. `./browser` is 1112256 (1112202 rounded up). CI `test (1/3)` passes (job 141868526622).
- M2 (vertical line got false elbow advice): resolved. `pathHint` now requires `across(c)`. The test now asserts `loop-under` for the vertical repro. The mutant that drops `across` from `pathHint` is killed.
- M3 (surviving mutants): resolved. I re-ran the round-1 mutants plus 6 more against the 25 test files that mention these messages, ignoring the known tspan-lint failure. All 13 are killed:
  - the `via` guard
  - overlap `-1`→`1e9`
  - drop `route === 'straight'`
  - drop `!annot`
  - drop `across` in `pathHint`
  - drop `across` in `endGap`
  - `across` checks only right→left
  - the reverse-order branch removed
  - `gap >= need`→`>= 0`
  - from/to id lookup → area only (two mutants)
  - `sideOf` without the `@` strip
  - the labelAt text dropped
- m1 (stale budget numbers in 実装との差 7): resolved. The numbers now match the committed values.
- m2 (labelled C2 dead end; written elbow still gets loop-under): accepted as a known gap. It is recorded in 実装との差 8 for U4/U5.
- n1 (`sideOfRef` duplicate): resolved. `sideOf` is exported and reused.
- n2 ("the gap ... already leaves"): resolved. It now reads "the boxes are already Npx apart".

## Findings

### M1 (Major): A backward straight line across a group title gets the elbow advice, which is false. The old `loop-under` advice was right.
- Evidence: ran this. `row([group([row([box({id:'c'})])], {title:'Left group title'}), box({id:'b'}), box({id:'a'})], {gap:48})` with `connect('a:right@0.1', 'c:left@0.9')`.
  - Straight: `path overlaps "group title …" by 110x21px (the line crosses a group title: route: 'elbow' with bend: 'auto' routes it around the title)`.
  - Following the advice with `{route:'elbow', bend:'auto'}`: the path still overlaps the title (6x21px) and `B` (268x6px).
  - `{route:'loop-under'}`: no overlaps.
  - On main, the title overlap got the `loop-under` text, which was correct here.
- Cause: `across()` (`lib/verify-connect-geometry.ts:52-55`) tests only `sideOf(from)`/`sideOf(to)`. ADR D2 condition 3 is 「`right → left` で相手が右、または `left → right` で相手が左」. The "相手が右/左" half is missing. 実装との差 2 calls the implemented check "D2 の条件", but it is not the full condition.
- Fix: In `pathHint`, give the elbow advice only when the target really lies on the facing side: for `right → left`, the to-end x ≥ the from-end x (for example from the connect's laid-out path ends or `fromArea`/`toArea` / rect lookup), and the mirror for `left → right`. Add a test with a backward line across a title that asserts `loop-under`. Align 実装との差 2 with this. `endGap` is already safe here, because `connectRoom` is undefined for backward lines.

## Checked, no finding
- The forward C2-style repro still gets the elbow advice, and following it (`elbow` + `bend: 'auto'`) clears the title, both in my own probe and in the PR's test.
- `bracket` test: the bracket's ends are `left → right`, so it exercises the `!annot` guard specifically. The mutant is killed.
- Unit test of `endGap` covers reverse order, overlap, via, missing cell and top/bottom.
- Budget rounding: 146690 → 146752 and 1112202 → 1112256 are the minimal 64-byte round-ups (Q11).
- No other open PR touches `lib/verify-connect-geometry.ts`, `lib/connect-rules.ts`, `scripts/check-package-bundles.ts`, `bundle-budget.json` or ADR 0088.
- Privacy: new test wording is invented and generic.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 0 / nit 0)
