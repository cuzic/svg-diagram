# PR #546 review (Opus, round 1)

Target: feat/palette-u2a @ 77a81a71ec14b27865647f41e56cc42b22aa1df1

## Conclusion

Not converged: 2 Major, both missing tests. No wrong drawing was found. The two-table recolouring is right in SVG and PPTX for every catalog part, and the conflict errors of D1 work. However, the palette can be dropped from the verification passes, the PPTX and HTML wiring, or the lint allow-list without any test failing. The bundle limits are a separate decision for the owner; the facts are below.

## Previous round

None.

## What was checked

- **CI on the reviewed head** (run 47076437953): `golden (examples/out)`, `ooxml-xsd` and `test (3/3)` pass. `test (1/3)` fails at `pnpm bundle-size` (`./browser`, 5622 bytes over). `test (2/3)` fails only in `the browser bundle check reports bytes and gzip and rejects a 1 KB budget`, for the same reason. Because `bundle-size` stops shard 1 early, its later steps have no CI result for this head.
- **Ran locally**: `pnpm typecheck` passes. `test/brand-palette-render.test.ts`, `test/brand-palette.test.ts` and `test/core-purity.test.ts` pass (44 tests). The full suite was not run.
- **SVG** (ran): every catalog part in `light` and `dark`, with 4 palettes (`#f97316` on `#faf6ee`, `#06c755`, `#0b2545`, and `#22201b` on `#faf6ee`, whose `accent` equals the built-in `text`). No colour outside the side's 8 tokens appears. The only new finding is m1. (`combo` in `dark` differs only because a finding of the built-in blue disappears.)
- **PPTX** (ran): 2 palettes × 2 sides × 67 parts. The sequence of slide colours equals the light slide's colours mapped once through the expected table. No part is recoloured twice. `pyramid` was left out, because it picks its text token per palette.
- **Call sites** (read): `darkOf` has no caller outside the tests. The two `mapOf(NO_TONES, …)` calls cannot see a palette figure in U2a.
- **CLI** (ran): `build --dark --html` on a palette figure with `group({stroke: {light, dark}})` gives the dark tokens and the dark stroke.
- **Other open PRs**: #373, #444, #454, #547 and #548 touch only `docs/` and `spikes/`, and none of this PR's files.

## Findings

### M1 (Major): the palette can be dropped from the verification passes and from part of the PPTX, HTML and layout wiring, and every test still passes

- Evidence (ran): each change below was applied alone, and `brand-palette-render`, `brand-palette`, `tones` and `dark-theme` all pass. No test outside the two `brand-palette` files uses a palette. ADR 0091 D3 lists these files as places where the table is silently lost.

  | Change | What goes wrong |
  |---|---|
  | `lib/verify-core.ts:74`: `toneEnv(d.tones)` | An unreadable figure passes. With `palette: {main: '#0f766e', base: '#d1d5db'}`, `tones: {solid: {fill: '#949494'}}` and `box({title: 'A', tone: 'solid'})`, the head reports `low contrast (delta=64, want >= 70)`. The changed code reports `ok: true` with no problem. |
  | `lib/legacy-core.ts:256`: `toneEnv(diagram.tones)` | The `a11y-nontext-contrast` warning for `group({stroke: '#8a8a8a'})` on `base: '#d1d5db'` (2.2:1) disappears. |
  | `lib/pptx/slide-core.ts`: `strokeEnv(tones, bands)` | A slide with `group({stroke})` keeps the built-in blue (`DCE9F7`, `1D5FA8`, `22201B`). |
  | `lib/html-selective.ts:26`: no palette in either call | `renderBandsHtml({palette})` paints `#dce9f7`, `#1d5fa8` and `#22201b`. |
  | `lib/layout-core.ts:64`: `toneEnv(data.tones)` | `pyramid` picks its label colours from the built-in blue. The 4 tested `main` colours do not notice. |

- Fix: add one test per row. The first two rows can use the figures above. For `pyramid`, assert the chosen tokens of a `main` whose choice differs from the built-in blue's.

### M2 (Major): no test fails when lint-svg also allows the built-in colours in a palette figure

- Evidence (ran): in `lint-svg.ts:168`, removing `brand !== undefined ||` lets a palette figure use every built-in colour, and all tests pass. D3 says lint-svg allows only the colours of that side. A leftover built-in colour is exactly what a lost table produces (M1). The test mixes in only the palette's own other side.
- Fix: in the lint test, also put a built-in `soft` (light and dark) into each side and expect `off-token-color`.

### m1 (Minor): `heatmap` is rejected in `dark` for some mid-green and cyan `main` colours, with no way out offered

- Evidence (ran): the catalog example with `main: '#06c755'`, `appearance: 'dark'` gives `heatmap: label "58%" (#191919 on #0e813d) has low contrast (delta=62, want >= 70)`. This happens for 19 of 216 `main` colours in `dark` and 0 in `light`. `text` (`#e4e4e4`) would be readable there. The ink is chosen at layout by `inkOnShade(op)` (`lib/charts-base.ts:257`: `op >= 0.6 ? 'bg' : 'text'`), whatever the palette. D3 says only `pyramid` chooses a colour at layout, which holds for `bestTextColor()` but not for this function. `treemap`, `stacked`, `charts-multi`, `charts-cluster` and the PPTX chart table also use it. In a scan of 64 `main` colours over all catalog examples, only `heatmap` failed. The figure is refused, not drawn silently wrong.
- Fix: this is a design choice the ADR does not cover, so record it in Open questions: either use the `pyramid` rule for `inkOnShade` in palette figures, or accept it and name the remedy in the message.

### m2 (Minor): nothing tests that `renderBands({palette})` rejects `theme`, `'auto'` and `{dark}`

- Evidence (ran): replacing the call in `lib/core.ts:134` with `resolvePalette(opts.palette, undefined, undefined)` survives. The head does pass all three values.
- Fix: run the four conflict cases of the DSL test through `renderBands()` too (`day` does not exist there).

### m3 (Minor): an unknown key in `palette` is ignored

- Evidence (ran): `diagram({palette: {main: '#f97316', bse: '#faf6ee'}})` is accepted and draws on white. Types catch this only for object literals. `tones` and `appearance: {dark}` reject unknown keys.
- Fix: reject keys other than `main` and `base`, in one line. This is also needed for `.svg-diagram.json` in U2b.

### n1 (nit): the error for a missing theme does not mention `palette`

- Evidence (ran): `diagram({})` and `diagram({palette: false})` say `diagram({theme}) must be one of …`.

### n2 (nit): the `LIGHT_COLORS` branch of `checkPalettePair` was not reached

- Evidence (read, and ran one case): `checkTones` (run again in `prepareBands`, after the config is merged) and `checkStroke` refuse such a pair first. Deleting the branch fails no test. It costs escaped Japanese text in every bundle.

## Bundle facts (the limits were not changed)

Measured with esbuild (minified, ESM, metafile) from the TypeScript sources, base 176e9a36 against the head, in the same clone. `./browser` equals the CI figures (1140184 → 1145846). For the other entries, compare the differences; the totals differ a little from the check on `dist`. Vite was not measured.

**What each kind of bundle newly pulls in.** The only new module everywhere is `lib/brand-palette.ts`. It is reached from `lib/core.ts` in every bundle, and also from `lib/dsl/diagram.ts` in the DSL ones.

| Bundle | Base → head | `brand-palette.ts` (new) | `tokens.ts` | Other growth |
|---|---|---:|---:|---|
| `./html/bands` (the composed case of the check) | 80225 → 85464 (+5239) | 3718 | +1275 | `core` 87, `emit-svg-core` 84, `html-document` 28, `layout-core` 22, `html-selective` 20, `verify-core` 10 |
| `./markdown` | 1013913 → 1019626 (+5713) | 3721 | +1267 | `layout-pyramid` 323, `core` 92, `emit-svg-core` 55, `group-strokes` 33, `html-document` 27; the rest is minifier renaming |
| `./browser` | 1140184 → 1145846 (+5662) | 3717 | +1290 | `layout-pyramid` 330, `core` 88, `emit-svg-core` 58, `dsl/diagram` 41, `group-strokes` 33 |
| Core | 38060 → 43452 (+5392) | 3722 | +1485 | `core` 82, `emit-svg-core` 79 |
| Box | 77146 → 82337 (+5191) | 3718 | +1275 | `core` 87, `emit-svg-core` 84 |
| Pyramid | 43106 → 48911 (+5805) | 3715 | +1555 | `layout-pyramid` 324, `core` 96, `emit-svg-core` 84 |

(`./markdown` here keeps `harfbuzzjs` inside, about 43 KB, so its total is higher than in the check.)

**What a figure without a palette never needs, and whether it can be left out.** All trials were uncommitted.

| Trial | `./html/bands` | Core | `./markdown` | `./browser` | Behaviour |
|---|---:|---:|---:|---:|---|
| Head | +5239 | +5392 | +5713 | +5662 | – |
| A: the generator is not imported by `core.ts` | +1553 | +1499 | +1981 | +5696 | see below |
| B: A, and the palette parts of `toneEnv` and `mapOf` leave `tokens.ts` too (size only, does not run) | +428 | +376 | +1453 | +5171 | see below |
| C: `core.ts` loads the generator with `await import()`, one output file | +5957 | +5989 | +5991 | +7513 | same; the 21 render tests pass |

- **`./markdown`**: its bundle does not contain `diagram()` (only 134 bytes of `lib/dsl/diagram.ts` remain; the source file brings its own), and `prepareLegacyDiagramWithCore` passes a palette that is already resolved. So the generator is there only because `prepareBands` resolves `opts.palette`. Resolving it in the direct entries instead (`renderBands`, `renderBandsHtml`, `renderBandsPptx` and the others that take options) should remove it without changing behaviour: about 3.7 KB, as in trial A. Trial A measured the size of that split and did not implement it. `./render` and `./remark` draw through the same code, but were not measured. Two limits apply: +1981 is still far above the 29 bytes of room, and U2b will need the generator again if the config's `palette` is resolved in this path.
- **Selective bundles** (Core, Box, `./html/bands` and so on): these entries must accept `palette: {main}` (D1), so one output file has to hold the generator. Leaving it out needs the caller to pass the code in, as `spotlighter` and `fitter` do. That changes the public form, so it needs an ADR decision. Trials A and B are the sizes it would give.
- **`await import()`** (trial C) only helps consumers whose bundler splits code. With esbuild `splitting`, Core loads 40070 bytes at first (base 38060) and a separate 3869-byte chunk on demand. The esbuild check writes one file, so its figure gets worse.
- **`./browser`** and the other DSL bundles: `diagram()` is synchronous and validates the palette, so the generator stays.
- **Error messages**: the Japanese messages in `brand-palette.ts` and `checkPalettePair` are escaped to `\uXXXX` and cost about 1.8 KB in every bundle (replacing them with one letter: `./html/bands` +3420, Core +3573, `./markdown` +3900, `./browser` +3843). With `charset: 'utf8'` on both sides the growth is +4492, +4645, +4966 and +4915. Shorter messages would save part of this.
- No behaviour-preserving trial brought any of these bundles back under its present limit. The owner has to choose between raising the limits and a change of the public form.

## Verdict

converged: no (Blocker 0 / Major 2 / Minor 3 / nit 2)
