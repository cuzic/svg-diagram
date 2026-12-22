# PR #660 review (Opus, round 1)

Target: feat/table-cards @ d1b285317a359bb79ac20145a0de8268d3cd3ee6 (plus 2f47e430, the pptx-golden workflow commit adding the `areas-box-table` manifest line, checked too)

## Conclusion
Docs-and-example-only PR; no library code changes. Every checkable claim in the new `freeform.md` section held when run: the example and the snippet as written render, `check --strict` passes the example, the PPTX is 14 shapes + 1 connector with no `<a:tbl>`/graphicFrame/picture, box text bodies are `noAutofit` (so "height does not grow" is true), `table()` does export a native `<a:tbl>`, and omitting the sides on `connect` is caught by `check` as a label/end overlap. converged: yes (no Blocker/Major).

## Previous round
None (round 1).

## Findings
### n1 (nit): The doc snippet, pasted into a plain `diagram({theme})`, gets a `legend-missing` warning that the full example avoids with `legend: false`.
- Evidence: ran the snippet verbatim in `diagram({theme: 'blue'}).add(...)`; `node check-diagram.ts --strict` reports `[legend-missing] tone:muted ..., tone:solid ...`. `examples/areas-box-table.ts` sets `legend: false`, so it is clean.
- Fix: optionally add a short note (or `legend: false` / `legend: 'auto'`) next to the snippet; the warning already explains itself, so this is not required.

### n2 (nit): Chevron segments do not line up with the columns (about 4-8 px at 1x per segment, e.g. the first chevron ends right of column 1's edge and the third starts left of column 3).
- Evidence: rendered `examples/areas-box-table.ts` to PNG and compared edges. The doc already says so ("矢羽根の区切りは列の縁と数 px ずれる"), so it is disclosed, not hidden.
- Fix: none needed for this PR.

## Other checks (no finding)
- `node --test` on docs-check, pptx-lines, pure-entries, layout-budget, check-layout-locations, source-ref (these enumerate examples / check docs): 67/67 pass locally.
- CI: `golden (examples/out)` and `ooxml-xsd` pass; `test (1-3/3)` still pending at review time.
- `examples/out/pptx-golden.json` diff (2f47e430) adds only the `areas-box-table` line.
- Open PRs: #581 also edits `skills/svg-diagram/SKILL.md`, but different lines (chevron/focus rows); no textual conflict expected.

## Verdict
converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 2)
