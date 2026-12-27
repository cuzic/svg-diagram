# PR #731 review (Opus, round 1)

Target: fix/chevron-explicit-rows-overflow @ ae9ee9ae (two independent reviewers on the same diff)

## Conclusion
The root cause is right: `Texts.wrap` breaks a word wider than `textW` (lib/wrap.ts), and `midWordBreaks` does not report a word broken because it is wider than the line (lib/text-rules.ts:48), but `wide` allowed `textW + 8`. A word in (textW, textW + 8] was drawn broken with no finding. `word > textW` uses the same atoms, weight and width as the wrap, so the check and the drawing agree, also for the vertical chevron. The 11 chevron examples draw byte-identical SVGs before and after. The new test fails on main (widths 676-704 break "Implementation" with no error). converged: yes (no Blocker / Major).

## Previous round
None (round 1).

## Findings
### m1 (Minor): the error advises "perRow を減らす" also when the author wrote `rows`, and `rows: 'auto'` cannot help a chevron with few steps.
- Fix: say "rows を増やすか rows: 'auto' にする" for `rows`, "perRow を減らすか rows: 'auto' にする" for `perRow`, plus 図を広くする / 語を短くする. Done in the second commit, with a test for the `rows` wording.

### m2 (Minor): with `textW < 24` (an arrow under 64px wide) wrap breaks at 24, so a word in (textW, 24] is reported as broken though it is not.
- Not fixed: the word still runs past the text area, and an arrow that narrow does not occur in practice.

### n1 (Nit, older): the warning for the default one-row layout says "perRow を減らす" and does not suggest `rows: 'auto'` (lib/bands/chevron.ts:26).
- Out of scope: the issue asks for the advice only when `rows` / `perRow` are given.

### n2 (Nit): the default one-row layout, the vertical chevron and `rows: 'auto'` now warn for words in the 8px band.
- Expected: those words were already drawn broken.
