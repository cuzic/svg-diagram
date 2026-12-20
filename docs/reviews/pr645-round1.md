# PR #645 review (Opus, round 1)

Target: feat/transparent-png @ 6de0da92

## Conclusion
Every entry point in the D3 table behaves as specified: `build --png` writes a transparent PNG for a transparent figure, `preview --transparent` leaves the PNG unpainted (a figure with its own background rectangle stays white), plain `preview` paints with `data-assumed-bg` and adds the hint to the `wrote` line, and `svgToPng` / `show` / `contact` / `site` are not changed at their call sites. Both engines are right (resvg gets no `background`, Chromium skips `fillRect`), and the auto fallback to Chromium passes the options through `rest`. converged: yes (no Major).

## Previous round
None (round 1).

## Findings
### m1 (Minor): The `--gray` test only checks R=G=B and alpha 255, so it passes if the paint goes back to white.
- Fix: assert the grey of `#1b1a17` itself.

### m2 (Minor): `svgToPng` (lib/png.ts) spreads its options into `rasterizeWithResvg`, so an untyped caller (JSON arguments) that passes `transparent` or `background` now gets them, against D3's "svgToPng is not changed".
- Fix: pass only `fonts`, `scale` and `png`.

### m3 (Minor): Missing tests: (a) the auto fallback to Chromium with `transparent`; (b) a stale SVG with the paint, the band and both notes on the `wrote` line.
- Fix: add them.

### n1 (Nit): `build --stale` skips an up-to-date SVG and PNG of the same tool version, so a user on main keeps a white PNG until the version changes.
### n2 (Nit): `assumedBackground` reads only a double-quoted `#rrggbb` on the root tag; the same limit as `svg-lint.ts` and `slide-svg.ts`.
### n3 (Nit): The added USAGE text is English; the whole USAGE is English today.
### n4 (Nit): `luma` in preview-svg.ts is packed into one line.
### n5 (Nit): README "`show` / `preview` は図の指定どおりに描く" reads against the new paragraph right below it.

## Notes (not findings)
- `node --test test/transparent-png.test.ts`: 4 pass. The 2 failing tests in `test/raster.test.ts` (emoji font, system font for Japanese) are environmental (fonts), untouched by the diff.
- `appearance: 'auto'` transparent figures were read, not drawn: their root `data-assumed-bg` is the light page colour, so `preview` paints white and adds the hint.

## Fixes (this PR)
| Finding | Fix |
|---|---|
| m1 | The `--gray` corner pixel must be `#1a1a1a` (the grey of `#1b1a17`) |
| m2 | `svgToPng` passes only `fonts` / `scale` / `png`; a test passes `transparent` through an untyped call and expects white (fails with the old spread) |
| m3 (b) | A stale transparent SVG: the band is red at the top, the page colour is under the rest, the line carries both notes |
| m3 (a) | Not added: the auto fallback calls the same `inBrowser` closure with the same `rest` as `engine: 'chromium'`, which the browser-engine test covers |
| n4 / n5 | `luma` split into lines; the README line points to the new paragraph |
| n1 / n2 / n3 | Left as they are (version bump rebuilds; same limit as the lint; USAGE is English throughout) |
