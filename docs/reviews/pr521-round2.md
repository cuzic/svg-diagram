# PR #521 review (Opus, round 2)

Target: feat/adr0088-u3-compare-text-cell @ 143765c767c971df23d5dd1ece2f0d49279a62b6

## Conclusion
Both round-1 Majors are fixed, and I checked both by behaviour. The `''`, `null`, `'—'` and `'ー'` marks now point to `['-', note]`. All four geometry mutants, plus two more, now fail the test. The merge of main (U2 #520) is clean: the diff against main touches only U3 files, and the ADR has the U1, U2 and U3 sections. Both budgets the merge changed are exactly ceil64 of what I measured, every other per-part budget still passes, and CI is green on this head. What remains is one Minor (the ADR's U3 notes now disagree with the code) and one nit.
converged: yes

## Previous round
- M1: resolved. Ran `compare(['a'], ['x'], [[c]])`. `['', t]` gives `has no mark (use ◎ ○ △ × or best / ok / mid / ng; ['-', note] for a note with no mark; null for a cell that is not rated)`. `[null, t]`, `['—', t]` and `['ー', t]` give `has mark … (…; ['-', note] for a note with no mark)`. `['?', t]` keeps the old message without the hint. Tests at test/charts-compare.test.ts:116-121 pin all of these.
- M2: resolved. I applied each mutant alone to `lib/charts-rating-table.ts` and ran `node --test test/charts-compare.test.ts`. `colW - 16` → `colW - 4` / `colW + 40` / `colW - 32`: 1 fail each. `x + 8` → `x + 2`: 1 fail. `centred(cy, note.length)` → `centred(cy, 1)`: 1 fail. Tone `'text'` → `'muted'`: 1 fail. The unmutated file: 18/18 pass.
- m1: resolved. `['-', '']`, `['-', '  ']` and `['-', '\n']` all give `の説明が空。未評価なら null`. `['-', 3]` gives `must be a non-empty string`, which is correct for a value that is not a string.
- m2: accepted as recorded (ADR U3 note 4). No change.
- m3: handled. U2 merged first, and this branch re-measured after taking main in (see Budgets below).
- n1: unchanged, still recorded in ADR U3 note 2.

## Findings
### m1 (Minor): the ADR's "実装との差（U3）" notes 1 and 6 no longer match the code
- Evidence (read): `docs/adr/0088-arch-frames-and-compare-cells.md`, U3 section.
  - Note 1 says a whitespace-only note keeps `checkText`'s `must be a non-empty string`. Since a991ea85 it gets `の説明が空。未評価なら null` (`lib/charts-compare.ts:38`, `!note.trim()`).
  - Note 6 gives `./browser` as 1,112,707 with a limit of 1,112,768 and says no per-part budget was raised. After the fix and the merge, `./browser` is 1,116,337 with a limit of 1,116,352, and the spec catalog `harvey` Vite budget was raised from 98,304 to 98,560 (`scripts/check-package-bundles.ts:157`).
- Fix: update note 1 to cover whitespace-only notes, and update note 6 with the post-merge numbers and the `harvey` Vite raise. Both changes are docs only, so another review round is not needed.

### n1 (nit): `['-']` with no note still gets the generic shape message
- Evidence (ran): `['-']` gives `must be [mark, note] or null (a table of marks alone is matrix())`. The message is correct, but it does not say that `null` is the unrated form. Round 1 m1 mentioned this; its fix only covered whitespace notes.

## Checked, no finding
- Merge 143765c7: `git diff bb14d4c0 143765c7` (main → head) lists only U3 files (13 files, +199/-26). `lib/charts-compare.ts`, `lib/charts-rating-table.ts` and the test file are the same as at a991ea85, so no U2 code was lost and the conflict resolution changed no U3 code. The ADR's diff against main only appends the U3 section after the U1 and U2 ones (lines 360 / 375 / 390). README keeps the U2 row text and adds the `['-', 理由]` sentence.
- Budgets:
  - `pnpm bundle-size`: `./browser` measures 1,116,337 against a limit of 1,116,352 = ceil64(1,116,337).
  - `pnpm build && node scripts/check-package-bundles.ts`: exit 0. The spec catalog `harvey` Vite measures 98,501 against 98,560 = ceil64(98,501).
  - Parts that share the rating table all fit: `compare` 73,333 / 97,899 against 79,000 / 103,000, `harvey` esbuild 73,459 against 80,000, and the standalone `compare` / `Harvey` bundles.
  - Every per-part budget within 300 bytes of its limit (range-bars, decision-ladder, cloud, mindmap, …) still passes, and their measured sizes equal the U2 comments, so U3 did not move them.
- `npx tsc -p . --noEmit`: clean.
- CI on 143765c7: test 1/3, 2/3, 3/3, golden (examples/out) and ooxml-xsd all pass.
- Other open PRs: #372 (native PPTX rating tables) is the only one that touches `CompareSpec`, as round 1 m3 already noted. Nothing else overlaps.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
