# ADR 0096 review (Opus, round 3)

## Conclusion
This revision fixes almost everything from round 2. D1 and D2 can now be implemented as written, apart from a few small gaps listed below. One real problem is left, in D4 for steps. The ADR says to widen only the gap between the two steps that carry the chip, but a steps row has one gap for the whole row, and a 16-character chip will not fit across a 6-step row. There are also some minor gaps: a wrong spec path in D4 for sequence, sequence message numbering once a message has no label, how `iconGlyph` gets past `box()`'s key whitelist, and filled `d`-form project icons in PPTX. With M12 decided, the ADR is converged for U1–U3.

## Previous round

| Finding | Status | Note |
|---|---|---|
| M8 spec glyph mechanism and TS fallback | Resolved | Option (a) is chosen: the DSL uses a passed `iconGlyph` and calls `resolveIcon` only without one. The fallback is registered by `lib/dsl.ts`, and `icon-registry` does not import the table. The plumbing detail is m13. |
| M9 svgShapes path for swimlane and sequence | Mostly | `svgShapesXml` learns to read `<g data-icon>`, bundled bodies are `<path d>` only, and an icon that cannot be converted becomes a picture plus a warning. The `d`-form (filled) icons are not covered (m14). |
| M10 D1 track sizing | Resolved | `cols` has no `"auto"`. The `auto` row rules are written, including spanning cells, figure-cell errors and the default when `rows` is omitted. Cells must match the template one to one, and the `cols`/`rows` lengths must match its track counts. |
| M11 D4 steps and sequence | Partly | sequence: resolved (`label` is optional with `approval`, the row height comes from the chip via `labelH`), but the spec path is wrong (m16). flowchart `dir:'down'`: resolved. steps: the rule is stated but does not fit the row model (M12). |
| m8 `color` on the `<g>` | Resolved | The ADR now keeps `iconSvg` unchanged. |
| m9 858px | Resolved | Now worded as ">940 → `wideWidths`", with figures aligned to the top of the cell. The file name for `columnSpec` is wrong (n5). |
| m10 `parseAreaTemplate` messages | Resolved | |
| m11 attach points | Resolved | Explicit-column box icons are in. Events and gateways refuse `icon`. Dark and `auto` appearance are in the test plan. |
| m12 legend and tone edge cases | Resolved | |
| n4 `versus: true` | Resolved | Now `separator: 'vs'`. |

## What was checked
- **Icons and DSL:** `lib/dsl/{box,states,swimlane,sequence}.ts`, `lib/steps.ts`, `lib/icon-registry.ts`, `lib/icon-svg.ts`, `lib/dsl.ts`, `lib/dsl-pure.ts`, `lib/web.ts`, `lib/types/{text-bands,diagrams,sequence-table-swimlane}.ts`.
- **PPTX:** `lib/pptx/{svg-shapes,band-fallback,bands,states-band,box-band,svg-path}.ts`.
- **Layout:** `lib/layout-sequence.ts`, `lib/layout-connect-gaps.ts` (`gapForLabels`), `lib/layout-row.ts`, `lib/html-row.ts`, `lib/states.ts`, `lib/areas.ts`.
- **Deck:** `lib/deck-layout.ts`, `lib/deck-spec-core.ts`.
- **Spec parts:** `lib/spec-parts/{sequence,steps,flowchart,swimlane,board-definition}.ts`.
- **Legend and budgets:** `lib/legend-notation.ts`, `scripts/check-package-bundles.ts` (per-part selective bundles).
- **Not run:** nothing was built or prototyped.

## Findings

### M12 (Major): the D4 steps rule ("widen the gap between those two items to the chip's width") does not fit how steps is laid out
- **The gap is one value for the whole row.** `steps()` is a plain `row()` with one `gap`. `rowChildGeometry`, `gapForLabels` (`lib/layout-connect-gaps.ts:47`), `registerRowSlots` and the arrows between boxes all work from that single gap. Widening only one gap means per-gap geometry in the shared row engine, a change the ADR does not mention.
- **Too wide for longer rows.** A chip is up to 16 characters plus an icon and padding, about 260–300px. The steps spec allows 6 items, so 5 gaps. Even with only some gaps widened, the boxes fall below `MIN_CHILD_W`. Today `gapForLabels` then quietly keeps the old gap and leaves it to verify.
- **Decide one of:**
  - (a) Every gap grows to the widest chip, the same way as `gapForLabels`. If that would push the boxes below `MIN_CHILD_W`, it is a spec error that names the room needed.
  - (b) The chip sits above the arrow, like a connector label, and the row only reserves a minimum gap plus band height.
- **Then update the test plan,** which currently expects "steps の間隔が広がること".

### m13 (Minor): passing `iconGlyph` runs into `box()`'s key whitelist
- `box()` refuses any key not in `BOX_KEYS`, and `BOX_KEYS` `satisfies Record<keyof BoxOpts, 1>`. `iconGlyph` is declared only on `BoxBand` (`types/text-bands.ts:114`).
- `StepItem` has no `iconGlyph` field either. So steps, board boxes and explicit-column swimlane steps cannot pass a glyph through the current public API.
- **Fix:** say whether `iconGlyph` becomes an accepted option (added to `BoxOpts` and documented as internal) or the spec reaches it through an internal builder.
- **Related:** `lib/web.ts` builds on `dsl-pure`, not `lib/dsl.ts`. Browser users of the TS DSL get no bundled fallback. State this, or register the fallback there as well.

### m14 (Minor): PPTX rules for `d`-form project icons
- A project icon installed from a pack (mdi and similar) has no `body`. `iconSvg` emits it as `<path d transform fill data-icon [fill-rule]>`, not as a `<g>`.
- The svgShapes change only names `<g data-icon>`, and `fill-rule` is not in `KNOWN`.
- The rule "塗りなし、線の太さ 2×size/24" is right for the bundled stroked bodies but wrong for these filled paths.
- **Fix:** say that `<path data-icon>` with a transform is read too, drawn as a filled freeform (with even-odd fill where `fill-rule="evenodd"` is set), or that it falls back to a picture with the warning.

### m15 (Minor): D1 field interactions not stated
- **`fit`:** whether `fit: 'width'` applies to each cell, as it does to columns (scale up to 1.25×), or is refused with `areas`.
- **`cols`/`rows`/`cells`:** they should be errors without `areas`, and should go into `NOT_ON_COVER` together with `areas`.
- **Overflow:** the error when the `auto` rows plus the gaps leave no height (≤0) for the remaining rows.

### m16 (Minor): sequence path and numbering
- **Spec path:** messages live in the spec's `steps` array, as the message branch of a `oneOf` (`lib/spec-parts/sequence.ts:16`). There is no `messages` key. The path should be `steps[i].approval`, with the message branch's `required` changed to `from`/`to` plus "`label` or `approval`".
- **Numbering:** `layout-sequence.ts:16` builds the shown text as `` `${n}. ${s.label}` ``. Say where the message number goes on an approval message with no label (for example, in front of the chip's label). Without that, the implementation renders `undefined`.

### n5 (nit)
`columnSpec` is in `lib/deck-spec-core.ts`, not `lib/deck-layout.ts`.

## Verdict
Converged for D1 and D2, once the minor items are dealt with. D4 is not converged until M12 is decided, and either option is a one-paragraph decision. m13–m16 can be fixed in the text without another review round.
