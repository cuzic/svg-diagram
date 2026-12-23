# ADR 0128 review (Opus, round 2)

Target: fix/spec-empty-cells @ b588752d (the round-1 fixes)

No Blocker or Major. Every round-1 response checks out in code (M2 html heading cells, m3 minLength 0 + blank-allowing pattern, CELL_NUMBER, m5/m7 compare messages); no regressions; the four relevant test files pass and the generated schemas match.

| ID | Severity | Finding | Response |
| --- | --- | --- | --- |
| m1 | minor | 結果 says minLength "が無くなる"; it is now minLength 0 with a pattern | Fixed |
| n2 | nit | The editor schema accepts "" for every column label; only check() rejects non-corner ones | Stated in D1 (same split as ADR 0125 D11) |
| n3 | nit | A table of all-blank cells passes silently | Kept, consistent with D1 (owner question 1) |
| n4 | nit | Empty-note messages in charts-compare.ts mix Japanese and English (predates the branch) | Kept |
