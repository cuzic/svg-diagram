# ADR 0121 review (Opus, round 2)

Target: docs/adr/0121-outer-margin-ladder-stretch-transparent-png.md (after round 1 fixes, base a6bce874)

## Conclusion
Most code claims check out: the cited files, the white fill in every PNG path, `data-assumed-bg`, the right-and-bottom-only overflow lint, the centred ladder with `cap 360`, `drawnExtent` having no `states`, the spec having neither `pad` nor `transparent`, and no PNG output from MCP. Three design flaws break D1 and D2 in the requester's setting: the 2px floor does not stop strokes being cut because row boxes snap to an absolute 4px grid; box tags hang above the top band, so `pad: 0` plus the new lint becomes a build failure fixable only by moving the left edge; and `'stretch'` without re-wrapping leaves two-line questions in wide boxes on canvas figures because the ladder's question cap is not scaled. D3 is sound apart from minor points. converged: no.

## Previous round
M1, m1-m5, n1-n3 of round 1 were addressed in the text; M1's floor value was not sufficient (see M1 below).

## Findings

### M1 (Major): a 2px floor does not protect strokes (4px grid snap)
- Evidence: `pad: 2, width: 940`, two-box row: boxes at `x=4 w=460` and `x=480 w=460`; the right box ends at 940 and its stroke is cut. A ladder as the last band ends at y=796 with `height="796"`. With `pad: 4` nothing is cut. The floor's place is unspecified (`lib/core.ts:138` would be scaled; `:140` checks content width with the unfloored pad).
- Fix: floor 4px, applied after scaling in `spacing` (`lib/core.ts:320`, both branches), read by layout, `fitWidthOf` and the failure margins. Test non-multiple-of-4 widths and a ladder as the last band.

### M2 (Major): tags and other overhangs are cut at small pads; with D1.3 such figures fail the build
- Evidence: `box({tag: 'NEW'})` in the first row draws the tag at `y=-12` (`pad: 0`), `y=-8` (`pad: 2`). The only remedy, a larger `pad`, moves the left edge too.
- Fix: ink-aware vertical margins, or `pad: {x, y}` now; list known overhangs and size the U2 test.

### M3 (Major): `'stretch'` without re-wrapping does not fix the requester's case
- Evidence: `cap = band.maxNodeW ?? 360`, `MIN_BOX` and gaps are not canvas-scaled (`lib/ladder.ts:21`; `env.space` is density only, `lib/layout-core.ts:79`). At 1130 / minText 26 an 18-character question wraps to two lines in a 316px column while 356px stays empty. The spec part has no `maxNodeW`.
- Fix: under `'stretch'` without `maxNodeW`, raise the cap to the room (`w - MIN_BOX - baseGap`) before choosing; assert band height <= `'center'`.

### m1 (Minor): `checkBounds` (`lib/verify-core.ts:47-56`) already rejects collected rects past left/top; only ink outside those rects is unchecked
### m2 (Minor): in the 1130 canvas example the right box ends at 1128, so the right stroke is not cut (it is in the 940 case)
### m3 (Minor): PPTX rasters are fragments of the figure (`lib/pptx/emit.ts:38`), a weak precedent for changing `build --png`
### n1 (nit): `text-near-rule` (ADR 0120) is decided but not implemented
### n2 (nit): `build --transparent` drops the page rect; `preview --transparent` would only skip the fill
### n3 (nit): spec fields grow the worker bundle (`bundle-budget.json`)

## How the ADR was changed
See the "レビューで直したこと(2 巡目)" table in the ADR.
