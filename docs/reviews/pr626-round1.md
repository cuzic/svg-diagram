# PR #626 review (Opus, round 1)

Target: fix/table-badge-latin @ 591489047a7b737baee71dc31c7a141d98a734c7

## Conclusion
The added measure request fixes the one-line case (a Latin badge that fits its column) and the new test covers it. The fix is incomplete: when a Latin badge is wider than its column, `badgeBox` cuts it with `cutToFit`, which measures prefixes such as "Ab", and those prefixes are never measured, so the figure still fails with the same internal error. converged: no.

## Previous round
(round 1: none)

## Findings
### M1 (Major): A Latin badge wider than its column still fails with `width was not measured for "Ab"`.
- Evidence: ran on the PR head with the real measurer, `diagram({theme: 'blue', width: 300}).add(table([{label: 'A', flex: 1}, {label: 'B', flex: 4}], [[{badge: 'Abc'}, 'x']]))` throws `svg-diagram: expected renderBands: width was not measured for "Ab", got undefined`. The same happens for `{badge: 'Approved'}` (flex 1:4) and `{badge: 'Approvedxxxx'}` (flex 1:1, "Ap"). Cause: `cutToFit` in lib/layout-table.ts:76 measures `width(cur + ch)` (a growing prefix, one atom), while `tableTexts` (lib/layout-table.ts:21) only adds the whole word and its single letters. The error is a raw internal assertion and does not tell the user how to fix the figure. The new test uses width 940, so the cut path is never reached.
- Fix: also measure every prefix of a badge word in `tableTexts` (at most `BADGE_MAX_CHARS` = 12 short strings), or make `cutToFit` sum the measured per-letter widths; add a test with a narrow column that forces the cut (for example the repro above, expecting more than one line).

### n1 (nit): The new comment says the letters are measured because badgeBox "checks and cuts" between letters, but the letters only serve the check; the cut needs prefixes (see M1).
- Evidence: lib/layout-table.ts:20, read.
- Fix: correct the comment together with M1.

Context: CI `test (1/3)` fails only on the bundle-size budget (`Selective PPTX Table` is 140944 bytes against a 140922 budget, +22 bytes from this change); that is an owner decision and is not counted here. No other open PR touches lib/layout-table.ts or test/table-badges.test.ts. Probes that passed: `In-review`, `WIP Done`, `ÉtéÅ` in a narrow column (fit on one line).

## Verdict
converged: no (Blocker 0 / Major 1 / Minor 0 / nit 1)
