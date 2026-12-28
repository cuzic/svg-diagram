# PR #732 review (Opus, round 1)

Target: fix/combo-dark-label-contrast @ 9dd03b42

## Conclusion
The dark-side low contrast is fixed and the label placement is unchanged from the old `c.place()` call. One regression in the PowerPoint export (M1). converged: no (one Major).

## Findings
### M1 (Major): a plated line value leaves its series' group in PowerPoint
- Evidence: lib/charts-combo.ts (the plated `c.text`) and lib/charts-base.ts `Canvas.text()`: the plate rect has neither `of` nor `part`, so `partsByOf` does not put it in the series' part. Exported with `renderPptxEdge`, "8%" and "10%" of the catalog example come out as `box: 8%` / `box: 10%` outside `G series: 利益率`. test/pptx-groups.test.ts skips combo in its group comparison (`ALLOWED_DIFFERENT`).
- Fix: give the plate the same part as its label (not `of`: a dimmed `of` rect is drawn as a dotted outline in lib/charts-emit.ts).

### m1 (Minor): a dimmed series keeps a page-colour plate
- Evidence: lib/charts-base.ts — the plate has no `of`, so when the line is dimmed and a bar is lit, the plate stays as a page-colour hole in the lit bar under the muted text. Visual only.

### m2 (Minor): the rewrite of test/spec-edge.test.ts drops one end-to-end check
- Evidence: test/spec-edge.test.ts — the real Edge/Node render no longer shows auto failing on a dark-only problem. The marking path is covered by the new crafted-SVG test of `checkSpecRendering` (shared by both), and `auto.ok == light.ok && dark.ok` stays in the all-catalog test.

### n1 (Nit): the plate is 2px wider on each side than the box `free` checks; a line or a neighbouring value next to it may be covered by 1-2px (same as sankey).
### n2 (Nit): the area test uses each piece's bounding box, so a plate may be drawn over empty page above a slanted edge (harmless on screen).

## Response
- M1: fixed in 2abdf881. `Canvas` remembers each plate with its label; `partsByOf` gives the plate its label's part. The #540 test checks it; removing the line makes it fail. Goldens unchanged by this commit.
- m1, m2, n1, n2: left as they are (recorded in the PR body).
