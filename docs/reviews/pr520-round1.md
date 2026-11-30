# PR #520 review (Opus, round 1)

Target: feat/adr0088-u2-group-icon-stroke @ 9505f06d649e31ce229d3a5470e28b253ca2b955

## Conclusion
The SVG side of D1 is right: icon placement for left/center/right and wrapped titles, `inkBox` including the icon, `{light, dark}` recolouring for `appearance: 'dark'` and `'auto'`, the conflict errors, `off-token-color`, and the contrast check (light, dark, auto, dimmed) all behave as the ADR says. A figure that writes neither option renders byte-identically (CI golden passes, pptx-golden shows 0 changed). Three things block convergence. The HTML output silently drops the title icon but keeps its indent, and the ADR note that excuses this is factually wrong. The dark-side PPTX/HTML stroke paths have no test, and mutants there survive. The per-part bundle budgets were raised with a rule the ADR did not decide: 42 of the 46 raised values exceed measured + 64 B. converged: no.

## Previous round
First round.

## Findings

### M1 (Major): HTML drops the group title icon silently, leaving an empty indent; the ADR's reason for not noting it is wrong
- Evidence: `lib/html-caption.ts:11` `captionHtml.accepts: b => !b.tagBox` accepts a caption that carries `titleIcon`, and `caption()` renders only `wrappedRuns`. So `emitHtml` of `group([...], {title: 'Outside', icon: 'monitor'})` contains no `data-icon` (ran: `HTML ... icon false`), while the title text starts at `t.x` = frame + 16 + 15 + 6. ADR 実装との差 (U2) item 1 says 「箱のアイコンも HTML では描かないので、README の注記は要らない」. That is false: `lib/html-box-band.ts:16` refuses `b.icon`, so an icon box falls back to the SVG overlay and its icon **is** drawn in HTML (ran: `HTML box icon drawn: true`). R3 required either drawing it in HTML or documenting the omission in the README. This PR does neither, and the PR body says the indent "is reflected in HTML".
- Fix: `captionHtml.accepts: b => !b.tagBox && !b.titleIcon` (the caption then goes through the SVG overlay with its icon, like an icon box). Add an HTML test that asserts `data-icon="monitor"`, and correct item 1 of the ADR note.

### M2 (Major): the dark-side stroke in PPTX and HTML has no test (mutants survive)
- Evidence: in `test/group-icon-stroke.test.ts` I applied each mutation below and ran the file:
  - `lib/pptx/slide-core.ts:80` `toneEnvWithGroups(ld.tones, ld.bands)` → `toneEnvWithGroups(ld.tones, [])`: 14/14 pass. A dark PPTX would then outline the frame in the light `7AA116` instead of `9BC53D`. Unmutated, the dark PPTX correctly gives `9BC53D` (ran).
  - `lib/emit-html.ts:31`, the same mutation: 14/14 pass. A dark HTML frame would keep `#7aa116`. Unmutated, it gives `#9bc53d` (ran).
  - `lib/group-strokes.ts:37`, the `LIGHT_COLORS` throw → `if (false)`: 14/14 pass. The guard is unreachable from `group()`, which throws first (see m1(d)).
  These are the D1 paths "PPTX の枠の色" and "暗い配色の塗り替え" in the two non-SVG outputs, so by the review table they count as key paths without a test. (Mutants that were killed: the contrast paint, centre `blockX`, icon `iy`, check-side env, and dim icon colour.)
- Fix: add a test that renders `appearance: 'dark'` + `stroke: {light, dark}` through `planSlide` and `emitHtml` and asserts the dark hex (and the absence of the light one). Then either delete the unreachable guard or test it with a band built without `group()`.

### M3 (Major): per-part bundle budgets were raised by "measured + old slack, rounded to 100", not by the measured growth (Q11 / m8)
- Evidence: Q11 (a) says to raise each budget by what grew, and m8 says to round the measured size up to 64 B. `./browser` follows that (1,114,703 → 1,114,752). In `scripts/check-package-bundles.ts`, however, 46 values were raised, and 42 of them now exceed the measured size + 64 B. I measured with `pnpm build && node scripts/check-package-bundles.ts` on the head and on the base f5ac7f0c. The numbers match the ones in the PR's comments:

| part | bundler | old | new | base (main) | measured | growth | new - measured |
| Spec catalog: affinity | Vite | 149000 | 152500 | 147022 | 150436 | 3414 | 2064 **over** |
| Spec catalog: bars | Vite | 112000 | 113100 | 111912 | 112996 | 1084 | 104 **over** |
| Spec catalog: bowtie | Vite | 99000 | 100200 | 98357 | 99487 | 1130 | 713 **over** |
| Spec catalog: chevron | esbuild | 69400 | 70200 | 69351 | 70123 | 772 | 77 **over** |
| Spec catalog: chevron | Vite | 91000 | 92100 | 90544 | 91627 | 1083 | 473 **over** |
| Spec catalog: cloud | esbuild | 74500 | 75400 | 74332 | 75144 | 812 | 256 **over** |
| Spec catalog: cloud | Vite | 96400 | 97600 | 96051 | 97187 | 1136 | 413 **over** |
| Spec catalog: cycle | Vite | 96000 | 97100 | 95132 | 96216 | 1084 | 884 **over** |
| Spec catalog: decision-ladder | esbuild | 171000 | 171900 | 170526 | 171338 | 812 | 562 **over** |
| Spec catalog: decision-ladder | Vite | 230000 | 231200 | 229325 | 230455 | 1130 | 745 **over** |
| Spec catalog: harvey | Vite | 99000 | 100100 | 98032 | 99116 | 1084 | 984 **over** |
| Spec catalog: histogram | Vite | 116000 | 117100 | 115890 | 116974 | 1084 | 126 **over** |
| Spec catalog: mindmap | esbuild | 99890 | 100800 | 99880 | 100692 | 812 | 108 **over** |
| Spec catalog: range-bars | esbuild | 86000 | 86800 | 85443 | 86216 | 773 | 584 **over** |
| Spec catalog: range-bars | Vite | 111300 | 112400 | 111233 | 112317 | 1084 | 83 **over** |
| Spec catalog: sankey | Vite | 110000 | 111100 | 109160 | 110244 | 1084 | 856 **over** |
| Spec catalog: timeline | esbuild | 79500 | 80300 | 79457 | 80230 | 773 | 70 **over** |
| Spec catalog: timeline | Vite | 103800 | 104900 | 103747 | 104822 | 1075 | 78 **over** |
| Spec catalog: versus | Vite | 190000 | 193500 | 187364 | 190770 | 3406 | 2730 **over** |
| Comic + browser measurer | Vite | 110900 | 111000 | 109850 | 110934 | 1084 | 66 **over** |
| Comic | Vite | 109400 | 110000 | 108473 | 109557 | 1084 | 443 **over** |
| ./html/bands | esbuild | 80000 | 81000 | 79549 | 80400 | 851 | 600 **over** |
| ./html/bands | Vite | 101000 | 102000 | 100697 | 101867 | 1170 | 133 **over** |
| Selective HTML caption | esbuild | 56500 | 58300 | 55521 | 57246 | 1725 | 1054 **over** |
| Selective HTML caption | Vite | 72500 | 74700 | 71649 | 73784 | 2135 | 916 **over** |
| Selective HTML banner | esbuild | 58100 | 59000 | 58052 | 58903 | 851 | 97 **over** |
| Selective HTML banner | Vite | 77000 | 78200 | 76724 | 77900 | 1176 | 300 **over** |
| Selective PPTX Banner | esbuild | 111800 | 112700 | 111588 | 112411 | 823 | 289 **over** |
| Selective PPTX Tree | esbuild | 147000 | 147900 | 146781 | 147601 | 820 | 299 **over** |
| Selective PPTX Tree | Vite | 180000 | 181200 | 179734 | 180873 | 1139 | 327 **over** |
| Composer Arrow diagram | esbuild | 169000 | 170100 | 168690 | 169693 | 1003 | 407 **over** |
| Composer Arrow diagram | Vite | 229000 | 230500 | 227948 | 229392 | 1444 | 1108 **over** |
| Composer Affinity | Vite | 132500 | 136000 | 129571 | 132985 | 3414 | 3015 **over** |
| Selected table spec on Edge | esbuild | 123100 | 123900 | 123047 | 123820 | 773 | 80 **over** |
| Box | esbuild | 76700 | 77600 | 76549 | 77364 | 815 | 236 **over** |
| Box | Vite | 97400 | 98600 | 97292 | 98421 | 1129 | 179 **over** |
| Grid | Vite | 106100 | 107300 | 105674 | 106804 | 1130 | 496 **over** |
| ./measure/node | esbuild | 80000 | 80900 | 79548 | 80363 | 815 | 537 **over** |
| ./measure/node | Vite | 76000 | 76900 | 75953 | 76779 | 826 | 121 **over** |
| bracket | Vite | 145800 | 147000 | 145541 | 146671 | 1130 | 329 **over** |
| callout | Vite | 145800 | 147000 | 145750 | 146880 | 1130 | 120 **over** |
| branch | Vite | 145800 | 147000 | 145657 | 146787 | 1130 | 213 **over** |
over count 42

  Within 64 B (fine): Spec catalog mindmap Vite (+4), pareto Vite (+51), tree esbuild (+49), tree Vite (+48). The largest pieces of unearned room are versus Vite +2,730, Composer Affinity Vite +3,015 and affinity Vite +2,064: the next PR can add about 2–3 KB to these parts without the check noticing. (The Node selective spec assert 121500 vs 121469 measured is fine.)
- Fix: set each raised value to the measured size rounded up to 64 B (for example affinity Vite 150464, versus Vite 190784, Composer Affinity Vite 133056), and drop the "original slack" from the comments. If the owner wants a different rule for per-part budgets, record it in the ADR first. Note that #519 (U1) also edits `bundle-budget.json` and `scripts/check-package-bundles.ts`, so the second of the two to merge has to merge main and measure again (m8).

### m1 (Minor): avoidable bundle growth (`./browser` +3,255 B vs the ADR estimate of +1–1.5 KB)
- Evidence: esbuild metafile of `lib/web.ts`, head vs base: `dsl/group.ts` +1,028, `group-strokes.ts` +765, `legacy-core.ts` +645, `layout-group.ts` +467, `emit-caption.ts` +187, `bands/group.ts` +105. Parts that can be avoided:
  - (a) `lib/dsl/group.ts:1` imports `resolveIcon` at the top level. For `lib/compose/selective/versus.ts`, base pulls only 184 B of `icon-store.ts`; head pulls `icon-registry.ts` 1,367 + `icons.ts` 1,354 + `icon-store.ts` 5,087. That is why versus, affinity and Composer Affinity (and Composer Versus: 169748 → 173166 Vite) grow about 3.4 KB while other parts grow about 1.1 KB. None of these composers ever passes `icon`. A `groupBand()` core without icon resolution, used by the composers, would keep the registry out.
  - (b) `toneEnvWithGroups` and the stroke loop in `nonTextContrast` sit in the shared emit/check path. Every part grows about 800 B esbuild / 1,100 B Vite even when it has no group (Box +815/+1,129, `./measure/node` +815/+826, bars, harvey, histogram). The `frameStroke` hook was added, but the merge and contrast code that uses it is unconditional. Both could hang off `groupDefinition` (for example in its `diagramFindings`, plus a hook that contributes colours to the env), as ADR 0080 D2b intends.
  - (c) `lib/emit-caption.ts` now imports `iconSvg`, which pulls `icon-store`'s `prefixIds`, into every caption-only bundle (Selective HTML caption +1,725/+2,135).
  - (d) The built-in colour + dark message is in both `dsl/group.ts:24` and `group-strokes.ts:37`, and the second copy is unreachable (M2).
- Fix: at least (a) and (d). (b) and (c) are worth it if the remaining U3–U9 budget is tight. Update item 6 of 実装との差, which says the rest is 「各所の分岐と誤り文のぶん」.

### m2 (Minor): center/right titles get zero wrap slack and the icon can detach from a short first line
- Evidence: `lib/layout-group.ts:49` sets `t.w = inkW` (the widest line exactly). The PPTX caption is `wrap="square"` with `rIns=0` (`lib/pptx/shapes.ts:35`, `lib/pptx/caption-band.ts:10`), so any width PowerPoint measures beyond ours re-wraps the widest line. Without an icon, a group title keeps the whole frame width. I did not see this in PowerPoint (no Office here), so it is a risk. Also, because the block is aligned by its widest line, a first line shorter than a later one leaves more than 6px between the icon and the first line's text (from the code; I did not measure a case: the icon sits at `blockX`, while a shorter first line starts at `blockX + icon + gap + (inkW - lineW)` for right alignment, and at half that offset for centre). ADR D1 says 「見出しの文字の左」 and 6px.
- Fix: keep the narrowed wrap width and move only `t.x` (centre: `t.x = blockX + icon + gap - (W - inkW) / 2`; right: shift by `W - inkW` likewise), or document the block rule in the ADR.

### m3 (Minor): group stroke contrast is judged only against the page, not against the group's own fill
- Evidence: `lib/legacy-core.ts:194` compares `s.light` with `PALETTE.bg` only, whereas box tones use `min(stroke vs fill, stroke vs bg)` (`:173`). `group({tone: 'accent', stroke: '#8a8a8a'})`: 3.45:1 on white, 2.80:1 on the accent fill `#dce9f7`, and no warning (ran). A nested group's frame also sits on the outer group's fill. This matches the ADR's literal 「背景に対して」, so it is Minor. The boundary mutant `r >= 3` → `r > 3.5` also survives.
- Fix: take the min against the frame's fill, as for boxes, and add a case between 3.0 and 3.5.

### n1 (nit): `GroupStroke` names two different types
`lib/group-strokes.ts:10` (an internal `{light, dark?, band}`) and the public `lib/types/containers.ts:10` (`string | {light, dark}`). Rename the internal one (for example `CollectedStroke`).

### n2 (nit): the `inkBox` height union is a no-op at default roles
`Math.max(t.y + t.h, iy + iconSize)`: the mutant `h: t.h` survives because the icon (=`roles.title`) is always inside the line box. This is harmless, but no test covers it.

### n3 (nit): `legacyDiagramFindings` walks the bands twice
It calls `collectGroupStrokes` directly and again inside `toneEnvWithGroups`.

## Other checks (no finding)
- Layout: left / center / right, 1 and 3 lines: icon size = `roles.title`, gap 6, icon middle 46.5 vs first-line middle ≈45.75, `inkBox` starts at the icon. A connect across the icon is a title overlap (test plus the inkBox mutant).
- `appearance: 'auto'`: the @media block has `[stroke="#7aa116" i] { stroke: #9bc53d }`, and `check --strict` passes on an auto figure with two stroked, icon-bearing groups. A `'#555555'` stroke without dark warns only on the dark side `(暗い配色)` in auto, and in dark. The light-only path does not warn.
- Errors: group–group and group–`tones` conflicts throw on check and on render; built-in + dark throws at DSL time; the shape errors work.
- JSON spec: D1 puts it out of scope (「JSON spec: 範囲外」; the `board` group key list is unchanged). That is correct for U2, and only U9's `frameStyles` config touches the schema.
- Privacy: fictional labels only (Outside, Cloud, Cache, Sidecar). The colours and icon names in the README/ADR are the ADR's own examples.
- Local: `tsc` OK, `biome lint` OK (warnings only), new test file 14/14, `pnpm bundle-size` 1,114,703 ≤ 1,114,752, `check-package-bundles` OK on head and base.
- CI (`gh pr checks 520`): golden (examples/out) pass, test 1/3 2/3 3/3 pass, ooxml-xsd pass.
- pptx-golden run 46427431107 (update=false): `compare` fails with `0 changed, 2 new of 206`. The 2 new entries are `cloud-inferred-marks` and `swimlane-auto`, which are not in main's `examples/out/pptx-golden.json` either, so they were already missing on main. This PR causes no PPTX diff. The manifest still needs a run with `update=true` (pre-existing).

## Verdict
converged: no (Blocker 0 / Major 3 / Minor 3 / nit 3)
