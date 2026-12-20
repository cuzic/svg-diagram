# PR #626 review (Opus, round 2)

Target: fix/table-badge-latin @ ccb8ffe148879f04c458d57af7ebc061a535d77c

## Conclusion
The round-1 Major is fixed by behaviour: `tableTexts` now requests every contiguous piece of a badge's word (at most 12 letters, so at most 78 short strings), which covers both the per-letter check in `badgeBox` and every prefix `cutToFit` measures on any line `wrap` returns (each such line is a piece of the word). A sweep of awkward Latin, accented, full-width, emoji, digit and punctuation badges across column widths and alignments found no unmeasured-width error, no box leaving its cell, and no lost letters. The new test fails with the original error when the piece loop is reduced to single letters. converged: yes.

## Previous round
- M1 (Latin badge wider than its column fails with `width was not measured for "Ab"`): resolved. The round-1 repro `{badge: 'Abc'}` (width 300, flex 1:4) and `{badge: 'Approvedxxxx'}` now build; `Approvedxxxx` at width 420 is cut into `Appr / oved / xxxx`. The new test case (width 300) forces the cut path, and the mutation `j <= g.length` -> `j <= i + 1` (letters only) makes it fail with `width was not measured for "Ap"`.
- n1 (comment said the letters serve the cut): resolved; the comment now says the letters serve the check and the pieces serve `cutToFit` (lib/layout-table.ts:20-21).

## Findings
### n1 (nit): The two-line comment is shipped in the unminified browser bundle and accounts for most of the budget overrun.
- Evidence: CI `test (1/3)` fails in `scripts/check-package-bundles.ts` on `./browser` (esbuild): 1174306 bytes against a 1174300 budget (+6). The merge base on main is green, so the overrun comes from this change, and the comment (about 250 bytes) is larger than the code it explains. Because the check stops at the first failed assertion, the `Selective PPTX Table` overrun reported in round 1 is not visible in this run but is expected to persist.
- Fix: none required for correctness; shortening the comment to one line may bring `./browser` back under its budget. Raising either budget remains an owner decision and is not counted here.

Context: probes run on the PR head with the real measurer (1260 cases: 20 badge words such as `v1.2-beta.3`, `Go-live!!`, `MixedＡＢＣ`, `👍🏽ok`, `e + combining accent`, `AB CD EF`, `Ab<TAB>Cd`, `12,345.67`; widths 200 to 700; left, center and right alignment): every case either built with the box inside its cell and all letters kept, or stopped with the existing user-facing errors (`does not fit its column even one letter a line ... widen the column (flex)` or `longer than 12 characters`). A 150-row table of distinct 12-letter badges still checks in about 1.4 s. `tableTexts` has one caller (lib/bands/table.ts), so the JSON spec, HTML and PPTX paths share the fix. `test/table-badges.test.ts` passes locally (15/15); CI `golden` and `ooxml-xsd` pass, `test (2/3)` and `test (3/3)` were still pending at review time. No other open PR touches lib/layout-table.ts or test/table-badges.test.ts.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 1)
