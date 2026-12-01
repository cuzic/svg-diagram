# PR #526 review (Opus, round 1)

Target: feat/adr0088-u8-compare-rows @ 1cf39fff4f72e7ff42aed9806175f80ede326bc4

## Conclusion
The change does what D6 and the U8 acceptance criteria ask: `compare()` accepts 20 rows and rejects 21 with the new message, and the spec `rows` / `cells` `maxItems` are 20 in both `lib/spec-parts/compare.ts` and the regenerated `schema/spec.schema.json`. The transpose-advice threshold change (7–20 columns with ≤6 rows → transpose; >20 → split only) is logically right, because the transposed table would have ≤6 columns and ≤20 rows. A 20-row table renders cleanly. No Blocker or Major, so converged: yes.

## Previous round
None (round 1).

## Checks run
- Old-limit sweep: grepped lib, schema (spec + deck), README, skills, worker, and docs for a compare-related `12`. None remain. The other `12`s (areas grid 12×12, deck `source` 12 lines, radar, forest indent) are unrelated. The deck schema does not inline compare. No layout cap (max height, slide fit) encodes a row count: the table height grows linearly.
- Render: a 20-row × 3-column table (invented text, ◎○△× + `['-', note]` cells, `highlight` + default badge) via TS `build` → 940×772, `check --strict` clean. Visually the rows are evenly spaced, the badge is under the highlighted head, and nothing overlaps or is clipped. The same table via `spec --part compare` renders. 21 rows via spec gives `parts[0].rows has 21 items; the limit is 20` and the same for `cells`, rc=1.
- Slide medium: the same figure in a `pptx-deck` slide warns `scaled to 75% … smallest text is 7.9pt (under 9pt): split the figure…` and still writes the deck. This is the existing small-text warning that the ADR (Q answer for A3) relies on. It is expected, not a finding.
- Mutations: restoring main's `lib/charts-compare.ts` fails 4 tests. Restoring main's `lib/spec-parts/compare.ts` fails 1. Setting the transpose threshold back to `cols.length <= 12` fails 1. Changing `rows.length <= 6` to `<= 7` fails 1. Changing `cols.length <= 20` to `<= 19` fails **none** (see n1).
- `node --test test/charts-compare.test.ts`: 25/25 passed. `test/schema-files.test.ts`, `spec-schema`, and `spec` all passed.
- Full suite: 4438 tests, 8 failures. All 8 are the known local ones (Chromium atoms ×2, emoji ×2, Japanese system font, layout budget, examples lint --strict, tspan lint).
- `node scripts/bundle-size.ts`: `./browser` is 1,119,149 B against a limit of 1,119,168. This matches the ADR note, so the budget is unchanged.
- Open-PR interference: #523 (U4) and #525 (U9) also append a `## 実装との差` section at the end of `docs/adr/0088-arch-frames-and-compare-cells.md` (see m1). #372 touches `lib/charts-compare.ts` but not the limits.

## Findings
### m1 (Minor): The ADR appendix collides textually with #523 and #525
- Evidence: all three PRs append after the last line of the U7 section (`docs/adr/0088-arch-frames-and-compare-cells.md:427` onward). Whichever merges second will conflict.
- Fix: when merging, resolve by keeping all three sections in unit order (U4, U8, U9). The content needs no change.

### n1 (nit): The 20-column edge of the transpose advice is untested
- Evidence: `lib/charts-compare.ts:28`. The mutation `cols.length <= 19` passes all of `test/charts-compare.test.ts`. The tests cover 13 columns (`test/charts-compare.test.ts:228`) and 21 columns (`:216`) but not 20.
- Fix: add a 20-column, 3-row case that expects `/transpose/`.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 1)
