# PR #523 review (Opus, round 1)

Target: feat/adr0088-u4-auto-elbow @ bda228ee8236ac4e47cd55493440e43e297cdab0

## Conclusion
The behaviour is right. The C2 repro (with invented text) now switches to an elbow with `bend: 'end'` and the endpoints stay where they were. The labelled version switches too, and its label error carries the auto note. Written routes, `branch()`, `via`, up/down lines and annotations are not touched. Golden is unchanged, SVG, PPTX and HTML all draw the switched line, and every raised budget is exactly ceil64 of the recorded measurement.
converged: no. The retouch pass is wired unconditionally into `core.ts`, so every core-based bundle carries about 4.5 KB (esbuild) / 6.5 KB (Vite) of connect code. That includes the chart specs, Comic and the selective caption, banner and legend bundles, which can never have a group title or a connect. The ADR estimated +0.6–1 KB, and the established definition-hook pattern would avoid the cost.

## Previous round
None (round 1).

## Findings
### M1 (Major): the retouch pass and the shared connect geometry ship in every `svg-diagram/core` bundle, including ones without a connect or a group, so about 190 budgets grow by 4–6.5 KB instead of the ADR's 0.6–1 KB
- Evidence: `lib/core.ts:317` calls `retouchConnects(...)` unconditionally. In an esbuild metafile of `import {renderBands} from './lib/core.ts'` (minified), `lib/connect-geometry.ts` is 2,391 B and `lib/connect-retouch.ts` is 2,107 B.
- Raised budgets in `scripts/check-package-bundles.ts` for bundles that cannot switch a line, old measured → new measured:
  - `bars` spec, Vite: 112,153 → 118,694 (+6.5 KB)
  - `chevron` spec: 69,466 / 90,784 → 74,013 / 97,322
  - Comic, base: 90,700 / 108,718 → 94,394 / 115,265
  - Selective HTML caption: 55,692 / 72,019 → 60,241 / 78,557
  - Selective HTML banner: 58,289 / 77,176 → 62,838 / 83,714
  - Selective PPTX legend: Vite 131,000 → 134,082
  - Selective raw: → 43,606 / 58,684
- None of these bundles registers a group, so `title: true` rects cannot exist there and `canAutoElbow` is always false. Most of them have no `connect` definition either.
- Moving `routePoints`, `placeElbowLabel` and `CHIP_TS` from `layout-connect.js` into `connect-geometry.js` keeps the `exclude: [..., 'layout-connect.js']` guards green, but the guarded code now reaches the same bundles under a new file name. ADR U4 §6 says this outright.
- `CHIP_TS` is a module-level `Array.from(...).sort(...)`, and `connect-geometry.js` is now in `sideEffects`, so it is kept wherever `connect-geometry` is imported.
- Three lines below the call, `core.ts:285-286` already reaches connect-only code through `definitions.get('connect')?.internal?.connectorInventory`. ADR 0080 D2b, which the new `connectFrame` hook itself follows, says a bundle without the band pays nothing.
- Fix: reach the pass through the connect definition's `internal` hooks, the same way `connectorInventory` and `revealConnector` are reached, and optionally only when a definition provides `connectFrame` or group titles exist. Make `CHIP_TS` lazy or `/*#__PURE__*/`. Then re-measure, put the per-part budgets back, and report the real `./browser` delta in ADR U4 §7.

### m1 (Minor): key branches of R2 and the gap candidate have no killing test (mutants survive)
- Evidence: I ran these mutants against `test/connect-auto-elbow.test.ts`, `test/adr0088-u1-messages.test.ts` and `test/connect-via-group.test.ts`. All of them survive:
  - Drop `repickAuto`'s title-crossing precondition, so every written `bend: 'auto'` is re-picked. This is the M3 guard ("書いた `bend: 'auto'` の図は動かない"). Only golden would notice, and `examples/` has 0 written autos.
  - Reorder R2's candidates to `start, end, …`.
  - Make `gapBend` pick the innermost frame instead of the outermost.
  - Drop the `fan` / `via` exclusion from `repickAuto`.
  - Drop `autoNote` from the "overlaps its own end" message.
  - Drop `!c.fan` from the new written-elbow `pathHint` branch.
  - Change `endsOf` so it never uses the end cells.
- The selective `renderBands` entry (`svg-diagram/core` + `bands/*`) has no test. By hand, `groupRow([box, group(group(group(box)))])` + `connect('b:right@0.1', 'c:left')` switches to `bend: 'start'` with no problems, and `{route: 'straight'}` stays straight with the U1 text.
- The frame-gap bend is only tested with a synthetic `laidOut`, not end to end.
- Fix: add one case per surviving mutant, plus one selective-entry case and one real-figure case where only the gap bend clears.

### m2 (Minor): the retouch pass treats `backdrop` rects as obstacles, but `check` does not
- Evidence: `core.ts:317` passes `collectRectsWith(placed, placedDefinition)` unfiltered. `verifyWith` checks against `rects.filter(r => !r.backdrop)` (`lib/verify-core.ts:101`), and ADR D2 says "`collectRects(d)` の、`backdrop` でないもの".
- A candidate that runs over a backdrop picture is refused, although `check` would pass it. That is safe-side over-refusal, and adding the filter is an untested mutant (survives).
- Fix: filter `!r.backdrop` before the pass.

### m3 (Minor): after a failed auto-switch, the U1 advice suggests a step the pass has already proven futile
- Evidence: when `canAutoElbow` holds but no candidate clears (test "when no bend clears…"), the line stays straight and the message still says "route: 'elbow' with bend: 'auto' routes it around the title".
- Writing that runs R2 over the same 5 bends against the same rects. The pass already tried those 5, plus the gap bend, so it cannot clear. The test "…written auto keeps the loop fallback" shows exactly this on `blockedBands`.
- The fallback clause keeps the message from being false, but it costs the author one round trip.
- Fix: for an eligible line that did not switch, give the `loop-under` / `via` advice directly. This needs an ADR note, because D2 says "案内は U1 で直したもの".

### m4 (Minor): `laidOut.inventory` keeps the pre-retouch geometry of a switched line
- Evidence: `inventory` is built in `layout-core.ts:76`, before the pass, and `LaidOutDiagram.inventory` is public (`lib/types/index.ts:70`). The ADR acknowledges this (U4 §6).
- Rebuilding only the connector items needs no `widthOf`: `connectorInventory(connects, labelSize)` takes only connects and the label size.
- Fix: rebuild the connector items for the switched connects.

### m5 (Minor): the ADR text is stale after the U3 merge
- Evidence: U4 §7 says `./browser` measured 1,118,786 with a limit of 1,118,848, but `bundle-budget.json` is 1,119,424 and the measurement is 1,119,397 (I ran `pnpm bundle-size`).
- §7 does not mention that the per-part budgets grew 4–6.5 KB each.
- The status line lists U1 and U2 as implemented but not U3 (#521).
- Fix: update the numbers and the status after M1.

### n1 (nit): swimlane's internal flows also get the R2 re-pick
- Evidence: `lib/dsl/swimlane.ts:189` creates its flows with `bend: f.bend ?? 'auto'` and `trackGiven = false`, and they have no `under`, so `repickAuto` applies to them. R2 is described as being for a written `bend: 'auto'`.
- This is harmless, because only erroring figures change, but the doc or the guard should say so.

### n2 (nit): the auto note is glued to the English message with no space
- Evidence: the message reads `... by 26x17px（見出しを避けるため自動で折れ線にした）`.

## Checked and fine
- **C2 repro, invented wording** (Storefront / Harbor / Island / Inner zone / Pod set):
  - Unlabelled: ✓. `route: 'elbow'`, `bend: 'end'`, `autoRoute: 'elbow'`. The endpoints (328.8, 104) and (636.8, 240) are the same as the straight line's. In the rendered PNG the line goes around all three titles.
  - Labelled: the line switches. The only error left is `label "TCP" overlaps "group title "Island""` with the auto note. This matches D2: the label is fixed in U5.
- **Other outputs:**
  - PPTX: `bentConnector3` with `adj1` 95455, which is 294/308 and matches `bend: 'end'`.
  - HTML: an elbow `clip-path` polygon.
- **Golden:** the CI `golden (examples/out)` job passes. Locally, `golden:pptx` differs only in `icons` (font drift) plus 2 entries not in the manifest.
- **Budgets:** every U4 value equals ceil64 of the measurement recorded on its line. That includes the three-way `dsl/${name}` max, the compare and harvey re-measures, and the `125359 → 125376` assert. Locally, `pnpm bundle-size` passes (1,119,397 ≤ 1,119,424), and `pnpm build && node scripts/check-package-bundles.ts` exits 0.
- **Determinism and geometry:**
  - The pass is pure, candidates run in a fixed order, and the frame sort is stable.
  - The gap bend matches D2: the facing edge of the box, the facing edge of the outermost frame that holds only that end, the midpoint as a fraction of `from → to`, under 16 px dropped, and (0, 1) only.
- **Moved code:**
  - `routePoints`, `elbowPoints`, `placeElbowLabel` and `pathSegments` are byte-equivalent moves.
  - `connectSegmentHits` is shared by `checkConnects` and the pass.
  - The side-effects fixture and the `package.json` `sideEffects` list moved together (but see M1).
- **U1 advice:** apart from m3, the texts stay true. A written straight still advises elbow + auto, and a written fixed-bend elbow now advises `bend: 'auto'` with the `loop-under` fallback.
- **Privacy:** no real figure wording. The test uses the ADR's placeholder text, and the commits carry no labels.
- **CI:** all 5 checks pass (test 1–3/3, golden, ooxml-xsd).
- **Interference:** #522 (U6) also edits `bundle-budget.json`, `scripts/check-package-bundles.ts` and the ADR, so whichever merges second must re-measure.

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 5 / nit 2)
