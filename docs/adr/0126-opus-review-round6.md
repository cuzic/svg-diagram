# ADR 0126 review (Opus, round 6)

Target: docs/adr-geo-map @ f761b1a8 (`docs/adr/0126-geo-map.md`, base `origin/main` fde25a1b; checked against `origin/main` 128c65b1, which has `routeStrip` U1 and its `lint-svg.ts` exclusion)

## Method

This round was added to check the round-5 fixes, which no one had reviewed. Unlike round 5, I ran the repository's own checks on SVG fragments instead of only computing thresholds by hand.

I read `AGENTS.md`, the ADR, and the round-1 to round-5 reviews. I did not open the request or its attachments. I used only the fictional examples already in the ADR.

I checked the ADR against this code on `origin/main`:

- `lint-svg.ts:212-240`: the `coordinate-grid` advisory and the `route-strip` exclusion, which is the regex `/<(?:rect|circle|line) class="route-strip"[^>]*>/g`. It matches only when `class` is the first attribute.
- `lib/emit-route-strip.ts`: every shape is written `<tag class="route-strip" …`.
- `lib/svg-lint.ts` checks 1 to 5, and `lib/lint-browser.ts`. The browser engine uses the same thresholds: `PAD` 4, `ow`/`oh` ≥ 3, area ≥ 30, ratio > 0.3.
- `lib/pptx/svg-shapes.ts`:
  - `KNOWN` includes `class`.
  - `paintOf` defaults `polyline` to no fill.
- `lib/band-def.ts`: `PublicEnv` has `widthOf` only, with no text height.
- `lib/types/core.ts`: `Measured`.
- `lib/node-measure.ts`: `h` = ascent + descent.
- `lib/tokens.ts`:
  - `SLIDE_CANVAS.minText` is 24, so `note` is about 24 on a slide.
  - `rolesAt` / `geometryScaleOf`: a non-canvas scaled figure has larger roles with `geometryScale` 1.
- `lib/spec-parts/r2.ts` / `r3.ts`, `lib/spec-cli-parts.ts`, `lib/pptx/bands.ts`, `lib/full-definitions.ts`: the registration path in D10. The `routeStrip` spec part is still not on `main`, so U2's condition still applies.

**Code I ran.** I extracted `origin/main` into a scratch directory and ran `pnpm install --offline` there. Nothing in either repository checkout changed.

1. `lint-svg.ts --strict` on a hand-built map fragment with off-grid coordinates. The fragment has:
   - a frame;
   - a polyline outline;
   - a dotted route;
   - markers with numbers;
   - labels, including one 4px inside the frame;
   - the north block and a `units: 'both'` scale block (both widened by 2·gs, as round 5 asked);
   - a list row, a legend row and a note.

   Results:
   - On the unmodified `main` lint, the fragment fails with `coordinate-grid` ("only 17% … on a 4px grid").
   - After changing the regex to `class="(?:route-strip|geo-map)"`, it passes `--strict` with 0 findings.
   - Without the 2·gs widening, it fails on "text out of its box" for the north text and both scale texts (4.9 to 6.1px). The widening is needed and is enough at 14px.
2. `geometryChecks` (the default engine) on the north block at `note` 14 to 28:
   - With `northH = note + 6`, the block passes up to 20px. It fails at 21px (3.1), 24px (3.4) and 28px (3.8).
   - With `northH = note + 6 + 4·gs`, every size passes. This is M1.
3. A sweep of two overlapping markers (circle, number, circle, number, drawn in that order):
   - Number pairs: 1/2, 10/11 and 28/29.
   - Angles: −90° to 90° in steps of 5°.
   - Centre distance: 0 to 3r.
   - `note`/`geometryScale` pairs: 14/1, 16/1, 20/1.43, 24/1.72, 24/1, 28/2, 28/1 and 36/1.
   - About 175,000 renders in all.

   For each render, I compared what `geometryChecks` reports ("covered" or text over text) with the D4 rule that decides when a number is not drawn. This is m1.

**Privacy check.** No real place, coordinate, trip or session name appears in the ADR, the reviews or this file. The new test text uses only distances and angles. Nothing to report.

## Round-5 fixes

| Round 5 | Status | Note |
|---|---|---|
| M1 `coordinate-grid` and the scale/north blocks | Fixed, with two gaps | Excluding `class="geo-map"` works, as I confirmed by running the lint. But the regex is positional, so `class` must be the first attribute (m2). The 2·gs left/right widening is right, but the north block also needs height at slide sizes (M1) |
| M2 hidden marker numbers | Fixed at 14px | The rule never lets a lint finding through at 14px, and it is conservative at every angle. With larger text and `geometryScale` 1, or with `note` 28 and `geometryScale` 2, the `note + 6` box is shorter than the text box the lint measures, and some cases get through (m1). The claim "2 桁の番号なら" is too narrow. Single digits are also hidden diagonally, up to about 2.3r with the old box (m1/m4) |
| M3 U2 schema test | Fixed | |
| m1 ADR 0125 D8 | Fixed | |
| n1–n3 | Fixed | |

## Conclusion

**No Blocker, 1 Major, 4 Minor, 3 Nit.**

All of them are fixed in the ADR except n2 and n3, which are left as is (see below). No owner-decision recommendation changes. Decision 4 still holds: markers are not moved, and when a number would be covered it is not drawn, with a warning. Only the geometry of when that happens changes.

## Findings

### Major

**M1 D7: the north block is too short at slide-canvas sizes, so every `canvas: 'slide'` geoMap fails `build()`.**

- `northH = note + 6`, and the text is centred with its baseline at + 0.35·size. `inkBox` puts the ink bottom at the baseline + 0.25 em, so the ink is 1.1 em + 3 from the top of the rect. Check 4 needs it to end within 1px of the bottom edge (`PAD` 4, threshold 3).
- That holds only while `note` ≤ 20. Measured over-runs: 21px 3.1, 24px 3.4 and 28px 3.8, all above the threshold.
- The slide canvas has `minText` 24, so `note` is about 24 there. The U1 canvas test would fail.
- The scale block is fine, because its text has 8·gs of block below it.
- Fix:
  - `northH = note + 6 + 4·gs`, with the baseline at the top + northH/2 + 0.35·size. I verified this up to 28px. Analytically it holds for any `note` when `gs` = `note`/14, and up to about 40px with `gs` 1.
  - `pT` follows automatically.
  - Added to the D13 scale list, to the canvas test ("build() が通る") and to the mutation list.

### Minor

**m1 D4: the hide-the-number box is `note + 6` tall and centred, but the lint measures the font's line box.**

- The lint's line box is ascent + descent, about 1.43 em, from the baseline − ascent, which is about cy − 0.79 em to cy + 0.64 em.
- At 14px the two boxes are the same 20px, and the sweep found 0 escapes. When the text grows faster than `gs`, it no longer holds.
- Cases where the number is drawn and the lint still fires:

  | `note` / `geometryScale` | Escapes |
  |---|---|
  | 24 / 1 | 53 |
  | 28 / 2 | 27 |
  | 36 / 1 | 458 |

  For example, at 28px, marker 11 at 2.1r and 60° up-right of marker 10 leaves "10" drawn and "covered".
- The layout cannot measure the height (`PublicEnv` has only `widthOf`).
- Fix:
  - The box's vertical extent is cy − 0.8·size to cy + 0.7·size. The sweep gives 0 escapes at every size above.
  - The ADR now says how far the rule reaches: about 1.46r side by side for one digit, about 2r vertically and up to about 2.7r diagonally. This includes markers whose circles do not touch. The lint itself fires up to about 1.95r at 14px and about 2.4r at 36px, because it tests the circle's bounding square.
  - The D9 row for `geo-map-markers-overlap` now says "番号を描かない" too.
  - Added a 28px test.

**m2 D10/D11: the `coordinate-grid` exclusion only works when `class` is the first attribute.**

- `lint-svg.ts` strips `/<(?:rect|circle|line) class="route-strip"[^>]*>/g`. An emitter that writes `<circle cx=… class="geo-map">` is not excluded, and the build fails.
- Fix:
  - D11 says the class must be the first attribute (`<circle class="geo-map" cx=…`).
  - D10 gives the regex change, `class="(?:route-strip|geo-map)"`.
  - Mutation: move `class` off the first position.

**m3 D11: outline and `path` polylines have no `fill="none"`.**

- SVG fills a `polyline` black by default. A closed coastline would render as a black blob, and any outline would fill its hull.
- Nothing catches this:
  - `svg-shapes.ts` defaults a `polyline` to no fill, so the PPTX test passes;
  - `svg-lint.ts` leaves `polyline` out of the contrast shapes;
  - check 5 only looks at shapes drawn after the text.
- Fix: D11 requires `fill="none"` on every `polyline`.

**m4 tests: "1.6r と 2r(接するだけ)では出ない" is direction-dependent.**

- It is true for one-digit numbers side by side: the box rule fires below 1.46r.
- It is false when the later marker is directly above: the rule hides the number up to about 2.08r, so 2r hides and warns.
- It is also false on a diagonal: about 2.7r.
- Fix: the test says side by side with one-digit numbers. It adds the expectation that marker 2 directly above marker 1 at 2r hides "1" and warns.

### Nit

- **n1** The status line now says 6 rounds.
- **n2** The draw order inside a legend row is not specified: the line sample should come before its text, or check 5 "crosses" could fire. The two do not overlap in any layout D7 allows. Left as is.
- **n3** The base is still fde25a1b. `main` (128c65b1) has the `route-strip` exclusion that D10 extends. Left as is, because the ADR describes the change against that code.

## Checked, no finding

- Labels 4·gs inside the frame pass check 4. The frame has a stroke, so it is a container, and the ink stays more than 1px inside its edges at 14px and 24px.
- Labels drawn last are never "covered" or "crossed". Outlines and routes are drawn before them.
- The scale text passes check 4 at the top up to about 60px.
- Number contrast: a number on its own marker ink, composited with any later circle's box, stays at least 70 apart (round 5).
- `↑` (U+2191) is outside `EMOJI_RE`, so it needs no `class="emoji"`.
- `note` 14 meets `MIN_FONT_SIZE` 14.
- Spec rendering (`lib/spec-result.ts`) runs only the geometry checks, not `coordinate-grid`, so the exclusion is needed only in `lint-svg.ts`.
- AGENTS.md ADR process: the status stays 提案, and the owner-decision list and the review files are kept.
