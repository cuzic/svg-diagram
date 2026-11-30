# PR #519 review (Opus, round 3)

Target: fix/adr0088-u1-messages @ 0273e179b97b48c11a6d9e3d0da17dc685b6cc88

## Conclusion
The round-2 M1 is resolved. A backward straight line across a group title gets `loop-under` again, and following that advice clears the title. The budgets are measured and minimal, and CI is green on all 5 jobs.
converged: no. The PR still gives false elbow advice in two cases. First, the new facing check compares only the cells' left x, so cells at the same x or overlapping in x still count as "facing". Second, with nested groups, a written `bend: 'auto'` cannot find a bend outside the outer group, and U4 is the stage that adds that bend. In both cases, following the advice still crosses the title, and main gave the correct `loop-under` advice.

## Previous round
- M1 (a backward straight line across a title got the elbow advice): resolved. My round-2 repro `row([group([row([box({id:'c'})])], {title:…}), box({id:'b'}), box({id:'a'})], {gap:48})` with `connect('a:right@0.1', 'c:left@0.9')` now gets the `loop-under` text. Following it with `{route:'loop-under'}` leaves no overlaps. The elbow (which is no longer advised) still crosses the title by 6x21px, as before. Two new tests cover the line and its mirror. A third test covers a group-id end. The `endGap` unit test now covers backward ends in both directions.

## Findings

### M1 (Major): Cells at the same x, or overlapping in x, still get the elbow advice, and following it still crosses the title
- Evidence: I ran these cases (invented labels). In each one the straight line gets `(the line crosses a group title: route: 'elbow' with bend: 'auto' …)`:
  - Same x: `diagram().add(row([group([box({id:'a'})], {title:…})]), row([group([box({id:'c'})], {title:…})]), connect('a:right', 'c:left'))`. Both cells are at x=36, w=868.
    - `{route:'elbow', bend:'auto'}` still overlaps the lower group title by 6x21px.
    - `{route:'loop-under'}` is clean.
  - Overlapping x: a wide `a` (x=20, w=900) above, and `c` in a titled group below (x=496). The elbow still overlaps by 6x21px, and `loop-under` is clean.
  - Same result with a bare `a` box above the titled group.
  - On main, all three got the `loop-under` text, which was correct.
- Cause: `across()` (`lib/verify-connect-geometry.ts:56-59`) compares the left edges only (`to.x >= from.x`). An elbow can get around the title only when its vertical leg fits between the two cells. That needs the cells to be apart in x. 実装との差 2 makes "同じ x は向かい合う扱い" an explicit rule, and this repro shows the rule gives false advice. The ADR's 「相手が右」 means the other cell lies to the right, not that it starts at the same x or later.
- Fix:
  - Require x-separation: `to.x >= from.x + from.w` for `right → left`, and `to.x + to.w <= from.x` for `left → right`.
  - I applied this locally. All the integration tests in `test/adr0088-u1-messages.test.ts` still pass: C2, C4, the backward tests, the mirror and the group-id test. The three cases above then get `loop-under`. The only failures are the `endGap` unit asserts that expect `-1` for overlapping cells (lines 202-204 and 209-211).
  - Under this check, the `-1` branch of `endGap` can no longer run. Drop it, and let overlapping cells return `undefined`. `labelHint` already gives the widen text for both `undefined` and `-1`, so the output does not change, and the bundle gets a few bytes smaller.
  - Change the "same x counts as facing" asserts to expect `undefined`. Add a same-x title test that asserts `loop-under`. Update 実装との差 2.
- Not a regression: the mirrored same-x case (`a:left → c:right`) clears the title with an elbow, but `loop-under` does not (3x21px). Main also gave `loop-under` there, so the stricter check does not make this case worse.

### M2 (Major): With nested groups, the elbow advice is false whenever the line leaves its box near the top
- Evidence: `row([box({id:'a'}), group([group([box({id:'c'})], {title:'Inner title'})], {title:'Outer title'})], {gap:48})`. The cells are far apart in x, so the stricter M1 check still passes. Results by anchors:

  | Anchors | Straight line's advice | `elbow` + `bend:'auto'` | `elbow` + `bend:0.05` |
  |---|---|---|---|
  | `a:right@0.1 → c:left` | elbow | 2 title overlaps | clean |
  | `a:right@0.2 → c:left@0.5` | elbow | 2 title overlaps | clean |
  | `a:right@0.1 → c:left@0.1` | elbow | 2 title overlaps | clean |
  | `a:right@0.1 → c:left@0.9` | elbow | outer title 5x5 + 5x21 | clean |
  | `a:right@0.3 → c:left@0.9` | elbow | clean | clean |

  `loop-under` is clean in the rows I checked. On main this case got the `loop-under` text.
- Cause: a written `bend: 'auto'` tries only `'end' 'start' 0.5 0.25 0.75` (D2 M3). The bend that would work sits in the gap before the outer group. That is D2's 「すき間の候補」, which U4 adds and which U1 does not have. So U1 tells the user to write something that, today, works only when one of the five old candidates happens to miss the outer title. The C2 test passes only because its anchors are in the cases that work. 実装との差 8 lists two known gaps, (a) the label and (b) a written elbow, but not this one.
- Fix (either one):
  - (a) Keep `loop-under` as the fallback in the same message. For example: `route: 'elbow' with bend: 'auto' may route it around the title; if it still crosses, route: 'loop-under' runs it under the boxes`. Re-measure the budgets afterwards.
  - (b) If the owner decides that U4 will fix this, record it as 実装との差 8 (c), with the repro above, and say plainly that U1's advice can be false until U4 lands.

  (b) keeps a known false message in a release, so I recommend (a).

## Checked, no finding
- Group-id ends: `rects` has no rect for a group id, so `endCells` returns `undefined` and the advice stays `loop-under`.
  - Backward line to `g:left`: `loop-under` is correct (it leaves only the `B`/`C` box overlaps, which this layout causes anyway).
  - Forward line `a:right@0.1 → g:left@0.9` into nested groups: also `loop-under`. In that case the elbow would be clean and `loop-under` is clean too, so the advice is not false.
- Nested groups, backward line: both titles get `loop-under`. The elbow still crosses both titles, and `loop-under` clears them.
- Single-group forward line with the same anchors (`@0.1 → @0.9`): the elbow advice is still given, and following it clears the title.
- A forward line to a lower row, apart in x: the elbow clears the title, so the advice is right.
- Budgets (Q11):
  - `pnpm bundle-size`: `./browser` is 1,112,324 bytes. Rounded up to 64 bytes that is 1,112,384, which is the committed limit.
  - `pnpm build && node scripts/check-package-bundles.ts`: Vite `bracket` / `callout` / `branch` measure 146,660 / 146,869 / 146,776. The max rounds up to 146,880, which is the committed limit. esbuild measures 115,022 / 115,435 / 115,363, under 116,000. Exit 0.
  - The budget comments and 実装との差 7 match these numbers.
- CI on 0273e179: golden, ooxml-xsd and test 1/3, 2/3, 3/3 all pass.
- Privacy: the new test labels are invented and generic.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 0 / nit 0)
