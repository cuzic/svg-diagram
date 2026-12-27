# ADR 0144 review (Opus, round 1)

## Target

`docs/adr/0144-ebook-preset-and-box-fit.md` on `docs/adr-0143-0144` at `ffe554e7452c0f7b88df543b04a49df5b3b2eb3a`.

Code read:

- diagram set-up and config: `lib/dsl/diagram.ts`, `lib/core.ts` (canvas, `geometryScale`, `grown` spacing, `showTitle`), `lib/tokens.ts` (`SLIDE_CANVAS`, `canvasFontScale`, `geometryScaleOf`), `lib/config.ts` (`applyConfig`);
- checks: `lib/canvas-findings.ts`, `lib/document-findings.ts` (`doc-width`, `aspect-tall`), `lib/rules.ts`;
- JSON spec and decks: `lib/spec-kit.ts` (`CANVAS_LIMITS`), `lib/spec-schema.ts`, `lib/spec-selective.ts`, `lib/spec-parts/board-definition.ts`, `lib/deck-render-spec.ts`, `lib/deck-render-figure.ts`, `lib/load-source.ts`, `lib/spec-render.ts`;
- PPTX: `lib/pptx/slide-core.ts`;
- row layout: `lib/layout-util.ts` (`rowChildGeometry`, `gridChildGeometry`), `lib/layout-row.ts`, `lib/layout-group-row.ts`, `lib/layout-connect-gaps.ts`, `lib/dsl/box-row.ts`, `lib/dsl/mixed-row.ts`, `lib/types/containers.ts`.

Spike (temp dir, not committed): `diagram()` patched so that every document figure without `canvas` / `slide` / `fill` gets D1's preset: `canvas: {width: 640, height: 4000, minText: 18, fit: 'content'}`, or `canvas.width = width` when a number `width` is written. Then `check-diagram --format json examples/*.ts` (248 files), compared with the unpatched baseline.

| | baseline | preset |
| --- | --- | --- |
| errors | 0 | 166 (40 files; 22 `build-error`, 144 `layout`) |
| warnings | 0 | 105 (`text-narrow-wrap` 60, `auto-fit-applied` 12, `cjk-line-long` 9, `slide-min-text` 8, ...) |

Sample errors:

- `swimlane(): 4 columns leave only 36px each`;
- `bowtie(): ... the width inside the margins (canvas.width 640 − margins 52): the narrowest attempt needs canvas.width 950`;
- `bpmn(): the figure is 739px wide but it has 588px`.

## Conclusion

`textScale` is rightly not added. `canvas.minText` already scales every role, and the measured 14 → 18 is right. `box({fit: 'content'})` answers a real need. But the ADR treats `canvas` as "a text multiplier". In the code, a canvas is a slide: it grows the margins and gaps, turns off the book-page checks, keeps the slide rules and their wording, and has JSON limits that the ebook values break. The preset also reaches decks and slide figures. For `fit: 'content'`, the "default center" rule shrinks the other boxes, and most containers are left undefined. No Blocker. Eight Majors.

## Findings

### A1 (Major): at 640 the preset leaves 588px at 1.29x, about 456px of today's layout; 40 of 248 examples fail. No per-figure opt-out

Evidence:

- A canvas grows the margins and the gap with the text scale (`lib/core.ts:336-338`): padX 20 → 26, gap 16 → 21. With `canvasFontScale(18)` = 1.29 (`lib/tokens.ts:374`), the inner width is 640 − 52 = 588, which holds what about 456px holds today. A document figure today has 900.
- Spike: 22 figures throw (swimlane, bowtie, bpmn, ...), and 18 more get `layout` errors.
- The only per-figure control D1 gives is `width`. That still makes a canvas and keeps the 1.29x. A figure that cannot be redrawn narrower has no way back to the plain document figure.

The values 640 / 18 are the owner's decision. The cost of turning the preset on for an existing book is not in the ADR.

Fix: add a per-figure opt-out (`diagram({preset: false})`, and `"preset": false` for a spec) that restores today's figure. In D1, say what happens at 588px and list the parts that need about 900px (swimlane with 4+ columns, bowtie, bpmn, wide tables). U1 adds a test that a figure with the opt-out is unchanged under a project preset.

### A2 (Major): the `width` rule makes `width: 940` and an unwritten width render differently, and leaves `'fit'` undefined

Evidence: `diagram()` sets `width = opts.width ?? canvas?.width ?? 940` (`lib/dsl/diagram.ts:81`). Under D1, a figure that relies on the default 940 becomes a 640 canvas, while the same figure with `width: 940` written becomes a 940 canvas. Today the two are byte-identical. `width: 'fit'` throws with a canvas (`lib/dsl/diagram.ts:61`), and D1 says nothing about it. `maxWidth` (the `doc-width` threshold) is ignored under a canvas (`lib/document-findings.ts:14`).

Fix: in D1, decide what an explicit `width` means under the preset. Two clean choices:

- it opts the figure out (see A1);
- it is honoured as `canvas.width`, and the README says that writing the default is no longer a no-op.

Also decide `'fit'` (opt out, or an error that names the preset). Add both to U1.

### A3 (Major): a canvas turns off `aspect-tall`, which is the book-page check, and keeps slide-worded rules

Evidence:

- `aspect-tall` ("本の 1 ページに収まりにくい", `lib/rules.ts:150`) returns early for any canvas (`lib/document-findings.ts:35`).
- `slide-canvas-overflow` fires only above `canvas.height` (`lib/canvas-findings.ts:9`), which is 4000 here. So nothing warns that a 640-wide figure is 3000px tall.
- `slide-min-text` says "スライド用キャンバスは 18px 以上" (`lib/canvas-findings.ts:8`). Its rule text says "(既定 24px)" (`lib/rules.ts:138`). It fires for parts that do not scale with the canvas: 8 examples, all `chat` at 14px.
- `slide-canvas-overflow`'s rule text says "スライド用キャンバス(16:9)" (`lib/rules.ts:146`).

D3 says "新しい規則は足さない" and "今の layout-* の検査がそのまま効く". It does not mention the checks that a canvas turns off or rewords.

Fix: in D3, keep `aspect-tall` for a preset canvas (tell it apart with a flag, such as `canvas.kind: 'page'`, or by the preset), so the 1.5 ratio still warns. Reword the two `slide-*` messages when the canvas is not a slide, or add page-worded twins. Say what `slide-min-text` means for parts that do not scale (`chat`).

### A4 (Major): the JSON spec cannot hold the ebook canvas, and it rejects `width` + `canvas`

Evidence: `CANVAS_LIMITS = {width: [1280, 3840], height: [360, 2160], minText: [14, 24]}` (`lib/spec-kit.ts:11`; used in `lib/spec-schema.ts:26-31`). Width 640 and height 4000 are both outside it. The spec rejects `width` together with `canvas` ("does not go with canvas", `lib/spec-selective.ts:84-86`), which is the opposite of D1's "`width` を書いた図は、`canvas.width` にその値を使う". The schema describes `canvas` as "A figure for a slide or a screen" (`lib/spec-schema.ts:31`). D3 adds `preset` to the spec `diagram` without addressing any of this.

Fix: in D3, state that a preset-made canvas bypasses `CANVAS_LIMITS` (the limits guard written input), and that `preset` + `width` is allowed in a spec with D1's meaning. Or leave `preset` out of the spec for now. U1 adds a spec test.

### A5 (Major): a project `"preset": "ebook"` reaches slide decks and `day:` figures, and only on one of two paths

Evidence: deck figures go through `applyConfig` before layout (`lib/deck-render-figure.ts:54`, `askedDiagram(widenDiagram(...))`). The fast spec path applies the config after layout (`lib/deck-render-spec.ts:29`). A project with both a book and a deck (the owner has both) would turn deck figures into 640/18px canvases on the first path and not on the second. D1 excludes `canvas` / `slide` / `fill` figures, but not deck figures or slide-medium (`day: 1 | 2`) figures (`lib/dsl/diagram.ts:35`).

Fix: in D1, state that the preset applies only to `medium: 'doc'` figures loaded by `load-source.ts` / `spec-render.ts`, never to deck figures (`deck-render-*`). U1 tests a deck figure under a project preset.

### A6 (Major): `fit: 'content'` in a default row turns the row to `center` and shrinks every other box to 160px

Evidence: in `justify: 'center' | 'start'`, `rowChildGeometry` gives each child `c.width ?? band.itemWidth ?? 160` (`lib/layout-util.ts:223-224`). D2 sets a stretch row's default to `'center'` as soon as one child has `fit: 'content'`. Its siblings without `width` then drop from the stretched width (about 288px in a 3-box row) to 160px and wrap more. The figure changes in a way nobody asked for.

Fix: in D2, give the siblings without `width` / `fit` the room that is left (as flex in a stretch row), and centre the block only when every child is fixed or fits its content. Or require `justify` to be written next to a `fit` box (throw otherwise). U1 tests a row of one fit box and two plain boxes.

### A7 (Major): "1 列の幅" is undefined, the sum can overflow, and `cols` / `grid` / `areas` / the JSON box are left open

Evidence:

- Under `center` / `start` there are no columns (`lib/layout-util.ts:223-230`). Nothing in the geometry caps the block at the content width, so three fit boxes of 300px in 588px overflow.
- `row({cols})` ignores `width` (`lib/layout-util.ts:171-190`).
- `grid()` and `areas()` give fixed cells (`gridChildGeometry`, `lib/layout-areas.ts`).
- D3 adds `fit` to the JSON spec `box`, but the only JSON box is a `board` node (`lib/spec-parts/board-definition.ts:33-35`), and a board node is placed by `areas`. So the one JSON place that gets `fit` is exactly the undefined case.

Fix: in D2, give the algorithm. For example: the natural widths, each capped at the equal stretch share `(contentWidth − (n − 1) × gap) / n`, then wrapped at the cap; if the block is still wider than the row, fall back to stretch. For `cols`, `grid` and `areas`, either centre the box in its cell at its natural width (capped by the cell), or throw. Decide whether `fit` goes into `board` at all.

### A8 (Major): the preset's `showTitle: true` meets untitled figures

Evidence: `diagram({showTitle: true})` throws without a title (`lib/dsl/diagram.ts:48`). Core draws a title only when there is one (`lib/core.ts:190`). A selective bundle without `captionDefinition` throws (`lib/core.ts:191-193`). D1 sets `showTitle: true` for every figure, and many book figures have no `title`, or they leave the caption to the book.

Fix: say in D1 that the preset's `showTitle` applies only when the figure has a title (no throw, nothing drawn otherwise), and that a selective render path with the preset loads the caption definition. U1 adds an untitled figure under the preset.

### B1 (Minor): fit widths are needed before the connect-gap pass

Evidence: `rowChildGeometry` is called by the gap pre-pass (`lib/layout-connect-gaps.ts:34, 150, 154`) and by the real pass (`lib/layout-row.ts:42, 52`, `lib/layout-group-row.ts:16`). It is "pure arithmetic, no text metrics" (`lib/layout-util.ts:113-115`). If `fit` is resolved inside one pass only, the two passes disagree on the gaps.

Fix: resolve `fit: 'content'` to a `width` once, before both passes, and let the rest treat it as `width` (as D2 already says).

### B2 (Minor): the natural width lists only the title, the body and the icon

Evidence: a box also has `tag`, `stamp`, step badges, sub / note lines, `lines`, top icons and left icons, and bold or emoji runs. Each one changes the width that `placeBoxLike` needs.

Fix: define the width as the widest line that `placeBoxLike` would draw unwrapped, plus `BOX_PAD_X` × 2. Reuse the measurement that the layout already does. Make the HTML text `nowrap` for a fit box, so that browser metrics cannot wrap a box that has no slack.

### B3 (Minor): 見送ったこと says a canvas scales line widths

Evidence: the margins and the gap grow, but "a line's width does not grow with the text" (`lib/core.ts:337`). Frames stay `stroke-width="2.5"` (`lib/emit-box-frame.ts:21`).

Fix: say "文字・余白・間隔".

### n1 (nit): the PPTX slide follows the canvas

`lib/pptx/slide-core.ts:98` sets the slide to `ld.width × ld.canvasHeight`. A preset figure is a 640 × content slide, under PowerPoint's 56-inch limit even at 4000. Worth one line in D3, so nobody expects 16:9.

## Verdict

converged: no (Blocker 0 / Major 8 / Minor 3 / nit 1)
