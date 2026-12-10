# PR #579 review (Opus, round 1)

Target: feat/stock-phrases @ 918602a7deab9e3fba9907ca4ed1a95f45649410

## Conclusion
The matcher, the `lang` plumbing and the template-text exclusion behave as Issue #577 and the task-spec answers require: every boundary case I tried (kanji tail, Latin/digit/hyphen boundary, `lang` override, per-text inference, grouping into one finding, Lean Canvas default heading vs. authored heading, default vs. authored legend wording) gives the specified result, CLI `check --format text|json|github|sarif` reports the rule as info/note with `related`, golden is unchanged and CI is green. Not converged: the deck / Worker layout path (`prepareSpecLayout`, used by `pptx-deck`, `render_deck` and the deck renderer) carries the new `lang` and legend wiring with no test (a mutant that drops it passes the whole suite), and clean-room step 3 of the ADR (measure and report the overlap with [J]'s list in the PR description) has not been done.

## Previous round
none

## Findings

### M1 (Major): The deck / Worker layout path's `lang` and default-legend wiring has no test; dropping it passes the suite.
- Evidence (ran): in `lib/spec-selective.ts:189` I replaced `...withSpecLanguage(doc.lang, specFindings(terms))` with `...specFindings(terms)`. `node --test test/stock-phrase-rules.test.ts` still passes 9/9, and no other test mentions the rule (`grep -rl stock-phrase test/` finds only this file and the rule-location fixtures). With the mutant, a scratch harness that calls `prepareSpecLayout` on `{lang: 'en', parts: [steps: 画期的な仕組み, Unlock value]}` reports both `画期的な` and `unlock value`. The real code reports only `unlock value`, so the behaviour is right now but nothing guards it. The same applies to `addAutoLegend` at `lib/spec-selective.ts:185`/`:188`. The only tests use `renderSpec` and `specToDiagram`. `prepareSpecLayout` is what `lib/deck-render-spec.ts:27` and `lib/pptx-selective-edge.ts:19` (the `render_deck` / `pptx-deck` figure path) call.
- Fix: add a row to the `lang` table test (and one to the legend test) that goes through `prepareSpecLayout(...)(measure)` and asserts on `verdict.findings`.

### M2 (Major): Clean-room step 3 of ADR 0095 ("出どころとライセンス") is not done: the PR description does not report how far the phrase list overlaps [J]'s list.
- Evidence (read): ADR `docs/adr/0095-slide-writing-rules.md:63` says "PR のレビューで、[J] の一覧と語が重なる割合を測り、PR の説明に書く。重なる語は、ほかの出どころがあるものだけを残す". The PR body (sections ADR 0095 の実装 / 検査 / 変異 / review.md のコマンド / バンドル / Open questions) does not mention overlap or [J]. Step 2 is met: every entry in `lib/stock-phrases.ts` has a non-[J] `source`. So any overlap would only need to be recorded, not removed, but the ADR makes recording it the gate. I was told not to read the [J] material, so I could not take the measurement myself.
- Fix: have someone who may read [J] count the overlap of the 29 phrases (and the D18 review-heading list) against [J], and add the count to the PR description before merge.

### m1 (Minor): Phrases split by a manual line break or doubled space are missed.
- Evidence (ran): `box({title: 'in order\nto ship'})` and `'in  order to'` give no finding. `'in order to ship'` gives one. Diagram labels often contain explicit `\n`, and the same happens to `まず\n最初に`. Patterns are built verbatim at `lib/stock-phrase-rules.ts:32`.
- Fix: normalise `\s+` to a single space (and drop `\n` between kana/kanji) before matching, or build the patterns with `\s+` between words.

### m2 (Minor): `one-stop-shop` (hyphen on both sides) is not matched.
- Evidence (ran): `one-stop-shop` gives no finding. The alias at `lib/stock-phrase-rules.ts:21` is `one[- ]stop shop`. The list's falsePositives note treats hyphen and no hyphen as the same phrase, and the all-hyphen form is common.
- Fix: `one[- ]stop[- ]shop`.

### m3 (Minor): `templateLegendKeys` (the full-spec, `lang: 'en'` legend exclusion) and the canvas `labels` cells' `templateText` have no test. Removing either passes the suite.
- Evidence (read): `lib/spec.ts:112` and `lib/compose/canvas.ts:253`. The legend test covers the DSL and `renderSpec` paths with an injected `autoLegend`. No English default legend label or canvas label cell contains a listed phrase today, so behaviour cannot change yet, but the wiring is unguarded.
- Fix: a unit test that checks `specToDiagram({lang: 'en', legend: 'auto', ...}).templateLegendKeys` and that a canvas label box carries `templateText`.

### m4 (Minor): review.md step 1 tells readers to run `svg-diagram check --strict <ソース>`, but `check` rejects JSON specs, which the same document lists as a source.
- Evidence (ran): `svg-diagram check --format json s1.json` exits 2 with "図のソース（.ts / .mjs）ではない". `skills/svg-diagram/references/review.md:8` and the "渡さないもの: ソース（.ts・JSON spec）" line both treat JSON specs as a source.
- Fix: say that a JSON spec is checked through its render path (`svg-diagram spec` / MCP `check_diagram`), or limit step 1 to `.ts` sources.

### m5 (Minor): Overlaps with the parallel PRs #578 and #576 will conflict.
- Evidence (read): #578 also exports `locatedTexts` from `lib/term-rules.ts` and edits `lib/rules.ts`, `lib/legacy-core.ts`, `lib/spec-selective.ts` (the same `specFindings` / accept-hint lines), `bundle-budget.json`, `scripts/check-package-bundles.ts`, `test/rule-locations.test.ts` and the fixture. #576 edits `scripts/check-package-bundles.ts`. The bundle limits were measured with this PR alone, so whichever PR merges second will exceed them.
- Fix: merge one at a time and re-measure the limits after each merge, as the owner decision already allows.

### n1 (nit): Most of the 16 KB growth in the Node/Edge spec entries is the unused `source`/`category` text in `STOCK_PHRASES`.
- Evidence (read): `lib/stock-phrases.ts` is 10.6 KB. Only `phrase`, `lang` and `instead` are read at runtime (`lib/stock-phrase-rules.ts`). "Selected table spec" goes from 124,544 to 140,480 bytes.
- Fix: optional. Keep the citations in a type-only or test-only module if the budget matters later. The Issue asked for the fields in the array, so this is not a defect.

### n2 (nit): The budget lines in `scripts/check-package-bundles.ts` got new numbers, but their trailing comments still give the old "measured" figures and do not cite this raise.
- Fix: append `-> N (measured M, ADR 0095 D8, owner OK 2026-12-10)` as earlier raises did.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 5 / nit 2)
