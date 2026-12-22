# ADR 0126 review (Opus, round 3)

Target: docs/adr-geo-map @ 04ac94c8 (`docs/adr/0126-geo-map.md`, base `origin/main` fde25a1b)

## Method

I read `AGENTS.md`, the ADR, the round-1 and round-2 reviews, and ADR 0125 (D4, D8). From the original request I read only item 4 and 共通の希望, plus the header lines to know what must not appear. I did not open the request's attachment folder.

I checked each round-2 fix, then reread the whole ADR against the code at this commit:

- `lib/core.ts:250-252, 274-290, 380-410`: how `diagramFindings` and `layoutFindings` are collected, and the fact that they run once, before `verifyWithServices`.
- `lib/verify-core.ts:34-56, 73-115`: `checkOverlaps` and its hold rule, `verifyAuto`, and the medium filter.
- `lib/verify-base.ts:19-24` (0.5px tolerance), `lib/verify-rects.ts:21, 42-45`, `lib/band-def.ts` (`PublicEnv`, `VerifyCtx`, `verify` hooks).
- `lib/bands/forest.ts:20-37` and `lib/forest-rules.ts`: the rule and findings pattern.
- `lib/pptx/svg-shapes.ts`, in full: `touches` (2.5px), `glueAt` (3px clear), text into the smallest box, and the 40px backdrop rule.
- `lib/pptx/prims.ts`: `boxInsets`, `boxTextXml`, `dashOfSvg`.
- `lib/tokens.ts`: `toneEnv`, `geometryScaleOf`.

I checked these numbers by computation:

- the D2 table and the 35° 7°/9° distortion test;
- the D3 paddings at gs = 1 (`pT` 42.2, `pB` 50.2 for `km` and 82.2 for `both`);
- the background example's H, Hi and s at W = 400 and W = 900;
- the label and marker rect gaps for all 8 positions;
- the D5 offset ends against the PPTX glue rule (δ = 2.5 and 5);
- the glue angle for line ends at r and at R₀;
- the dateline test value.

I ran no repository code and changed nothing except this file.

**Privacy check.** I searched the ADR, the three review files and the three branch commit messages for the place in the request header and for coordinates near it, and found nothing. None of them names a session, a real trip, a destination, a real place or a real coordinate. The 35.x / 138.x coordinates of 駅前・展望台・宿 are the request's declared-fictional example. Line 12-13 marks the other places, their coordinates, the 34.x / 133.x box and the outlines as the ADR's own invention. The 179.5 / −179.8, 86.2 and 35 / 38 values are generic test values. Nothing to report.

## Round-2 fixes

| Round 2 | Status | Note |
|---|---|---|
| M1 scale and north blocks overlap markers | Fixed | `pT = max(p, i + northH + g + R₀)` and `pB = max(p, i + scaleH + g + R₀)` leave exactly g between a marker's rect and each block when the range is centred in the inner rectangle. The test (lines 483-484) and the mutation (line 505) catch both regressions, though for `units: 'km'` only the `both` case catches "centre in the frame": there the shift is (pB − pT)/2 = 4px = g, which is not an overlap. Some block internals are still loose (n7) |
| M2 frame-dependent errors in `geoMapIssues` | Fixed | Every D8 row is now input-only. Path points are left out of the 85° check (m2) |
| m1 D10 lists `tones` / `texts` | Fixed | |
| m2 `geo-map-routes-alike` scope | Mostly fixed | Every pair is checked, and route 3 changes form. But `diagramFindings` runs once, with `appearance: 'auto'` unresolved (m1) |
| m3 placement vs core rects | Fixed | All 8 positions clear the label's own marker rect: by 3·gs for the side positions and by g for the diagonals. The mutation meant to guard it cannot fail (m4) |
| m4 floor under an explicit `height` | Fixed | |
| m5 side of the shared-leg offset; out-and-back route | Fixed | Routes with `path` and the leg count are unclear (n3) |
| m6 rule fixtures, U1 schema | Fixed | |
| m7 order of λ₀ / φ₀ | Mostly fixed | The 5 steps are no longer circular. Step 2's path-shift rule does not work once `bounds` replaces the range (M2) |
| m8 list columns | Fixed | |
| n1–n5 | Fixed | The n5 list now has duplicates (n4) |

## Conclusion

**No Blocker, 2 Major, 5 Minor, 8 Nit.**

The round-2 fixes are mostly correct. The padding and centring math in D3 now holds, and D8 is input-only. Two things stop approval:

- **M1:** a test expectation contradicts D2's own example. It is inherited from round 1.
- **M2:** the new 5-step longitude order leaves the `bounds` case undefined.

Both fixes are short.

## Findings

### Major

**M1 Test plan line 469: the dateline expectation is 0.3°. D2 makes it 0.7°.**

- D2 line 168 unwraps 179.5° and −179.8° to 179.5° and 180.2°. The width is 180.2 − 179.5 = **0.7°**: 0.5° to the antimeridian plus 0.2° past it.
- 0.3° is |179.5 − 179.8|, which is the naive mistake the test is meant to catch. The round-1 review proposed the same wrong number (round 1, line 199), and the ADR copied it.
- Effect: a correct implementation fails this test. An implementer who trusts the test will "fix" the unwrap until it gives 0.3.
- Fix: write `0.7°(±0.01)`.

**M2 D2 steps 2-3 (lines 167-172), D8 line 313: with `bounds`, the path shift and the width limit are undefined, and a swapped west/east is read silently.**

1. **The path shift has no answer.**
   - Step 2 shifts each `path` by "the multiple of 360 that puts the line's first point in the range".
   - Step 3 makes `bounds` the range, and D3.1 and D5 let a path leave `bounds` (it is clipped).
   - A path whose first point lies outside `bounds` has no such multiple. This is the normal case for a track that starts at a parking lot just outside the area of interest.
2. **The 180° limit is stated only for the range computed in step 2.**
   - It is not stated for `bounds`. A `bounds` of `west: -170, east: 170` is 340° wide, and nothing says whether that is an error.
3. **A swapped west/east turns a small map into a world map.**
   - Under the GeoJSON wrap reading, `west: 138.3, east: 138.0` is a 359.7° range, not an error.
   - D8 gives a "swap them" message for `south ≥ north`, but has no equivalent for this case.

Fix:

- Shift each line (path and outline alike) by the multiple of 360 that brings the midpoint of its unwrapped longitude span closest to the range's centre. That is step 5's rule, and it always has an answer. Use it for `path` in both cases.
- Add a D8 row: a range (computed or `bounds`) wider than 180° is an error. For `bounds` with `west > east`, the message adds 「west と east を取り違えていないか確かめる(日付変更線をまたぐときだけ west > east)」.
- Add both cases to the dateline test.

### Minor

**m1 D5 lines 251-254, D9 line 352: `geo-map-routes-alike` under `appearance: 'auto'` is undefined.**

- Core calls every `diagramFindings` (and `layoutFindings`) once, with `placed`, before `verifyWithServices` (`lib/core.ts:384, 397-401`).
- For `'auto'`, `placed.appearance` is `'auto'`, not light or dark. `verifyAuto` splits only the core checks; band findings go through unchanged (`lintDiagram: () => bandFindings`, `lib/core.ts:416`).
- So "measure with the figure's appearance" does not say which inks to compare. Round 2 m2(c) moved the rule here partly to handle `'auto'`, but this hook is no better than `laid.notes` for that purpose.
- Fix:
  - Say that for `'auto'` the rule compares both the light and the dark inks, and warns once if either side is too close, naming the side.
  - Optionally use `layoutFindings(laid, ctx)`, which already receives `ctx.tones` and `ctx.appearance` for each band and needs no search of `d.laidOut`.

**m2 D2 lines 160-162, D6, test line 471: latitudes past 85° in the widened range.**

- D2 lets the widened displayed range pass 85°, and says outline points past 85° "are clipped as outside the range (D6)". But D6 clips only at the frame. A point at 86° inside a frame that reaches 88° is drawn, which contradicts D2. If the frame passes 90°, y has no latitude, and D2's e = cos φ / cos φ₀ − 1 goes negative or meaningless.
  - Example: a large `height` with places spread east-west near 84° makes the frame reach past 90°.
- `path` points are in the required range but are not in the 85° check (D8 row 307 covers only places and `bounds`), so a path to 89.9° moves φ₀ unchecked.
- Fix:
  - Clip lines at the frame and at |lat| ≤ 85.
  - Measure e over the displayed range limited to ±85.
  - Put `path` points in the 85° error, which is still input-only.
  - Make the test at line 471 say how its frame reaches 89° (or that it does not).

**m3 D5 lines 234, 239, 243, D11 lines 397-399: the line ends' radius is not given, and the skip threshold does not match it.**

- "印の縁" can mean r (the fill) or R₀ = r + 1·gs (the outside of the halo).
  - If the ends are at R₀, a leg with centres between 2r and 2R₀ + a little apart is not skipped by "≤ 2r", and gets zero or negative length.
  - If the ends are at r, the round caps poke into the halo.
- The glue angle also depends on the choice:
  - With ends at r: `clear` allows 34.5° and `touches` 39°, as the ADR states.
  - With ends at R₀: `clear` allows 39.7° (11.7 / 15.2) and `touches` 44.5° (8.7 / 12.2), so about 40°. The 45° test still holds.
- Fix: put the ends on the circle of radius R₀ (the offset ends included). Skip a leg when `dist − 2R₀ < 6·gs` (less than one dot period). Write "約 40°" in D11 and owner decision 10.

**m4 Test line 505: the mutation "d を 0.71r + g に戻す" cannot fail the stated test.**

- D4 line 219 makes every marker a hard obstacle, the label's own marker included.
- With the mutation, the diagonal candidate overlaps its own marker's rect by 0.29r − 3gs. When that exceeds 0.5px, placement rejects the candidate. When it does not, core sees no overlap either.
- In both cases the canvas dense example still has 0 problems, so the mutation survives.
- Fix: test the candidate geometry directly. For example, for each of the 8 positions, the gap to the own marker's rect is ≥ g − gs, with exactly g at the diagonals. Or use a fixture where only a diagonal is free, and assert that the label lands there.

**m5 D1 line 117, D12 line 425: GeoJSON positions with altitude are rejected.**

- D1 says `outlines` and `path` take `[経度, 緯度]` "so GeoJSON coordinates paste as they are". But GeoJSON positions may carry a third number, the altitude, and GPS tracks (the main source of `path`) usually do.
- The DSL type is a 2-tuple, and the schema says `maxItems: 2`. A pasted track then fails with a schema error that names no cause.
- Fix: accept 2 or 3 numbers and ignore the third, in both the type and the schema. Or keep 2, say so in D1, have the skill snippet drop the third number, and have `geoMapIssues` say 「3 つ目(高さ)は外す」.

### Nit

- **n1** D2 line 169 applies the 180° error to places and path points. D8 line 315 says 地点の経度の幅. Use one definition (with M2, "the range").
- **n2** D4 line 219 says every hard obstacle is judged by "the rects put in `verify.rects`". The route squares and the frame inset are not in `verify.rects`. Say "markers, names and the two blocks use their `verify.rects` rects".
- **n3** D5 lines 240-244: say that routes with `path` do not count toward the number of routes on a leg. Their lines are not offset and draw no leg.
- **n4** D13 line 451-452 lists 一覧の列の間 twice and the scale's tick 6 twice (縦線 6 and 目盛りの両端の縦線).
- **n5** Test line 488: "振れ幅 1.5px" read as peak-to-peak (±0.75) collapses at ε = 1, so the "ε = 1 では 2000 を超え" expectation fails. Write 中心線から ±1.5px.
- **n6** D3.2 line 185: p = 28·gs does not grow with r. r follows `roles` (`fill`, custom roles) while gs stays 1 off a canvas, so for a `note` size above about 33px a marker passes the frame. Write `p = max(28·gs, R₀ + g)`.
- **n7** D7 lines 275-279: the bar's position within the 6·gs ticks (bottom, or centred) is not given. For `'both'`, neither is which unit is on top or the alignment (right-aligned, presumably). The block's width, max(bar, text), is not stated either. That width is the `verify.rects` rect and the background rect.
- **n8** D8: the swap row covers outlines only. A swapped `path` with both numbers within ±90 widens the required range instead of raising an error. Say so next to the places case at line 322, as a known gap.
