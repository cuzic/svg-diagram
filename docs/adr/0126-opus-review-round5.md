# ADR 0126 review (Opus, round 5)

Target: docs/adr-geo-map @ 3cf504ea (`docs/adr/0126-geo-map.md`, base `origin/main` fde25a1b; also checked against `origin/main` 0fceecfe, which has `routeStrip` U1)

## Method

This round was added after the 4-round limit, to check the round-4 fixes, which no one had reviewed.

I read `AGENTS.md`, the ADR, and the round-1 to round-4 reviews. I also read ADR 0125 on `origin/main`, where D8 is now corrected (cbb68d86).

I did not open the request or its attachments. I used only the fictional examples already in the ADR.

I checked the ADR against this code:

- `lib/spec.ts:88-106`: the schema runs first and returns early.
- `lib/spec-kit.ts`: `list` has `minItems` 0 by default, and `text` / `PartDef.check`.
- `lib/spec-validation.ts`: `totalText` counts strings only, so the 20000 coordinates do not hit `MAX_TOTAL_TEXT`.
- `lib/spec-selective.ts`: the supported schema keywords.
- `lib/band-def.ts`: `VerifyCtx` and `layoutFindings`.
- `lib/core.ts:384-404`: `ctx` carries `tones` and `appearance`.
- `lib/verify-core.ts`: the hold rule.
- `lib/verify-rects.ts`, `lib/types/verdicts.ts`: `CheckRect`, `holds` and `backdrop`.
- `lib/pptx/bands.ts` and `lib/pptx/svg-shapes.ts`: the `KNOWN` attributes, `class` included.
- `lib/bands/route-strip.ts`, `lib/emit-route-strip.ts`, and the routeStrip U1 commit 95befa7b with its file list.
- `lint-svg.ts:212-240`: the `coordinate-grid` advisory and the `route-strip` exclusion.
- `lib/svg-lint.ts`: check 3 (text over text), check 4 (text out of its box, `PAD` 4 and `inkBox`), and check 5 (covered or crossed text).
- `lib/spec-result.ts`: `lintMessages`. Text over text is an error, and covered text is an advisory.
- `lib/dsl/io.ts`, `build-diagram.ts`: `build()` always runs `lint-svg.ts --strict`, and an advisory fails it (`test/build-fail-on.test.ts`).
- `lib/flow-layout-core.ts:54`, `lib/layout-dots.ts:6`: these confirm that the `coordinate-grid` advisory fails a build.

I checked these numbers by computation:

- The gaps from the 8 label positions to the label's own marker rect. All 8 are exactly g.
- The lint thresholds for overlapping markers at r 11.2 and R₀ 12.2 with 14px bold digits:
  - "covers" starts at a centre distance of about 1.2r for one digit;
  - for two digits it starts at about 1.58r, which is above the 1.5r warning;
  - text over text starts at about 0.5r.
- The contrast of the marker number (background colour) on each marker ink, light and dark. Every pair is at least 100 apart; the lint needs 70.

I ran no repository code.

**Privacy check.** No real place, coordinate, trip or session name appears in the ADR, the reviews or this file. The new test uses 138.31 / 35.32, the request's fictional 展望台 swapped. Nothing to report.

## Round-4 fixes

| Round 4 | Status | Note |
|---|---|---|
| M1 the schema bounds hide D8's messages in JSON | Fixed in D12 | Types and count/length limits only. `list` defaults to `minItems` 0. But the U2 test still calls a 3-number point a schema error, and the swap-hint spec test that round 4 asked for is missing (M3) |
| M2 the side labels sit g − gs from their own marker | Fixed | With R₀ in the 4 side formulas, all 8 positions are exactly g from the marker rect. The test text still says "g 以上 … 斜めはちょうど g" (n2). The diagonal mutation is still caught |
| m1 outline colour | Fixed | `border` |
| m2 U2 needs `routeStrip` | Fixed | `routeStrip` U1 is now on `main` (0fceecfe). The spec part (ADR 0125 U2) is not, so the condition still applies |
| m3 one hook | Fixed | `layoutFindings` gets `ctx.tones` and `ctx.appearance` (`core.ts:384, 401-404`) |
| n1–n5 | Fixed | |

## Conclusion

**No Blocker, 3 Major, 1 Minor, 5 Nit.**

The round-4 fixes are correct. But the ADR never accounts for the checks on the drawn SVG (`lib/svg-lint.ts`, run by `build()` through `lint-svg.ts --strict` and by spec rendering). Two Majors come from that:

- M1 makes every geoMap build fail.
- M2 makes the same-coordinate case fail.

`routeStrip` met the same `coordinate-grid` problem and fixed it in `lint-svg.ts`.

All three Majors are fixed in the ADR. No owner-decision recommendation changes. Decision 4 ("印は動かさず、番号が隠れるときは警告") still holds: when a number is fully covered, it is now not drawn at all.

## Findings

### Major

**M1 D7 / D10 / D11: `build()` runs `lint-svg.ts --strict`, and two of its advisories fire on every map.**

- **`coordinate-grid`** (`lint-svg.ts:228-240`) flags a file when fewer than 70% of its `rect` / `circle` / `line` coordinates are on the 4px grid. Marker centres, route lines and the scale come from latitude and longitude, rounded to 0.1px (D6), so they are almost never on the grid. `routeStrip` hit the same check and is excluded through `class="route-strip"` (95befa7b touched `lint-svg.ts`). The ADR names neither `lint-svg.ts` nor a class.
- **Text out of its box** (`svg-lint.ts` check 4): a text inside a filled rect must stay at least 1px from the rect's left and right edges (`PAD` 4, threshold 3). `inkBox` keeps the advance width, so a text exactly as wide as its rect fails. D7 sizes the north mark's background rect to its text, and the north mark is always drawn. The scale block fails the same way whenever its text is wider than its bar.
- Fix:
  - D11: put `class="geo-map"` on every `rect` / `circle` / `line` / `polyline` (`class` is in `svg-shapes.ts` `KNOWN`, so PPTX is unaffected).
  - D10: add the exclusion to `lint-svg.ts`.
  - D7: widen both blocks by 2·gs on each side, with the text and bar 2·gs inside the right edge. The `verify.rects` rect is the same widened rect. Add the 2 to the D13 scale list.
  - Tests: the background and dense examples pass `build()`. A mutation removes the class.

**M2 D4 / tests: overlapping markers fail the drawn-SVG checks, which contradicts "同じ座標の 2 地点で問題 0" and "build は止まらない".**

- Markers are drawn in number order, each as a circle and then its number. A later circle drawn over an earlier number is "covered" (`svg-lint.ts` check 5), an advisory that fails `build()` under `--strict`.
- Below about 0.5r the two numbers overlap. Text over text is an error, so `build()` stops, and so does spec or MCP rendering (`ok: false`).
- `@intentional-overlap` only quiets core's rect check, not these.
- For two-digit numbers, "covers" fires up to about 1.58r, which is above the 1.5r warning. So it can happen with no warning at all.
- Fix (D4):
  - When the upper marker's square (half side R₀) touches the lower marker's number box (number width × (`note` + 6), centred), do not draw the lower number.
  - Emit `geo-map-markers-overlap` in that case too. This is conservative against both lint thresholds and keeps PPTX shapes.
  - Tests: the same-coordinate pair builds, and the lower number is absent. Markers 10 and 11, 1.6r apart, drop "10" and warn.

**M3 U2 test plan vs D12: "点が 3 つの数" is listed as a schema error, but D12 accepts 2–3 numbers (altitude).**

- A correct implementation fails this test. The round-3 m5 fix left it behind.
- The test round 4 asked for under M1 (a JSON `lat` of 138.31 gives D8's swap hint at `parts[0].places[n].lat`) was never added.
- Fix: test 1 and 4 numbers, and state that 3 numbers pass. Add the swap-hint spec test and a `height: 50` spec test, which now reaches `geoMapIssues`.

### Minor

**m1 D9 line 338-339: "ADR 0125 の D8 の「texts で検査する」も同じ誤りで、別に直す" is stale.** `main` corrected ADR 0125 D8 in cbb68d86. Fix: say so.

### Nit

- **n1** The status line said the round-4 fixes had not been reviewed. Updated it to name round 5.
- **n2** Test "札の位置": after round 4, all 8 positions are exactly g. "g 以上 … 斜めの 4 か所はちょうど g" is true but weaker than it should be. Rewritten.
- **n3** D10 leaves out `test/source-locations-builders.test.ts`, which routeStrip U1 touched. Added.
- **n4** `through` has no upper bound in the DSL or the schema. In spec, `MAX_TOTAL_TEXT` bounds it. Left as is.
- **n5** The base is still fde25a1b. `origin/main` 0fceecfe now has `routeStrip` U1 (`lib/bands/route-strip.ts`, `lib/emit-route-strip.ts`), which is the closest precedent for D10/D11. Left as is, because the ADR does not depend on that commit.
