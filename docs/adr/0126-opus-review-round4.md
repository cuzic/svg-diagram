# ADR 0126 review (Opus, round 4)

Target: docs/adr-geo-map @ 4be20fe3 (`docs/adr/0126-geo-map.md`, base `origin/main` fde25a1b)

## Method

I read `AGENTS.md`, the ADR, and the round-3 review. From the original request I read only item 4 and 共通の希望. I did not read the header, and I did not open the request's attachment folder.

I checked each round-3 fix, then reread the whole ADR against the code at this commit:

- `lib/core.ts:384-416`: the `ctx` handed to `layoutFindings`, the loop over the top-level `placed.laidOut`, and when it runs relative to `verifyWithServices`.
- `lib/band-def.ts`: `VerifyCtx` and the `verify` hooks.
- `lib/layout-group.ts:38-59`: group children are pushed flat into `laidOut`, so "top level only" covers `areas()` and `row()`.
- `lib/verify-core.ts:34-56`: the hold rule. Two rects are skipped only when both carry the same `@intentional-overlap:` tag.
- `lib/verify-rects.ts`.
- `lib/verify-legend-swatch.ts` and `lib/tokens.ts` (`paintOf`, `toneEnv`, the palette).
- `lib/pptx/svg-shapes.ts:50-63, 105-113, 232-241`: the circle's box is ±r, not including the stroke, with `TOUCH` 2.5 and a 3px clear check.
- `lib/pptx/prims.ts` (`dashOfSvg`) and `lib/pptx/bands.ts`.
- `lib/spec.ts:88-106`: the schema runs first and returns early. Part `check` runs only on a schema-clean spec.
- `lib/spec-validation.ts`: the messages for number minimum/maximum and minItems.
- `lib/spec-kit.ts`, `test/rule-locations.test.ts`, `test/spec.test.ts`.
- ADR 0125: D8, and its status.

I checked these numbers by computation:

- the D2 table and the 7°/9° distortion test at 35°;
- the pole test: places at 84° spread 100° east-west, `height: 2000`, W = 900. The frame reaches about 95.8°, so the test's premise holds;
- the glue angles for ends at R₀: `touches` ≤ 44.5°, `clear` < 39.7°;
- the gaps between each of the 8 label positions and the label's own marker rect.

I ran no repository code and changed nothing except this file.

**Privacy check.** I listed every decimal number in the ADR and searched it for place-like words (県・市・町・島・山・湾・川・岬). I also read the branch's commit messages.

- The only coordinates are these:
  - the request's declared-fictional 35.x / 138.x example (駅前・展望台・宿);
  - points the ADR marks as its own invention (湖畔の公園 and the outline, both near that example);
  - generic test values: 178.8, 179.5, −179.8, 180.2, 200.5, 86.2 and 85/88/89.
- The 34.x / 133.x box is only named as a range, and the ADR declares it invented.
- No real place, real coordinate, session name, trip or destination appears. Nothing to report.

## Round-3 fixes

| Round 3 | Status | Note |
|---|---|---|
| M1 dateline expectation | Fixed | 0.7° (179.5° to 180.2°), ±0.01 |
| M2 path shift with `bounds`, 180° limit, west/east swap | Fixed | Steps 1-5 now always have an answer. I checked that a path inside the computed range lands in the same 360° branch as the places: the range is ≤ 180° wide, so the midpoint rule cannot pick another branch. The 180° error covers `bounds`, and `west > east` adds the swap hint. One leftover case is n3 |
| m1 `appearance: 'auto'` | Fixed | `layoutFindings` gets `ctx.tones` (palette included) and `ctx.appearance` for each top-level band (`core.ts:384, 398-401`). There is precedent to follow (n2) |
| m2 past 85° in the widened range | Fixed | Lines are clipped at the frame and at ±85°, and e is measured within ±85°. `path` is in the 85° error. The test's frame does pass 90° |
| m3 line-end radius, skip threshold | Fixed | Ends are on R₀ and the skip rule is `dist − 2R₀ < 6·gs`. About 40° is right at the default sizes, but smaller on a canvas (n5) |
| m4 diagonal-label mutation | Fixed in the mutation, wrong in the test | The direct geometry test now catches the mutation. But its expectation "8 か所とも g 以上" is false for the 4 side positions (M2) |
| m5 GeoJSON altitude | Fixed in the type and the 2-3 item schema | The same D12 line adds `lat` / `lon` minimum/maximum, which cuts off D8's messages in spec (M1) |
| n1 one 180° definition | Fixed | |
| n2 hard obstacles judged by `verify.rects` | Fixed | |
| n3 `path` routes and leg counting | Fixed | |
| n4 duplicates in the scale list | Fixed | |
| n5 zigzag ±1.5px | Fixed | |
| n6 `p ≥ R₀ + g` | Fixed | |
| n7 scale block geometry | Mostly fixed | The width, the `both` order and the right alignment are now given. The text's vertical position and the bar's stroke are still loose (n1) |
| n8 swapped `path` is not found | Fixed | Stated as a known gap |

## Conclusion

**No Blocker, 2 Major, 3 Minor, 5 Nit.**

The round-3 fixes are correct in substance. The range order in D2, the D3.2 padding, the D4 obstacles, the D5 line ends, D8 being input-only, and the route-colour check through `layoutFindings` all hold against the code. Two things remain:

- **M1:** D12's schema bounds stop D8's messages, the swap hint above all, from ever reaching a JSON user. The request names JSON as the main entry point.
- **M2:** a test expectation contradicts D4's own formulas.

Both fixes are a line or two each. This was the last allowed round. After these fixes I see nothing that should block owner review.

## Findings

### Major

**M1 D12 lines 433-434 vs D8 lines 305-308 and the U2 test (line 520): the schema bounds pre-empt `geoMapIssues`, so the swap hint never reaches a spec user.**

- D12 tells the schema to give `lat` a range of −90 to 90 and `lon` a range of −180 to 180 (`minimum` / `maximum`), and also `height` 120-2000.
- `lib/spec.ts:91-92` runs the schema first and returns as soon as it has any issue. The part's `check`, and with it `geoMapIssues`, runs only on a schema-clean spec (line 106).
- So in JSON, `"lat": 138.31` gets `must be between -90 and 90 (got 138.31)` (`spec-validation.ts:29`), not D8's `138.31 は緯度の範囲(−90〜90)の外 … lat と lon を取り違えていないか確かめる`.
- The `height` row and the 2-point row (if the implementer uses `list(…, 5000, 2)`, the natural helper) are cut off the same way.
- This contradicts three things:
  - D8's own statement that the value and reference errors read the same in DSL and spec, with only counts and string lengths left to the schema;
  - the U2 test, which a correct implementation of D12 fails;
  - the request. It asks for 取り違え to be a located error, and expects JSON to be the main entry point (共通の希望).
- Fix:
  - In D12, give the schema only types and the limits D8 marks "DSL だけ": number of places and routes, string lengths, 200 lines, 5000 points per line, 2-3 numbers per point.
  - Leave `lat` / `lon` / `height` as plain `number`, and set no `minItems: 2` on lines, `path` or `through`. Their ranges and minimums go to `geoMapIssues`.
  - Add a U2 test: `"lat": 138.31` in a spec yields the D8 message with the swap hint at `parts[0].places[n].lat`.

**M2 Test line 488 vs D4 lines 218-220: "8 か所の札が、自分の印の外接の四角(半辺 R₀)から g 以上離れ" is false for the 4 side positions.**

- D4 puts the side labels at r + g from the centre: right `cx + r + g`, up `… cy − r − g − h`, and so on.
- The marker rect's half-side is R₀ = r + 1·gs. So the side gap is g − gs = 3·gs, not ≥ g. Only the diagonals (d = R₀ + g) are exactly g.
- A correct implementation fails this test, and an implementer who trusts it will "fix" the side formulas. This is the same kind of error as round 3's M1.
- Fix, either one:
  - (a) Use R₀ in the 4 side formulas (`cx + R₀ + g`, `cx − R₀ − g − w`, `cy − R₀ − g − h`, `cy + R₀ + g`). All 8 positions are then exactly g from the halo, which matches D3.2's wording of "印の外の半径", and the test stands as written.
  - (b) Keep the formulas and write the test as "side positions 3·gs (= g − gs), diagonals exactly g". The mutation guard (line 518) is unaffected.
- I prefer (a): one rule for all 8 positions.

### Minor

**m1 D6 line 263: the claim that outlines and routes are always told apart by form is false for the third `path` route.**

- Outlines are drawn solid, width 1, in `muted`. D5 lines 250-251 draw the third route, when it has a `path`, solid, width 2. Its default colour is also `muted`.
- So the two differ only by 1px of width, in the same colour. In PowerPoint both become plain solid freeform lines.
- Fix: draw outlines in `border` (light `#e0d6c5`, dark `#4a443a`; `lib/tokens.ts:19, 36`). That is a background-line colour, clearly lighter than any route. Or keep `muted` and correct the sentence to say the third path route differs only by width.

**m2 U2 (D12, test line 523) depends on `routeStrip`, which is not on `main`.**

- ADR 0125 is decided, but `origin/main` fde25a1b has no `lib/bands/route-strip.ts`, and `routeStrip` is not in `lib/spec-parts/r3.ts`.
- Three things in U2 assume it:
  - D12's `description` text names `routeStrip`;
  - D10 adds the part "routeStrip と同じ r3";
  - `examples/geo-map-deck.json` sets the map next to a route strip.
- Fix: state that U2 starts after ADR 0125 U2 is merged. Or let the deck example pair the map with an existing part, and add the `routeStrip` reference when it lands.

**m3 D9 line 361: findings split over two hooks for no gain.**

- `layoutFindings(laid, ctx)` is already called for every top-level band, through its definition (`core.ts:398-401`), with `laid` typed as `LaidOutGeoMap`.
- Using it for all eight rules needs no `diagramFindings` walk over `d.laidOut`, and no `.type === 'geoMap'` check. It also puts `geo-map-routes-alike` in the same place as the others.
- The ADR gives no reason for `diagramFindings`. The `forest` precedent dates from before `layoutFindings` received `tones` and `appearance`.
- Fix: emit every D9 rule from `verify.layoutFindings`, and drop `diagramFindings` from D10. If `diagramFindings` is kept on purpose, say why.

### Nit

- **n1** D7 lines 280-283, scale block:
  - 「その上 2 × gs の所に文字」 reads as 2·gs above the bar. The height formula (text + 2·gs + 6·gs) puts the text 2·gs above the tick tops. Say "縦線の上端から 2 × gs 上に、文字の行の箱の下端".
  - "棒は縦線の下端にそろえる" leaves the 1.5·gs stroke centred on the block's bottom edge, which pokes 0.75·gs out of the `verify.rects` / background rect. Say "棒の下の縁を塊の下端に".
- **n2** D5 line 255-257: name the precedent `legendSwatchLayoutFindings` (`lib/verify-legend-swatch.ts:48-54`) and `paintOf(ctx.tones, side)`.
  - `paintOf` also covers the `{dark: …}` object form of `Appearance`, which the ADR does not mention.
  - The precedent reports light, plus dark-only findings tagged with `DARK_NOTE`. That differs a little from "1 つだけ、側を書く". Either is fine, but pick one.
- **n3** D2 step 3 / D8 line 322: `west: -170, east: 170` is 340° wide and gets no swap hint, although its likely intent is the 20° range across the dateline. Make the hint's condition "width > 180° and the swapped `bounds` would be < 180°", rather than `west > east`.
- **n4** D12 caps `outlines` at 200 lines and 5000 points per line. D1 and D8 give the DSL no such caps, only the 20000 total. Add both to the D8 "DSL だけ" row, or say the DSL does not cap them.
- **n5** D11 line 407 and owner decision 10: about 40° holds at the default sizes. `TOUCH` 2.5 and the 3px clear check do not scale. On a canvas, with r and gs larger (for example `note` 21, gs 1.5), the limit drops to about 36°. Write "約 35〜40°(大きい印ほど狭い)". The PPTX test uses horizontal, vertical and 45° legs, so it is unaffected.
