# ADR 0125 review (Opus, round 3)

Target: docs/adr-route-strip @ a5dc2435 (`docs/adr/0125-route-strip.md`, base `origin/main` 0437a7aa)

## Method

I read `AGENTS.md`, the ADR at this commit, its sections "レビューで直したこと" (rounds 1 and 2), and the round-1 and round-2 reviews. I also read the original request, but only item 1 and the shared wishes. I did not open the request's attachment folder. Then I checked the revised claims against the code:

- D4 sizes: `lib/tokens.ts:360-377` (`ROLES`, `SLIDE_CANVAS`, `canvasFontScale` → 1.72 for minText 24)
- D4 canvas budget: `lib/band-def.ts:35-50` (`PublicEnv.canvas`, `padY`), `lib/core.ts:279` (env passed to `layout`), `lib/layout-core.ts:167-169` (`contentHeight`), `lib/canvas-findings.ts:9`
- D5 widths: `lib/core.ts:141` (`contentWidth`)
- D8 walker: `lib/core.ts:59,385,397` (`diagramFindings` with `placedDefinition`, `leaves`), `lib/band-def.ts:28` (the two-argument `DiagramFindings`), `lib/bands/{forest,group,group-row,areas,grid}.ts` (`targets`), `lib/types/containers.ts:328-335`
- Overlap check: `lib/verify-core.ts:34-45`, `lib/verify-base.ts:19-24` (`rectOverlap`, tolerance 0.5)
- D10 PPTX: `lib/pptx/svg-shapes.ts` (`DRAWN`/`KNOWN` 26-28, `touches` 58-63, `read` 103-120, text into boxes 189-209, `glueAt` 232-241), `lib/pptx/prims.ts:163-173` (`roundGeomXml`: an ellipse is a `custGeom`), `lib/pptx/prims.ts:186-190` (`dashOfSvg`), `lib/pptx/bands.ts:27-37`
- D11 / D9: `lib/spec-parts/r3-common.ts:14-15` (`_lang`), `test/spec.test.ts:770`, `test/package.test.ts:54`, and `git show --stat be2165d7` (forest U2)

I worked through the D4 formulas by hand, including the worked example, and checked the canvas fixtures in the test plan against `SLIDE_CANVAS` and a 720×1280 canvas. I ran no code and changed nothing except this file.

Privacy check: the ADR and its three commit messages name no session, trip, destination, date or real place. The examples use the request's fictional names, plus a few generic words of the ADR's own (n5). No Blocker.

## Previous round

| Round 2 | Status | Note |
|---|---|---|
| M1 label after a stay contradicts m; wrapped label not counted | Resolved | The "free interval" rule (D4.1, lines 179-181) matches each m formula exactly. After a stay: free = [g, L − l/2 − g], so L ≥ 2g + h_leg + l/2 = m. After a point, the free top is P's block bottom + g. `h_leg` replaces `n`. How robust the mutation is depends on the rect heights (m3). |
| M2 canvas k discontinuous | **Partly resolved** | `k_floor` covers the case where B < Σm. But the plateau of F at k ∈ [0, k₁] still leaves a jump at B = F(0). The continuity claim (line 198) and the test at line 360 are wrong in general (new M1). |
| m1 side-by-side budget, legend | Mostly resolved | C_s, the per-strip solve, the summed solve for stacking and the "longer legend" estimate are all written now. C_s uses each strip's own title height, but D5 aligns the departures (new m1). |
| m2 `slide-canvas-overflow` (warn) | Resolved | Matches `lib/canvas-findings.ts:9`. It also fires with `fit: 'content'`, because `contentHeight` is set whenever there is a canvas (`lib/layout-core.ts:167-171`). |
| m3 worked example numbers | Resolved | Checked: k = 0.9796. The segments' proportional lengths are 137.1 / 39.2 / 29.4 / 205.7 / 68.6. Their m are 48 (s = 10) / 34 / 38 / 34 / 38. Only the 30-minute travel is padded, by 8.6 ≈ 9px. Line 35 still has old wording (n4). |
| m4 walker for placed bands | Resolved (mechanism) | `targets` recursion plus the third argument on `DiagramFindings` (`lib/band-def.ts:28` vs `lib/core.ts:59`). The `group` test does not exercise the recursion (n1). |
| m5 PPTX glue under padding | Partly resolved | Correct for a padded travel. Wrong for a padded stay, and for the travel after one (new m2). |
| m6 test gaps | Mostly resolved | The canvas fixtures work: side by side on 16:9, (1212 − 41)/2 = 585 ≥ 516. Stacked on 720×1280, (652 − 41)/2 = 305 < 516. The continuity test inherits M1, and the mutation inherits m3. |
| m7 DSL `height` check | Resolved | D3 table, line 161. |
| n1–n7 | Resolved | n1: 2px minimum bar. n2: "積む". n3: 24px gap scaled, titles through `roles`. n4: `'structure'`, no `title` hook. n5: "同じ旅の" removed. n6: per-strip solve. n7: about 15 files. |

## Conclusion

**No Blocker. One Major (M1):** on a canvas, k still jumps at the budget where the minimum lengths just fit, so the ADR's continuity claim and its continuity test are wrong for common inputs. The fix is one changed definition (k_fit on the plateau). The rest of D4 holds together. The minimum lengths, the free-interval placement, C_s, the per-strip and stacked solves, the padding drawing and the worked example all match each other and the code. D10 describes `svg-shapes.ts` correctly except for which ends glue near a padded stay (m2).

What is left is minor: aligning the title row side by side (m1), the glue description (m2), the rect heights the mutation relies on (m3), and the U2 package entries (m4), plus nits. With M1 fixed, the ADR is ready for the owner's decisions.

## Findings

### Major

**M1 D4.4: k still jumps where F(0) = B, because F is flat on [0, k₁]. The continuity claim and its test do not hold.**

Where: ADR lines 196-200 (k_fit = 0 when "k = 0 でも満たせない", then `k = max(k_floor, min(H*/T_max, k_fit))`, "k は予算に対して連続に変わり"), and the test plan at line 360.

What is wrong:
- `H_s(k) = Σ max(k·t_i, m_i)` is constant at Σm for k ≤ k₁ = min_i m_i / t_i. So:
  - B just below F(0): k_fit = 0, so k = k_floor = H*/(4·T_max).
  - B just above F(0): F(k) ≤ B holds on the whole plateau, so k_fit ≥ k₁, and k = min(H*/T_max, k₁ + ε).
- k jumps whenever k₁ > k_floor, which happens when every segment is shorter than about `4·T_max·m_i / H*`. That is a strip with no single dominant segment, which is exactly the kind of input whose Σm is near the budget.
- Example on `SLIDE_CANVAS`: gs = 1.72 and H* = 826. Take 9 segments of 40 minutes (T_max = 360) with m ≈ 58–80px:
  - k_floor = 0.57 and k₁ ≈ 1.45.
  - At B = Σm − 1, a 40-minute stay's bar is 23px. At B = Σm + 1 it is 58px.
  - The figure's height is the same in both cases (F is flat). Only the split between bar and thin line changes, by 2.5×.
  - This is the "急に比例らしくなる" the ADR says cannot happen.
- The test "Σm = B ± 1 → small difference" fails for such a fixture, and passes only if the fixture has one long segment (k₁ ≤ k_floor).
- "場所を 1 つ足しても" (line 198) is a separate claim. Adding a stop changes F, not B, so continuity in B does not imply it. Drop it or show it.

Fix:
- Define k_fit as the largest k with `F(k) ≤ max(B, F(0))`, solved per strip when side by side (take the minimum) and on the sum when stacked.
- When B < F(0), this gives k₁: the most proportional k that adds no height beyond the unavoidable minimum.
- Keep `k = max(k_floor, min(H*/T_max, k_fit))`. It is then continuous in B. When k_floor > k₁, the figure overflows by `F(k_floor) − B` and `slide-canvas-overflow` fires, as written.
- Test: use the same input with `canvas.height` set 2px below and 2px above the one where F(0) = B (easier than tuning Σm). Use a fixture where every m_i/t_i > k_floor, and assert |Δk| < 1%.

### Minor

**m1 D4.3 vs D5: side by side, C_s uses each strip's own title height, but the departures are aligned.**

- D5 line 225 aligns every strip's departure at the top. So the title row is as tall as the tallest title (the one whose `sub` wraps), and a strip with a one-line title starts lower than its own C_s assumes.
- Solving `H_s(k) ≤ B − C_s` with its own title height lets that strip overflow by the difference in title height.
- The test "見出しの高さが違う 2 本 … どちらの本も予算に収まる" (line 361) is the case that catches it. It fails if the strip with the short title is also the one that binds k.
- Fix: side by side, use `C_s = max_s(title_s) + max_s(top overhang_s) + bottom overhang_s`. Alternatively, align the title tops and let the departures differ, but that contradicts D5. Say which one.

**m2 D10: the glue description is wrong for a padded stay, and for the travel after one.**

- `glueAt` glues an end only to a box it touches (rect, circle, diamond; `lib/pptx/svg-shapes.ts:234-240`). Lines never glue to lines.
- A padded stay is drawn as a bar plus a thin line below it. The thin line's **top** touches the bar and is glued; its bottom touches the next travel's dotted line and is not.
- The next travel's dotted line starts at the end of the thin line, not at the bar. So even an **unpadded** travel after a padded stay is not glued at its top.
- That contradicts both "余白の無い移動の点線は両端がつながる" and "細い線は下の端だけ" (lines 311-313). The background example happens to avoid this, because its only padded segment is a travel.
- A second point: rings and dots are `custGeom` ellipses (`lib/pptx/prims.ts:163-173`). For those, `touches` is true anywhere in the bounding box, but `clear()` requires the point 3px back along the line to be outside it (`svg-shapes.ts:237-238`). A line ending at a dot's centre (r = 4·gs) or a ring's centre (r = 7) is therefore not glued. D10 should say that lines end on the outline (y ± r), not at the centre.
- Fix:
  - State the rule as "an end glues exactly when it touches a bar, ring or dot; a thin line between two lines leaves both of those ends unglued".
  - List the cases: padded travel, padded stay, and the travel after a padded stay.
  - Add a PPTX test with a padded stay.

**m3 Test plan line 382: the label-after-stay mutation is caught only if text rects are line boxes.**

- In the background example (L = m = 38), the correct placement puts the travel label in [4, 24]. The mutated placement (centred on the travel) puts it in [9, 29]. The next name's line box starts at 28.
- That is a 1px overlap, just over `rectOverlap`'s 0.5 tolerance (`lib/verify-base.ts:19-22`), and only if `verify.rects` uses the line height (20). With rects of the font size (14), there is no overlap and the mutation survives.
- D8 does not say how tall the rects are, so this test is fragile.
- Fix:
  - In D8, say that each text's rect is its line box (lines × `lineH`, the same l and n as D4).
  - In the test, assert the gap directly from the laid-out band: label bottom ≤ next name top − g. Do this in addition to `checkDiagram` reporting no problem.

**m4 D9: the U2 package entries are missing.**

- Forest's U2 (be2165d7) touched `package.json` (`./spec/parts/forest`), `test/package.test.ts`, `scripts/check-package-bundles.ts`, `docs/tree-shaking-checklist.md`, `test/fixtures/side-effects.json` and `untested-exports.json`.
- D9 lists `package.json` / `package.test.ts` / `check-package-bundles.ts` / the checklist as U1 only (line 284), and only for `./bands/route-strip`.
- Fix: mark those rows U1・U2, and name `./spec/parts/route-strip` for U2. Without the entry, `test/package.test.ts:54` and the selective spec entry fail.

### Nit

**n1** D8 / test line 362: a `group`'s children are laid out as separate top-level bands (`lib/types/containers.ts:328`). Its `targets` returns `[]` or the group itself (`lib/bands/group.ts:42`). So a `routeStrip` inside a `group` is found even by a top-level-only walker, and that test does not exercise the `targets` recursion. To test the recursion, use a container whose `targets` returns its children (`areas`, `group-row`, `grid`: `lib/bands/areas.ts:28`, `group-row.ts:27`, `grid.ts:30`), if a `routeStrip` can be placed in one. If none can hold it, say so and keep the walker simple.

**n2** D4.1 line 176: the `帯の幅` term in `max(帯の幅, h_j − l/2 + g)` never binds. A stay always has a name and a one-liner, so h_j ≥ l + n and m ≥ l/2 + n + g = 34 > 16 (also on a canvas). Drop it or say why it is there. In D4.5, a stay drawn at the 2px minimum has padding `L − max(2, k·t)`, not `L − k·t`.

**n3** D4.3: C_s does not list the gap between the title row and the first stop's top overhang. With `legend: false`, the legend's estimated height should be 0. Say both.

**n4** Line 35: "植物園の 2 行の文字に挟まれる … 合わせて約 40px". Under D4.1, 植物園's block sits inside its own bar, and only l/2 of its first line rises into the travel. The needed length is 38 (`g + h_leg + g + l/2`). Reword to match D4.

**n5** Privacy (not a Blocker): D1 and D11 use "海沿いの道", "湖畔の公園" and "ボート". These are generic words, not proper names. But they are not in line 12's list of fictional examples, and they are not in the request's own example. Add them to that list, or use listed names, so a reader can see they were invented for the ADR. I did not open the attachment folder to compare.

**n6** D6: the English legend does not say what is dropped when there is no stay (the Japanese one drops "太い帯=滞在、"). Say "Thick bar = stay," is dropped too.

---

I did not check `lib/spec-cli-parts.ts`, the schema generator, or `lib/diagram-description.ts` again, because none of their claims changed since round 2. I also did not check whether any container other than `group` can hold a `routeStrip`.
