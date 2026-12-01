# ADR 0088 review (Opus, round 1)

Target: `docs/adr-0088-arch-compare` @ 6afdfe731b2c7ee24f4635d55d229c0b491ce027 (base `origin/main` 2a1a63d8)

Scope: implementability of the decisions as written. The owner's choices (Q1–Q12) are taken as given and are not re-argued.

## Conclusion

The decisions are sound. As written, though, the three layout units (U4 C2 auto-elbow, U5 C4 label shift) and the colour/config parts of C1 (U2, U9) cannot be implemented without guessing, and two of those guesses would silently change diagrams that pass today. The ADR says such diagrams stay unchanged. A few factual claims about main are also wrong: when connects resolve, the existing `highlight` on the shared rating table, the reach of `a11y-nontext-contrast`, and the DSL defaults of `group()`. The compare cells (U3), the row limit (U8), the legend rule (U6) and U1 need only small precisions. Privacy is fine: every example is invented or generic vendor vocabulary. converged: no.

## Previous round

None (round 1).

## Findings

### M1 (Major): D2 assumes that group titles are known when a connect is resolved, and that the overlap is judged the same way `check` judges it. Neither is true on main.
- Evidence: a connect without `via` whose anchors already exist is resolved **immediately, during layout** (`lib/layout-connect.ts:317-320`). `resolveConnect` gets only `anchors` and `frames` (`:203`). `frames` holds only frame rectangles, never titles, and is passed only to deferred connects (`lib/layout-core.ts:158-160`). The immediate call passes no frames at all (`lib/layout-connect.ts:320`). So "見出しの矩形は、connect を解く時点で `laidOut` の caption から読める（`via` が枠を読むのと同じ、配置の後の解決）" describes the `via` path only. For an immediate connect, a title of a group laid out *later* is not in `ctx.laidOut` yet. `check` judges the overlap with `isOwnEndpoint` (own ids, `holds`, `fromArea`/`toArea`, `fromVia`/`toVia`), drops `backdrop` rects, and allows 0.5px (`lib/verify-connect-geometry.ts:18-33`, `lib/verify-core.ts:102`). If layout uses any other predicate, either a line that passes today gets switched (the diagram changes, breaking "1 バイトも変わらない") or a line that fails today stays straight (C2 is not fixed).
- Fix: state where the title rects come from (for example, `ctx.laidOut` captions with `role: 'title'` at resolve time, or always defer a straight connect that has a title in its bounding box). Say that the switch trigger reuses verify's own-endpoint and `backdrop` predicate as one shared function. State the known limit: a title laid out after an immediate connect is not seen, and that case stays a `check` error.

### M2 (Major): D2 does not say what happens when the auto elbow also fails, which connects qualify, or what the new "frame gap" candidate is.
- Evidence: today `bend: 'auto'` falls back to `cands[0]` (bend `'end'`) when no candidate is clear (`lib/layout-connect.ts:238`). Under D2, a user who wrote a plain `connect()` would then get "path overlaps …" about an elbow they never wrote, with a hint for straight lines. The ADR also does not limit the switch by connect kind. Straight connects include `annot` (bracket/callout), `fan` (branch), `under` (swimlane), `plumb` (versus), `chip`, and top/bottom sides. The candidate "2 つの端の間の、枠と枠のすき間" is undefined for nested frames (`c` sits in three frames), for frames that hold both ends, and for vertical-first elbows (top/bottom sides).
- Fix: specify the fallback. Recommended: keep the straight line when no candidate is clear, so today's error and its improved U1 hint are unchanged, and only a fully clear elbow replaces it. Restrict the switch to plain `connect()` with left/right sides, or name what happens for top/bottom. Define the gap candidate as a formula: the midpoint between the end box's outer edge and the outermost frame that holds the other end but not this one, converted to a `bend` fraction, and skipped when that interval is under N px. Record the switch on `LaidOutConnect` (for example `autoRoute: true`) so messages can say the elbow was chosen automatically.

### M3 (Major): Putting the new candidate *first* in `bend: 'auto'` changes diagrams that pass today, which contradicts U4's "golden 変わらない" and the compatibility promise.
- Evidence: D2 says "候補…に「2 つの端の間の、枠と枠のすき間」を先に足す". `bend: 'auto'` is a public option (`lib/dsl/connect.ts:8`, `skills/svg-diagram/references/immunity.md:21`, `freeform.md`, `test/connect-via-group.test.ts`). An explicit `bend: 'auto'` whose `'end'` candidate is clear today would move its middle leg. Adding group titles as obstacles is safe, because it only affects paths that `check` already rejects. Reordering is not safe.
- Fix: append the gap candidate after `'end' 'start' 0.5 0.25 0.75`. If it must go first, use it first only for the implicit switch (D2), never for a written `bend: 'auto'`.

### M4 (Major): D3's search ("折れ線のチップがすでにしている探し方") tests the anchor rects, but `check` tests the whole cell. As written, it would not fix C4.
- Evidence: the anchor of a top-icon `node()` is its icon (`lib/layout-util.ts:52-55`, registered at `lib/layout-core.ts:113`). The chip search tests `fromVia ?? fromRect` and `toVia ?? toRect`, which are those anchors (`lib/layout-connect.ts:273-274`). The C4 failure is an overlap with the **cell** (`lib/verify-connect-geometry.ts:22-27`), which is exactly the area the anchor leaves out. Two other gaps: positions near the arrowhead can trip the label-hides-arrow check (`hidesArrow`, `lib/connect-rules.ts:42`, used in `lib/verify-connect-label.ts`), and the ADR says nothing about writing the chosen `t` back. `connectRoom()` and the U1 hint read `c.labelAt` (`lib/connect-rules.ts:100`), so leaving the old value there makes the hint and the cover check compute from a position the label is not at. "ほかの物" is also undefined: other boxes, titles, other labels.
- Fix: say that the search tests the laid-out cell rects of both ends, plus the same obstacle set and predicate as `checkConnects`, and rejects positions where `hidesArrow` holds. Give the range and step (for example `t` ∈ [0.1, 0.9] in 0.1 steps, nearer 0.5 first, ties toward the source). Write the chosen `t` into `LaidOutConnect.labelAt`. When nothing clears, keep the original position, so today's error with the U1 hint still applies.

### M5 (Major): "`labelAt` を折れ線にも効かせる" moves every existing elbow label, because `labelAt` is never absent on the band.
- Evidence: `lib/dsl/defaults.ts:38` fills `labelAt: opts.labelAt ?? 0.5`, and `ConnectBand.labelAt` is a required `number` (`lib/types/containers.ts:269`). The elbow branch can't tell "written 0.5" from "default". If it honours `labelAt` as a fraction of the path, every elbow label leaves its first-leg midpoint (`lib/layout-connect.ts:249-256`), and goldens move. That contradicts U5's own note ("今の位置で何かに重なるときだけ"). D3 also leaves open whether a *written* `labelAt` that overlaps is overridden. D2 treats a written `route` as sacred, so D3 needs to state the same rule either way.
- Fix: keep `labelAt` unset when it is not written (or add `labelAtWritten`, the same device as D2's "書かなかった"). Apply it to elbows only when written. State whether a written but overlapping `labelAt` is respected (recommended: respected, error as today) or overridden.

### M6 (Major): D5 ignores that the table `compare()` shares already has `highlight`, with a different type and look, used by `harvey()`.
- Evidence: `RatingTable.highlight?: string[]` with bold column heads and an accent fill at 0.08 plus a 2px stroke (`lib/charts-rating-table.ts:16,32,61`). `harvey()` exposes it as `highlight?: readonly string[]`, column names only, validated (`lib/charts-harvey.ts:20,53`), and the spec allows up to 3 (`lib/spec-parts/harvey.ts:16`). D5 defines `compare`'s `highlight` as a single name *or number*, drawn with a 2.5px frame and a "推奨" badge. That gives two meanings of one option name on sibling charts. If the shared drawing changes, harvey goldens move. If a second drawing is added, the ADR should say so. The badge's placement also changes `headH` (`:51`), and that is unspecified: inside the header band? over all columns? when the label is wider than `colW`? The number form is also unspecified: 0- or 1-based? accepted in JSON?
- Fix: decide in the ADR whether the shape is the same as harvey's (`highlight: string[]`, names) or a single value. Decide whether the badge and 2.5px frame apply to harvey too: if so, list the golden change; if not, use a separate flag on `RatingTable`. Specify the badge geometry (an extra header line of height `lh`, centred, wrap or error when wider than `colW - 16`, length limit for `highlightLabel`) and the index base.

### M7 (Major): D1's `#rrggbb` stroke and its dark pair are not specified against how tone colours actually reach emit, lint and dark mode, and the claimed contrast check does not cover groups.
- Evidence: allowed tone colours and light→dark pairs come from one `ToneEnv`, built once from the diagram's `tones` (`lib/tokens.ts:133-160`) and written to the root as `data-tone-colors` for the lint (`lib/emit-svg-core.ts:80`). Dark mode recolours the **whole SVG** by hex pairs (`lib/tokens.ts:28-31`). A per-group `stroke: {light, dark}` therefore has to be collected from the band tree into that env before emit and verify. The ADR does not cover: two groups with the same light hex and different dark hexes; a light hex that is a built-in token, which `checkTones` already rejects when it has a dark pair (`lib/tokens.ts:163`); or a hex that also appears in a `raw()` and would be recoloured with it. `a11y-nontext-contrast` today looks only at `box` bands' tones (`lib/legacy-core.ts:160-171`), so "書かなければ…`a11y-nontext-contrast` が背景との差を検査する" is new work, not existing behaviour.
- Fix: specify that U2 walks the groups into the `ToneEnv` (colours plus pairs) and give the conflict errors. Extend `a11y-nontext-contrast` to group strokes, in light and in the dark/auto paint, and list that in U2's work and tests.

### M8 (Major): The precedence "group に直接書いた値が勝つ" (frameStyles, U9) cannot be implemented on main, because `group()` fills defaults at DSL time.
- Evidence: `lib/dsl/group.ts:15` writes `tone: opts.tone ?? 'muted'` and a `dashed` default. `:13` derives the title tone from `opts.tone` at the same time. `.svg-diagram.json` is read on the Node side, after the DSL has run. So a frameStyle's `tone`/`dashed` cannot be told apart from a default, and a frameStyle `tone: 'accent'` would not turn the title accent the way a written one does. The ADR also does not say what `frameStyle: 'x'` does where no config exists (`./browser`, MCP `render_diagram`) or when the name is unknown. Two definitions of `group` exist: `lib/dsl/group.ts` and `lib/bands/group.ts` (ADR 0080).
- Fix: keep the written options on the band (unset stays unset), resolve frameStyle before the defaults are applied (in the pipeline, with the title tone derived afterwards), and specify the errors for an unknown name and for a missing config, with the browser/MCP behaviour.

### M9 (Major): Units after U1 have no acceptance criteria, and U4 by itself cannot clear the labelled C2 row.
- Evidence: only U1 names its tests ("上の 2 つの表の ✗ の行"). In the C2 table the labelled `bend: 'auto'` row fails on the label riding the short first leg (`lib/layout-connect.ts:254`), and that is fixed only by U5. A U4 implementation can therefore be done and still leave row 1 of the C2 table (the default straight connect, with its label) failing. Nothing says which result counts as done.
- Fix: for each unit, list the repro rows that must flip to ✓, the rows that must stay byte-identical (all goldens plus the existing `bend: 'auto'` / `labelAt` tests), and the new tests (U2: dark pair, allowed colour, contrast; U3: TS + JSON + alt; U6: positive and negative legend pairs; U7: the name check, the badge, harvey unchanged or changed as decided). State that the labelled C2 case is accepted at U5, not U4.

### m1 (Minor): U1's new hint needs to know that the overlapped rect is a group title, and when the gap is "already enough".
- Evidence: `CheckRect` has no kind (`lib/types/verdicts.ts:33`). `widenHint` always uses `connectRoom` (`lib/verify-connect-geometry.ts:49`).
- Fix: add a marker on title rects in `collectRects`, and define "already enough": the gap between the two cells ≥ `connectRoom`.

### m2 (Minor): The D4 API shapes are incomplete.
- Evidence: `CompareCell` excludes `'-'` at the type level (`lib/charts-compare.ts:14`), so `['-', note]` does not type-check today. `CompareSpec.cells` has `mark: CellMark` (`:19`). `compareTexts` indexes `CELL_MARKS[c.mark]` (`:57`) and `compareAlt` does the same (`:50`), so both break on a note-only cell. The spec description (`lib/spec-parts/compare.ts:9,15`) and the check (`:29-30`) state the old meaning. `['-', '']` and `{mark: '-', note: ''}` are undefined.
- Fix: specify the new `CompareCell`/`CompareSpec` shapes (for example `mark: CellMark | null` for a note-only cell). Say that an empty note is an error or the same as `null`. List the description, check and types tests (`test/types/*`) to update.

### m3 (Minor): D6 misses half of the spec limit.
- Evidence: the 12 appears in `rows` (`lib/spec-parts/compare.ts:12`) and in `cells` (`:17`, not `:16`), and in the message at `lib/charts-compare.ts:25`. U8 does not list `pnpm schema`.
- Fix: change all three and regenerate the schema in U8.

### m4 (Minor): D7 does not define what "drawn the same" means.
- Evidence: legend swatches also differ by shape (hex polygon vs rect), `double`, `mark` (stroke 3.5 vs 2.5) and line kinds (`lib/emit-legend.ts:22-52`). Under `appearance: 'auto'` there are two paints.
- Fix: define the key as (shape, fill, stroke, stroke-width, dashed, double) after paint, checked in both light and dark for `auto`. Box items only. Add the rule to `lib/rules.ts` and `test/fixtures/rule-locations.ts`.

### m5 (Minor): The D1 `stroke`/`icon` details are open.
- Evidence: `stroke` by tone name has no meaning when the tone's stroke is `null` (`solid`, `lib/tokens.ts:121`). A dimmed frame forces `muted` (`lib/emit-box-frame.ts:16`). The title is a caption laid out with the full `cw - 2*gp` width, and its `inkBox` is the text only (`lib/layout-group.ts:40-43`). `groupFrameXml` takes a tone, not a colour (`lib/pptx/shapes.ts:39`).
- Fix: specify the icon size (role-based, not "20px 前後"), its colour (title tone ink; fixed-colour icons as-is), the reduced wrap width, an `inkBox` that includes the icon, the line it sits on for multi-line titles, `titleAlign: 'right'`, the unknown-icon error, what dimming does to a custom stroke, and errors for `stroke`/`icon` with `frame: false`. Pass the colour through `groupFrameXml`.

### m6 (Minor): U5's table cell says golden "変わりうる", while its own note says passing diagrams do not move.
- Fix: make the table say "変わらない (if M4/M5 are followed)".

### m7 (Minor): Interference with open PRs is not mentioned.
- Evidence: #518 touches `lib/icon-svg.ts`, `lib/rules.ts`, `schema/config.schema.json` and the browser bundle, which shifts the 1,606-byte baseline. #372 touches `lib/charts-compare.ts` and `lib/charts-rating-table.ts`. If #372 lands, "A1〜A3 は SVG に出れば PPTX にも出る" stops being true for the note-only cell, the highlight and the badge.
- Fix: note the order: rebase U2/U6/U9 after #518, and add A1/A2 to the native table if #372 lands first.

### m8 (Minor): The budget rule is loose.
- Evidence: the unit estimates add up to about 3.7–5.0 KB, while Q11 says 4–6 KB. "実測の増分だけ" with zero margin makes any concurrent PR to `./browser` (for example #518) fail CI after either merges.
- Fix: measure after merging main into the unit branch, and set `bundle-budget.json` to the measured size rounded up (for example to 64 B), in the same PR.

### n1 (nit): Line references drift slightly.
- `lib/verify-gray-tones.ts:38`: the equal-fill skip is at `:40`. `lib/types/containers.ts:243`: the `labelAt` is at `:242`. `lib/layout-group-row.ts:43-48`: the fill plan is at `:45-49`. The rest of the spot-checked references are correct: `layout-connect.ts:60-74, 227-239, 232, 250-255, 280`; `verify-connect-geometry.ts:22-27`; `layout-util.ts:98-100`; `emit-group.ts:6-9`; `emit-box-frame.ts:14-20`; `pptx/group-band.ts:7-11`; `pptx/box-band.ts:23`; `pptx/bands.ts:27`; `charts-compare.ts:25,35,46`; `charts-rating-table.ts:75`; `charts-harvey.ts:29`; `tokens.ts:115-116`; and the bundle size of 1,110,458 / 1,112,064, which I re-measured.

## Verdict
converged: no (Blocker 0 / Major 9 / Minor 8 / nit 1)
