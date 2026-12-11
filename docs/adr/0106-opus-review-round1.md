# ADR 0106 review (Opus, round 1)

Target: docs/adr-0106-mirror-map @ 3370c8ce3f8e7f61baf35430464a69639563f855 (`docs/adr/0106-mirror-map.md`)

## Conclusion
The fixed grid is a sound direction, but the ADR is not ready for an implementer. Several decisions rely on existing machinery that does not work the way the ADR says: `selfDimming` and spotlight contrast handling, the canvas text floor and role scaling, and `appearance: 'auto'` recolouring. D3 also leaves open, or gets wrong, the geometry of several drawn relations: AND links between nodes, cuts (✂), lines through the heading and side-effect rows, and corridor and gutter sizing. Lines in this band are not rects, so `check` sees none of these overlaps. converged: no.

## What was checked
- Read AGENTS.md, ADR 0106, and the ADRs it relies on (0015/0020 headers, 0051, 0057, 0083).
- Read the code: `lib/band-def.ts`, `lib/spotlight-core.ts`, `lib/emit-spotlight.ts`, `lib/legacy-core.ts` (text and non-text contrast), `lib/core.ts` (verify wiring, medium, geometryScale), `lib/verify-core.ts`, `lib/focus.ts`, `lib/types/core.ts` (FocusOpts, WrapOptions, canvas), `lib/types/diagrams.ts` (CauseNode/CauseLink/CauseOpts), `lib/dsl/cause.ts`, `lib/bands/cause.ts`, `lib/bands/tree.ts`, `lib/toc-rules.ts`, `lib/legend-notation.ts`, `lib/wrap.ts`, `lib/fit-width.ts`, `lib/tokens.ts`, `lib/dsl/diagram.ts`, `lib/canvas-findings.ts`, `lib/appearance-auto.ts`, `lib/emit-svg-core.ts`, `lib/pptx/selective.ts`, `lib/spec.ts`, `lib/spec-kit.ts`, `lib/spec-parts/cause-tree.ts`, `lib/rules.ts`, and `test/band-type-literals.test.ts`.
- Nothing was built and no tests were run. All claims were checked by grep and reading, with the file:line references below.

## Findings

### M1 (Major): D5 misreads `BandDef.selfDimming`, and its contrast "exclusion" refers to a mechanism that does not exist.
- Evidence: `selfDimming` concerns the diagram-level `spotlight`, not a band's own `focus`. With the flag set, the core skips `dimBandSvg` and leaves the emitter to draw `band.dim` itself (`lib/spotlight-core.ts:15-16`). `lib/bands/tree.ts:15` sets it, and `lib/emit-tree.ts:23,33` reads `b.dim`. D5 sets the flag but never says the emitter must honour `band.dim`. So `diagram({spotlight: 'other'})` would leave a mirror map at full strength. That is a silently wrong picture.
- Evidence: the "mark" spotlight puts on a dimmed band is `band.dim`, one flag for the whole band (`lib/emit-spotlight.ts:67-70`). Elements inside the map cannot carry it.
- Evidence: spotlight-dimmed text is not excluded from `a11y-text-contrast`. It is checked with `PALETTE.muted` on `PALETTE.bg` (`lib/legacy-core.ts:117-118`).
- Evidence: the global text-contrast pass only reads `box`, `banner`, `caption` and `table` (`lib/legacy-core.ts:114-133`). Mirror text is checked only through a `verify.contrast` hook (`lib/core.ts:391-394`), and D5/D12 do not define one.
- Fix: in D5, require the emitter to draw `band.dim` for diagram spotlight, which is what the flag means. State that mirror text, ticks, tags and headings are checked through `verify.contrast` at full opacity, with focus-dimmed elements skipped by the band's own list. Remove the claim about "the same mark as spotlight".

### M2 (Major): the sizes are fixed in px and ignore roles and `geometryScale`, so the main slide and spec paths either break or give a wrong fix.
- Evidence: a canvas defaults to `SLIDE_CANVAS` (1280×720, `minText: 24`), at `lib/tokens.ts:329` and `lib/dsl/diagram.ts:62`. The core scales geometry by `canvasFontScale(minText)`, about 1.72 (`lib/core.ts:134`), and `causeTree` scales its own layout the same way (`lib/layout-cause.ts:12`).
- Evidence: D3, D4 and Q4 hard-code 14/16px text, 90px per station, 140px boxes, 6px tracks, an 8px gutter and a radius of 31. On `canvas: 'slide'` and on deck figures this gives text below `minText`, and `slide-min-text` fires (`lib/canvas-findings.ts:8`). The ADR also never lists the `textSizes` hook that feeds `minTextSize` (`lib/fit.ts:29-31`). Without it, the effective-font check does not see mirror text at all.
- Evidence: spec and MCP figures default to 940px wide, and `width` together with `canvas` is rejected (`lib/spec.ts:93-94`). Five lanes at the 180px minimum plus the level-name column already exceed 940. The NoFit fix the ADR prescribes ("`diagram({width: N})`") cannot be applied in the spec path, where the fix is `canvas.width`.
- Evidence: the claim "the canvas floor is 14px" is half right. 14 is `MIN_FONT_SIZE`, the threshold for `font-floor-lowered`, but a canvas defaults to 24.
- Fix: in D3/D4, take text sizes from `env.roles` and scale all geometry by `env.geometryScale`. Add `textSizes` to D1. Make the NoFit message name the right knob per entry point (DSL `width` or `canvas.width`). Restate Q4 against `minText: 24`.

### M3 (Major): the fixed rows put lines through text and boxes, and `check` cannot see it.
- Evidence (D3 row order): the exit is row 1, lane headings row 2, desired row 3. The "desired → exit" vertical lines from the top of each desired box therefore cross the heading row, and the D3 headings sit in the same lane column. Station → level-1 lines (rise 14px, then a diagonal to a merge point) cross the side-effects row, row 4. `sideEffects.near` places text at a station, which is exactly where that station's lines go up.
- Evidence: the `tag` sits on the box's top-right corner (D4) and so sticks out into the corridor where the tracks run.
- Evidence: the corridor height is never tied to the track count (6px × k). The 8px "gutter at the lane edge" is not reserved in the lane-width formula (D3: boxes split the lane width, with no inner padding or gap between lanes).
- Evidence: D11 handles all of these with `mirror-route-crowded` (warn) or nothing. The rect overlap check (`checkOverlaps(obstacles)`, `lib/verify-core.ts:104`) sees only rects, not the band's internal polylines, so `check` passes.
- Fix: in D3, give each row and corridor height a formula (corridor = (tracks + 1) × 6, plus tag height), reserve the gutters in the lane width, and route desired → exit lines and station lines around the heading and side-effect text, or move those rows. Make a line crossing a box or text a `problem` that the band computes from its own segments, not a warn.

### M4 (Major): the "same-level arrows only between neighbours" throw depends on a box order the user cannot control.
- Evidence: D3 orders level-1 boxes by the average station x, and level 2 and up by the average x of their sources in the same lane. Neither rule considers same-level links.
- Evidence: D11 throws when a same-level link joins boxes that are not neighbours, with the advice "change the level". So the same input can pass or throw depending on station counts and positions, and the user cannot reorder.
- Evidence: the D2 example `{from: 'm1', to: 'm2'}` does not say whether the two boxes are in one lane or in two neighbouring lanes. Whether the last box of lane A and the first box of lane B count as neighbours is undefined.
- Fix: make same-level links a constraint on the ordering (keep linked boxes next to each other, then sort), or let the author order boxes. Define cross-lane adjacency or reject cross-lane same-level links with a clear fix.

### M5 (Major): AND links between nodes have no drawing rule, and exit AND can draw a false AND.
- Evidence: D2 allows `links: [{from: ['m4a', 'e4b'], to: 'm4b'}]`, whose sources are at different levels, but D3 only describes the AND arc for the exit. Nothing says where the arc goes when the entering legs arrive at one bottom edge after corridor and gutter routing, at different track heights. Nothing covers an AND that mixes a horizontal same-level leg with vertical legs either.
- Evidence: the `exit.and` example joins `['q1', 'q3']`. An arc over lanes 1 and 3 crosses q2's own exit line, which reads as q2 being part of the AND.
- Evidence: nothing stops a lane from appearing in two `and` groups.
- Fix: define how the AND arc is drawn for node links: where the legs come together, and what is thrown (a mixed same-level source or a source in a skipped level). For `exit.and`, require neighbouring lanes, or draw the arc around the lanes in between, and throw when a lane is in two groups.

### M6 (Major): the ✂ cut relation has no drawing rule.
- Evidence: `cutBy` (lanes and `core`) is input (D2), it is checked (`mirror-root-uncut`), and it appears in the legend (D6), but D3 "経路" never says how a cut is drawn. It could be a line from the station down through the core band to the root, a ✂ glyph on the station, or a mark on the root. The default `cutBy` is every station of the lane, so every station would show the mark. The implementer must invent the geometry of a visible element, and how it avoids the core band and other lanes' roots.
- Fix: in D3, decide the cut geometry (where, what shape, what happens when a station cuts a root in another lane), and say whether `cutBy` may name stations of other lanes.

### M7 (Major): `appearance: 'auto'` will not recolour the lane palette.
- Evidence: `autoBlock` recolours only the hex values listed in the token dark map from `mapOf(tones, 'dark')` (`lib/appearance-auto.ts:12-19`). D12 gives `lib/mirror-tones.ts` its own light and dark values, which that map does not know. With `appearance: 'auto'`, a dark viewer gets the light lane colours, including the 7% ground and the markers, on a dark background. No check sees this.
- Evidence: `BandDef.strokeEnv` exists to register a band's own colours (`lib/band-def.ts:152-153`), but the ADR does not use it.
- Fix: in D12, register the lane colours in the tone env (`strokeEnv` or token keys) so that `autoBlock` and `paintOf` see them, and test `appearance: 'auto'`.

### m1 (Minor): the legend-suppression hook in D6 solves a problem that does not occur.
- Evidence: `legend-missing` only collects notation from bands that implement `verify.legendNotation` (`lib/legacy-core.ts:273`), and that hook returns only `BoxBand | ConnectBand | LegendBand` (`lib/legend-notation.ts:18`). A band without the hook adds nothing, so there is nothing to suppress.
- Fix: drop that part of D6, or say that no hook is needed.

### m2 (Minor): D9 `mirrorTrees` is undefined for draft lanes and contradicts D4 on station lines.
- Evidence: D2 allows a lane without `desired` or `undesired`. `links` and `exit` may still point at such a lane, so the trees get links to ids that do not exist, or `mirrors` pointing at a missing ude (`lib/toc-rules.ts:124-134`).
- Evidence: D4 styles a station → node line by the target's `evidence`, but D9 dashes only links whose source is `assumed`.
- Fix: say what `mirrorTrees` does with incomplete lanes (throw, or leave the parts out), and pick one rule for station-line dashing.

### m3 (Minor): the Q1 recommendation draws a chain but maps to an AND.
- Evidence: Q1 maps the CRT as `{from: [root, core], to: ude}` but draws core → root without an arrowhead and then root → ude. That still reads as a chain, and no AND arc is drawn. D3's lower half also writes it as "中核 → 根っこ → 困りごと".
- Fix: once Q1 is decided, make the D3 drawing and the D9 mapping say the same thing.

### m4 (Minor): several layout inputs are left open.
- Evidence: D2/D3 do not say how stations in non-monotone order are drawn. The route line is drawn in time order and would double back over station circles, while `mirror-station-order` only warns.
- Evidence: also open are the order of level-1 nodes that no station `to` points at, the keys of `words`, the width of the level-name column, the circle size for a 3-character `mark`, and whether the legend row and `here` collide.
- Fix: decide each one in D3 or D2.

### m5 (Minor): the lane width ignores station labels.
- Evidence: D3 counts 90px per station, but station names (14px, not wrapped by D8) longer than about 6 characters overflow into the neighbouring station's label.
- Fix: include the measured or wrapped label width in the lane minimum.

### m6 (Minor): under D5 focus, overlapping translucent strokes build up.
- Evidence: station lines that merge into one trunk (D3), drawn at different opacities ("the smaller of the two ends"), overlap. Two 0.35 strokes look like about 0.58, darker than either.
- Fix: draw a merged trunk once, at the highest opacity of its members.

### m7 (Minor): the spec and docs wording is inconsistent with existing parts.
- Evidence: every part description is in English (`lib/spec-parts/cause-tree.ts:8`), but D13 gives a Japanese one.
- Evidence: `focus` is an existing option with type `Focus` (ids, ADR 0051, `lib/types/core.ts:51-55`). D5 reuses the key with a different object shape `{lanes, stations}`, so the docs must say clearly that it differs.
- Fix: write the D13 description in English, and document the `focus` difference (or rename the option).

### m8 (Minor): the heading contrast in D12 is measured against the wrong background.
- Evidence: the heading sits on the 7% lane tint, but D12 checks 4.5:1 against the page background.
- Fix: test the heading against the tinted ground in both appearances.

### n1 (nit): the D8 wording does not match `wrapBalanced`.
- Evidence: D8 says "within 6 characters of the greedy break". `wrapBalanced` is not greedy, and it already prefers clause marks within about 2 characters (`lib/wrap.ts:208-224`).
- Fix: state how the new option combines with balancing.

## Verdict
converged: no (Blocker 0 / Major 7 / Minor 8 / nit 1)
