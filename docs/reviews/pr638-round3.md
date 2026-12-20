# PR #638 review (Opus, round 3)

Target: fix/wrap-long-words @ 2d7240881a6a573ba29d828bed089411bcc5f1af (round-2 fixes in 2d724088)

## Conclusion
The round-2 fixes hold for the cases they name. `サーバー。` at 40 now gives `['サー', 'バー。']`, `（サーバー）` at 50 gives `['（サー', 'バー）']`, and the vertical `暗号（キー）` gives `['暗号', '（キー）']`. The vertical fuzz no longer finds a column that ends with an opening bracket (180 such columns in 40k inputs at be8c71e8, 0 now). The space before a closing mark comes back: `'値は 100 ）。'` at 60 gives `['値は', '100 ）。']`. Random wraps lost, duplicated or invented no character, put no stale white space anywhere, and never looped. Three smaller gaps remain. The step-back in `pushOut` stops one atom short, so a unit of two atoms still sends `ー` alone: `キー。` at 20 gives `キ` / `ー。`. The restored space can make the carried line wider than the line. And with `breakLong: false` (the charts) a katakana run is still cut to avoid a hang, while a Latin word is kept whole. None of these is a Blocker or a Major. converged: yes.

## Previous round
| Finding | Status | Note |
|---|---|---|
| M1 `pushOut` sends a last atom that may not start a line | Partly resolved | Fixed for units of three or more atoms: `'サーバー。'`@40, `'ユーザー）'`@40, `'（サーバー）'`@50 and `'設定（サーバー）。'`@60 no longer start a line with `ー`. The loop stops at `from + 1`, so a unit of two atoms still sends its mark (m1 below). `'あ「ター。'`@20 still gives `['あ', '「タ', 'ー。']`. |
| M2 vertical carry leaves an opening bracket at the column end | Resolved | `'暗号（キー）'`@100 gives `['暗号', '（キー）']`. `'字（漢ッ」'`@80 gives `['字', '（漢ッ」']`. `'い。「「ッ。」。カ字う'`@100 gives `['い。', '「「ッ。」。', 'カ字う']`. When only brackets stand before the run (`k` drops to 1), the code now falls back to main's behaviour (`'（キー。）'`@60 gives `['（キ', 'ー。）']`, as on main) and no longer gives be8c71e8's lone `（` column. That case is m1 of round 2. |
| m1 vertical run of marks longer than a column | Not resolved (left as-is by the author; same as main) | `'あい」」」'`@40 still gives `['あ', 'い', '」」」']`. Not counted again. |
| m2 dropped space before a closing mark | Resolved | `'値は 100 ）。'`@60 gives `['値は', '100 ）。']`, `'word ）。'`@40 gives `['wor', 'd ）。']`. The restored space can overrun the width (m2 below). |
| m3 bracket + exactly fitting word overruns by the bracket | Not resolved (left as-is by the author; same as main) | `'タ「bc'`@25 still gives `['タ', '「bc']`. Not counted again. |

## Findings
### m1 (Minor): a unit of two atoms still sends its trailing `ー`, so a line starts with it
- Evidence: lib/wrap.ts:172. `while (at > from + 1 && …) at--` never checks `cur[from + 1]`, and when the unit has two atoms `at` starts at `from + 1`. With 10px per character, phrase or bunsetsu mode:
  - `'キー。'` at 20 gives `['キ', 'ー。']`. `'暗号キー。'` at 20 gives `['暗号', 'キ', 'ー。']`. Main gives `['キー。']` (hung).
  - `'（キー）'` at 30 gives `['（キ', 'ー）']`. `'設定（キー）'` at 30 gives `['設定', '（キ', 'ー）']`.
  - `'サーー）'` at 30 gives `['サ', 'ーー）']` (be8c71e8: `['サー', 'ー）']`; both start with `ー`).
  - Char mode hangs correctly (`'キー。'`@20 gives `['キー。']`).
- Why Minor and not Major: it needs the unit alone on a line at most about three characters wide. The 4-character cases from round 2 are fixed. It is still a D2 violation, and `text-mid-word-break` fires on it.
- Fix: after the loop, if `cur[at]` is still in `CANNOT_START_LINE` or is white space, return `null` (the mark hangs on the unit, as on main). This is the fallback round 2 suggested. Add `'キー。'` at 20 and `'（キー）'` at 30 to `test/wrap-long-words.test.ts`.

### m2 (Minor): white space kept at a break can push a line past the width, and this is new in 2d724088
- Evidence: lib/wrap.ts:139 appends `dropped` to the carry without checking that it still fits. lib/wrap.ts:140 hangs the mark without trimming the trailing white space that `pushOut` no longer strips up front.
  - `'ア12 。'` at 30 gives `['ア', '12 。']` (40px). be8c71e8 gives `['ア', '12。']` (30px). `'キ22 。漢'` at 35 (bunsetsu) gives `'22 。'` at 40px.
  - `'あ ）'` at 20 gives `['あ ）']` (30px). be8c71e8 gives `['あ）']` (20px, no overrun). Main gives the same as the head.
  - In 60k random horizontal wraps, lines past the width that are not one character with marks or the m3 bracket case went from 21 (be8c71e8) to 36. Every new one has a space between the carried unit and the mark.
- Fix: restore `dropped` only when `widthOfAll(carry) + atomWidth(dropped) + widthOfAll(unit) <= maxWidth`; otherwise drop it as before. On the `!moved` hang path, pop the trailing white-space units of `cur` before pushing the mark.

### m3 (Minor): with `breakLong: false` a katakana or kanji run is still cut to avoid a hang, while a Latin word stays whole
- Evidence: lib/wrap.ts:173. The "unit b is the line" branch for a unit of two or more atoms does not look at `breakLong`. Only the one-atom path does (`if (!only || !breakLong) return null`). lib/charts-base.ts:217 wraps chart labels with `breakLong: false`:
  - `'データベース）'` at 60 gives `['データベー', 'ス）']`. `'サーバー。'` at 40 gives `['サー', 'バー。']`.
  - `'abcdef）'` at 60 gives `['abcdef）']` (hung, whole).
  - Main hangs all three. The owner's decision is that charts keep words whole (#639). In phrase mode a katakana run is a word, so a chart label now gets a mid-word break that a Latin label never does. This dates from round 1 and was not raised before.
- Fix: in that branch, return `null` when `!breakLong` (the mark hangs, as for a one-atom word). Or state in the `breakLong` doc (lib/types/core.ts:326) that D2 still splits script runs.

Not findings: tests in `wrap-long-words`, `wordart-vertical`, `wrap-styled` and `chevron-rows` pass (44/44). CI: `golden`, `ooxml-xsd` and `test (3/3)` pass. `test (1/3)` fails only at `pnpm bundle-size` (`./browser` 3210 bytes over the limit), which is owner-decided. Fuzz, mulberry32 seeded, 60k horizontal inputs over kana, katakana, kanji, Latin, digits, marks, brackets, spaces and `/-.:`, widths 10 to 85, all three modes: no character was lost, duplicated or added, and no output space stood anywhere the source had none (subsequence check). No input threw or ran slowly. No line started or ended with white space. Every line that starts with a mark (8) is a one-cell or run-of-marks case that be8c71e8 shares. Every line that ends with an opening bracket (79) is a bracket followed by a space at the break, and be8c71e8 has the same 79 (main has 1009). Vertical fuzz, 40k inputs, limits of 1 to 6 cells: nothing was lost or duplicated, nothing threw unexpectedly, and no column ends with an opening bracket. Columns that start with a mark at limits of 3 cells or more went from 550 to 681, all runs of marks too long to move with their cell (round-2 m1, as on main).

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 3 / nit 0)
