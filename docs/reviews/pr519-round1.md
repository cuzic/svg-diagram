# PR #519 review (Opus, round 1)

Target: fix/adr0088-u1-messages @ 63319ff679442a0c80338b3ed9c23ff207398ff8

## Conclusion
The U1 acceptance repros hold. The C2 row-1 message now advises `route: 'elbow', bend: 'auto'` instead of `loop-under`. Following that advice makes the unlabelled repro pass. The C4 gap-64 row now advises `labelAt`, and `labelAt: 0.3` passes for the 48, 56 and 64 rows. The layout does not change (CI golden is green).
converged: no, for three reasons. CI `test (1/3)` is red because a second bundle budget overflows. The test suite locks in advice that is false for vertical lines. Most of the new branches in `endGap` / `pathHint` have no test that kills a mutant.

## Previous round
None (round 1).

## Findings

### M1 (Major): CI is red: the per-part Vite budget for `bracket` overflows (146694 > 145800).
- Evidence: job 141795879941 (`test (1/3)`): `AssertionError: Vite: bracket が 145800 バイトを超えています (146694)`. The budget is `budget: {esbuild: 116000, Vite: 145800}` in `scripts/check-package-bundles.ts:902`. CI on main @ f5ac7f0c (the merge base) is green. The overflow (+894) matches the +911 bytes that `./browser` grew. The PR raised only `bundle-budget.json`. The check stops at its first failed assertion, so `callout` / `branch` (same budget) and the esbuild column may be over too.
- Fix: Apply Q11 to every budget the change crosses. Measure each part this PR grows, raise it to the measured size rounded up to the 64-byte unit, and list the deltas in the PR body. The alternative is to shrink the new code (see n1).

### M2 (Major): For a vertical straight line, the new advice is false, and a test asserts it.
- Evidence: ran this. Take the input from the test `a vertical line across a group title guides to elbow too` (`a:bottom@0.5 -> c:top@0.5`, lower group with `titleAlign: 'center'`). The straight line gets "route: 'elbow' with bend: 'auto' routes it around the title". Follow that advice with `{route: 'elbow', bend: 'auto'}` and it still fails: the path overlaps the same title (6x17px and 6x10px). Those messages then fall back to the `loop-under` / `loop-side` guidance, which is the C2 complaint all over again.
- Why: an elbow between vertical ends always enters `c:top@0.5` vertically at that same x, so it always crosses a title over that x. `bend: 'auto'` also avoids only anchors, never titles (`lib/layout-connect.ts:232`; the ADR's 分かったこと 4). ADR D2 item 3 excludes vertical lines for this reason. The ADR's 実装との差 2 says the opposite ("折れ線にすれば避けられるため").
- Fix: Give the elbow advice only when the ends face left/right (the D2 condition). For vertical ends, keep the old text or name a fix that works: move the end along the side (`c:top@…`) or change `titleAlign`. Change the test to assert this.

### M3 (Major): Most decision branches of `endGap` / `pathHint` have no test that kills a mutant.
- Evidence: applied each mutant to `lib/verify-connect-geometry.ts`. Ran the 25 test files that mention these messages (`adr0088-u1-messages`, `check-layout-locations`, `connect-label-gap`, `connect-via-group`, `loop-under-hint`, `loop-side`, `selective-bands`, …). Ignoring the known rich-tspan lint failure, these mutants survived with 0 failures:
  - the `via` guard removed
  - the left/right overlap `-1` changed to `1e9`
  - the vertical branch removed
  - the vertical overlap `-1` changed to `1e9`
  - `c.route === 'straight'` dropped from `pathHint`. A written elbow that crosses a title would then be told to use the elbow it already has.
  - `!c.annot` dropped from `pathHint`. `bracket` / `callout` would get the connect advice.
  - the `@t` strip in `sideOfRef` removed. `'p:right@0.5'` would silently fall back to the widen advice.

  These were killed: `gap >= need` → `gap >= 0` (4 tests), and id lookup → area only (1 test). The PR's three mutations are real, but they cover only the happy paths.
- Fix: Add tests, using invented wording, that:
  - use `@t` refs (`p:right@0.5 -> q:left@0.5`)
  - use a `via` end
  - have overlapping end cells
  - use a written `route: 'elbow'` and a `callout` / `bracket` across a title (old wording kept)
  - cover the vertical case decided in M2

### m1 (Minor): The ADR's 実装との差 7 has stale budget numbers.
- Evidence: it says `1,110,458 → 1,111,369` and a limit of `1,111,424`. The committed values are main 1,111,448 → 1,112,359 (`pnpm bundle-size`, ran on both) and limit 1,112,384. The limit itself is minimal per Q11: 1,112,359 rounded up to the next 64 bytes is 1,112,384.
- Fix: Update the numbers. Add the per-part budgets from M1.

### m2 (Minor): The advice does not get the labelled C2 repro to pass, and the next error gives no guidance.
- Evidence: ran this. The ADR repro with `{label: 'UDP', route: 'elbow', bend: 'auto'}` gives `label "UDP" overlaps "group title "VPC"" by 12x17px` with no hint. This is expected until U5 (ADR M9), but a user following the U1 advice hits a dead end. A written `route: 'elbow'` (bend 0.5) that crosses the titles still gets `loop-under` advice. This is deferred on purpose in 実装との差 2, but it is the same misdirection C2 reported. It could advise `bend: 'auto'` at no cost.
- Fix: Optional for U1: give the elbow-crossing-a-title case the `bend: 'auto'` advice, and give the label-on-title case a `labelAt` / shorten hint. Otherwise record both as known gaps for U4/U5.

### n1 (nit): `sideOfRef` duplicates `sideOf` in `lib/connect-rules.ts:93`.
Export and reuse it. This also trims a few bytes off `./browser`.

### n2 (nit): The number in "the gap between the boxes already leaves 64px" is not a gap the user wrote.
In the C4 gap-48 row, 64 = the row gap 48 + the group padding 16. The user wrote 48, so the number may confuse. Something like "the boxes are already 64px apart" may read better.

### Checked, no finding
- `endGap` side parsing of `'id:right@0.3'` is correct. Group-id ends (`p:right -> gq:left`) fall back to the widen advice. Row-area ends work. Backward facing lines get `connectRoom` undefined and so the widen advice.
- No other message changed. For every other case, `pathHint` returns exactly the old text, and `labelHint` falls back to the old `widenHint` text. The spec rewrite `LABEL_HAS_NO_ROOM` (`lib/spec-result.ts:98`) still matches the no-px variant, and spec boards have no `labelAt`. CI golden is green.
- Privacy: the test labels are the ADR's existing invented, generic example (already on main) plus the PR's invented strings. No real figure wording. Commit metadata is normal.
- Open-PR interference: no other open PR touches these files.

## Verdict
converged: no (Blocker 0 / Major 3 / Minor 2 / nit 2)
