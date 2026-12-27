# ADR 0138 review (Opus, round 2)

Target: docs/adr/0138-table-inline-code-and-note-rows.md @ 36c6d855. Round 1 items: B2, B3, M1–M4 resolved; B1, M8, m1, m4, m5 partly (see below).

| ID | Severity | Finding | Response |
| --- | --- | --- | --- |
| N1 | Blocker | svg-lint checks every colour group of a `<text>` against the one background under its centre, so on c5/c6 rows either the white text meets the code ground or the dark code text meets the dark fill | Fixed: the ground is drawn only on plain body cells (page fill); code keeps the cell's text colour everywhere |
| N2 | Major | `note: RichText` accepts `em.b()` and refuses `em.code()` | Fixed: `note: CellText` |
| N3 | Major | The ground is invisible on `code`-filled rows (muted, removed, the default note) | Fixed: no ground on toned rows |
| N4 | Major | PPTX/Slides: dark code text on a dark c5/c6 fill when highlight is dropped | Fixed: run colour is the cell's; highlight only where the ground is drawn |
| m1 | minor | `{note, tone: 'muted'}` would look different from the default note | Fixed: same look |
| m2 | minor | framed-text inventory measures code in sans | Fixed: runs per span, code in mono |
| m3 | minor | Grounds drawn after an earlier line's text would trip the covered-text check; ground y unstated | Fixed: all grounds of a cell before its text; position stated |
| m4 | minor | `appearance.dark` can change text/code, so the pair is not fixed | Fixed: legacy-core checks cell colour × code where a ground is drawn |
| m5 | minor | `<a:highlight>` goes after the fill, before latin; breakSpaces tail per span | Stated in D3 (and implemented) |
| m6 | minor | Rule registration, spec length limits, note rows in maxItems | Stated in D4 |
| m7 | minor | mark prefix with spans; band vs input row types | Implementation: leading plain span; `TableRowIn` / `TableCellIn` input types |
| n1 | nit | Test plan said `<rect>` | Fixed |
| n2 | nit | Adjacent code pieces merge / grounds nearly touch | Stated in D3 |
| n3 | nit | The ground is faint on white | Accepted, stated in D3 and owner decision 2 |
