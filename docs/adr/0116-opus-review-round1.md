# ADR 0116 review (Opus, round 1)

Target: `docs/adr/0116-deck-item-status.md` (first draft, on main 2a490fcc). The reviewer was given the ADR and pointers to the deck, table and badge code only.

## Conclusion
Fits the existing code: at most 7 columns of 8, badges already reach the .pptx, the schema validator refuses control characters and unknown fields. No Critical findings; three Major gaps.

## Findings (summary)

### Major
- **M1** One bad status could be reported twice: once at the item (schema / `itemIssues`), again at `slides[i].map.items` when the table built from `itemDeckOf` fails the badge schema. An unresolved name's place in the table (and whether it adds the column) was undecided. Keep only well-formed, resolved statuses when building the table.
- **M2** A flex-2 column with 12-character badges wraps them and makes rows taller: measured, a 12-row table went from no warning to "scaled to 66%". Size the column from the longest label; recommend short labels.
- **M3** A named status is repeated on every row, so one emoji in a `statuses` label can use up the table's 30-emoji limit, reported at the map rather than where it was written. Refuse emoji in status labels, or check it there.

### Minor
- m4 The text budget must count the tone too (12 + 7 = 19 per row).
- m5 Undecided: the length of the string form; noise for an item of unknown kind; a status on an item in no table; unused statuses; an inline status with a named one's label but another tone.
- m6 `status.label` vs the item's number `label` vs the cell's `badge`: say why.
- m7 `{ref:…}` in status text is replaced before the 12 limit is checked; a `{ref:` could become a status id: restrict ids to ASCII as slide ids.
- m8 Count in UTF-16 as the schema does; update the column lists in descriptions; ADR 0110's "not yet" should point here.

## What was done with them
M1: the table uses only well-formed, resolved statuses (D4), tested one issue per mistake. M2: the column's flex is 1 + ⌈longest / 3⌉ within 2–4 (D3); README recommends short words. M3: emoji refused in status labels (D2, D4). m4: 19 (D3). m5: string form 32; no status check for an unknown kind; statuses in no table and unused statuses are not errors; the label/tone mismatch left (まだやらないこと). m6: reason written (D1). m7: refs allowed, checked as drawn; status ids ASCII (D1). m8: done.
