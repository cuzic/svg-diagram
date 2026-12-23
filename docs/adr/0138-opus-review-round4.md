# ADR 0138 review (Opus, round 4)

Target: docs/adr/0138-table-inline-code-and-note-rows.md @ 29ddcd49, checked against PR #703 @ d8a9d111 (after merging origin/main, which now holds PR #701 and the decided ADR 0137). Round 3's R3-M1 fix holds: every piece is a `<tspan x>` at its layout offset, no `text-anchor` on such lines, grounds before the text.

Run: `pnpm test` (5433 tests; the 7 failures are the font/emoji/Chromium ones that fail on main locally too), `pnpm typecheck`; `examples/table-code-note.ts` built to SVG, PNG (resvg, and Chromium with DejaVu Sans Mono), HTML and PPTX (also with `--font Meiryo`); the SVG, HTML and PPTX slide XML of the 13 table examples byte-identical to c1230974.

Confirmed: ground = measured width + 2px each side, the next piece at its own x (with resvg's sans fallback for mono the glyphs stay inside the ground, nothing overlaps); column lines and the rowHeader 3px line cut at the note row; HTML `<td colspan="3">`, `<code class="sd-m">` with background only on plain cells; PPTX `gridSpan="3"` + 2 `hMerge`, the note cell's left/right borders the outer frame, code runs `BIZ UDGothic` even with `--font Meiryo` (ADR 0137 decision 11), `<a:highlight>` only on plain cells (recoloured with the slide in dark figures).

| ID | Severity | Finding | Response |
| --- | --- | --- | --- |
| R4-M1 | Major | PR #701 (merged after the base) reads tables for `term-variant` / `term-avoid` through a `withCode: false` branch that walks `cells` only: merged with #703, note rows silently drop out of the check, and code pieces are read as prose (`acmecloud login` in `em.code` flags against 「AcmeCloud」). The deck's `specTexts` (D30) reads `{"code"}` and the new spec `mono`. The ADR still says mono cells are counted | Fixed: D3 states code pieces and mono are not read, note rows are; #703 `term-rules.ts` (prose spans only, note rows read) and `deck-rules.ts` (`code` in NOT_TEXT, mono columns/cells skipped), with tests. Not an owner decision: #701 already set "mono is code, not prose" and named #694 for inline code |
| R4-m1 | minor | D3 says the line-end space goes on the last piece; #703 adds it as a plain run (so no highlight on the space) | Fixed: ADR follows the implementation |
| R4-m2 | minor | Base, related ADRs and decision 2 predate #701 and ADR 0137's decision | Fixed |
| R4-n1 | nit | A bare `em.code()` as a cell and an empty note are errors in #703 but not in the ADR | Added to D2 / D4 |
| R4-n2 | nit | Test plan has no term-variant case | Added |

No recommendation changes. Owner decisions 1–5 unchanged.
