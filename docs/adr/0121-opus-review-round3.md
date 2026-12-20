# ADR 0121 review (Opus, round 3)

Target: docs/adr/0121-outer-margin-ladder-stretch-transparent-png.md (after round 2 fixes, base a6bce874)

## Conclusion
The factual claims mostly hold: the `pad` plumbing (`lib/core.ts:138-140,320-325`, `lib/layout-core.ts:81,137,155,162`, `lib/layout-fit-width.ts:9-24`), `checkBounds` (`lib/verify-core.ts:48-57`), the right/bottom-only overflow tests (`lib/svg-lint.ts:130`, `lib/lint-browser.ts:112`), the ladder centring and unscaled 360 cap (`lib/ladder.ts:21,67`), and the white fills (`lib/raster.ts:171`, `lib/measure.ts:77`; PPTX `lib/pptx/emit.ts:30` unfilled). Reproduced: `pad: 0` on canvas 1130 / minText 26 gives a `y=0 h=72` box in a 71px figure and a tag at `y=-12`; `pad: 2` / `pad: 6` snap boxes to x=4 / x=8; the ladder has 2-line questions in a 316px column. One design step breaks existing users (the left/top overflow check); the rest is Minor. converged: no.

## Findings

### M1 (Major): the left/top overflow check fails 3 existing examples
- Evidence: running `lintGeometry` over the 243 files in `examples/out`, `chat-draft.svg`, `chat-sheet.svg` and `comic-cast.svg` would fail `x < -2 || y < -2` (x=-56, y=-36). The avatar faces are nested `<svg data-avatar-face x=.. y=.. viewBox="-36 -36 72 72" overflow="hidden">` (`lib/chat/emit.ts`); `svg-lint` collects their children in the nested local coordinates without the nested viewBox mapping. U2's "no new errors" claim is false.
- Fix: first make `lintGeometry` map nested `<svg>` (x/y and viewBox transform) and clip to its viewport when overflow is hidden; then add the left/top test. Test that a chat avatar figure has no `overflow`.

### m1 (Minor): raising the cap shifts the 8px candidate grid (`lib/ladder.ts:47`), so the `'center'` winner may vanish and "no taller than center" does not follow
- Fix: keep the old candidates and add `360 + k*STEP` up to the new cap.

### m2 (Minor): `lib/layout-grid.ts:37` also reads `d.pad`; the laid-out type `pad: number` (`lib/types/core.ts:243`) needs a shape
- Fix: normalise to `padX` / `padY` once and list every reader.

### m3 (Minor): "the last band's drawn bottom" is undefined
- Fix: define it as `contentBox(laidOut)` bottom snapped up to the 4px grid.

### m4 (Minor): the check ignores a non-zero viewBox origin (`lib/svg-lint.ts:39-42`, `lib/lint-browser.ts:11-13`)
- Fix: compare against `vb.x` / `vb.y` on all four sides.

### m5 (Minor): spec `pad` and `svgToPng({transparent})` go beyond the request; `svgToPng` has no caller that would pass it
- Fix: drop `svgToPng({transparent})`; give spec `pad` one shape.

### n1 (nit): row's `justify` defaults to `'stretch'` (`lib/dsl/box-row.ts:22`), the ladder's to `'center'`
### n2 (nit): reaching MCP needs a package release and redeploy of the server (another repo)
### n3 (nit): candidates grow about 3x per layout, times the `ladder-height-bound` probes

## How the ADR was changed
See the "レビューで直したこと(3 巡目)" table in the ADR. This was the last allowed round; the M1 fix was not re-reviewed.
