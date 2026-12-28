# ADR 0143 review (Opus, round 2)

## Target

`docs/adr/0143-group-header-band.md` on `docs/adr-0143-0144` at `ed9da3b6c38dda93cb7f73758dafa6ac0a8c07ef`.

Code read: `lib/layout-group.ts`, `lib/layout-group-row.ts`, `lib/layout-util.ts` (`groupTitleBand`), `lib/bands/caption.ts`, `lib/emit-caption.ts`, `lib/emit-common.ts` (`renderTextRuns`), `lib/html-caption.ts`, `lib/html-text-runs.ts`, `lib/html-group.ts`, `lib/pptx/caption-band.ts`, `lib/pptx/group-band.ts`, `lib/verify-box-like.ts`, `lib/legacy-core.ts` (`textContrast`), `lib/core.ts` (contrast hook), `lib/verify-core.ts`, `lib/verify-gray-tones.ts`, `lib/svg-lint.ts`.

No spike this round: the questions were about plumbing, and the code answers them.

## Conclusion

The round-1 fixes are in the right shape. Layout resolves `band` and `ink` once. The ink is chosen per painted side. The accent default is kept off the band. The rows' bands are made equal. The dashed top edge is decided. But the plan names only one of the two contrast checks a caption goes through. The other one blocks the build, and once it reads `ink` it fails every white band title. The rest is precision: the ink must reach the run and span renderers, the gray-tone samples are keyed by tone name and not by colour, and the row equalisation interacts with the existing stretch pass. No Blocker; one Major.

## Previous round

- A1: fixed (band / ink resolved in layout, read by every emitter); one reader missing, see D1.
- A2: fixed.
- A3: fixed in intent; the sample API does not take a colour, see D3.
- A4: fixed (moved to 見送ったこと).
- A5: fixed in intent; see D4 for the pass order.
- B1: fixed.
- B2: fixed for SVG; PPTX / HTML not described, see D5.
- B3: fixed.
- B4: fixed.
- B5: fixed (moved to 見送ったこと).
- n1: fixed.

## Findings

### D1 (Major): the caption's own contrast check is not named, and it fails the build

Evidence:

- A caption has a `verify.contrast` hook: `boxLikeContrastProblems(laid, null, ...)` (`lib/bands/caption.ts:42`). With `boxTone` null, the background is `PALETTE.bg` (`lib/verify-box-like.ts:25`). The text is `runColorOf(tones, run.tone, ...)` (`:27`), and its spans are checked the same way (`:33-37`).
- The hook's messages become `issues` (`lib/core.ts:428-431`, `lib/verify-core.ts:103-109`). Issues stop the build ("layout verification failed before any SVG was written").
- D3 names only `textContrast` (`lib/legacy-core.ts:142-146`, the `a11y-text-contrast` finding).

If `ink` is threaded through the shared colour resolver, this hook checks white on white, and every banded title fails the build. If it is not, the hook checks a tone that is never drawn.

Fix: in D3, name both checks. Both read `ink` against `band.fill` for a title caption, per painted side. The table title bar is the precedent for `textContrast` only. U1 asserts that a `c1` band title builds without an issue, and that a written unreadable `titleTone` gives `a11y-text-contrast` and no build issue (or the issue, if that is intended; say which).

### D2 (Minor): `ink` has to reach the run and span renderers, not only "the caption"

Evidence: the colour is decided per run, in three places:

- SVG: `renderTextRuns`, `color = dim ? muted : runColorOf(...)` (`lib/emit-common.ts:76`), and the spans (`:82`);
- HTML: the same pair (`lib/html-text-runs.ts:19`, `:25`);
- PPTX: the caption drops its tone and relies on the runs (`lib/pptx/caption-band.ts:7-11`).

A group title can carry spans (`spans.title`, `lib/layout-util.ts:102`). An emphasised piece in `accent` would be drawn in accent on the accent band. There is a precedent: on `c1`..`c6` boxes, the spans take the fill's text colour (`isColourTone(boxTone)`, `lib/emit-common.ts:82`, `lib/verify-box-like.ts:33`).

Fix: in D1 / D2, say that `ink` overrides the run colour and every span colour in all three renderers (as the colour-tone box does), and that `dim` still wins (`muted`). U1 adds a title with an emphasised span.

### D3 (Minor): the gray-tone samples are tone names resolved to box fills; a band needs a colour sample

Evidence:

- `grayToneFindings` takes `[part, toneNames]`. It computes each sample's colour as `resolveBoxStyle(name).fill` (`lib/verify-gray-tones.ts:20-35`), and it merges samples by name.
- A band is painted with the stroke, so a `c1` band and a `c1` box would merge into one sample with the box's fill.
- A group with a written `stroke` has no tone name.
- `muted` is dropped as `quiet` (`:35`, `:40`), but a muted band is a mid-grey bar, not a background tone.
- The remedy text tells the user to change a tone's `fill` (`:47`). That does not move a band.

Fix: in D3, add colour samples (painted colour, label such as `帯 c1`) next to the named ones, keep them out of the `quiet` and dashed-outline logic, and word the remedy for bands ("`stroke` か `tones` の `stroke` を変える、または題名で段を書く"). U1 tests a `c1` box with a `c1` band (no collision with itself), and a muted band next to a `c2` band.

### D4 (Minor): equalising band heights interacts with the row's stretch pass

Evidence: `layoutGroupRow` lays the row out once, computes each group's slack from the first pass's heights, and lays it out again only when some group gets a fill (`lib/layout-group-row.ts:18-53`). If band heights are equalised by "lay out, take the maximum, lay out again", the natural heights change after the slack was computed. That needs a third pass, or the slack is stale. `areas` has the same shape, and a cell that spans rows has no single "same row".

Fix: in D1, compute each banded group's band height before layout. The title wraps only at the column width, which `rowChildGeometry` already gives. Pass the row's maximum into `layoutGroupAt`, so the existing two passes stay two. For `areas`, define the row of a band as the track where its cell starts.

### D5 (Minor): the solid top edge is described for SVG only

Evidence: D2 draws the SVG band as a path that strokes only the top edge. For PPTX it names `round2SameRect`. A preset shape's outline strokes all four sides, which would draw a line across the frame under the band. `groupPptx` today draws only the frame (`lib/pptx/group-band.ts:7-12`). For HTML, D2 names a `div`, but not its border.

Fix: in D2, say that the PPTX band has no outline, and that the top edge is a separate path (`custGeom`) or line in the frame's colour. Say that the HTML band uses `border-top` in the frame colour, with the top radius only. Add the dashed case to the three-output test.

### n1 (nit): the space between the band and the first child is not stated

Today the title starts `gp` (16) below the frame (`lib/layout-group.ts:39`), and the content starts `d.gap / 2` below the title (`:60`). D1 fixes the band (`frame.y` to `frame.y + h`, title at `+8`), but not where the content starts. Say `band bottom + gp`, or whatever is intended.

## Verdict

converged: no (Blocker 0 / Major 1 / Minor 4 / nit 1)
