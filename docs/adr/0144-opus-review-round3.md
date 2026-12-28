# ADR 0144 review (Opus, round 3)

## Target

`docs/adr/0144-ebook-preset-and-box-fit.md` on `docs/adr-0143-0144` at `f8368c6b8f476e14977bab9e4226fedf4cb17663`.

Code read: `lib/core.ts` (`renderBands`, `prepareLayoutAt`, the canvas findings), `lib/tokens.ts` (`scaleRoles`, `canvasRoles`, `rolesAt`, `geometryScaleOf`), every reader of `roles.tag` / `roles.connectLabel`, `lib/fit.ts` (`smallTextSources`), `lib/load-source.ts` and every caller of `loadDiagram`, `lib/render-source-file.ts` and its importers, `lib/deck-render-figure.ts`, `lib/deck-render-spec.ts`, `lib/spec-selective.ts`, `lib/spec-render.ts`, `spec-diagram.ts`, `lib/config.ts` (`applyConfig`), `lib/dsl/render.ts`, `lib/layout-util.ts` (`rowChildGeometry`, step badge), `lib/layout-row.ts`, `lib/layout-group-row.ts`, `lib/layout-connect-gaps.ts`, `lib/pptx/shapes.ts`, `lib/html-document.ts`.

No layout spike this round; the round-2 spikes still describe the code.

## Conclusion

The round-2 fixes hold against the code. Splitting the margin scale from the text scale matches `renderBands`: the content width comes from `geometryScale` at `lib/core.ts:143`, and the spacing grows only for `canvas || slide` (`:336`). So a separate text scale fed to `rolesAt` / the parts' `geometryScale` leaves 940 → 900. `canvasRoles(textScale)` gives the connector label and tag sizes. Every `roles.tag` reader is a "grow with the text" switch, which is what a text scale wants. The preset no longer goes through `applyConfig`, and `showTitle` is out of it. `fitWidth` slots into the one function both row passes call. What is left: where a preset written in the figure itself gets resolved, the exact caller list, and wording. No Blocker, no Major.

## Previous round

- C1: fixed (project preset only at the document callers; `loadDiagram` option off by default). The list is slightly off, see E2.
- C2: fixed (raw values; one `resolvePreset`; spec takes only its own `"preset"`; `spec-selective` included). The figure's own preset on the DSL path is not placed, see E1.
- C3: fixed (margin scale vs text scale; `canvasRoles`; swimlane, plane, bars named). Side effects of `roles.tag`, see E3.
- C4: fixed (parts that do not follow are listed; `doc-small-text` info reuses `smallTextSources`, which every listed part feeds through `textSizes`: `lib/bands/wireframe.ts:18`, `chat.ts:16`, `comic.ts:16`, `cause.ts:36`).
- C5: fixed (classes and remedies in README; U2 records the failing list).
- C6: fixed (`fitWidth` apart from `width`; the stretch branch gains a fit rule; `box({width})` in a stretch row unchanged).
- C7: fixed (`showTitle` dropped from the preset).
- n1: fixed (18px).

## Findings

### E1 (Minor): a preset written in the figure is resolved only where the project preset is passed

Evidence:

- D2 calls `resolvePreset(data, projectPreset)` only at the five document callers (and in the spec paths). `diagram({preset})` is also something a figure can write. Nothing on the DSL path resolves it except those callers.
- `renderDiagram` / `checkDiagram` are public (`lib/dsl.ts:19`, `lib/dsl/render.ts:28`, `:79`) and take a `Diagram` without `loadDiagram`. `renderDiagram(diagram({preset: 'ebook'}))` would draw at 940 and scale 1, ignoring the value without a word.
- On the deck path the two languages would differ. A JSON figure's own `"preset"` is resolved in `specToDiagram` / `prepareSpec`, which the deck uses (`lib/deck-render-figure.ts:54`, `lib/deck-render-spec.ts:27` → `lib/spec-selective.ts:180-181`). A `.ts` figure's own `preset` is not resolved, because `loadOnce` calls `loadDiagram` without the option (`lib/deck-render-figure.ts:115`).

Fix: resolve the figure's own `preset` where it is written: in `diagram()` for the DSL, as the spec does in `specToDiagram` / `prepareSpec`. The width it gives must not count as written for `widthSet`. Keep the raw `preset` (and `false`) on the data, so the project step knows the figure chose. The document callers then call `resolvePreset` only for the project's preset. Say in D2 whether a figure's own preset applies in decks; with this fix it does, for both languages.

### E2 (Minor): the caller list misses `show` and is ambiguous for `check`

Evidence:

- `check-diagram.ts` calls `loadDiagram` three times: `:344` (notes comparison, preset irrelevant), `:412` (drift rebuild, which must draw what `build` drew), `:461` (the check itself). "2 か所" should name `:412` and `:461`. If `:461` is left out, `check` passes a figure at 940 that `build` fails at 640.
- `show-diagram.ts:114` (preview) loads with the project config and is not on the list. It would show a different figure from the one `build` writes.
- `lib/render-source-file.ts` is also how `deck-diagram.ts:37` (the ADR 0018 overview page) and the public `renderSource` (`lib/render-source.ts:2`) draw. They get the preset. That is right for an overview of document figures, but the ADR calls `deck-*` the decks that do not get it, so say which is which.

Fix: name the callers by line or by command (`build`, `check` (check and drift rebuild), `show`, `pptx`, `renderSource` (markdown, remark, the overview page)). U2 adds `show` and the drift rebuild.

### E3 (nit): `canvasRoles(textScale)` turns on the "canvas" branches keyed on `roles.tag`

Evidence: `roles.tag` is the switch for growing with the text in three places: the step badge (`lib/layout-util.ts:23-35`), the quadrant's item label wrap width (`lib/quadrant.ts:491-492`), and tree tag geometry (`lib/tree.ts:43-45`). With `canvasRoles(textScale)` they all scale at 1.25. That is what a text scale wants, but their comments say "only a canvas", and D1 does not list them.

Fix: add them to D1's "文字の倍率に従うもの" and reword the comments when U1 lands.

### E4 (nit): D3 implementation notes

- The HTML bullet is not needed. HTML text is `white-space: pre` with the lines the layout broke (`lib/html-document.ts:18`), so HTML never wraps again. PPTX already sets `wrap="none"` when a box has no slack (`lib/pptx/shapes.ts:38-41`). Say "the text keeps the layout's lines in every output, as today" instead.
- In `rowChildGeometry`, the equal-flex `gridColumns` path returns first (`lib/layout-util.ts:192-197`). A `fit` child has no `flex`, so it counts as equal. The fit rule must come before that path.
- "row の外の箱は図の中身の幅が上限": inside a group or a column, the cap is the width the box is placed in (`placeBoxLike`'s `w`), not the figure's content width.

## Verdict

converged: yes (Blocker 0 / Major 0 / Minor 2 / nit 2)
