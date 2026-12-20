# PR #638 review (Opus, round 1)

Target: fix/wrap-long-words @ 8c256708cf2bcad6bde369f98c7fda2fd1318d03

## Conclusion
The D1 break (symbols, then graphemes, word starts its own line) and the `widthOf` sum path hold up: 60k random wraps (spaces, `\n`, glue spans, runs of kinsoku marks and opening brackets, ZWJ emoji, zero-width atoms, widths down to 0) lost or duplicated no character, never looped, and only went past the width in the described one-character-plus-marks case. The `widthOf` error text is unchanged. Three paths still give a wrong figure, though. `pushOut` carries white space to the start of the next line, so a closing mark starts a line (D2). The chevron's new `word` measure counts kanji and katakana runs that the wrap was always allowed to break, so valid chevrons now throw. Vertical wordart still hangs a run of marks past the column. converged: no.

## Previous round
none

## Findings
### M1 (Major): `pushOut` walks back over closing marks onto a white-space unit and carries it, so the next line starts with a space and a closing mark (D2 violated, line shifted)
- Evidence: lib/wrap.ts:150-163. `b` stops on the white-space unit (it is not in `CANNOT_START_LINE`) and `b > 0` splices from it. I ran `wrapAtoms(splitAtoms('（ 任意 ）。'), {maxWidth: 60, w10})` and got `["（ 任意", " ）。"]` (main: `["（ 任意 ）。"]`). `'値は 100 ）。'` at 70 gives `["値は","100）。"]`, where the space between the words is lost. A real build of a box body `設定の値 （ 任意 ）。` at width 110 emits `<text ...> ）。</text>` and passes. The fuzz also produced `" ッー"`, `" 、、」"`, `" ）ー"` as line starts in all three modes.
- Fix: when the walk back reaches a white-space unit, treat it as the break point: drop the space and carry only the marks with the non-space unit before it. Or push out the unit before the space, as the bracket loop already skips spaces. Add a test with a space before a closing mark.

### M2 (Major): the chevron's `word` (via `longestUnitWidth`) counts a kanji or katakana run as an unbreakable word, so a long compound that main wrapped per character now throws with `rows`/`perRow` and is flagged "wider than its arrow" otherwise
- Evidence: lib/flow-layout-core.ts:78 (`longestUnitWidth(..., this.mode)` glues script runs in phrase/bunsetsu), lib/flow-chevron.ts:35,80. I ran 4 steps with the first label `顧客情報管理基盤刷新計画策定`, width 500, phrase. PR: `{perRow: 4}` and `{rows: 1}` throw `chevron(): 1 番目のステップが矢羽根に収まらない`, and `{}` sets `wide=[1]` (warn). Main: all three are OK with no `wide`. `wrapStyledAtoms` breaks such a run per character when it is wider than the line, so the label fits. Under `rows: 'auto'`, the `extra` count also pushes toward more rows than needed.
- Fix: measure only the units the wrap keeps whole (Latin words and glue spans), e.g. `longestUnitWidth(splitAtoms(text), atomWidth, 'char')`, and add a chevron test with a long kanji/katakana label and `perRow`.

### M3 (Major): vertical wordart still hangs a closing mark past the column when the cell before it is also a mark, against D2 ("ぶら下げ … すべての部品でやめる。縦書きの wordart … も含む"; horizontal goes further back)
- Evidence: lib/wordart-vertical.ts:96. I ran `verticalColumns('あいう。」かき', 10, 400, w10, {limit: 40})` and the first column has len 50 > limit 40 (same as main). The horizontal wrap of the same case (`'これは。」と言った'`) sends `は。」` on. The PR body describes this behaviour, but it is not among the open points for the owner, and the ADR has no such exception.
- Fix: carry the whole run of marks plus the cell before it (lift `MAX_CARRY` for a run of marks) and hang only when the column is one cell, or list it for the owner as an explicit D2 exception.

### m1 (Minor): the `text-mid-word-break` exemption reports a D1 break whose last piece is one letter followed by a space or any mark, not only the D2 "one letter sent with a mark" case
- Evidence: lib/text-rules.ts:48. `wrap('abcdefghi jk', 80)` gives `["abcdefgh","i jk"]`, and `midWordBreaks` reports `abcdefghi`. `'abcdefghi。'` gives `["abcdefgh","i。"]` (a plain D1 break, not a D2 send) and is also reported. ADR D1 says the break of a word wider than the line is not reported.
- Fix: only keep reporting when the right line is exactly one letter followed by a `CANNOT_START_LINE` mark (e.g. `/^[A-Za-z0-9][、。，．・：；！？」』）〕】〉》]+$/`), and add the two cases above as tests.

### m2 (Minor): a run of opening brackets is spread one per line: `'（（（（（（あ'` at 30 gives `["（","（","（","（","（（あ"]` (main: 3 lines)
- Evidence: lib/wrap.ts `bracketsOut` (around line 176) carries all trailing brackets but leaves one each time, and the next bracket overflows again.
- Fix: when the carry plus the unit does not fit either, keep the brackets on the current line (or carry only the last one). This input is unlikely in real use, so a test is enough.

### n1 (nit): the `measureHardWidth` doc comment still says a line may run past the edge because of "kinsoku, an opening bracket pulled down"; D2 removed both
- Evidence: lib/cloud.ts:42.
- Fix: drop that clause.

Not findings: the `widthOf` sum path keeps the old message (`svg-diagram: expected renderBands: width was not measured for "…", got undefined`) for an unmeasured single grapheme or empty text. `test/spec-selective.test.ts` still passes. The changed test files (wrap*, text-rules, wordart*, chevron-rows, comic*, cloud*, table-badges, spec-selective) pass. Overlap with other open PRs: #562 (lib/core.ts, lib/charts-base.ts, lib/tree.ts, lib/types/core.ts) and #579 (lib/types/core.ts) touch the same files in other hunks, so the merge needs checking but there is no clash in public names.

## Verdict
converged: no (Blocker 0 / Major 3 / Minor 2 / nit 1)
