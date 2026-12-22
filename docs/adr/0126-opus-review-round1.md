# ADR 0126 review (Opus, round 1)

Target: docs/adr-geo-map @ 522e3eb7 (`docs/adr/0126-geo-map.md`, base `origin/main` fde25a1b)

## Method

I read `AGENTS.md`, the ADR, ADR 0125 and its four reviews, and the original request. From the request I read only item 4 and the shared wishes. I did not open the request's attachment folder.

I then checked the ADR's claims against the code at this commit. Files read:

- Band hooks and core:
  - `lib/band-def.ts`: `PublicEnv` 35-48, `TextItem` 51-64, verify hooks 125-153, `PublicLayout` 189-192
  - `lib/core.ts:274-290`: how a public band's `layout` result is used
  - `lib/verify-core.ts:34-56,98-115`: overlaps, bounds, which severities are shown
  - `lib/verify-rects.ts`
- Plane, the closest existing band:
  - `lib/plane.ts`: ink squares 136-141, `SIDES` 191, auto labels 309-336
  - `lib/verify-plane.ts`, `lib/bands/plane.ts`
- Rules: `lib/bands/forest.ts`, `lib/forest-rules.ts`, `lib/rules.ts`, `lib/rule-ids.ts`
- Tones:
  - `lib/tokens.ts`: `PALETTE`, `COLOUR_TONES` and their L* comments 43-52, `TONES` 158-174
  - `lib/verify-gray-tones.ts`
- PPTX:
  - `lib/pptx/svg-shapes.ts`, in full
  - `lib/pptx/prims.ts`: `roundGeomXml` 163-171, `dashOfSvg` 186-190, `boxTextFits` 85
- Spec and tests: `lib/spec-kit.ts`, `lib/spec-parts/r3.ts`, `lib/spec-parts/r3-common.ts`, `lib/spec-cli-parts.ts`, `test/spec.test.ts:770`, `test/band-type-literals.test.ts`
- Other claims: `lib/image.ts` (`placeNear`, `zooms`), `lib/spec-parts/scatter.ts`

I checked the numbers by computation:
- the error table in D2 and the 5% thresholds;
- the ellipsoid claim;
- L* of the default route colours, light and dark;
- the glue condition of `svg-shapes.ts` for a line that leaves a circle at an angle.

I ran no repository code and changed nothing except this file.

**Privacy check.** The ADR and the commit message of 522e3eb7 name no session, no real trip or destination, no date beyond the ADR's own, and no real place. The 35.x / 138.x coordinates and the names 駅前・展望台・宿 are the request's own fictional example. The ADR marks the rest as its own inventions (line 12): 湖畔の公園・港・店舗・倉庫, the 34.x / 133.x whole-degree box and the outline lines. "Natural Earth" and "OpenStreetMap" are data sources, not places. Nothing to report.

## Conclusion

**No Blocker. Four Majors, nine Minors, five Nits.**

The overall call is right: a new band rather than stretching `plane`, the cos φ₀ equirectangular projection, a list of numbers rather than leaders or inset maps, and the shared PPTX route. The error table is correct. The 8-side order matches `plane` (`lib/plane.ts:191`), and so does the 0.5px tolerance (`lib/plane.ts:16`). The integration list (D10) is close to complete.

The ADR is not ready to approve, for four reasons:

- The check D9 relies on does not exist. Once the real one is used, it stops the build on the marker overlaps the ADR allows (M1).
- The default route colours cannot be told apart in grey. The grey check the ADR cites does not look at line colours (M2).
- The PPTX promise that every order segment becomes a glued connector is false for diagonal segments (M3).
- The scale bar and the north mark are drawn over markers and can hide a place without any warning (M4).

Every requirement of item 4 is addressed:

- cos correction
- automatic range and `bounds`
- numbered markers and automatic names
- km / mi scale and the north mark
- order lines with a note, and road shapes from coordinate lists
- outlines passed in by the user, with no bundled data and no network access
- located errors for out-of-range values and swapped lat / lon

So are the shared wishes:

- JSON spec / MCP (U2, D12)
- widths 440 and 940: D3, D4 and the tests
- light and dark: in the tests, but M2 breaks dark in practice
- the 3-occurrence question: owner decision 1, stated honestly as "not reached"

## Findings

### Major

**M1 D9 (line 284): a public band's `texts` are not checked by core; the rects that are checked turn the allowed marker overlaps into build errors.**

What is wrong:
- D9 says text overlap and overflow are left to core "via the `texts` (`TextItem[]`) that `layout` returns and `verify.rects`".
- But core reads only `{laid, h, anchors}` from a public band's `layout` (`lib/core.ts:279`). Nothing in `lib/` reads `texts`.
- Overlap and overflow are checked only on `verify.rects`: `checkOverlaps` and `checkBounds`, `lib/verify-core.ts:34-56,100-108`. Any two overlapping rects are a problem (an error) unless both carry the same `@intentional-overlap:` hold (line 39).
- If the implementer lists markers and labels in `verify.rects`, which is the natural reading, these cases become errors that stop the build:
  - two places at the same coordinates, which D8 (line 280) says is not an error;
  - markers closer than 2r, which D4 (line 205) makes only a warning;
  - a marker under the north mark or the scale bar, which D7 (line 241) allows.
- If the implementer lists nothing, the band has no overlap check at all. Its own rects (labels, the list, the legend) are never compared with each other or with the figure width.
- ADR 0125 D8 has the same sentence. It has the same gap for its own labels.

Fix: state exactly what `verify.rects` returns:
- one rect per placed label;
- the list, the legend and note block, and the scale and north marks;
- markers, all sharing one `@intentional-overlap:<band x,y>` hold (as `overlappingFigureRects` does, `lib/verify-rects.ts:22`), so that marker-on-marker and marker-under-scale are not core errors;
- not the frame itself, or the frame as `backdrop: true`.

Then:
- Drop the `texts` sentence, or say that `texts` is for future use only.
- Add a test: two places at identical coordinates give `checkDiagram` problems 0 and one `geo-map-markers-overlap`.
- Raise the same correction for ADR 0125 D8 separately.

**M2 D5 (line 218), D9 (line 300): the default route colours collide in grey (dark mode worst), and the grey check cited does not measure line colours.**

What is wrong:
- Line colours come from the tone's `ink` (`lib/tokens.ts:158-174`).
- Light mode, default `blue` theme (`lib/core.ts:143`):
  - accent `#1d5fa8` is L* 40.0;
  - c4 `#944a07` is L* 39.9.
  - Routes 1 and 2 have the same lightness, and both are dotted when there is no `path`. Without colour they are the same line.
- Dark mode:
  - accent `#7ab2ee` is L* 71.0;
  - c4 and c5 are both L* 78.1 (the comments at `lib/tokens.ts:49-50`).
  - All three default routes are within 7 L* of each other.
- D5 justifies c4 and c5 by "ADR 0109 tones keep a lightness step in grey". That holds among c1..c6 (fill and outline), not against `accent`'s ink, and not for c4 vs c5 in dark.
- D9 says `verify.tones` / `verify.layoutTones` put the routes into the diagram-wide grey comparison. But `grayToneFindings` compares box fills (`lib/verify-gray-tones.ts:28-31`):
  - accent's fill is `soft` (L* about 93);
  - c4's fill is L* 58.9.
  - The real collision passes. The band may also raise false collisions against other bands' box fills.
- Related ambiguity: D4 (line 192) says "印の色は `tone`". If that means the tone's fill, an `accent` marker is the pale `soft`, and the white number on it is unreadable. It must be `ink`.

Fix:
- Pick defaults by ink lightness in both appearances, not by hue. For example: route 1 `text` (L* 12 light / 92 dark), route 2 `accent`, route 3 `muted`. Or give routes 2 and 3 a second cue the PPTX path keeps, such as a different dot spacing (`0 6` vs `0 10`, both still `sysDot`) or width.
- State that markers and lines use `ink`.
- Either drop `verify.tones` / `layoutTones`, or add a band-local check on the inks: warn when two drawn routes are within L* 10 in the figure's appearance and have the same dash.
- Add a test: three default routes, light and dark, no grey collision by ink.

**M3 D11 (line 343), test line 426: "every order segment becomes a connector glued at both ends" is false for diagonal segments.**

What is wrong:
- `glueAt` glues an end only if a point 3px further along the line is outside the box's bounding rect by 0.5px (`lib/pptx/svg-shapes.ts:232-241`, `clear`).
- For a line leaving a circle of radius r at angle θ, that point is at distance r + 3 from the centre. It is clear only when `(r + 3)·max(|cos θ|, |sin θ|) > r + 0.5`.
- With r = 11.2 (note 14 × 0.8), that needs the segment within about 35° of horizontal or vertical.
- Segments between about 35° and 55° are not glued. On a canvas, r grows and the band gets narrower.
- ADR 0125 never met this case, because its lines are vertical (0125 round 4: "Ending on the outline (y ± r) passes").
- So the PPTX test as written fails on any map with a diagonal leg. Even a glued end snaps to one of the ellipse's four sites (`siteIndex`, `roundGeomXml` 165), not to the edge point.

Fix: choose one of these.
- (a) Weaken the claim: "segments within about 35° of an axis are glued; the others are plain lines". The test then checks one horizontal and one vertical leg, and that a 45° leg is a line with `sysDot`.
- (b) Change `clear` in `svg-shapes.ts` to test the ellipse outline (`inOutline`) instead of the bbox for `custGeom` boxes. That is a change to a shared module, so it needs its own PPTX golden check. Say so in D10.

Option (a) fits "no special converter" (decision 10).

**M4 D7 (lines 237-241): the scale bar and the north mark sit on opaque background rects over markers, hiding places.**

What is wrong:
- D7 puts the scale at the bottom-right and the north mark at the top-right, inside the frame. It "may overlap places and route lines", and both are drawn over a background-coloured rect.
- D3 (line 174) places the required range only p = 28 from the frame. A place at the south-east corner of the range has its marker 17–39px above the frame's bottom edge (r 11, plus the halo).
- The scale block is a bar, end ticks and a 14px label: about 28–32px high and up to 25% of W wide. It covers that marker whenever the range is limited N-S.
- In `'both'` units the block is twice as high.
- The place disappears under the rect. No rule fires, and the label-placement logic does not see it, because markers are not moved.
- This is the "a place must not be silently lost" principle D4 itself uses against option H.

Fix, in order of simplicity:
- Reserve the scale's and north mark's height in the padding on their side: the bottom p becomes `max(p, scaleBlock + 4)`, the top p becomes `max(p, northBlock + 4)`. Then no part of the required range is under them.
- Or try the four corners in a fixed order and take the first corner whose block hits no marker. Fall back to bottom-right with a warning.

Either way:
- Draw markers above the scale and the north mark, never under.
- Add a test: a place at the south-east corner of the required range, at widths 440 and 940, with `'both'`. Its marker does not intersect the scale block.

### Minor

**m1 D3.2 (line 179): the canvas formula raises an explicit small `height`, and the budget does not say what happens to bands below.**

- `H = max(Hmin, min(H, B))` with `height: 150` gives H = 240. That contradicts `height`, which allows 120–2000.
- Use `H = min(H, B)` when `height` is given, and `max(Hmin, min(H, B))` only for the automatic height.
- Add ADR 0125 D4's sentence "この帯より下の帯は数えない" so the two ADRs agree (`docs/adr/0125-route-strip.md:194-195`).

**m2 D4 (line 195): the eight candidate boxes are not defined.**

"印の周りの 8 か所 … 印から 4 × geometryScale 離す" leaves open:
- the box's vertical alignment for right and left (centred on the marker? baseline at cy + half, as `plane` does?);
- for the diagonals, whether the box corner touches the circle at 45° or sits at (cx ± (r + gap), cy ± (r + gap));
- the label box height (`plane` uses size + 6).

Golden output and the "no hard obstacle" test depend on these. Give the eight boxes as formulas, for example right is `{x: cx + r + g, y: cy − h/2}`, and set the label box height to one line box.

**m3 D4 (line 205): the marker-overlap threshold r understates when a number is hidden.**

- The upper marker covers a disc of radius r + 1 (the halo).
- The lower number is about 8–16px wide, centred.
- At a centre distance of 1.2r the halo already reaches the middle of the lower number.
- Use `d < r + numberWidth/2 + halo`, about 1.5r, and test both sides of it.

**m4 D1 / D5 (lines 111, 216): edge cases of order lines are not defined.**

- `through: ['a', 'a']` (repeated consecutive id) gives a zero-length segment. "同じ id を 2 回書いてよい" should say "not consecutively", and D8 should reject consecutive repeats.
- Markers closer than 2r give a segment "from edge to edge" of negative length. Say it is not drawn.
- A return route over the same legs (the common out-and-back trip) is drawn exactly on top of the first. With the same dash phase, its dots hide the first route completely.
- D5 says "上の線が見える". The lower one is invisible.
- Offset legs shared by two routes by ±(width/2 + 1)px perpendicular to the leg. `stroke-dashoffset` would push the band to a picture, because it is not in `KNOWN` (`svg-shapes.ts:27`). Or at least warn.

**m5 D6 and test lines 418, 431: Douglas–Peucker is unspecified for closed rings, and the test does not kill the stated mutation.**

- Standard DP on a ring whose first and last points coincide measures distance to a point and keeps a degenerate 3-point spike. D6 accepts closed lines (line 223).
- Specify: split a closed ring at its farthest point from the start, simplify both halves, and join them.
- A 15000-point circle is reduced to a few dozen points at ε = 0.5px, so the doubling loop never runs. Removing it ("間引きの ε を倍にする繰り返しを外す") is not caught.
- Use a zigzag whose amplitude is between 1 and 2px. It must survive ε = 0.5 and 1, and fall under 2000 points only at 2 or 4.

**m6 D2 (line 165) and test line 405: the antimeridian test expects the wrong thing, and "move the line as a whole" has no reference point.**

- With only two places 0.3° apart, the required range is exactly those two places. They sit p from opposite edges, `W − 2p` apart, which is more than half the frame. A correct implementation fails "2 つの印の間が枠の幅の半分より狭い".
- Assert instead:
  - the range width is 0.3°;
  - both markers are inside the frame;
  - x increases from 179.5 to −179.8.
- For outlines, define the shift: the multiple of 360 that brings the midpoint of the unwrapped line's lon extent nearest λ₀.
- Say that a line spanning more than 360° after unwrapping is clipped once.

**m7 D13 (line 382): colour meaning conflicts with ADR 0125 when the two are side by side.**

- In ADR 0125, `accent` is a stay, and the dotted travel line is `muted` (`docs/adr/0125-route-strip.md:124-125`).
- Here the dotted movement line is `accent` by default.
- D13 says the two dotted lines "mean the same thing", but they are different colours, and `accent` means "stay" on one figure and "move" on the other.
- Either make the map's first order line `muted` or `text` (this also fits M2), or state the difference in D13 and the skill.

**m8 D13 (line 387): the `geometryScale` list is missing.**

- D13 says the use of `geometryScale` and `roles` is "the same as ADR 0125". But 0125 D7 lists its own dimensions, and the map has different ones.
- D3 and D4 scale only p and the label gap.
- Say which of these scale with `geometryScale`:
  - line widths 3 / 1 / 1.5 and the halo 2;
  - the dash `0 6`;
  - the 4px obstacle squares and the 4px frame inset;
  - the scale bar's ticks;
  - the list's column gap.
- Say which follow `roles`: r and the text sizes.

**m9 D9 (line 294): `geo-map-outline-outside` as a warning is noise in the request's own use case.**

- The request's trial passed a coastline set (9 lines) cut from a wider dataset. Some lines in such a set are routinely off the map.
- Each one gives a warning that needs `accept` or hand-pruning.
- The figure is correct, so make it info, the same as `geo-map-simplified`. Keep the swapped-coordinates error.

### Nit

**n1 D2 (lines 153, 158): ellipsoid and rounding.**

- With R = 6371.0088 km, a degree of latitude is 111.195 km, against 110.574 km at the equator. That is +0.56%, not "0.5% 以内".
- "上の誤差より小さい" is false at φ₀ = 0, where the table's errors are 0.004–0.1%.
- 35° / 5° computes to 3.149%, so write 3.1%.

**n2 D10 (line 319): "`routeStrip` の足し方に合わせる".**

`routeStrip` is not on the base (`lib/bands/route-strip.ts` does not exist at fde25a1b). Point at a merged band addition instead, such as `forest` or `chat` (e189fbf2).

**n3 D12 (line 366): no per-route limit on `path`.**

The schema caps `outlines` per line but says nothing about `path`. Add `maxItems` (for example 5000) so the schema rejects a huge `path` before `check` runs.

**n4 D11: write `fill="none"` on the frame `rect`.**

`paintOf` defaults a missing `fill` to black for rects (`svg-shapes.ts:69`). Also, labels can be adopted as the frame's own text when they span its height (`svg-shapes.ts:189-209`, the `block + 40` test). Add to the PPTX test that labels stay separate text shapes.

**n5 D12: outlines through MCP are impractical.**

A model writing thousands of coordinates into a tool call is slow and error-prone. The request expects most users to come through JSON. In the part's `description` and the skill, say that `outlines` are optional, and suggest MCP users omit them or pass a few dozen points.
