# ADR 0125 review (Opus, round 4)

Target: docs/adr-route-strip @ a465c798 (`docs/adr/0125-route-strip.md`, base `origin/main` 0437a7aa)

## Method

I read `AGENTS.md`, the ADR at this commit (including all three "レビューで直したこと" tables), the round-1 to round-3 reviews, and the original request. From the request I read only item 1 and the shared wishes. I did not open the request's attachment folder.

I then checked the round-3 changes and the areas named in the brief against the code:

- D4.4 budget and overflow: `lib/band-def.ts:35-50` (`PublicEnv`: `y`, `canvas`, `padY`), `lib/layout-core.ts:166-171` (`contentHeight`), `lib/canvas-findings.ts:9` (`slide-canvas-overflow` when `contentHeight > canvas.height`), `lib/tokens.ts:371-374`.
- D8 walker and the `grid` test:
  - grid: `lib/dsl/grid.ts:10-15`, `lib/dsl/box-children.ts:3-6`, `lib/types/containers.ts:223-228`, `lib/bands/grid.ts:30`
  - row and areas: `lib/dsl/container-children.ts:4-14`, `lib/dsl/row.ts:25-30`, `lib/dsl/areas.ts:11`
  - group contents: `lib/layout-group-row.ts:33-35`, `lib/layout-areas.ts:32,50`, `lib/types/containers.ts:328`
  - core: `lib/core.ts:59,385,397`
  - precedent and checks: `lib/bands/forest.ts:15-24`, `test/band-type-literals.test.ts:1-20`
- D10: `lib/pptx/svg-shapes.ts` (`DRAWN`/`KNOWN` 25-28, `touches` 58-63, `read` 103-112, text into boxes 189-209, `glueAt` 232-241), `lib/pptx/prims.ts:186-190` (`dashOfSvg`), `lib/pptx/line-shapes.ts:22`, `lib/pptx/bands.ts:27-30`.

I worked through D4.4 by hand for the side-by-side and the stacked solves, at budgets just below and just above Σm. I ran no code and changed nothing except this file.

**Privacy check.** The ADR and the commit message of a465c798 name no session, no real trip or destination, no date and no real place. The examples are the request's fictional names, plus generic words the ADR marks as its own (line 12). No Blocker.

## Previous round

| Round 3 | Status | Note |
|---|---|---|
| M1 k jumps where F(0) = B | **Resolved for stacking; the side-by-side wording is ambiguous** | With the budget replaced by `max(R, F(0))`, k_fit is k₁ on the plateau and F⁻¹(R) above it. That is continuous in R, and F is strictly increasing past k₁, so k_fit is well defined. For stacking, the text says exactly this. For side by side, "予算 B を置き換える" read literally does not remove the jump (m2). The continuity test was not updated as suggested (m3). The "場所を 1 つ足しても" clause is still there (n1). |
| m1 title row side by side | Resolved | D4.3 lines 186-187: side by side, the title height and the top overhang are the maximum over all strips; the bottom overhang is per strip. |
| m2 PPTX glue | Resolved | D10 lines 318-326 match the code. `touches` plus `clear` (`svg-shapes.ts:58-63,234-240`) glue an end only to a rect, circle or diamond, and only when 3px further along is outside it. Ending on the outline (y ± r) passes for a `custGeom` ellipse. "Lines never glue to lines" is correct. The padded-stay case is right: the thin line's top is glued and the next dotted line's top is not. Two cases are missing from the list (n3). |
| m3 rect heights for the mutation | Resolved | D8 line 258 makes text rects line boxes. Test lines 395-397 assert the gap g directly. |
| m4 U2 package entries | Resolved | D9 line 292 names `./spec/parts/route-strip` for U2. |
| n1 group does not exercise the recursion | **Not resolved: the new test cannot be written** | The test moved to a `grid`, but a `grid` takes only `box()` children (m1). |
| n2 bar width in m; 2px padding | Resolved | Lines 177 and 210-211. |
| n3 title gap in C_s; `legend: false` | Resolved | Lines 185 and 196. |
| n4 line 35 wording | Resolved | Lines 36-37. |
| n5 fictional words | Resolved | Lines 12-13. |
| n6 English legend | Resolved | Line 243. |

## Findings

### Blocker

None.

### Major

None.

### Minor

**m1 D8 / test line 374: a `routeStrip` cannot be placed in a `grid`, and no container keeps a non-box band out of the top level. The recursion and the `DiagramFindings` type change are not needed.**

- `grid()` calls `assertBoxChildren('grid', children)` (`lib/dsl/grid.ts:14`). That throws for anything but `box()` (`lib/dsl/box-children.ts:5`). `GridBand.children` is `BoxBand[]` (`lib/types/containers.ts:225`). So the planned test "`grid` の中の `routeStrip` … で `route-strip-distorted` が出る" throws at build time.
- The other containers whose `targets` return their children are `areas`, `group-row` and the placed row. They also hold only boxes in their laid-out `children`:
  - `row()` and `areas()` wrap any other band in a frameless `group` (`lib/dsl/container-children.ts:8-14`).
  - A group's contents are laid out through `ctx.stack`, which pushes them onto `ctx.laidOut` as top-level bands (`lib/layout-group-row.ts:33-35`, `lib/layout-areas.ts:32,50`, `lib/types/containers.ts:328`).
- So every placed `routeStrip` is in `diagram.laidOut` at the top level, wherever it was written.
- Core's `leaves` is not recursive either: it is one `flatMap` over `figure.laidOut` (`lib/core.ts:385`). D8's "core の `leaves` と同じく … 再帰する" describes something the code does not do.
- The existing precedent, `forestFindings` (`lib/bands/forest.ts:15-24`), walks the top level plus `row`/`grid` children, with the one-argument `DiagramFindings`.
- Fix:
  - D8: walk `diagram.laidOut` at the top level only. Drop the third argument on `DiagramFindings` (`lib/band-def.ts:28`), which would otherwise be a change to the band-definition API that buys nothing. Keep the `.type === 'routeStrip'` test in `lib/bands/route-strip.ts`, as D9 line 301 requires.
  - Test: replace the `grid` case with a `routeStrip` as an `areas()` cell, or beside a `box()` in a `row()`. Assert that its findings are reported. A narrow cell can also trigger `route-strip-narrow`, which checks that `env.w` is the cell's width.

**m2 D4.4 lines 197 and 201-203: side by side, "予算 B を max(B, k = 0 のときの左辺) に置き換える" does not remove the jump if read literally.**

- The side-by-side condition is `H_s(k) ≤ B − C_s`, and its left side at k = 0 is `H_s(0)`.
- If B is replaced by `max(B, H_s(0))`, the condition becomes `H_s(k) ≤ max(B, H_s(0)) − C_s`. For `H_s(0) ≤ B < H_s(0) + C_s`, no k satisfies it, because C_s > 0. k_fit is then undefined, the round-2 "k_fit = 0" behaviour returns, and k jumps to k_floor at `B = H_s(0) + C_s`.
- The intended reading replaces the right side. The stacked sentence is correct literally, because its left side already includes ΣC_s and the gaps. The sentence after it ("k_fit は最初の折れ目の近くで変わらず") shows the intent. But the formula is the part an implementer copies, so write it out:
  - side by side: `k_fit_s = max{k : H_s(k) ≤ max(B − C_s, H_s(0))}` and `k_fit = min_s k_fit_s`;
  - stacked: `k_fit = max{k : Σ_s H_s(k) ≤ max(B − Σ_s C_s − 間, Σ_s H_s(0))}`.
- Both are continuous in B. Each `H_s` is continuous, flat on `[0, k₁_s]` and strictly increasing after it, and the minimum of continuous functions is continuous. The ADR can say this in one line.

**m3 Test line 372 can pass without the round-3 fix. Line 205 names only one of the two ways the figure overflows.**

- In the test, "k がどちらも k_floor 以上" holds by construction (`k = max(k_floor, …)`).
- "差が小さい" also holds in two other cases:
  - k₁ ≤ k_floor: then k = k_floor on both sides of Σm = budget;
  - k₁ ≥ H*/T_max: then k = H*/T_max on both sides.
- The pre-fix rule (k_fit = 0 below Σm) gives the same result in those cases. The fixture must satisfy `k_floor < k₁ < H*/T_max`, where `k₁ = min_i m_i/t_i` over segments with t_i > 0. Round 3 asked for this, and the test does not state it.
- "Σm が予算 − 1 と予算 + 1 の 2 つの入力" changes the input, so Σm changes too. It is simpler to keep the input fixed and set `canvas.height` 2px below and 2px above the value where Σm meets the budget.
- Overflow, line 205. With the fix, the figure overflows in two cases:
  - (a) R < F(0): the minimum lengths alone do not fit. k = max(k_floor, min(H*/T_max, k₁)), and the figure overflows by at least F(0) − R, whatever k_floor is.
  - (b) F(k_floor) > R ≥ F(0).
  The ADR says only "k_floor で予算を超えるとき".
- Both cases agree with core: the band's height exceeds `B₀` exactly when `contentHeight = y + h + padY > canvas.height` (`lib/layout-core.ts:167`, `lib/canvas-findings.ts:9`). One caveat: the legend is estimated at its longer form, so a figure within 1 legend line of the edge may fit without a warning. That is conservative and fine.
- Fix:
  - Reword line 205 to cover (a) and (b).
  - In the test, state the fixture condition `k_floor < k₁ < H*/T_max` and assert |Δk|/k < 1%.
  - Assert that `slide-canvas-overflow` appears at −2px and not at +2px. That also checks that D4.4 and core agree on the budget.

### Nit

**n1** Line 204: "場所を 1 つ足しても急に比例らしくなることはない" is still unproven, and it is false in the overflow regime.
- Example: a strip whose smallest `m/t` comes from one long travel. When R < F(0), k = k₁ is set by that travel. Add a passing point that splits the travel in two: each half has about twice the m/t, so k₁, and with it k, can rise by tens of percent while the strip still overflows.
- Continuity in B does not imply continuity under edits to the input. Drop the clause (round 3 asked for the same).

**n2** D4.4 line 199 ("折れ目は m_i / t_i"): a 0-minute travel (allowed, D3 line 165) has t_i = 0. Say that such segments have no breakpoint (their length is m_i for every k) and are left out of `min(m_i / t_i)`. Otherwise the implementer meets a division by zero. In JS it becomes `Infinity`, which happens to work, but the ADR should not rely on that.

**n3** D10 lines 321-326 list three cases. Two more follow from the same rule and should be listed and tested:
- A 0-minute travel is drawn as a thin line only. Both of its ends touch a box (bar, ring or dot), so both are glued.
- A padded travel right after a padded stay: its dotted line starts at the stay's thin line and ends at its own thin line, so **neither** end is glued.

**n4** D2 line 127 centres the time text on the stop's y. D10 should say that this is done by computing the baseline `y`, not with `dominant-baseline`. `dominant-baseline` is not in `KNOWN` (`lib/pptx/svg-shapes.ts:27-28`), and one such attribute would send the whole band back to a picture.

## Conclusion

**No Blocker and no Major remain.**

The round-3 Major is fixed in substance. With the budget replaced by `max(R, F(0))`, k_fit is k₁ on the plateau and F⁻¹(R) above it. k is then continuous in the budget, and well defined in both the side-by-side and the stacked solves. The overflow behaviour agrees with core's `slide-canvas-overflow`. D10's glue rules match `svg-shapes.ts`.

What is left can be settled without the owner:
- (m1) The test plan's `grid` fixture cannot be built, and the D8 recursion and `DiagramFindings` type change are unnecessary, because every `routeStrip` is a top-level placed band.
- (m2) The side-by-side budget replacement needs its exact formula.
- (m3) The continuity test needs its fixture condition, and the overflow sentence needs its second case.
- Four nits.

With m1–m3 applied, the ADR is ready for the owner's decisions.

converged: yes
