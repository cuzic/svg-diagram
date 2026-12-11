# ADR 0111 review (Opus, round 1)

Target: `docs/adr/0111-deck-slide-refs.md` (first draft, on the ADR 0110 branch at a50c01d9). The reviewer was given the ADR and pointers to the deck code only.

## Conclusion
No Critical problems. The claim that lengths need not be checked again after `{ref:…}` is replaced is wrong in both directions, and page numbers off by default leave the problem of ADR 0110's M7 in place for the decks that use references. The cache, the order in `prepareDeck`, the bottom-margin geometry and the PPTX / serve wiring hold.

## Findings (summary)

### Major
- **M1** The deck is checked on the raw text, but each figure is checked again on the replaced text when drawn (`spec.ts:88-96` from `deck-render-figure.ts:57`). Figure text limits are small (16–40). A 20-character label "詳細は{ref:cost-breakdown}" is refused although it draws as "詳細はp.12"; a long `refFormat` makes a figure fail at draw time quoting text the user never wrote. Check the shape and the figures on the replaced deck (`refIssues` on the raw text); paths do not change.
- **M2** `pageNumbers` off by default even in decks with `{ref:` or `map.items`. No existing deck has either: turn the numbers on there by default, with `pageNumbers: false` to turn them off.

### Minor
- m1 The .pptx number is fixed text; a `<a:fld type="slidenum">` with the number as its cached text follows a reorder in PowerPoint.
- m2 The number at y = 696 sits 4 px under the last source line, same size and colour: it reads as part of the source. State the y; put it lower.
- m3 No escape; `{ref: x}` (with a space, the form the fault-tree spec teaches) gives a bare "not an id"; full-width braces stay silently.
- m4 Refs in `.ts` figures are drawn as written with no warning.
- m5 `refFormat` is itself one of "every string": `"{page}{ref:x}"` would put a ref into every replacement. Leave it out; refuse braces other than `{page}`.
- m6 Issues in `.json` figure files have no file name (existing pattern).
- m7 One issue per occurrence: a renamed id referenced N times gives N issues, capped at MAX_ISSUES, hiding others.
- m8 The id pattern cannot live in the schema alone (the validator ignores `pattern`): say `refIssues` checks it.
- m9 With `pageNumbers`, inserting a slide redraws every later slide in `serve`, figures included (correct, slow on large decks).
- m10 The Edge bundle budget.

## What was done with them
M1: the deck is checked after the references are replaced (`replaceRefs`), the references themselves on the text as written (D4). M2: on by default in a deck with a reference or a table of items (D6). m1: the number is a slide-number field in the .pptx. m2: the box starts at y = 700. m3: spaces around the id are allowed; no escape (written in D2). m5: `refFormat` is not replaced and takes no other braces. m7: one issue per id per text. m8, m9, m10: written in the ADR. m4, m6: left (noted under まだやらないこと).
