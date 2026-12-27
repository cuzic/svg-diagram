# PR #703 review (Opus, round 1)

Target: 0786c505 (ADR 0138 implementation). Existing output: the SVG, HTML and PPTX slide XML of all 20 table examples are byte-identical to the parent. Edge cases (note rows first/last under a title bar, rowHeader with tones, c5/c6, centre/right, bold column, icon, mark, overlong code, dense, dark) pass strict build/check.

| ID | Severity | Finding | Fix |
| --- | --- | --- | --- |
| M1 | Major | In a spotlight-dimmed table the code ground turns muted under muted text | No ground when dimmed (SVG and HTML); test |
| m1 | minor | Spec: `{code}` in a mono cell/column and an all-blank note pass the schema and throw only at build, at a vague path | `check` reports them at the cell / note; test |
| m2 | minor | A bare `em.code()` as a whole cell is drawn blank | `table()` throws; test |
| n1 | nit | Plain pieces next to code are not registered on their own | Every piece registered in its own font |
| n2 | nit | PPTX: the line-end space after a code piece is highlighted | The space is a plain run; test |
| n3 | nit | Ground up to 0.5px off in centred cells (rounded text x) | Superseded: every piece is a `<tspan x>` at its layout offset (ADR 0138 round 3, R3-M1) |
| n4 | nit | `em.code('​')` passes; emoji in code not wrapped | Zero-width-only code refused; code goes through `emojiSpan` |
