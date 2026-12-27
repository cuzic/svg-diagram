# ADR 0138 review (Opus, round 1)

Target: docs/adr/0138-table-inline-code-and-note-rows.md @ 2230dd1b (base `origin/main` c1230974). Read-only review against the table code (spec part, DSL, layout, SVG/HTML/PPTX emit, rich text, wrap, checks).

| ID | Severity | Finding | Response |
| --- | --- | --- | --- |
| B1 | Blocker | On c5/c6 rows the row owns a white text colour (`runColorOf`), so code text would be white on the light `code` ground; dark theme likewise | Fixed: code text is always `text` on `code` |
| B2 | Blocker | `{note}` rows crash `tableTexts`, `layoutTable`, `table()` row-heading badge check and icon pass, `cellsOf` in table-number-rules | Fixed: D4 lists the readers; laid-out rows carry `note: true` |
| B3 | Blocker | `svgDefs.mono` only looks at whole-mono cells, so `<tspan class="mono">` would fall back to sans | Fixed: D3 sets `svgDefs.mono` when any code span exists |
| M1 | Major | rowHeader first-column handling (soft fill, onRow, `<th scope=row>`, PPTX fill, contrast heading, rowheader-tone-collides) would hit the note cell | Fixed: D4 says none of it applies to note rows |
| M2 | Major | `widthOf` throws for unregistered atoms; code must be registered in mono | Fixed in D3 |
| M3 | Major | `breakOverlongUnits` leaves units with inner whitespace whole, so long code with spaces overflows | Fixed: an over-wide code piece is split into atoms (break at spaces, then #639) |
| M4 | Major | Leading/trailing/double spaces, `\n`, tabs in code break measuring vs drawing | Fixed: rejected in `em.code` / `{code}` |
| M5 | Major | A `<rect>` ground trips `coordinate-grid` and can become a text container | Fixed: drawn as `<path>` |
| M6 | Major | Ground padding mechanism unspecified; `dx` breaks anchored chunks | Fixed: ground extends 2px past the glyphs, not counted in width, no `dx` |
| M7 | Major | Where rich text is flattened is undecided; `{code}` from spec is not an em part | Fixed: flattened in `table()`; spec build maps to `em.code` |
| M8 | Major | Default note colour contradicts how `{cells, tone: 'muted'}` rows colour text | Fixed: note colour rule stated in D4 and owner decision 3 |
| m1 | minor | `em.code` returning `Styled` would let `em.b()` type-check in cells | Fixed: separate `CodePart` brand, `CellText`, wider `cell()` |
| m2 | minor | Code in bold / toned cells unspecified | Fixed: weight follows the cell, colour is `text` |
| m3 | minor | BIZ UDGothic vs BIZ UDPGothic barely differ; `highlight` is valid XML | Owner decision 2 now recommends font + `highlight`, with a Consolas option |
| m4 | minor | placeholder / stock-phrase / term rules read code; Slides export drops run fonts | Recorded as out of scope / known limit |
| m5 | minor | svg-lint contrast uses one background per `<text>` | Recorded; the code pair is fixed and tested once |
| n1 | nit | `spanOf` is not used by the title row; `describeTable` reads no rows | Fixed wording |
| n2 | nit | One PR understates scope; stray `''` in example | One PR with U1/U2 commits; example fixed |
