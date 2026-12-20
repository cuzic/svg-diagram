# PR #638 review (Opus, round 2)

Target: fix/wrap-long-words @ 152a5d10b3fa668c06c6e096c9553dd2c795fddd (round-1 fixes in a55e16eb)

## Conclusion
The round-1 fixes mostly hold. No line starts with white space any more, the chevron accepts long kanji labels again, `text-mid-word-break` no longer reports a word broken before a space, and a line of opening brackets keeps them. Random wraps (spaces, glue, emoji, runs of marks and brackets, widths 0 to 115, all three modes) lost or duplicated no character and never looped. But two paths still give a wrong figure. When the line is a single unit, the wrap sends that unit's last atom even when the atom is itself a mark that may not start a line. So `サーバー。` in a 4-character column becomes `サーバ` / `ー。`. This has been in the PR since round 1, and the round-1 fix extended it to lines that start with an opening bracket. The new vertical carry also leaves an opening bracket at the end of a column: `暗号（キー）` with a 5-cell limit becomes `暗号（` / `キー）`. converged: no.

## Previous round
| Finding | Status | Note |
|---|---|---|
| M1 `pushOut` carries white space to the line start | Resolved (in part) | No line starts with white space in the fuzz. `'（ 任意 ）。'` at 60 gives `['（ 任', '意 ）。']`. The space before the mark is still dropped inside the line: `'値は 100 ）。'` at 70 gives `['値は', '100）。']` (see m2). The changed fallback causes M1 below. |
| M2 chevron `word` counts kanji/katakana runs | Resolved | `顧客情報管理基盤刷新計画策定` with `{}`, `{perRow: 4}` and `{rows: 1}` at width 500 renders, as on main. Latin words wider than the arrow still throw with `rows`/`perRow`, as on main. |
| M3 vertical wordart hangs a run of marks | Partly resolved | `'あいう。」かき'` (size 10, limit 40) no longer hangs. When the run is longer than the column, only one cell hangs and the rest starts a new column (m1). The new carry also leaves an opening bracket at the column end (M2). |
| m1 `text-mid-word-break` exemption too wide | Resolved | `'abcdefghi jk'` at 80 is no longer reported. `'abcdefghi。'` still is, but a check that sees only the lines cannot tell it from the D2 send `'abcdefgh）'`, and the ADR keeps "one letter and marks" reported. That matches the ADR. |
| m2 brackets spread one per line | Resolved | `'（（（（（（あ'` at 30 gives `['（（（', '（（（', 'あ']`. |
| n1 cloud.ts comment | Resolved | |

## Findings
### M1 (Major): when the line is one unit, `pushOut` sends that unit's last atom even when it is a mark that may not start a line, so a line starts with `ー` (D2 violated). The round-1 fix extended this to lines that start with an opening bracket.
- Evidence: lib/wrap.ts:166 (`if (end - from >= 2) { const at = end - 1; ... }`). With 10px per character, phrase mode:
  - `'サーバー。'` at 40 gives `['サーバ', 'ー。']`. Bunsetsu mode gives the same. Main gives `['サーバー。']` (hung). Char mode gives the correct `['サー', 'バー。']`.
  - `'ユーザー）'` at 40 gives `['ユーザ', 'ー）']`. `'メモリー、'` at 40 gives `['メモリ', 'ー、']`.
  - New with a55e16eb: `'（サーバー）'` at 50 gives `['（サーバ', 'ー）']` (e1c88959: `['（', 'サーバー）']`). `'設定（サーバー）。'` at 60 gives `['設定', '（サーバ', 'ー）。']`. `'あ「ター。'` at 20 gives `['あ', '「タ', 'ー。']`.
  - A katakana word ending in a long vowel, followed by a closing mark, in a narrow cell is common input. The figure starts a line with `ー`, and `text-mid-word-break` fires on top of it.
- Fix: in the "unit b is the line" branch, step `at` back while `cur[at]` is in `CANNOT_START_LINE` (keeping `at > from`). If no atom is left on the line, fall back to the one-character keep (hang). Add `'サーバー。'` at 40 and `'（サーバー）'` at 50 to `test/wrap-long-words.test.ts`.

### M2 (Major): the new vertical carry of a run of marks leaves an opening bracket at the end of the previous column
- Evidence: lib/wordart-vertical.ts:100-102. `cells.slice(0, k - 1)` is pushed as a column without the `NOT_LAST` check that the ordinary carry (line 108) does. With `verticalColumns(text, 20, 700, rough, {limit})`:
  - `'暗号（キー）'` with limit 100 (5 cells) gives `['暗号（', 'キー）']`. e1c88959 gives one hung column. The horizontal wrap gives `['暗号', '（キー）']`.
  - `'字（漢ッ」'` with limit 80 gives `['字（', '漢ッ」']`.
  - `'い。「「ッ。」。カ字う'` with limit 100 gives `['い。「', '「ッ。」。', …]`, which splits a pair of brackets.
- Fix: before moving the run, also take the trailing `NOT_LAST` cells of `cells.slice(0, k - 1)` along when the result still fits (`'暗号' / '（キー）'`). Otherwise keep the old hang. Add `'暗号（キー）'` to the "kinsoku hold in the corners" test.

### m1 (Minor): vertical, a run of marks longer than the column hangs one cell, and the rest starts the next column with a mark
- Evidence: lib/wordart-vertical.ts:103,108. `'あい」」」'` with limit 40 (2 cells) gives `['あ', 'い', '」」」']`. The horizontal wrap at 20 gives `['あ', 'い」」」']`, which is what the round-1 fix commit message says the vertical code now does. `'タ」。ッ…'` with limit 40 gives `['タ', '」。ッ', …]`. `'（カ」ーい'` with limit 40 gives `['（カ」', 'ーい']`. Main and e1c88959 behave the same, so this is not a regression. But the described rule ("hangs otherwise") holds only for one cell.
- Fix: when the run with the cell before it does not fit, hang the whole run on that cell (as the horizontal wrap keeps `い」」」`), or state the limit in the comment and the test.

### m2 (Minor): `pushOut` drops a space that stands before a closing mark, so the carried line reads differently from the source
- Evidence: lib/wrap.ts:151 removes the trailing white space before walking back. `'値は 100 ）。'` at 70 gives `['値は', '100）。']`, and `'word ）。'` at 40 gives `['wor', 'd）。']`. The source has a space between the word and `）`. This was in the round-1 M1 evidence and was not addressed.
- Fix: when the units carried include the space, keep it in the carry (it is inside the new line, not at its start). Or record it as intended in the test.

### m3 (Minor): an opening bracket placed before a word that only just fits runs past the line by the bracket
- Evidence: `'タ「bc'` at 25 gives `['タ', '「bc']` (30 px). `'あ「タカ'` at 20 gives `['あ', '「タカ']`. `'a（ .a'` at 25 gives `['a', '（.a']`. Main gives the same, so this is not a regression. ADR D2 says the next line "is wrapped from the start, bracket included", and this case is not among its exceptions. The vertical code accepts the same overrun in a comment (line 120). U2's D3 would report it as a problem.
- Fix: list it as an accepted exception in the ADR or the PR body (an unavoidable overrun, like one character with marks), or break the bracketed unit by D1 when bracket plus unit is wider than the line.

Not findings: tests in `wrap-long-words`, `wordart-vertical` and `chevron-rows` pass (38/38). `examples/out` is unchanged by a55e16eb, and the golden CI job passes on the head. Random horizontal wraps without `\n` showed no character lost or duplicated, no loop, no line starting with white space, and no width overrun beyond one character with marks and the bracket case in m3. In about 40k random vertical inputs (limits of 1 to 5 cells), no character was lost and nothing threw unexpectedly. I did not read the `test (1/3)` CI failure log (not yet available when this was written); the PR body expects the bundle check to fail.

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 3 / nit 0)
