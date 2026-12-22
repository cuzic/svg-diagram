# ADR 0127 review (Opus, round 1)

Target: fix/spec-empty-cells @ 7d7cf1d4 (ADR 0127 and its implementation, base `origin/main` b8980c67)

Method: read the diff and AGENTS.md; traced spec-validation, spec-kit, schema-files, layout-table, html-table, emit-table, qc-table, semantic-table, matrix and compare; probed 13 specs through validateSpec, renderDiagram (SVG and HTML), checkDiagram and emitPptx. Blank tables render in SVG, HTML and PPTX and pass `check`; no golden changes.

| ID | Severity | Finding | Response |
| --- | --- | --- | --- |
| M1 | Major | The ADR is 提案 but already implemented | Kept: the owner decides questions 1–3 on the PR (implemented per recommendation, not merged until then) |
| M2 | Major | A blank row heading under rowHeader is still an empty `<th scope="row">` | Fixed: any blank heading cell (no text, no badge) is a `<td>`; test covers corner and row heading |
| m3 | minor | Dropping minLength also dropped the editor schema's one-line pattern | Fixed: those strings carry minLength 0; schema-files gives them a pattern that allows blank but no control characters; the validator treats minLength 0 as "may be blank" |
| m4 | minor | The ADR understates changes: matrix/checkSheet without corner also get a new `<desc>` and `<td>` corner | Fixed in 結果 |
| m5 | minor | "the same rows, cols and marks" is not a straight swap to matrix | Fixed: the message names plain marks, no highlight/transpose, 12 × 8 |
| m6 | minor | Code counts note-only cells as notes; ADR says "rated cells" | ADR and test names now say "no note anywhere" |
| m7 | minor | A single forgotten note gets the matrix message and loses the cell path | Fixed: aggregate only with 2 or more bare ratings |
| n8 | nit | Blank middle headings drop from `<desc>` | Recorded in 結果 (nothing to read out) |
| n9 | nit | Empty-note error now precedes the invalid-mark error in TS | Kept (harmless) |
| n10 | nit | Whitespace-only cells pass silently | Documented in D1 |
| T | tests | "no dash" assert passed without the fix; missing rowHeader:false, control char, single bare rating cases | Added |
