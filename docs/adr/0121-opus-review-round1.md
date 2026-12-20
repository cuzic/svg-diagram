# ADR 0121 review (Opus, round 1)

Target: docs/adr/0121-outer-margin-ladder-stretch-transparent-png.md (first draft, base a6bce874)

## Conclusion
The ADR is mostly accurate about the code, and its structure (reuse `pad`, an opt-in ladder `justify`, PNG transparency through one `transparent` flag on the raster functions) is sound and small. Confirmed in code or by running: `pad` flows through `prepareBands` / `layout-core` / `layout-fit-width` and is `Math.round(pad*scale)` on a canvas (37px at minText 26); `pad: 0` clips the outer stroke (1130x71 SVG with 72px boxes); both lint paths check overflow only right and down; the ladder centres its columns (`ladder.ts:67`); resvg always fills `#ffffff`, Chromium always `fillRect`s, PPTX `rasterize` never fills; `data-assumed-bg` is written only for transparent figures; the spec has no `pad` or `transparent` and caps `minText` at 24. One design point is wrong (the stroke floor), one D2 rule rests on a false premise, and a few smaller gaps follow. converged: no.

## Findings

### M1 (Major): the D1.2 stroke floor is mis-specified
- Evidence: strokes are not scaled on a canvas (`stroke-width="2.5"` at minText 26), so a scaled floor gives 4-6px, not 2-3px. The bottom 1px comes from heights stacked unrounded (`layout-core.ts:162`) while boxes are drawn grid-rounded; hiding it in a constant is wrong. The right side clips too (non-canvas `pad: 0`, box at `x=480 w=460` in 940). Pinning the floor to the examples guarantees nothing (strokes up to 28px exist).
- Fix: floor `ceil(standard node stroke / 2)` = 2px, unscaled; fix the height at its source; say only standard frame strokes are covered; name all four sides.

### m1 (Minor): "`width: 'fit'` conflicts with `'stretch'`" is false
- Evidence: `contentBox` uses `extentOf` (full band width) for a ladder (`figure-metrics.ts:19-23`; `drawnExtent` at `layout-fit-width.ts:33` has no `states`). A fit figure with a 380px ladder stays 940 wide.
- Fix: drop the throw and its test.

### m2 (Minor): diamond ladders contradict the U3 test
- Evidence: `qw = diamond ? l.w : qc.w` (`ladder.ts:109`); a widened question column leaves space left of each diamond, so the left edge does not reach the content edge.
- Fix: for diamonds give all extra width to the answers, or limit the test to box ladders.

### m3 (Minor): height is unchanged only if the row gap is computed before stretching
- Evidence: `clear` (`ladder.ts:97`) depends on `qc.w`; widening first can flip it and lower the row gap and the height.
- Fix: stretch only the final rects after `rowGap` / `tops`; test the whole band height.

### m4 (Minor): spec additions contradict the ADR's own reasoning
- Evidence: spec `transparent` is deferred because the request is DSL, yet spec `pad` / `justify` are added. The spec ladder part has no `maxNodeW`, so "write `maxNodeW`" does not apply there.
- Fix: keep U2/U3 DSL-only, or keep them and fix the reasoning and the `maxNodeW` advice.

### m5 (Minor): the 4-side overflow check needs a result shape
- Evidence: `RenderChecks.overflow` is `{dx, dy}` (`svg-lint.ts:11,130`, `lint-browser.ts:112-114`), printed at `lint-svg.ts:331` and `spec-result.ts:158`.
- Fix: specify the shape and update both message sites.

### n1 (nit): `slide` / `fill` scale `pad` too (`core.ts:320`)
### n2 (nit): the ladder hard-codes 40px margins (`ladder.ts:64,122`); pass the real `2*pad` or note it
### n3 (nit): `preview --transparent`, the hint and Q4 go beyond the request; the only pixel reader kept white is `show`'s sixel (`show-diagram.ts:132`)

## How the ADR was changed
See the "レビューで直したこと(1 巡目)" table in the ADR.
