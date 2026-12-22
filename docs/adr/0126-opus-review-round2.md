# ADR 0126 review (Opus, round 2)

Target: docs/adr-geo-map @ 78d54297 (`docs/adr/0126-geo-map.md`, base `origin/main` fde25a1b)

## Method

I read `AGENTS.md`, the ADR, the round-1 review, and ADR 0125 (D4, D8, D9). From the original request I read only item 4 and 共通の希望. I did not open the request's attachment folder.

I checked the round-1 fixes, then reread the whole ADR against the code at this commit:

- core and band hooks:
  - `lib/core.ts:274-290` (what core reads from a public band's `layout`)
  - `lib/band-def.ts` (`PublicEnv`, `verify` hooks, `PublicLayout`)
  - `lib/verify-core.ts:34-56,98-115` and `lib/verify-base.ts:19-24` (overlap rule, holds, 0.5px tolerance)
  - `lib/verify-rects.ts`
- rules: `lib/bands/forest.ts`, `lib/forest-rules.ts`, `lib/rules.ts`, `lib/rule-ids.ts`, `test/rule-locations.test.ts`, `test/fixtures/rule-locations.ts`, and the history of `schema/config.schema.json` (fd30a168)
- tones: `lib/tokens.ts` (`PALETTE`, `DARK_PALETTE`, `COLOUR_TONE_COLORS`, `TONES`, `geometryScaleOf`)
- PPTX: `lib/pptx/svg-shapes.ts` in full, `lib/pptx/prims.ts` (`dashOfSvg`, `roundGeomXml`, `boxTextFits`), `lib/pptx/bands.ts`
- spec: `lib/spec-kit.ts` (`PartDef`), `lib/spec-parts/r3.ts`, `lib/spec-parts/r3-common.ts` (`EN_MARK`), `lib/spec-cli-parts.ts`, `test/spec.test.ts:770`, `test/band-type-literals.test.ts`

I checked these numbers by computation:

- L* of every palette ink, light and dark;
- the D2 error table and the 5% widths;
- the PPTX glue angle (both the `touches` and the `clear` limits);
- the geometry of the label boxes against the marker rects;
- the geometry of the scale and north blocks against the markers;
- the background example's frame size at widths 440 and 940.

I ran no repository code and changed nothing except this file.

**Privacy check.** Neither the ADR nor the commit message of 78d54297 names a session, a real trip, a destination, a real place or a real coordinate. The 35.x / 138.x coordinates and 駅前・展望台・宿 are the request's declared-fictional example. Everything else is marked as the ADR's own invention (line 12): 湖畔の公園, 港, the shops, the 34.x / 133.x box and the outlines. The 179.5 / −179.8 values are generic test values. Nothing to report. (Nit n4 covers how line 13 labels which numbers are whose.)

## Round-1 fixes

| Round 1 | Status | Note |
|---|---|---|
| M1 `texts` not checked; marker rects | Fixed | D9 now lists the rects and gives markers one shared `@intentional-overlap` hold, which matches `verify-core.ts:39`. Two interactions remain: M1 (scale and north blocks) and m3 (label boxes against marker rects) |
| M2 route colours in grey | Mostly fixed | The L* values in D5 are right: light text 12.3, accent 40.0 / 42.3 / 48.8, muted 43.7; dark 91.5, 71.0–72.7, 65.5; c4 39.9. The scope of `geo-map-routes-alike` has gaps (m2). D10 still lists `tones` / `layoutTones` (m1) |
| M3 PPTX glue on diagonals | Fixed | At r = 11.2, `clear` allows about 35° from an axis and `touches` (2.5px from the bbox side) about 39°, so "about 35°" is right |
| M4 scale and north hide markers | **Not fixed** | The padding stops at the marker centre, not at its edge, and the range is centred in the frame rather than in the padded area (M1) |
| m1 canvas `height` | Fixed | It introduced m4: an explicit height has no floor |
| m2 the 8 candidate boxes | Fixed | See m3 for the diagonal offset |
| m3 1.5r | Fixed | |
| m4 order-line edge cases | Partly | The side of the offset is undefined for opposite directions, and one route going out and back is not covered (m5) |
| m5 closed rings, zigzag test | Fixed | |
| m6 antimeridian | Fixed | The order of operations with `path` is still open (m7) |
| m7 colour meaning vs 0125 | Fixed | |
| m8 `geometryScale` list | Fixed | Small omissions (n5) |
| m9 outline-outside as info | Fixed | |
| n1–n5 | Fixed | |

## Conclusion

**No Blocker, 2 Major, 8 Minor, 5 Nit.**

Most round-1 fixes are correct and complete, and they check out against the code. The ADR is not ready to approve, for two reasons:

- The M4 fix does not hold. With the formulas as written, a place near the north-east or south-east corner of the required range still overlaps the north mark or the scale block. Both blocks are in `verify.rects` and do not carry the markers' hold, so this is a core overlap error that stops the build. The ADR's own test (lines 458-459) would fail against a faithful implementation (M1).
- Two D8 errors depend on the laid-out frame, but `geoMapIssues(input)` has no layout environment. The DSL and the spec cannot produce them as specified (M2).

The minors are mostly small inconsistencies, and some were introduced by the fixes.

## Findings

### Major

**M1 D3.2 / D3.3 (lines 176-177, 187-188), D7 (lines 255-261), test lines 458-459: the scale block and the north mark still overlap markers, and core turns the overlap into an error.**

What is wrong:

1. **The padding reserves only up to the marker's centre.**
   - D3.2 sets the bottom padding to `max(p, 目盛りの塊の高さ + 4)` and the top padding to `max(p, 北の印の高さ + 4)`. Places, which are marker centres, lie inside this padding. A marker reaches r + halo = 11.2 + 1 = 12.2px further out.
   - Bottom: let the scale block sit at inset i above the frame's bottom edge. A place on the bottom edge of the required range has its marker bottom at `H − scaleH − 4 + 12.2`. The block's top is at `H − i − scaleH`. The vertical overlap is **8.2 + i px**.
   - Horizontally the two meet whenever the place falls under the right 25%+ of W. When E-W binds, the south-east corner is at x = W − 28, so the marker spans W − 40.2 … W − 15.8, inside the block.
   - Top: with a north block of note + 6 = 20px, `max(28, 24) = 28`. The marker top is then 15.8px below the frame. The block bottom is at i + 20, an overlap of **4.2 + i px**.
2. **The range is centred in the frame, not in the padded area.**
   - D3.3 says "必ず入れる範囲の中央を枠の中央に置き". With unequal paddings, each side then gets their average, (top + bottom)/2.
   - Example: `units: 'both'` gives a bottom padding of about 52–64 against a top of 28. The bottom margin becomes about 40–46, which is less than the bottom padding.
3. **This is a build error, not only a hidden marker.**
   - D9 puts the scale block and the north mark in `verify.rects` without the markers' `@intentional-overlap` hold.
   - `checkOverlaps` (`lib/verify-core.ts:39`) skips a pair only when both carry the same hold. So the overlap is a core problem and the build stops: the same failure the request reported for `plane`.
   - Drawing the markers on top (D7) does not help the check.
4. **The geometry is undefined.**
   - The heights of the blocks are not defined: tick length, text-to-bar gap, the gap between the two bars for `'both'`, the inset from the frame, and the north mark's size and weight.
   - The padding formula depends on all of these, so the implementer must guess.

Fix:

- Define both blocks: font role, tick length, gaps, inset i (for example 4 × gs), and the stack for `'both'`.
- Set the paddings to `top = max(p, i + northH + gap + r + halo)` and `bottom = max(p, i + scaleH + gap + r + halo)`, with gap = 4 × gs.
- Centre the required range in the inner rectangle (the frame less the four paddings), not in the frame. Take φ₀ and λ₀ from the centre of the required range (this also settles m7's circularity).
- Keep the test at lines 458-459. It is the right test, and it currently contradicts the formula.

**M2 D2 (lines 161-162), D8 (lines 275-278, 285-286): two "errors" depend on the laid-out frame, which `geoMapIssues(input)` cannot see.**

What is wrong:

- D8 makes every error come from `geoMapIssues(input)`. The DSL builder throws it, and the spec `check` collects it. Neither has `env.w`, `height` after `geometryScale`, or the canvas budget.
- Two conditions are stated against the laid-out frame:
  - D2: "表示する範囲に緯度 85° を超える所があれば誤り". The displayed range is the required range after it is widened to fill the frame (D3.3), so it depends on W and H.
  - D8 row 286: "輪郭の線が**枠に** 1 点も入らず、入れ替えると入る". The frame again.
- The implementer must either:
  - move these into layout, where they are not located errors and the spec `check` would not report them, which breaks the "same message in DSL and spec" promise at line 277; or
  - guess an input-only range.
- These cases also need a D8 message, and the 85° one has none.
- The swap check is an explicit request item ("取り違えは場所つきのエラー").

Fix:

- Define both against the **required range**, which is input-only (D3.1: `bounds`, or places plus `path`, with the 2km minimum):
  - 85° check: only places and `bounds`. Drop "表示する範囲". The projection stays valid when the widened frame passes 85°, because cos φ₀ uses the centre.
  - Swap error: "no point of the line in the required range, and some swapped point in it".
- Keep `geo-map-outline-outside` (info, layout) measured against the frame.
- Say in D8 which rows are input-only.

### Minor

**m1 D10 (line 343) contradicts D9 (line 328).**

- D10 still lists `verify`(`rects`・`tones`・`layoutTones`・`diagramFindings`) and "`layout`(`texts` を返す)". The line was copied from 0125 line 291.
- D9 says the band has no `tones` / `layoutTones`, and that core does not read `texts`.
- Fix: in D10, list `rects`・`diagramFindings` only, and either drop `texts` or say it is unused.

**m2 D5 (lines 233-234), D9 (line 323), test lines 460-461: `geo-map-routes-alike` misses the default collision and is under-specified.**

- **(a) The defaults collide but never warn.** The rule covers only "書く人が選んだ色", so default colours are exempt. With `path` on routes 2 and 3, both are solid lines of width 3:
  - light: accent 40.0 against muted 43.7, ΔL* 3.7 (blue theme);
  - dark: 71.0 against 65.5, ΔL* 5.5.
  - These cannot be told apart in grey, and no warning fires. The test "既定の 3 本で出ない" passes trivially.
- **(b) One authored colour and one default is ambiguous.** For example, route 1 default `text` (L* 12.3) and route 2 `c6` (L* 21.9) differ by 9.6.
- **(c) The rule depends on things layout does not know.**
  - It depends on appearance, and on `tones` and palette overrides. D9 says every finding comes from `laid.notes`, which layout computes once, and `'auto'` is verified twice (`verifyAuto`).
- Fix:
  - Apply the rule to every pair of drawn routes, whatever their colour's origin. "Same form" means dash pattern and solid alike.
  - Compute it in `diagramFindings` from `d.appearance` and `toneEnv(d.tones, d.palette)`.
  - For two default routes with `path`, accept the warning, or draw route 3's solid line at width 2.

**m3 D4 (lines 199-207, 212) and D9 (line 308): label placement must test the same marker rects that core checks.**

- Core compares each label rect with each marker rect, the circle's bbox with its halo.
- If placement tests markers as circles ("印(縁を含む)"), it can put a label in the empty corner of another marker's bbox. Core then reports an overlap and the build stops. That contradicts line 212: "名前の自動配置で、図の build が止まることは無い".
- The diagonal offset is also tight against the label's own marker:
  - the box corner is at d = 0.71r + g from the centre;
  - the bbox edge is at r + halo;
  - overlap = 0.29r − 3·gs ≈ 0.25·gs (r = 11.2·gs, halo = gs);
  - this passes the 0.5px tolerance only while gs < 2.
- Fix:
  - State that placement tests the exact `verify.rects` rects (a marker is the square of half-side r + halo), with the same 0.5px tolerance.
  - Set d = r + halo + g, so the diagonal box starts at the bbox corner.

**m4 D3.2 (lines 183-184): an explicit `height` on a canvas has no floor.**

- `H = min(height × gs, B)` can fall below `top + bottom` padding when B is small, or when `height` is 120 with `units: 'both'`. Then `H − pads ≤ 0` and s ≤ 0.
- Fix: `H = max(top + bottom + 2(r + halo), min(H, B))`, and leave the overflow to core's `slide-canvas-overflow` as for the automatic height.

**m5 D5 (lines 225-227): the side of a shared-leg offset is undefined, and one route that goes out and back is not covered.**

- The offset is "区間に直角な向きに ±". If the normal is taken from each route's own direction of travel, an out-and-back pair (a→b and b→a) shifts both routes to the same side, and they still coincide. That is the case the fix was for.
- D1 allows `through: ['a', 'b', 'a']`. That one route's two legs lie on top of each other, and D5 only speaks of two or more routes.
- Fix:
  - Take the normal from a canonical order: the place with the lower index to the higher.
  - Assign the offsets by route index.
  - Say that a leg repeated within one route is drawn once.

**m6 D10: the integration list misses the rule fixtures and the U1 schema.**

- Adding rule ids changes `schema/config.schema.json`, which holds the accept keys with their docs. The forest rules did this in fd30a168. So `pnpm schema` is needed in **U1**, but D10 schedules the schema for U2 only.
- `test/rule-locations.test.ts` asserts two things:
  - `EXPECTED_SCOPE` equals `RULE_DOCS` (line 34);
  - every rule is triggered by a fixture in `test/fixtures/rule-locations.ts`, or listed in `OUTSIDE_FIGURE` (line 168).
- The 8 new rules need fixtures (forest: fixture line 156; test lines 352-353).
- ADR 0125 D9 has the same gap.

**m7 D2 (lines 164-167), D3.1 / D3.3: the order of operations for λ₀ and φ₀ is circular.**

- λ₀ comes from the required range, which includes `path` points (D3.1). But the antimeridian rule unwraps only places on the circle, and shifts each `path` "toward λ₀".
- s needs E-W km, which uses cos φ₀, while φ₀ is "the centre of the widened range" (D3.3), which depends on s.
- Fix:
  - Unwrap each `path` along itself first.
  - Put the places and all `path` points on the circle together for the largest-gap rule.
  - Take φ₀ and λ₀ from the required range's centre (see M1).

**m8 D4 (line 209): the number of list columns is given only for widths 940 and 440.**

- Canvas widths and other `width` values are undefined.
- Fix: `cols = clamp(floor((W + gap) / (colW + gap)), 1, 3)`.

### Nit

- **n1** D9 line 319: the `geo-map-distorted` example says "7% ずれる(中央の緯度 60 度、南北 5 度)". D2's own table gives 7.7% (computed: −7.65%). Write 8%, or 7.7%.
- **n2** D5 line 230 and owner decision 5: say that in PowerPoint both dot spacings become `sysDot`. Routes 2 and 3 then differ only by ΔL* 4–7 in grey. Also say whether `0 10` belongs to the third position or to the default `muted` (an authored tone on route 3).
- **n3** D1 / D8: `bounds` with `west == east` is undefined (zero width, or the whole 360°). Make it an error.
- **n4** Line 13 attributes all 35.x / 138.x coordinates to the request. D12 (`35.24, 138.02`) and the outline points (including 137.95) are the ADR's own. This is a labelling slip, not a privacy problem.
- **n5** D13 line 426: the `geometryScale` list omits the `+ 4` in the D3 paddings and the `+ 6` of the label box height.
