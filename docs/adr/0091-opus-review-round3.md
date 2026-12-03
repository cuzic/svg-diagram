# PR #541 review (Opus, round 3)

Target: docs/adr-brand-palette @ 01fc09602f58557041d5d189435a3f37ab6339bd

## Conclusion
converged: no. The per-side label of `pyramid` works as a mechanism: in an uncommitted prototype the dark side of `auto` now equals `dark` for all 67 spec parts, and the low-contrast finding of round 2 is gone. The measurement that supports it is for a different chooser, though. `pyramid.ts` takes the better WCAG ratio, while the code (and the ADR, "今の `light` / `dark` と同じ選び方") uses `bestTextColor()`. With that chooser a green brand colour gives labels down to about 1.6:1 with no finding, and not only in `auto`. One decision is needed: the chooser for palette figures.

## Previous round
- M1 (`pyramid` in `auto`): the mismatch is resolved, the contrast is not (M1 below). Prototype: label chosen per side at layout, `data-dark-fill` emitted, its rule written after the `fill` rules with the same root selector, and `autoSides` reading it. `auto` dark equals `dark` in 0 differing parts (5 palettes, opaque and transparent), and the light side equals `light`. The `pyramid` example over 216 mains x 3 bases has 0 lint findings (72 before).
- m1 (plumbing): resolved. The cache key, `toneEnvWithStrokes`, the callers, the selective and deck paths and `renderBands()` are all named, with tests.
- m2 (slide figures, text emphasis): resolved. Both are now in D4.
- m3 (transparent light figures): resolved. No panel in either output, which matches today's light transparent figure (read).
- m4 (HTML id): resolved.
- n1 (`palette: false`): resolved.

## Findings

### M1 (Major): the 3.30:1 in D3 is not what the code's chooser gives; green brand colours get unreadable `pyramid` labels in `light`, `dark` and `auto`, without a finding
- Evidence (ran): `spikes/brand-palette/pyramid.ts` computes `side` as `Math.max(wcagRatio(bg), wcagRatio(text))` per side. lib/tokens.ts `bestTextColor()` instead picks the larger difference of BT.601 `luminance()`. The spike's header comment says it does not use `luminance()`, but the figure does. The arithmetic of the spike is right for an ideal WCAG chooser. Over the same 648 combinations and both sides, with the real chooser:

  | layer opacity | worst with `bestTextColor()` | sides under 3:1 (of 1296) | worst with the WCAG choice (the ADR's number) |
  |---|---|---|---|
  | 1 | 1.71 | 9 | 5.44 |
  | 0.8 | 1.63 | 38 | 3.74 |
  | 0.65 | 2.13 | 258 | 3.30 |
  | 0.5 | 2.78 | 16 | 3.33 |
  | 0.35 | 4.25 | 0 | 4.25 |
  | 0.15 | 7.77 | 0 | 7.77 |

- Evidence (ran, the spec example drawn through the L / T prototype; verdict and geometry lint empty in every row):

  | main | side | layer | ratio drawn | other token |
  |---|---|---|---|---|
  | `#06c755` | dark | 0.8 | 2.57 | 5.37 |
  | `#06c755` | light | 0.65 | 2.84 | 5.60 |
  | `#22c55e` | dark | 0.8 | 2.57 | 5.37 |
  | `#38bdf8` | light | 0.65 | 2.86 | 5.57 |
  | `#00cc33` | dark | 1 | 1.71 | 8.11 |
  | `#00ff00` | dark | 0.8 | 1.63 | 8.48 |

- The sentence "今の `light` / `dark` と同じ選び方の限界" does not cover this: the six built-in sides (blue, amber and teal, light and dark) are 3.29:1 or better on the same example, and a readable token exists in every case above. 111 of the 216 mains have at least one layer and side under 3:1. U2 ships `light` / `dark`, so the problem arrives before `auto`. The planned U3 equality test passes, because both paths make the same bad choice.
- An implementer cannot settle it: keeping `bestTextColor()` misses the stated 3.30:1, and changing it changes the rule the ADR says is kept.
- Simply taking the better WCAG ratio is not quite enough. In 20 of 7776 cases its BT.601 difference is under the lint's 70 (for example `#00cc00`, dark, 0.65: 4.04:1, difference 61), so the geometry lint would report a good label. Taking the better WCAG ratio **among the tokens whose difference is at least 70** always finds one, with a worst case of 3.30:1 (ran).
- Fix: state that rule (or another) for palette figures in `light`, `dark` and `auto`, leave palette-less figures on `bestTextColor()`, place it in U2 with a contrast test that includes green and sky mains, and make `pyramid.ts` measure the chosen rule.

### m1 (Minor): `outlineText()` drops `data-dark-fill`, so the MCP figure would return to the round 2 defect
- Evidence (ran): the `#0b2545` `auto` pyramid has 3 labels with the attribute. After `outlineText()` (lib/svg-outline.ts `groupOpen`, which writes a fixed set of attributes) there are 0, and the labels are `<g fill="#ffffff" …>`. The generic `fill` rule then paints them with the dark `bg`, at about 2.5:1 on the lowest layer.
- `renderEdgeResult` (lib/spec-edge-core.ts) runs `checkSpecRendering` before outlining, so nothing reports it, and the U3 equality test on the emitted SVG would not either.
- It is Minor only because the fix involves no choice: keep the attribute on the group.
- Fix: name lib/svg-outline.ts in D3 and run the U3 pyramid test also on the outlined SVG.

### n1 (nit): the new rule is written without its root
- D3 shows `[data-dark-fill="<色>" i] { fill: <色> }` and says "詳細度は同じ". That holds only with the same `svg[data-appearance="auto"][data-colors="…"]` in front. Without it, the `fill` rule wins. Write the full selector.

## Reproduced, no finding
- `pyramid.ts` runs and prints the numbers the ADR quotes (2.63 for one token, 3.30 per side).
- `scopeRules` keeps the order of the rules and prefixes both alike, and the rule regex of `autoSides` is not disturbed by the new rule (read). `lightSideOf` must now also remove an attribute below the root, which is a plain tag-level replacement (read).
- `bestTextColor()` is called only by `pyramid` (read), so the U3 search for other layout-time choices starts from a short list.
- Not run: PPTX and HTML output with a palette, lint-svg with the new attributes, bundle size, a real browser's dark mode.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 1 / nit 1)
