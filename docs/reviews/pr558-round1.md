# PR #558 review (Opus, round 1)

Target: fix/edge-height-line-scale @ 1298c462ed405b56a19c35536bc9f01c2d7880ff (base `main` 2e40c8cf). Spec: Issue #556. Design: ADR 0070 D7, the U7 amendment (2026-12-04).

## Conclusion

Converged.

- `fitLineScale` follows the U7 rule exactly.
- All six entries pass their resolved limit, and the limit reaches the layout on every path.
- Every mutation from the ADR fails the right test, and so do nine more that I added (18 in all, 17 killed).
- CI, the SVG golden and the PPTX golden all pass at this head.

The three Minors are about how far the limit reaches into public types, a finding added on one path but not on the other, and one mutation the U7 tests do not catch.

## Previous round

None (first round). The design was reviewed in `docs/adr/0070-opus-review-round3.md` and `round4.md`.

## What was checked

### `fitLineScale` against the rule

`lib/layout-cause-fit.ts:11-28` checked against ADR 0070 D7 (U7) and Issue #556:

- **Which figure is compared**: the kept figure. `fallback` starts as `out` and becomes the drop-0 retry when `taller` is set (`:17`, `:22`). The guard `(fallback.contentHeight) > maxHeight` (`:26`) therefore compares the figure that main returns.
- **The comparisons**: `>` against the kept figure, and `height <= maxHeight` for a candidate. Both match the entries' `r.height > maxHeight` (`lib/spec-edge-core.ts:69`, `lib/spec-node-result.ts:26`).
- **The first retry within the limit**: `withinLimit ??= again`. A retry that fits the canvas still takes precedence, because `:25` returns before `:26` can matter.
- **The exception path**: `catch { return fallback; }` (`:21`) returns the same figure main returns (`fallback ?? out`). A candidate already found within the limit is discarded, as the ADR says.
- **No limit**: the default is `maxHeight = Infinity`, so `withinLimit` is never set and the function returns the same object as main.
- **`taller` set**: the drop-0 retry is the kept figure. When it is within the limit, the guard is false and nothing changes. This is the ADR 0073 D1 (g) invariant, and the unit case "交換なしの図を上限と比べる" pins it.

### The six entries

Each one resolves its limit once and uses that value both for the layout and for its own check:

| Entry | Resolves at | Reaches the layout through |
|---|---|---|
| `renderSpecEdge` | `lib/spec-edge.ts:32` | `renderEdgeResult` → `renderInBrowser` → `renderBrowserDiagramWithCore` |
| `renderSpecEdge` (selective) | `lib/spec-selective-edge.ts:20` | `renderEdgeResult` → `draw(measure, maxHeight)` |
| `planFigureEdge` | `lib/pptx-edge.ts:29` | `renderBrowserDiagramWithCore` |
| `planSelectedFigureEdge` | `lib/pptx-selective-edge.ts:17` | `prepareSpecLayout(...)(measure, maxHeight)` |
| `renderSpec` (Node) | `lib/spec-render.ts:46` | `renderWithStages` (internal) |
| `renderSpec` (Node selective) | `lib/spec-selective-node.ts:20` | `draw(measurer, maxHeight)` |

All paths end in `prepareBands`, either through `...options` (`lib/legacy-core.ts:308`) or directly. From there the limit goes to `layoutWith` (`lib/core.ts:312`) and then to `fitLineScale` (`lib/layout-core.ts:64`).

### Limit kept internal

- Not a spec, DSL or schema field, and the public `renderDiagram` signature is unchanged.
- It does appear in two public option types; see m1.

### Byte-identical outputs

- **No limit passed** (DSL `render`, CLI `build`/`check`, the examples): the function and its return are identical to main.
- **Figure within the limit**: `withinLimit` is only set when the kept figure exceeds the limit. The entries test checks this with `deepEqual(draw(original.height), original)` for all six entries.
- **The `decorate` removal**: `LayoutServices.decorate` had no caller anywhere in `lib`, `test` or `scripts` on main. With it gone, `d === data`, so the `{...d}` return is unchanged.
- **The `renderInBrowser` refactor** keeps the same order: today, detach, the slide/fill check, the `measure` default. It uses the same services (`fullServices` at `lib/legacy-core.ts:101-103` is exactly the set `renderInBrowser` used to pass).
- **`planFigureEdge`** now reads `r.width` and `r.height`, which are `laidOut.width` and `laidOut.canvasHeight`, the same values as before.

### Other callers

- **Decks** (`lib/pptx-deck-edge.ts:14`, `lib/pptx-deck-selective-edge.ts:17`) pass through `planFigureEdge` and `planSelectedFigureEdge` with the default limit. `validateDeck` refuses a canvas (`lib/deck-spec-core.ts:168-169`), so `fitLineScale` returns at `:13` and deck output cannot change.
- **`heightFit`** is only set on the U7 path, so the deck search (`ruleIds(f.findings)`) is unaffected.
- **`lib/chat/render.ts` and `lib/comic/render.ts`** call `renderInBrowser` without a limit and are unchanged.
- **The CLI `check`** has no limit and is unchanged.
- **The MCP server** is outside this repo. Its render tools go through the edge entries above.

### Mutations

Run on an uncommitted copy with `test/cause-height-limit.test.ts` and `test/cause-order-search.test.ts`. The baseline is 37 passing. The ADR's four mutations are covered by A, B/C, D and F1–F6.

| # | Mutation | Result |
|---|---|---|
| A | compare `out` instead of `fallback` | killed (unit) |
| B | kept `>` → `>=` | killed (unit + 6 entries) |
| C | candidate `<=` → `<` | killed (unit + 6 entries) |
| D | take the last candidate within the limit | killed (unit + entries + 4-band) |
| E | use the candidate found before an exception | killed (unit) |
| G | drop `heightFit` | killed (both plan entries + 4-band) |
| H | remove the kept-figure guard | killed (unit + entries + the ADR 0073 flag test) |
| F1–F6 | each entry stops passing the limit to the layout | each killed by exactly its own subtest (F2 also by the 4-band test) |
| F7 / F8 | `core.ts` or `layout-core.ts` stops forwarding | killed |
| F9 | `renderEdgeResult` passes `Infinity` to `draw` | killed (both SVG edge entries) |
| F10 | `planFigureEdge` passes the raw `opts.maxHeight` instead of the resolved default | killed (4-band test) |
| I | default `maxHeight = Infinity` → `1000` | **survives** in these two files and in `test/crt-canvas-scale.test.ts` (see m3) |

The 4-band test takes about 4–5 s locally, not the 27 s of the MCP case, so it does not need its own CI shard.

### CI and golden at this head

- **`test` run 47238936267**: success. All three shards, `golden (examples/out)` and `ooxml-xsd` passed. The bundle steps ran in shard 1.
- **`pptx-golden` run 47238272756** (workflow_dispatch on 1298c462, `update` skipped): the compare step reports "✓ 208 slides match the manifest".
- **Earlier failures**: the `test` runs on 47a1edfa, 1b67a865 and b7533ef2 failed. Those are earlier commits on this branch.

### Bundles

Shard-1 logs, main 2e40c8cf (run 47234176281) against this head:

| Entry | main | head | Δ | Limit | Headroom |
|---|---|---|---|---|---|
| `bundle-size` `./browser` | 1,139,851 | 1,139,910 (PR body) | +59 | 1,140,224 | 314 |
| esbuild `./spec` | 1,305,878 | 1,305,937 | +59 | 1,326,000 | — |
| Vite `./spec` | 1,658,039 | 1,658,132 | +93 | 1,659,000 | 868 |
| Vite `./spec/edge` | 1,702,213 | 1,702,295 | +82 | 1,703,000 | 705 |
| Vite `./pptx/edge` | 1,822,911 | 1,821,924 | −987 | 1,823,232 | 1,308 |
| Vite `./pptx/deck/edge` | 1,871,129 | 1,870,148 | −981 | 1,871,360 | 1,212 |

- **The PPTX entries shrink** because `planFigureEdge` no longer imports `lib/web.ts`.
- **`./pptx/deck/edge`**: main had only 231 bytes of headroom, which fits the other PR's 71-byte overrun. After this PR merges, that entry has about 1.2 KB of headroom.
- **`./browser`** stays the tightest entry, with 314 bytes left.

## Findings

### m1 (Minor): the internal limit is part of two public option types

- Evidence:
  - `maxHeight` was added to `DrawOptions` (`lib/core.ts:46-47`). `DrawOptions` is part of the public `renderBands` options (`lib/core.ts:44` and `:436`, exported by `./core`).
  - It was also added to the options of `renderInBrowser` (`lib/web.ts:48-54`, the public `./browser` entry).
  - Both are marked `@internal`, but `tsconfig.build.json` has no `stripInternal`, so the field ships in the published `.d.ts`.
  - A page can set it and change the layout without being refused. The value is not validated either; `NaN` and negatives happen to do nothing.
  - ADR 0070 D7 says the limit "is not something a user sets". Issue #556 accepts `@internal`, so this is not a breach of the spec.
- Fix (either is enough):
  - Move `maxHeight` from `DrawOptions` to `PreparationOptions`, which only the internal `prepareBands` takes. Have `prepareSpecRender` call `prepareBands` and emit, instead of `renderBands`.
  - Have `renderSpecEdge` call `renderBrowserDiagramWithCore` directly, as `planFigureEdge` now does, and leave `renderInBrowser`'s options as they were.
  - If both stay, say in the PR body that they are deliberately public-but-internal.

### m2 (Minor): `planFindings` adds the finding on the U7 path only

- Evidence:
  - The PPTX plan's `findings` are normally `warnings + problems`, so info findings are left out.
  - `planFindings` (`lib/spec-edge-core.ts:18-21`) adds `cause-line-scale-dropped` only when `heightFit` is set.
  - A canvas figure that drops line scales on the U5 path (a retry fits the canvas) has the same `lineScaleDropped` bands, but its plan findings do not include that finding.
  - The new `heightFit` field is on the public `LaidOutDiagram` type (`lib/types/index.ts:76-77`).
  - The special case keeps U5 outputs byte-identical, which is why it was written this way. Still, `FigurePlan.findings` now means one thing for U7 and another for U5.
- Fix (either is enough):
  - Write the rule in the JSDoc of `planFindings` and `FigurePlan.findings`: the finding appears only when the limit changed the result. Mention it in the PR body.
  - Or drop `heightFit`, and have the two PPTX subtests check `lineScaleDropped` on the plan's laid-out bands instead of a finding.

### m3 (Minor): the U7 tests do not catch a wrong "no limit" default

- Evidence:
  - Mutation I changes the default `maxHeight = Infinity` to `1000` (`lib/layout-cause-fit.ts:11`). It survives `test/cause-height-limit.test.ts`, `test/cause-order-search.test.ts` and `test/crt-canvas-scale.test.ts`. Under that mutation, a DSL/CLI canvas figure above 1000px that overflows would start dropping scales.
  - The unit test always passes `maxHeight = 150`.
  - The entries test always goes through an entry with a default limit.
  - Whether the SVG golden would catch it depends on whether some example overflows its canvas and goes above the default. I did not run the full suite.
- Fix: add one line to the U7 unit test that calls `fitLineScale(data, layout)` with no third argument on the `[200, [180, 150, 130]]` input, and assert `drop === 0`.

### n1 (nit): only `planFigureEdge` is tested with its default limit

- Evidence: the 4-band test pins the 6,000px default for `planFigureEdge` alone (F10). The other five entries take the default from the same `?? MAX_*` expression that their own check uses, so they cannot drift apart today. A future refactor that splits the two values would not be caught.
- Fix: none needed now. Optionally, run the 4-band spec through `renderSpecEdge` with no `maxHeight`; it costs about 4 s.

converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 1)
