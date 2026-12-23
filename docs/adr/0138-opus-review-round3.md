# ADR 0138 review (Opus, round 3 — cap)

Target: docs/adr/0138-table-inline-code-and-note-rows.md @ 54ffbba2. All round-2 findings resolved; D1–D4, stages and owner decisions consistent; ADR 0137 decision 11 cross-reference matches.

| ID | Severity | Finding | Response |
| --- | --- | --- | --- |
| R3-M1 | Major | SVG grounds are placed from CI-font widths, but one `<text>` without per-piece positions lets viewer fonts (Hiragino, Yu Gothic, Consolas …) shift the glyphs off their grounds | Fixed: every piece is a `<tspan x>` at its layout offset; no text-anchor on such lines |
| R3-m1 | minor | Icon position before centred/right text measured the first line in one font | Fixed: from the layout's line width |
| R3-m2 | minor | Dimmed tables turn the ground muted, under muted text | Fixed: no ground when dimmed (SVG, HTML) |
| R3-m3 | minor | Test plan misses decided cases (rowHeader note, D2 errors, warning, contrast, schema, docs, goldens) | Added |
| R3-n1 | nit | Types and mark-prefix decisions only in the review table | Moved into D2 |
| R3-n2 | nit | Round-1 table rows contradict round-2 D3 | Marked as replaced |
| R3-n3 | nit | Whether a default note's `muted` counts in `layoutTones` | Stated in D4: laid-out row has it, `layoutTones` skips it |
