# PR #541 review (Opus, round 2)

Target: docs/adr-brand-palette @ 5f001b26537e51868241bd0a94610d5b171e7ca6

## Conclusion
converged: no. The two-table replacement of D3 works: I built L, T and the `auto` rules in uncommitted code, and the dark side of `auto` equalled `appearance: 'dark'` for 66 of the 67 spec parts, opaque and transparent, with no new findings. All five round 1 Majors are resolved as decisions. The remaining part, `pyramid`, breaks the new guarantee: it picks its label colour during layout, so a dark brand colour gives unreadable labels in `auto`'s dark mode while the verdict is empty. One decision (what `auto` does there) is missing.

## Previous round
- M1 (the map means "dark", PPTX, the carrier): resolved. `env.pairs` in T only: the prototype's light side equals `light`, with tones that have a dark side. The PPTX and emit rules are stated and match the code. Plumbing traps that need no decision are in m1 below.
- M2 (`theme`, `day`, `medium`, config): resolved. Precedence, `palette: false`, `medium` and `layoutCheck` are defined. Read against lib/dsl/diagram.ts, lib/spec.ts:109 and `applyConfig`: each can be implemented, because config `palette` is never compared with `theme`.
- M3 (collisions in `auto`): resolved. A figure with `tones` (the brand colour as a literal, a literal equal to `base`, a pair with `dark`), `group({stroke: {light, dark}})` and `raw()` with generated, built-in and group colours gives identical `fill` / `stroke` lists in `dark` and on the dark side of `auto` (ran).
- M4 (what the SVG carries): resolved. Per-side attributes are defined and `autoSides`, `lightSideOf` and the spec check use them. With the assumed page colour taken from the dark set, transparent figures matched for every part but `pyramid` (ran).
- M5 (neutral `main`): resolved by `palette-accent-neutral`. Two small holes remain (m2).
- m1 (hash): resolved. The final table is hashed and the root selector is kept, so the palette rule has the higher specificity (read).
- m2 (dark `base` advice): resolved.
- m3 (stage gap): resolved. U2 rejects `palette` + `auto`, HTML moved to U2, and bundle size is an acceptance condition.
- m4 (rule ids, condition): resolved, except for slide figures (m2).
- m5 (`danger`, bases in U1): resolved.

## Findings

### M1 (Major): `pyramid` chooses its label colour at layout, so D3's "`dark` と `auto` の暗い側は … 色がずれない" is false, and dark brand colours give unreadable labels
- Evidence (ran): lib/layout-pyramid.ts:11 and :31-32 call `bestTextColor()` with `paintOf(ctx.tones, d.appearance)`. For `auto` that is the light paint, and the chosen token (`bg` or `text`) is then only recoloured. With `dark` the choice is made again on the dark colours. The spec example of `pyramid` with `appearance: 'auto'`:

  | main | dark side of `auto`, label 「日々の業務」 | WCAG ratio | verdict | `appearance: 'dark'` |
  |---|---|---|---|---|
  | `#0b2545` | `#191919` on `rgb(76,91,111)`, delta 64 | 2.54 | empty | no finding |
  | `#000080` | `#191919` on `rgb(64,88,139)`, delta 62 | 2.50 | empty | no finding |
  | `#111111` | `#191919` on `rgb(90,90,90)`, delta 66 | 2.55 | empty | no finding |

- Over 216 mains x 3 bases (white, `#faf6ee`, `#d1d5db`), 72 of 648 have this low contrast (none in `light` or `dark`). The label colours also differ, but pass the lint, for `#1e3a8a`, `#7f1d1d`, `#14532d`, `#dc2626` and `#2563eb`. The built-in blue, amber and teal do not differ, so `palette` introduces the defect.
- Effect: `build` / `check` pass silently, because the verdict has no contrast check for `pyramid`. In the spec path the render check reports an error, so a valid spec with a navy brand and `auto` is `ok: false` with nothing the author can fix.
- The U3 test as written (figures with `tones`, `group({stroke})`, `raw()`) does not include `pyramid`, so it would not fail. A single token may not suit both sides, so an implementer cannot settle this without choosing behaviour.
- Fix: decide what `pyramid` does in `auto` (for example, choose the token with the better worst case over L and T, and adjust the layer opacity or report a finding when neither reads), correct the D3 sentence, and run the U3 equality or contrast test over all spec parts with a few dark mains.

### m1 (Minor): D3's list of places omits the plumbing that silently loses the palette
None of these needs a decision on drawing, but each fails without an error, so name them in D3 and test them in U2.
- `toneEnv()` caches by the `tones` object, and `mergeTones()` returns the config's own object when a figure has no `tones`. Two figures of one project get the same env object (ran), so the second would be drawn with the first one's palette. Without `tones` it returns the shared `NO_TONES`.
- `toneEnvWithStrokes()` (lib/group-strokes.ts) rebuilds the env from four fields. An extra field is lost when a figure has `group({stroke})` (ran).
- `toneEnv(d.tones)` and the `strokeEnv(tones, bands)` hook receive no palette. "引数は増やさない" holds only for `mapOf` / `paintOf` / `recolor`. The callers are lib/core.ts:351, lib/layout-core.ts:64, lib/verify-core.ts:74, lib/legacy-core.ts:256, lib/emit-svg-core.ts:35, lib/html-selective.ts:26, lib/pptx/slide-core.ts:80 and lib/emit-html.ts:31.
- The selective spec path copies named fields (`prepareSpec` and `SpecProject` in lib/spec-selective.ts), and lib/deck-render-spec.ts applies the config only after the verdict. A deck figure with a spec or config `palette` would pass the schema and be checked, or drawn, in the built-in blue (read). D1 also does not say whether `renderBands()` takes `palette`.
- Fix: list these, and add U2 tests for two figures with one config `tones`, `palette` with `group({stroke})`, and a deck figure with spec and config `palette`.

### m2 (Minor): D4 does not reach slide figures or emphasis by text colour alone
- Evidence (read): for `medium: 'slide'`, lib/verify-core.ts:112 keeps only five rule ids. D1 applies the config `palette` to `day` figures and keeps their `medium`, so the three `palette-*` rules never appear there.
- Evidence (ran): `main: '#1f2937'` with `em.accent()` in a box body draws `#1f2937` in `#222222` text (distance 0.039). The exclusion in D4 ("どちらも線か塗りに使う図だけ") skips this. The existing `a11y-color-only-emphasis` warning fires, but it does not say that the colour cannot be seen. Only 10 of 4096 mains (light) and 27 (dark) are below 0.05 to `text`.
- Fix: say whether the ids join the slide list, and compare `accent` with `text` also when `accent` is used as a text colour.

### m3 (Minor): transparent light palette figures differ between the PPTX and the slide image
- Evidence (read): D3 writes `<p:bg>` whenever there is a map, and lib/pptx/deck.ts:102 turns it into an opaque panel. lib/present/slide-svg.ts:59, whose comment says "as on the .pptx", adds the panel only for `data-appearance="dark"`. With `transparent: true` and a cream `base`, the PPTX gets a cream panel and the slide image a white page.
- Fix: say which one is right for a light transparent figure and use it in both.

### m4 (Minor): the HTML form's default id does not depend on the palette
- Evidence (read): lib/html-document.ts:36 hashes the size, `transparent`, `appearance` and the body before recolouring. The same figure with two palettes on one page gets the same id, and the later `#sd-… {background}` rule wins for both. `appearance` is in the hash for this reason.
- Fix: add the palette to the hash (only when there is one, so the current output does not change) in U2.

### n1 (nit): `palette: false` in a spec
- "`palette` があれば `theme: 'blue'` を足さない" read literally makes `{palette: false}` without `theme` fail the `theme` check. Say "`palette` が色の指定のとき".

## Reproduced, no finding
- L / T prototype over 67 parts, opaque and transparent: `#0f766e` on `#faf6ee`, `#5eead4`, `#1f6e73` on `#f6f8fa` (both equal built-in hexes), `#6b7280` with tones, and `#1d5fa8` on `#f1e3d3` (equal to built-in hexes) with tones. `light` equals the light side of `auto` everywhere, and there were no findings beyond the built-in ones in the verdict or the light lint.
- The slide SVG allowlist and the rule-reading regex of `autoSides` accept the new root attributes (read). No other open PR uses the number 0091.
- Not run: PPTX and HTML output with a palette, lint-svg with the new attributes, bundle size.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 4 / nit 1)
