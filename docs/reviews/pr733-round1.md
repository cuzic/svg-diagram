# PR #733 review (Opus, round 1)

Target: fix/spotlight-dim-explicit-columns @ 6281e455

## Conclusion
The root cause is fixed: the frame of an explicit-column swimlane was dimmed by the generic `dimBandSvg` (lib/emit-spotlight.ts), which paints every non-page fill muted, so the code-coloured lanes matched the muted words on them. The frame is now `selfDimming` and `renderSwimlane` mutes only lines and words. Markers (drawn by the flows), the `cols: 'auto'` figure (its own `selfDimming` definition), PPTX (built from the same SVG) and the dark/auto recolouring are unaffected. A figure with phases, boundaries and an accent lane, spotlit, is clean in light, dark and auto. converged: yes (no Blocker or Major).

## Findings
### m1 (Minor): the test has no phases, boundaries or accent lane — exactly the code paths changed (test/swimlane-kind-explicit.test.ts).
### m2 (Minor): the test checks readability only, not that the frame is still dim; it would pass if `renderSwimlane` ignored `dim`.
### m3 (Minor): when dim, the lane and phase dividers turn from border to muted and stand out more than when lit (lib/emit-swimlane.ts). Same as the old `dimBandSvg`, so not a regression.
### n1 (Nit): `ink` and `paper` are declared on one line; two lines read better.
### n2 (Nit): the boundary chip keeps `PALETTE.bg` when dim; fine, same as before.

## Response
- m1, m2: fixed in the follow-up commit — the #532 test now draws phases, a boundary and an accent lane, and checks the lane names are muted.
- m3: fixed — the pale dividers stay `PALETTE.border` when dim.
- n1: fixed. n2: no change.
