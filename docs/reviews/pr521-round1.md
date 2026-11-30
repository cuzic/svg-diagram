# PR #521 review (Opus, round 1)

Target: feat/adr0088-u3-compare-text-cell @ dc9619b22d4cf2a44d7ae6aec47db3357a199ba0

## Conclusion
The note-only cell is drawn as D4 says: no glyph, no dashed rule, the note wrapped at `colW - 16` from `x + 8`, vertically centred, in rows that mix marks and notes, at default / 640 / 520 px widths (rendered and checked by eye). `harvey()` cannot reach the new branch, golden is unchanged, the spec and the TS give byte-identical SVG, the schema is regenerated, and the budget is exactly ceil64(measured). Two things block convergence. First, the input that started A1, `['', note]`, still gets a hint that points only at `null`, which throws the note away, and never mentions `'-'`. Second, the new draw branch has no test that pins its geometry: three mutants survive, and one of them draws text outside its row.
converged: no

## Previous round
First round.

## Findings
### M1 (Major): the error for the A1 input `['', note]` points to `null` (which drops the note) and never to the new `['-', note]`
- Evidence (ran): `compare(['a'], ['x'], [[['', 'text']]])` → `compare(): "a" / "x" has no mark (use ◎ ○ △ × or best / ok / mid / ng; null for a cell that is not rated)` (`lib/charts-compare.ts:51`, unchanged). The ADR's context (line 75) names `['', 説明]` as one of the forms the requester tried. With U3 the fix for that input is `['-', note]`, but the message only offers marks or `null`. A user who follows it loses the reason text. Other near-misses also get no hint: `['—', x]` and `['ー', x]` → `has mark "—" (use ◎ ○ △ × …)`, `['-']` → `must be [mark, note] or null`, and `[null, 'x']` → `has mark null`. The spec side has the same gap for `{mark: '', note}`, which gets the generic oneOf message. That one is acceptable because the enum lists `-`.
- Fix: in `markIn`, when the mark is `''` (and ideally `null` / `'—'` / `'ー'`), say `use ◎ ○ △ × or best / ok / mid / ng; ['-', note] for a note with no mark; null for a cell that is not rated`. Add an `assert.throws(..., /\['-', note\]/)` next to the existing `/has no mark/` assertion (test/charts-compare.test.ts:97).

### M2 (Major): the geometry of the new note-only branch is not pinned; mutants that move or overflow the text survive
- Evidence (ran, `node --test test/charts-compare.test.ts`, each mutant alone):
  - `lib/charts-rating-table.ts:52` `colW - 16` → `colW - 4`: 0 failures (the note now runs into the column rule). Even `colW + 40` gives 0 failures; only `check` catches it, and only when the text reaches a neighbouring label.
  - `:82` `x + 8` → `x + 2`: 0 failures. The test only asserts `managed.x < low.x`.
  - `:82` `centred(cy, note.length)` → `centred(cy, 1)`: 0 failures. A multi-line note then starts at the middle of the row and runs out of the bottom of the row.
  - `:82` tone `'text'` → `'muted'`: 0 failures.
  - Killed: empty-note message, alt text, measured texts, wrap selection (`rating === null` ignored), and draw without the branch, which crashes.
- Fix: in the "wraps at the full cell width" test, assert that every line of the note-only cell has `x === columnLeft + 8` and width ≤ `colW - 16`. Use `textOf` / the column rules for this. Also assert that the first and last baselines of a multi-line note-only cell are symmetric about the row centre, the same way the existing rated-note test does for the mark, and that its fill is `text`.

### m1 (Minor): the blank-note forms of `'-'` get different messages, and only `''` gets the `null` hint
- Evidence (ran): `['-', '']` gives `… の説明が空。未評価なら null`. `['-', '  ']` and `['-', 3]` give `the note of "a" / "x" must be a non-empty string`, with no `null` hint, and `['-']` gives `must be [mark, note] or null`. The Japanese wording follows the ADR and AGENTS.md (messages shown to users are in Japanese), so the wording is fine. The problem is that a whitespace-only note does not get the same guidance.
- Fix: send the whitespace-only note (`typeof note === 'string' && !note.trim()`) to the same message as `''`, and test it with `/未評価なら null/`.

### m2 (Minor): spec `{mark: '-', note: ''}` gives only the schema's `must not be empty`
- Evidence (ran): `validateSpec` → `parts[0].cells[0][0].note: must not be empty`. The message does not say that leaving out `note` makes the cell unrated. Implementation note 4 records this choice.
- Fix: optional. Have `check()` add a message for `mark === '-' && note !== undefined && !note.trim()`, or accept as recorded.

### m3 (Minor): parallel PR conflicts
- Evidence (read): #520 (U2) also changes `bundle-budget.json` and appends an "実装との差" section to the end of the same ADR. Whichever PR merges second has to re-measure `./browser` and set ceil64 again, not take either number. #372 (native PPTX rating tables) reads `CompareSpec.cells[].mark`, which is now `CellMark | null`. ADR line 285 already says #372 must draw note-only cells. tsc will flag it when #372 merges main.
- Fix: none in this PR. Re-measure the budget when merging the second PR.

### n1 (nit): a table of only note-only cells is still refused by the rated-cell width rule
- Evidence (ran): six columns of `['-', 'note text here']` at `width: 600` → `6 columns do not fit in 560px`, although no cell needs `ratingW`. This refuses on the safe side and implementation note 2 records it.

### Checked, no finding
- D4 type and `CompareSpec` shape match the ADR. `test/types/charts.ts` accepts `['-', '…']` and rejects `['', '…']` (`tsc -p .` passes).
- Layout: a mixed row (note-only + rated + `null`), long Japanese notes wrapping to 6–11 lines, and narrow columns at 640 / 520 px: no `check` problems, the notes start at the column left + 8, and the row height follows the tallest cell (rendered with resvg and inspected).
- harvey: `lib/charts-harvey.ts:81` never builds `rating: null`. Its 16 tests pass. golden CI passed.
- Spec/TS parity: byte-identical SVG for the PR's example and for a 40-character wrapped note with a corner. `{mark: '-'}` is still rendered as `—`. `{mark: '◎'}` still requires a note.
- Schema: `pnpm schema` gives no diff. README, `skills/svg-diagram/references/charts.md`, the DSL JSDoc and the spec description all mention `['-', note]`.
- PPTX: chart bands are pasted as images (`lib/pptx/bands.ts:27`), so the PPTX shows the same cells.
- Budget: `pnpm bundle-size` measures 1,112,707, and the limit 1,112,768 = ceil64(1,112,707). The per-part check (`compare` esbuild 79,000 / Vite 103,000) runs in CI `test`.
- Privacy: the diff, commit and PR body use only the ADR's fictional wording (`Where it runs`, `Option X`, `managed service`).

## Verdict
converged: no (Blocker 0 / Major 2 / Minor 3 / nit 1)
