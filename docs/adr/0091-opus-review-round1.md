# PR #541 review (Opus, round 1)

Target: docs/adr-brand-palette @ f2e675c7f5a3ce081819c813b6f4799243a391f7 (also checked merged, uncommitted, with main c315257c, which has PR #539)

## Conclusion
converged: no. The direction (generate hex tokens, reuse the replacement) holds, and every number in the spike tables that I reran was reproduced. But D1 and owner decision 2 do not fit the way `theme` works today, D3's list of places to change is incomplete (and wrong for PPTX), the `auto` step creates colour collisions that the existing guards do not see, and neutral brand colours give figures whose emphasis is invisible without any finding. These need decisions in the ADR, because an implementer may not make them.

## Previous round
None.

## Findings

### M1 (Major): D3 names two places that read "a map exists" as "dark", but there is a third, and following D3 at the PPTX place leaves a light palette figure unpainted
- Evidence (ran): `mapOf()` (lib/tokens.ts:50-57) merges `env.pairs`, the **dark** colours of `tones` and `group({stroke})`, into any non-null map. I drew a light token set through the map with `tones: {accent: {fill: '#e6d3bd', dark: {fill: '#4a3a28'}}}`. The box came out `#4a3a28` on the light page `#faf6ee`, and the verdict reported a contrast problem (`delta=28`). With D3 as written, every `appearance: 'light'` palette figure with a tone `dark` side does this.
- Evidence (read): lib/pptx/slide-core.ts:85-88 uses the one `dark` flag for two jobs, recolouring the shapes (87) and emitting `<p:bg>` (88). "`appearance` を見るように直す" would turn both off for a light palette, so the PPTX would keep the built-in colours and a white page. Both must run whenever a map exists.
- Evidence (read): `paintOf` / `mapOf` / `recolor` take only `(tones, appearance)`, and lib/bands/wordart.ts:26 passes `undefined` as the appearance. So "`paintOf` を通るものは生成した色で比べる" is not automatic. The ADR does not say what carries the palette to these callers. If `appearance` carries it as an object, the `--dark` test at build-diagram.ts:224 (`typeof d.appearance !== 'object'`) also changes meaning.
- Fix: in D3, say where the resolved palette is carried, that `env.pairs` join only the dark-side map, and that PPTX recolours and writes the background whenever there is a map; list all the callers, including wordart.

### M2 (Major): "`theme` と一緒に書いたら誤り" has no workable meaning today, and it breaks `palette` in `.svg-diagram.json` (owner decision 2)
- Evidence (read and ran): `diagram()` requires `theme` or `day` (lib/dsl/diagram.ts, the THEMES check; README.md:1698), so almost every existing DSL figure has a `theme`. If a project `palette` conflicts with it, the whole project fails. If it does not conflict, the ADR must say which wins. `applyConfig` (lib/config.ts:89) runs after `diagram()`, when only `d.day` is left, so it cannot tell "the author wrote `theme`" from a default. The spec entry always adds `theme: 'blue'` (lib/spec.ts:109), so an error placed in `diagram()` rejects every spec with `palette`.
- Evidence (ran): `medium` is `'slide'` when `theme` is undefined (lib/dsl/diagram.ts, `opts.medium ?? (opts.theme === undefined ? 'slide' : 'doc')`). A figure without `theme` (tried with `day`, since one of them is required) came out `medium: slide` with no `<title>` and no `role="img"`. So `diagram({palette})`, the form D1 shows, would silently lose its accessible name, its metadata and the document checks, unless `palette` counts as `theme` there. The same goes for `layoutCheck: 'strict'`, which throws when `theme` is missing.
- Not stated: config `palette` against a figure's own `palette`, `theme`, `day` or `appearance: {dark}`; whether a figure can opt out.
- Fix: decide the precedence (for example figure `palette` > figure `theme` > config `palette`, or config `palette` replaces `theme`), the internal `day` and `medium` of a palette figure, the combination with `day`, and the config with `appearance: {dark}`.

### M3 (Major): in `auto`, the generated light colours become keys of the dark rules, and an author's own colours can collide with them
- Evidence (ran, from `generate()` and `toneEnv()`): `main: '#0f766e'` with `tones: {solid: {fill: '#0f766e', dark: {fill: '#0b4f4a'}}}`, i.e. the brand colour written once more, which is a likely thing to write. `checkTones` accepts it, because it refuses only `LIGHT_COLORS`, the built-in hexes (lib/tokens.ts:174; lib/dsl/group.ts:24 has the same guard). In the merged table `#0f766e` goes to `#0b4f4a` instead of the generated `#52aaa1`, so **every** accent line and text is dark teal on `#191919` in dark mode.
- `appearance: 'dark'` uses the built-in hexes as keys and has no such collision. `verifyAuto` (lib/verify-core.ts) checks `{...d, appearance: 'dark'}`, so it checks colours that the browser does not paint. Without a `dark` side the mismatch remains: the tone colour stays in `dark` and is changed in `auto`. `raw()` and `group({stroke})` colours have the same problem.
- Related, on the light side (ran): `tones: {accent: {fill: '#ffffff'}}` through a light map with base `#faf6ee` is painted `#faf6ee`. Today a light figure paints a literal as written, so D1's "`tones` は今どおり上書きとして効く" is not true for a literal equal to a built-in hex. The same applies to `raw()` and fixed-colour icons, since `recolor()` has no exemption for them (read).
- Fix: make the guard use the figure's effective light set (or build the `@media` rules so that author colours keep their identity), state what happens to literals, and require that the dark side of `auto` equals `appearance: 'dark'` as a U3 test with `tones`, `group({stroke})` and `raw()`.

### M4 (Major): the SVG alone does not carry what the checks of an `auto` or transparent palette figure need
- Evidence (ran): `autoSides()` (lib/appearance-auto.ts:65) maps `data-assumed-bg` with the figure's own `fill` rule, else with the **built-in** table. I took a transparent `auto` figure, substituted the generated colours for base `#faf6ee`, and removed the `#faf6ee` fills, as in a figure with no bg-filled shape. The dark side kept `data-assumed-bg="#faf6ee"`, and the geometry lint reported the light text as low contrast (`delta 18`, fg `rgb(232,228,220)` on `rgb(250,246,238)`). With a white base it would silently compare with the built-in `#1b1a17`.
- Evidence (read): D3 puts the generated colours in `data-palette`. In an `auto` figure lint-svg.ts:177 reads that whole list as the **dark** set. One list cannot separate the two sides, so a light colour left on the dark side would pass; ADR 0023 D4 forbids exactly this ("側ごとに分ける"). `autoSides` is now also used by `checkSpecRendering` (lib/spec-render-checks.ts, PR #539). `lightSideOf` (lib/appearance-auto.ts:45) removes `data-appearance` and nothing else, so its result needs a defined meaning for `data-palette` and the hash attribute.
- Fix: define per-side attributes (the light and the dark set, or an ordered pair list) and make `autoSides`, `lightSideOf`, lint-svg and the spec render check use them, including the assumed page colour.

### M5 (Major): with a neutral `main`, `accent` cannot be told from `muted` or `text`, and nothing reports it
- Evidence (ran): OKLab distance `accent`–`muted`, light / dark: `#6b7280` 0.024 / 0.025, `#78716c` 0.012 / 0.016, `#111111` 0.340 / 0.007. `accent`–`text`, light: `#1f2937` 0.039, `#111111` 0.074. The built-in blue has 0.160 to `muted`. Over the 4096 mains, `accent` is closer than 0.05 to `muted` or `text` for 165 on the light side and 143 on the dark side.
- `bars` with one `accent` and one `muted` bar and `main: '#6b7280'` draws `#616876` beside `#686868` (dark: `#949cab` beside `#9e9e9e`), with no problems, no warnings and an empty contrast list. Greys and near-blacks are common brand colours. `focus` (lib/emit-focus.ts:8), chart emphasis and several series styles depend on this pair.
- D2's "違う色にする (1 段ずらす)" protects only the map; a one-step difference is invisible. D4 measures only `accent`–`danger`.
- Fix: extend D4 to `accent`–`muted` and `accent`–`text` on both sides (a warning, or a minimum separation in the generator), and choose the threshold in the same look-at-it step as `danger`.

### m1 (Minor): the statement that `auto` figures on one page do not collide today is false, and a hash of the palette alone leaves the collision
- Evidence (ran): two `auto` figures with `tones.accent.fill: '#e6d3bd'` and different `dark.fill` values both emit `svg[data-appearance="auto"] [fill="#e6d3bd" i]`, with `#4a3a28` and `#203040`; the last one wins in both figures. Two figures with the same palette and different tone pairs would do the same.
- Fix: hash the final light→dark table (palette, tones and group strokes). Also say that the selector keeps `[data-appearance="auto"]` and **adds** the hash, because the unchanged rules of a palette-less figure also match palette figures (`#ffffff`) and only the higher specificity beats them.

### m2 (Minor): the advice for a dark `base` does not work as given
- Evidence (ran): `generate('#0f766e', '#111111')` throws while making the light side. D2 generates both sides, so adding `appearance: 'dark'` and keeping `base` fails again. After `base` is dropped, the page is a fixed `#191919`, not the site's colour, and `appearance: {dark: {bg}}` is refused by D1. Deferring dark bases is the owner's decision, but the message must lead somewhere.
- Fix: say "remove `base` and use `appearance: 'dark'`" (and mention `transparent: true`), or ignore the unused light side under `dark`.

### m3 (Minor): the stages leave a gap for `auto`, which the spec now accepts
- Evidence: main has had `appearance: 'auto'` in the spec since PR #539, and the DSL had it before. U2 ships `palette` with `light` / `dark` only and `auto` comes in U3. The ADR does not say that U2 must reject `palette` + `auto`, so U2 could draw built-in dark rules, or none, over generated light colours. The HTML form is also placed in U3, but its light side already goes through `recolor()` (lib/html-document.ts:37), so U2 changes it.
- Fix: reject `palette` + `auto` with a message in U2 (or merge U2 and U3), move the HTML light / dark sides to U2, and update the base commit and the Issue #538 line. Bundle size should be in the acceptance conditions: PR #539 had to raise the `table` selective limit for a much smaller change.

### m4 (Minor): the D4 warning needs a rule and a condition
- Evidence: as written it depends only on `main`, so a red or orange brand (`#dc2626` 0.04 / 0.01, `#f97316` 0.08 / 0.08) warns on every figure, including those that do not use `danger`, and `check --strict` fails for the whole project. `accept` works only for ids in `RULE_DOCS` (lib/config.ts, `checkAccept`), and the ADR names none. The `info` about a moved `main` would also repeat on every figure of a project with a config `palette`.
- Fix: name the rule ids, warn only when the figure uses both colours, and state that `accept` (also in the config) applies.

### m5 (Minor): D2 and D4 contradict each other on `danger`, and the U1 tests do not cover `base`
- Evidence (ran): D4 says "`danger` の色は変えない"; D2 and the spike move it when the base needs it (`#e5e7eb` → `#b41317`, `#d1d5db` → `#a1000b`). The U1 property test lists 4096 mains only, at the white base. Duplicate tokens also occur at other bases (with 216 mains: 4 at `#fafafa`, 4 at `#cccccc`, 1 at `#c0c0c0`). Pale saturated bases are accepted, but `code` loses the hue (`#ffff00` gives `code` `#edeee5`).
- Fix: say that `danger` keeps its hue and moves only for contrast, and add a set of bases (near-white, cream, pale saturated, the limit) to U1.

## Reproduced, no finding
- `edge-cases.ts`: 4096 mains, 0 failures, 6 with shared tokens; the bases that work and fail are as in the table. `control.ts`: 38 of 67 raw, 2 of 67 adjusted. `run.ts`: 18 palettes, one new entry each (dark `combo`), with the explanation given. The `danger` distances match.
- `scopeRules` and the rule-reading regex of `autoSides` accept a root selector with one more attribute (read).
- No other open PR touches these files or the number 0091.

## Verdict
converged: no (Blocker 0 / Major 5 / Minor 5 / nit 0)
