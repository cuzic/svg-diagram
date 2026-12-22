# PR #628 review (Opus, round 1)

Target: feat/ref-in-figure @ a3e86331ad71107cd8d5fa9628275ea5d116a6fd

## Conclusion
The new `ref-in-figure` warning does what ADR 0111 now says: a `{ref:…}` written in a `.ts` figure (box text, caption, table cell, connect label, a shown title) is reported by `check`, and the same warning reaches `pptx-deck` as `slides[i].figure: [ref-in-figure] …`. Figures written as JSON in the deck (inline or a `.json` file) are replaced before they are checked, so they get no warning, which is correct. `accept` silences it, and `--format json` and `--explain` work. No Blocker or Major. The remaining points are small gaps in coverage and wording. converged: yes.

## Previous round
(round 1: none)

## Findings
### m1 (Minor): A `{ref:…}` in the diagram `title` when it is not shown, or in `desc`, goes into the SVG `<title>`/`<desc>` (the accessible name, and the PPTX alt text) with no warning.
- Evidence: ran `check` on `diagram({title: 'T {ref:b}'}).add(box({title: 'A'}))`. It prints ✓, and the built SVG has `<title id="svg-title">T {ref:b}`. With `desc: '{ref:b}'` it is also ✓. With `showTitle: true` it warns. `refInFigureFindings` (lib/document-findings.ts:46) only scans `d.bands`.
- Fix: also scan the diagram's `title`/`desc` (or the final defined title), or say in the ADR that these are out of scope.

### m2 (Minor): No test covers an unclosed `{ref:` in a figure.
- Evidence: I changed the regex at lib/document-findings.ts:47 from `/\{ref:[^{}]*\}?/` to `/\{ref:[^{}]*\}/`, so an unclosed `{ref:b` no longer warns. `test/deck-refs.test.ts` and `test/rule-locations.test.ts` still pass (87/87).
- Fix: add one case with `'参照 {ref:two'` to the new test in test/deck-refs.test.ts.

### m3 (Minor): The message and the rule doc say what is wrong but not how to fix it.
- Evidence: the message is `「{ref:b}」は置き換わらない（デッキの JSON の中だけ）`, and `check --explain ref-in-figure` gives only `図の中の {ref:} は置き換わらない` (lib/rules.ts:136). Nearby rules put the fix in parentheses, and none of these texts cite ADR 0111.
- Fix: add the fix to the RULE_DOCS entry, for example "(ADR 0111. Write the page in the figure, or move the reference to the slide's text in the deck JSON)".

### n1 (nit): Strings that are never drawn are scanned too, so a box `id: '{ref:x}'` triggers the warning.
- Evidence: ran `check` on `box({id: '{ref:x}', title: 'A'})` and got `[ref-in-figure] 「{ref:x}」…`. `sourceText` walks every string value. Such an id is very unlikely, and `accept` covers it.
- Fix: none needed; leave it as it is unless it comes up.

Not findings:
- CI: test (1/3) fails only on the `./browser` bundle budget (1174440 > 1174300 bytes, 140 over). That is an owner decision; no `node:*` import is added.
- Other open PRs (#562, #578, #579) also add entries to lib/rules.ts, schema/config.schema.json and the rule-location fixtures/tests. Expect textual conflicts only.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 1)
