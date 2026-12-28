# ADR 0143 review (Opus, round 3)

## Target

`docs/adr/0143-group-header-band.md` on `docs/adr-0143-0144` at `f8368c6b8f476e14977bab9e4226fedf4cb17663`.

Code read: `lib/bands/caption.ts`, `lib/verify-box-like.ts`, `lib/verify-base.ts`, `lib/legacy-core.ts` (`textContrast`, the gray samples), `lib/verify-gray-tones.ts`, `lib/emit-common.ts` (`renderTextRuns`), `lib/pptx/caption-band.ts`, `lib/pptx/group-band.ts`, `lib/pptx/shapes.ts` (`groupFrameXml`), `lib/pptx/prims.ts`, `lib/html-group.ts`, `lib/html-frame.ts` (`shape`), `lib/layout-group.ts`, `lib/layout-group-row.ts`, `lib/layout-areas.ts`, `lib/layout-util.ts` (`groupTitleBand`).

Spike (temp dir, not committed): the band fill (each tone's stroke, via `resolveBoxStyle` and `paintOf`) against the two ink candidates, on both painted sides, for `muted`, `accent`, `c1`..`c4`, `danger` in `blue`, `amber`, `day: 1`, `day: 2`. `PALETTE.bg` wins on every side for every tone except the slide themes' `muted` (light beige `#e0d6c5`, where the text colour wins at 11.3:1). The lowest chosen ratio is 4.68:1 (`amber` / `day: 1` accent, light). The dark side's lowest is 5.00:1 (`danger`). The brightness delta used by the build-stopping hook is 142 or more for every chosen pair on the light side (threshold 70). So no default band warns or stops the build.

## Conclusion

The round-2 fixes are right and match the code. Both contrast checks are named. The ink reaches the runs and spans in all three renderers, with `dim` first. Bands are separate colour samples. Band heights are computed before the row passes. PPTX and HTML have a top edge. The spike confirms the ink rule gives readable defaults. What is left is small: the HTML top edge as written goes against a documented rule of the HTML frame, and is not needed in any output. The "written `titleTone` warns only" rule needs one field the ADR does not name. No Blocker, no Major.

## Previous round

- D1: fixed (both checks read `ink` on the band fill; a written `titleTone` warns only). One plumbing gap, see F2.
- D2: fixed (`ink` overrides run and span colours in SVG, HTML and PPTX; `dim` stays `muted`).
- D3: fixed (colour samples, outside `quiet` and the outline cue, a band-specific remedy).
- D4: fixed (heights before the passes, two passes kept; `areas` uses the starting track). Plumbing note, see F3.
- D5: fixed in intent; the HTML mechanism is wrong, see F1.
- n1: fixed (content starts 16px under the band).

## Findings

### F1 (Minor): `border-top` in HTML contradicts the frame's own rule, and no output needs a separate top edge

Evidence:

- The HTML frame draws a solid outline as an inset `box-shadow`, not a border, because "a CSS border is rounded to whole device pixels (2.5px draws as 2px)" (`lib/html-frame.ts:16-18`). A 2.5px `border-top` on the band would come out 2px, thinner than the frame beside it and than the SVG.
- The band is painted in the frame's own stroke colour (D1: `resolveBoxStyle(...).stroke`, or the written `stroke`). A shape in that colour that reaches the stroke's outer edge already *is* a solid top edge. The HTML frame box is placed that way: 1.25px out on each side, outer radius 8 + 1.25 (`lib/html-frame.ts:16`, `:19`). So the extra SVG path, the PPTX `custGeom` line and the HTML border can all go.
- The one case where the band is not the stroke colour is `dim` (band `PALETTE.bg`, frame dotted `muted`, `lib/html-frame.ts:15`). D1 / D2 do not say what the top edge does there.

Fix: in D2, draw the band from the frame's outer stroke edge (x − 1.25, y − 1.25, w + 2.5, top radius 8 + 1.25) in all three outputs, with no outline, and drop the separate edge line. For a `dim` group, say the frame's dotted outline is left as is (the band is white, so the top edge stays dotted). U1's "the top edge is solid in the three outputs" still holds, and the `dim` case is added to it.

### F2 (Minor): "a written `titleTone` only warns" needs the caption to know the ink was written

Evidence:

- The caption's hook passes a tone, not a colour: `boxLikeContrastProblems(laid, null, ...)` (`lib/bands/caption.ts:42`), and the background is `PALETTE.bg` or a tone's fill (`lib/verify-box-like.ts:25`). The band fill is a raw colour (a written `stroke` has no tone), so the hook needs the fill itself on the laid-out caption.
- D1 sets `ink` when the title follows the band and also when `titleTone` is written ("それに従う"). To skip the build-stopping issue for a written tone but not for a chosen one, the hook must tell the two apart. `textContrast`'s caption branch (`lib/legacy-core.ts:142-143`) needs the same band fill to give the warning.

Fix: in D1, put the band's fill on the title caption (for example `onFill`), next to `ink`, and mark a written `titleTone` (for example `inkWritten: true`). The hook checks `ink` on `onFill` and is skipped when `inkWritten`. `textContrast` checks both cases. One line in the ADR is enough.

### F3 (nit): computing band heights before layout, two details

- The title's wrap width is `w − 2·pad − icon − gap` (`lib/layout-group.ts:40-43`), not the column width alone. D1's "題名の文字と列の幅だけ" should say "and the group's `pad` and icon". These are still known before layout.
- In the first pass, groups go through `ctx.stack([child], x, w)` (`lib/layout-group-row.ts:34`, `lib/layout-areas.ts:50`), which takes no band height. The row's maximum has to travel on a copy of the band (or the context), not as a `layoutGroupAt` argument as D1 says.

### F4 (nit): say whether band samples are compared with box samples

D3 adds the band colours "next to" the named samples. `grayToneFindings` compares every sample with every other (`lib/verify-gray-tones.ts:38-41`). So a `c1` band (L* 48) would also be compared with a mid-grey box fill, such as a `solid` box. D3's README advice is about bands against bands. State which pairs count. Bands against bands only is the smaller rule and matches the remedy text.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 2)
