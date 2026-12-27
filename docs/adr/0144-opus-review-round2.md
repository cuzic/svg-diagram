# ADR 0144 review (Opus, round 2)

## Target

`docs/adr/0144-ebook-preset-and-box-fit.md` on `docs/adr-0143-0144` at `ed9da3b6c38dda93cb7f73758dafa6ac0a8c07ef`.

Code read: `lib/tokens.ts` (`ROLES`, `scaleRoles`, `canvasRoles`, `rolesAt`, `geometryScaleOf`), `lib/core.ts` (`renderBands`, `prepareLayoutAt`), `lib/dsl/diagram.ts`, `lib/config.ts` (`applyConfig`), `lib/load-source.ts`, `lib/spec-render.ts`, `lib/spec-selective.ts`, `lib/deck-render-figure.ts`, `lib/deck-render-spec.ts`, `slides-diagram.ts`, `lib/fit.ts`, `lib/svg-lint.ts`, every reader of `geometryScale` / `roles.connectLabel` / `roles.tag`, `lib/bands/plane.ts`, `lib/bands/bars.ts`, `lib/plane.ts`, `lib/quadrant.ts`, `lib/wireframe-layout-core.ts`, `lib/emit-cause.ts`, `lib/pptx/*`, `lib/layout-util.ts` (`rowChildGeometry`), `lib/layout-connect-gaps.ts`.

Spike (temp copy, not committed). `renderBands` patched so that a figure without `canvas` / `slide` / `fill` takes `TS` from the environment: roles `rolesAt(true, TS)` (so connector labels and tags scale), `geometryScale = TS`, and the content width still computed with the unscaled margins. Then `svg-diagram build --html examples/*.ts` (248 sources):

| run | failed builds |
| --- | --- |
| width 940, TS 1 (baseline) | 0 |
| width 940, TS 1.25 | 17 (11 once plane / bars take the canvas label branch, see C3) |
| width 640 for figures without `width`, TS 1 | 27 |
| width 640 for figures without `width`, TS 1.25 (the preset) | 37 |

Text left at 14-15px in the TS 1.25 output (SVG and HTML agree): `inventory-component-spec`, `inventory-wireframe`, `inventory-flow`, `comic-*` (4), `chat-draft`, `chat-sheet`, `toc-core`.

A second spike: `row([box({width: 200}), box()])` in a default row renders both boxes 440px wide (the `width` is ignored).

## Conclusion

Dropping the canvas was the right call: `aspect-tall`, `doc-width`, the spec limits and the slide wording are no longer in the way, and the roles really do travel to SVG, HTML and PPTX from one place. But D1 describes `textScale` as "scale the roles, and reuse `geometryScale` for icons", and in the code `geometryScale` is a canvas-wide layout scale with readers that `textScale` does not reach, while several parts never read the roles. D2's hook point does not exist as written: `load-source.ts` is also the deck loader, and the diagram has already lost "was it written" for `width` and `showTitle` before the project config is applied. D3's "turn `fit` into `width`" does not work in a stretch row, which ignores `width`. No Blocker; six Majors.

## Previous round

- A1: partly fixed (`preset: false` added); the cost list covers width only, see C5.
- A2: fixed (no canvas; `widthSet` / `'fit'` keep their meaning).
- A3: fixed.
- A4: partly fixed; the spec has two more paths, see C2.
- A5: not fixed; `load-source.ts` is the deck path for `.ts` figures, see C1.
- A6: behaviour decided, but the mechanism does not hold, see C6.
- A7: fixed.
- A8: partly fixed; the selective path's captions and a written `showTitle: false`, see C2.
- B1: fixed in intent; see C6.
- B2: fixed.
- B3: fixed (sentence removed).
- n1: fixed.

## Findings

### C1 (Major): "only `load-source.ts` and `spec-render.ts`" still reaches deck and Slides figures

Evidence:

- A deck's `.ts` figures are read by `loadOnce`, which calls `loadDiagram` from `load-source.ts` (`lib/deck-render-figure.ts:111-115`). `loadDiagram` applies the config (`lib/load-source.ts:30`).
- `svg-diagram slides` reads its figures the same way (`slides-diagram.ts:124`).
- Deck JSON figures go through `applyConfig` before layout (`lib/deck-render-figure.ts:54`) and after layout on the fast path (`lib/deck-render-spec.ts:29`).

So a hook in `applyConfig` reaches all three deck paths, and a hook in `loadDiagram` reaches the `.ts` deck figures and the Slides export. The round-1 problem (a project with a book and a deck) is unchanged.

Fix: resolve the project preset only at the callers that make document figures (`build-diagram.ts:226`, `check-diagram.ts:344/412`, `lib/render-source-file.ts:55`, `pptx-diagram.ts:36`), for example with a `loadDiagram(abs, cfg, {preset: true})` option that defaults to off, so `deck-render-figure.ts`, `slides-diagram.ts` and `lib/present/*` stay out by construction. Name the callers in D2. U2 tests a deck `.ts` figure, a deck JSON figure on both deck paths, and `slides`.

### C2 (Major): the precedence rule needs values the diagram no longer has, and two spec paths bypass both hooks

Evidence:

- `diagram()` bakes the default width (`lib/dsl/diagram.ts:81`). Only `widthSet` (`:83`) says whether `width` was written. `textScale` and `preset` would need the same treatment.
- `showTitle: false` is dropped (`lib/dsl/diagram.ts:95`, `...(opts.showTitle ? {showTitle: true} : {})`). A figure that writes `showTitle: false` under a project `"preset": "ebook"` cannot win, although D2 says "図に書いた値が勝つ".
- `applyConfig` only sees `DiagramData` (`lib/config.ts:91`). It is the only place where the project value and the diagram value meet, so the preset must be resolved there or later, not in `diagram()`.
- `renderSpec` in `spec-render.ts` gets `Pick<Config, 'measure' | 'fonts'>` (`lib/spec-render.ts:38`). A project `"preset"` never reaches it, so for JSON only the spec's own `"preset"` can work.
- The selective renderer does not build a `Diagram`: it reads `width`, `showTitle`, `canvas` straight from the spec document into the draw options (`lib/spec-selective.ts:145-146`). A spec `"preset"` / `"textScale"` must also be resolved there. With `showTitle` set, that path throws unless the caller passes `captions` (`lib/core.ts:190-193`). Round 1's A8 asked for this; the table's A8 row does not cover it.

Fix: in D2, store the written values raw (`textScale`, `preset`, `showTitle: false`). Resolve the preset in one function used by both the project path (after `applyConfig`, at the C1 callers) and the spec paths (`specToDiagram` and `prepareSpec` in `spec-selective.ts`). Say that `spec-render.ts` takes only the spec's own `"preset"`, and that the selective path loads `captionDefinition` when the preset sets `showTitle`. U2 adds `showTitle: false` under a project preset, and a spec with `"preset": "ebook"` through `spec-selective`.

### C3 (Major): `geometryScale` is not "the icon scale", and some readers would not see `textScale`

Evidence:

- `renderBands` uses it for the content width: `contentWidth = width - 2 * max(PAD_FLOOR, padX * geometryScale)` (`lib/core.ts:143`). The margins themselves grow only for `canvas || slide` (`:336-338`). If `textScale` sets `geometryScale`, a 940 figure at 1.25 lays out 890px of content between 20px margins, which contradicts "余白は変わらない".
- It scales spacing and thresholds, not only marks: route strip gaps, column minimum and target height (`lib/route-strip.ts:84-122`, `:229`), terminal padding (`lib/terminal-layout.ts:66-70`), calendar gaps and the `calendar-narrow` threshold (`lib/calendar.ts:47`, `:254`), map margins (`lib/geo-map.ts:74-81`).
- Two swimlane sites read `geometryScaleOf(d.canvas)` directly (`lib/layout-swimlane.ts:97`, `lib/bands/swimlane.ts:73`). They would stay at 1.
- `plane` and `bars` scale their labels with the canvas only by forcing `labelRole: 'note'` when `canvas` is set (`lib/bands/plane.ts:26`, `lib/bands/bars.ts:39`). Otherwise their tick geometry stays at 14 (`lib/plane.ts:27`). Spike: with `geometryScale` reused and that branch untouched, 6 charts fail with "label overlaps a tick mark" (`chart-burndown`, `chart-lines`, `chart-combo-area`, `qc-control`, `plane-grow`, `plane-paths`). They pass once the branch also fires for `textScale`.
- The D1 recipe `scaleRoles(ROLES, textScale)` has no `connectLabel` / `tag`. Those come only from `canvasRoles` (`lib/tokens.ts:390-397`). `rolesAt(false, s)` would leave the connector labels and tags at 14. Setting `roles.tag` also changes what code reads as "a canvas": the quadrant arrow label width (`lib/quadrant.ts:492`) and the step badge (`lib/layout-util.ts:23-24`).

Fix: in D1, define one "text scale" input to layout, separate from the margin scale. Say `roles = canvasRoles(textScale)`. Keep `contentWidth` on the canvas scale only. List what `geometryScale` grows (marks, plus the route-strip / terminal / calendar / map spacing) and accept it, or split those readers. Make the swimlane sites and the plane / bars label branch read it. U1 tests a 940 figure at 1.25: content width 900, connector label 18px, a chart without `labelRole`, a swimlane with icons.

### C4 (Major): several parts never read the roles, and nothing reports text left small

Evidence:

- Fixed sizes: wireframes (`S = 14, T = 15`, `lib/wireframe-layout-core.ts:32`), chat names (`NAME_FONT = 14`, `lib/chat/constants.ts:17`), comic slot labels (`SLOT_FONT`, `lib/comic/constants.ts:12`, scaled only by the comic's own `fontSize`), the cause-tree core badge (`font-size="14"`, `lib/emit-cause.ts:28`; `size: 14`, `lib/pptx/cause.ts:103`), line-chart label lift computed from `ROLES` at DSL time (`lib/charts-lines.ts:168`).
- Spike: at 1.25, 10 examples keep 14-15px text next to 18-19px text (inventory wireframes, comics, chats, `toc-core`), in SVG and HTML alike. The wireframe is one of the main document parts.
- D1 says "`lint-svg` の最小の文字の検査は 14px の床のまま". `lib/svg-lint.ts` has no font-size check. The 14px floor is a DSL throw (`lib/dsl/shared.ts:92`). The check that lists unscaled parts, `smallTextSources` (`lib/fit.ts:38-48`), runs only for a canvas (`lib/core.ts:422`).

Fix: in D1, list the parts that do not follow `textScale`. Either scale them (wireframe `S` / `T` from the roles, chat and comic from the scale, the core badge from `roles.label`), or state that they stay. Add an info or warn finding (page-worded, not `slide-min-text`) that reuses `smallTextSources(placed, textSizesOf, round(14 × textScale))`. Correct the `lint-svg` sentence.

### C5 (Major): `textScale` alone breaks figures at 940, and the README list covers width only

Evidence (spike): at width 940 and 1.25, 11 of 248 examples fail, with the C3 fixes in place:

- `bpmn` and `swimlane-auto`: 916px wide for 900;
- `column-grid`: connector label in a fixed vertical gap overlaps both ends;
- `semnet-pert`, `facet` (distplot), `coordinate-plane`, `plane-reveal`, `wardley-map`, `chart-burndown`: label collisions in fixed spacing;
- `quadrant-impact-effort`: no room for an arrow label;
- `table-row-h`: a written `headerH: 30` is too small for 18px text.

At 640, the preset fails 37 against 27 for the width alone. `textScale` adds `bracket-callout`, `chart-waterfall`, `column-grid`, `coordinate-plane`, `dots-lane`, `facet`, `quadrant-impact-effort`, `table-row-h`, `timeline-line-on-tick` and `wardley-map`. D2's list (swimlane with 4+ columns, `bowtie`, `bpmn`, wide tables) covers only the width. The classes that come from D1's "間隔は変わらない" are not on it: connector labels between stacked boxes, chart and network labels in fixed spacing, and written pixel sizes.

Fix: in D2, list the classes above and their remedy (`preset: false`, `textScale` lower, more `gap`, the written px value). Consider growing the vertical `gap` with `textScale` when a connector label sits in it (`ctx.gapForLabels` already widens horizontal gaps for labels). U1 runs the examples at 1.25 and records the expected failures.

### C6 (Major): a stretch row ignores `width`, so "turn `fit` into `width` first" either does nothing or changes existing figures

Evidence:

- The stretch branch of `rowChildGeometry` reads only `flex` (`lib/layout-util.ts:192-221`). `c.width` is read only under `center` / `start` (`:224`). Spike: `row([box({width: 200}), box()])` draws two 440px boxes.
- So after D3 rewrites `fit: 'content'` into `width`, either the stretch branch keeps ignoring it, and nothing changes, or it learns to honour `width`. Then every existing figure that writes `width` on a box in a default row changes, which breaks "既存の図と golden は変わらない".
- The connect-gap pass widens gaps only for stretch rows (`lib/layout-connect-gaps.ts:53`). A row mixing fixed and flex children needs a rule there too.

Fix: in D3, keep the resolved width in a field of its own (for example `fitWidth`). Add a stretch branch "fixed `fitWidth` children, the rest shared by `flex`" in `rowChildGeometry`, which both passes call. Leave a user `width` in a stretch row as it is today, or make it a separate, announced change. U3 adds a golden-neutral test: a default row with `box({width})` is unchanged.

### C7 (Minor): the preset's `showTitle` duplicates the book's own caption, and turns off `title-duplicated`

Evidence: a book page captions its figures itself (`check --docs` checks the 図N-M captions). With the preset, every titled figure also draws its title inside the image. `lib/verify-caption.ts:35` returns early when `showTitle` is set, so the `title-duplicated` hint goes quiet. Figures with `status` hide the title anyway (`lib/legacy-core.ts:355`).

Fix: give the reason for `showTitle` in the ebook preset (an e-book page without a Markdown caption?), or leave it out of the preset. Either way, say how a book with Markdown captions opts out (`showTitle: false`, which needs C2).

### n1 (nit): 14 × 1.25 is drawn at 18px, not 17.5px

`scaleRoles` / `canvasRoles` round (`lib/tokens.ts:365`, `:391`): label 18, title 19, banner 20, stat 43, display 70. D2's "17.5px" should say 18.

## Verdict

converged: no (Blocker 0 / Major 6 / Minor 1 / nit 1)
