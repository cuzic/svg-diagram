# ADR 0110 review (Opus, round 1)

Target: `docs/adr/0110-deck-agenda-items.md` (first draft, on dbe1847d). The reviewer was given the ADR and pointers to the deck code only.

## Conclusion
Mostly consistent with the deck pipeline; "page = index + 1" holds for every output today. Before implementing, decide: an item table whose kinds have no items, a kind of more than 30 items, how the table's cells are shortened, how a hand-written `label` is counted, where `itemIssues` hooks in, and that the page column points at numbers the slides do not show.

## Findings (summary)

### Major
- **M1** A `map.items` whose kinds have no items makes a table of no rows, which the table part refuses (`lib/spec-parts/table.ts:14`), reported at a path the user never wrote. Add a located error.
- **M2** `items` allows 100 but a table 30 rows; "split the kinds" does not help one kind of 31, and with the "shown nowhere" rule such a deck can never validate. Cap a kind at 30 items.
- **M3** ADR 0098's even cell budget (`deck-sections.ts:156`, 4500 / cells) cuts a title to ~25 characters at 30 rows × 6 columns while the label and page use almost none of their share. Budget per column.
- **M4** A labelled item taking a place in the count gives gaps and collisions (`K3, –, –` → K3, K2, K3), and reordering slides can break a deck that validated. Auto numbers should skip the numbers labels take, and labelled items should take no place.
- **M5** `itemIssues` must run from `deckIssues` (serve / site / pptx-deck go through `validateDeckWithAsync`), not `validateDeck`.
- **M6** A slide with only `item` is refused by "needs a title, a figure, columns or areas" (`deck-spec-core.ts:174`); D8 must exempt it.
- **M7** The ページ column refers to numbers no slide shows (`lib/pptx/deck.ts` places no `sldNum`; serve shows `#n` only in the viewer). Say so, and list drawing page numbers as not done (or add it).

### Minor
- m1 D6 confirmed for .pptx, serve, site; in `site` the page is per deck.
- m2 Prefixing can push a title past 120 characters; check `label + 1 + title ≤ 120`.
- m3 `prefix` 8 + up to "100" makes 11, longer than a hand-written `label` (10): cap `prefix` at 7.
- m4 Two kinds with the same `prefix` always collide: check it on `itemKinds`.
- m5 `withItems` keeps `items`/`itemKinds`, so re-validating a prepared deck would flag every item as shown nowhere (no path does this today).
- m6 A question slide's notes get the label too (`問い: K1 …`, `withQuestions` copies the question); say so.
- m7 Undecided: `item` on a map slide; a kind repeated in `map.items`.
- m8 The table's spec needs a top-level title, and a map slide has no heading unless written.
- m9 `prepareDeck` is only the four transforms (`withCalloutObjects` and `withAreaColumns` stay where they are).
- m10 `readDeckFile` already keeps a figure written on a `map` slide for the check; no change.
- m11 `withItems` enters the Edge bundles through `prepareDeck`: budgets.

## What was done with them
All taken into the ADR (D2–D5, D7–D8, まだやらないこと), except m5 (left as written: no path validates a prepared deck; noted in D7). M7: drawing page numbers on the slides is left to ADR 0111, which makes the same numbers part of the text.
