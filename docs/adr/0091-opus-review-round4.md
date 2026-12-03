# PR #541 review (Opus, round 4)

Target: docs/adr-brand-palette @ 68514aa027ded01e6f1fcca1c9632f8ca698df96

## Conclusion
converged: yes. Round 3's M1, m1 and n1 are resolved. I put the new label rule, the per-side choice and the `outlineText()` change into uncommitted code, and they do what D3 says in `light`, `dark`, `auto` and outlined figures. The rewritten `pyramid.ts` measures the rule the ADR states, and its numbers match the table. One Minor remains: a denser set of mains finds a few labels slightly under 3:1, which the fallback finding does not cover.

## Previous round
- M1 (the chooser behind the 3.30:1): resolved. D3 states the rule, its scope (all three appearances, palette figures only) and its stage (U2). Ran, drawing the spec example: `#06c755` dark 0.8 goes from 2.57 to 5.37, `#00cc33` dark 1 from 1.71 to 8.11, `#00ff00` dark 0.8 from 1.63 to 8.48 and `#38bdf8` light 0.65 from 2.86 to 5.57. Verdict and geometry lint are empty for all 11 mains tried on both sides, and `auto` has 0 lint findings over 216 mains x 3 bases.
- m1 (`outlineText()` drops `data-dark-fill`): resolved. With the attribute copied to the `<g>`, the dark side of the outlined `auto` pyramid has the same label colours as the outlined `dark` one for `#00bb11`, `#06c755`, `#0b2545` and `#111111` (ran). U3 tests it.
- n1 (root selector): resolved. The full selector is written.

## Findings

### m1 (Minor): the worst case is 2.90:1, not 3.30:1, outside the 216 sampled mains, and such a label gets no finding
- Evidence (ran): the same rule over the 4096 `#rgb` mains, six opacities and two sides (49152 cases per base), at the bases `#ffffff`, `#faf6ee`, `#ffffcc`, `#ffe4e6` and `#d1d5db`. No case lacks a token with a difference of 70. 2 to 4 cases per base are under 3:1. The worst is `#00bb11`, dark, opacity 0.8, at 2.90:1.
- D3 reports a finding only when no token reaches 70, so these labels are silent. The U2 test names three mains and passes. The ADR labels its table with its range, so the table is not wrong. The miss is small and rare, and the built-in minimum is 3.29:1.
- Fix: give the finding also when the chosen ratio is under 3:1, or say that about 2.9:1 is accepted. Optionally, put the `#rgb` grid in the U2 property test.

### n1 (nit): the fallback finding has no rule id or severity
- D4 gives its three findings an id, and `accept` needs one. Name this one too, and say whether it survives the slide-figure filter as the `palette-*` ids do.

## `spikes/brand-palette/pyramid.ts`
- Ran: 1.63 and 232 / 648 (now), 2.63 and 166 / 648 (one token), 3.30 and 0 / 648 (new), no token with 70 in 0 of 7776. All equal the ADR's table.
- Read: `now` uses the comparison of `bestTextColor()` (larger BT.601 difference, ties to `bg`) on `blendLuminance()`, as the layout does. `new` filters at 70 and takes the larger WCAG ratio on the sRGB blend. `low` counts main and base pairs, as the column says. My independent script from round 3 gives the same 1.63, 3.30 and 0.
- The 70 is on the same scale as `lintGeometry`, which compares unrounded composites (read).

## Reproduced, no finding
- `auto` dark equals `dark` for all 67 spec parts with 5 palettes (two with `tones`), opaque and transparent, and the light side equals `light`, with the new chooser (ran).
- The example drawn without a palette has the same ratios as in round 3 (blue, amber and teal, both sides).
- Not run: PPTX and HTML output with a palette, lint-svg with the new attributes, bundle size, a real browser's dark mode. The ADR lists these as unchecked or as acceptance conditions.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
