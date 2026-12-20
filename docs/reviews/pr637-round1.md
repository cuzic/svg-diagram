# PR #637 review (Opus, round 1)

Target: feat/deck-rules @ e9e02113

## Conclusion
No Major findings. The precedence project < deck < figure holds on the CLI, present and Edge paths; `prepareDeck` keeps slide indices; the validator change leaves `additionalProperties: false` as it was; both returns of `DeckEdgeResult` carry the new fields.

## Findings and what was done
- m1 (Minor): Edge applied `deckAcceptFor` before `prepareDeck`, so a figure that `prepareDeck` makes (a map, an item table, a "here" slide's map) did not get the deck's accept. → Fixed: Edge applies it after `prepareDeck`; test added.
- m2 (Minor): the Edge `deck-fill-width` warning reads no accept, and a spec figure's own `accept["deck-fill-width"]` is not read on the CLI either. → Left: it predates this PR (the warning is the deck's, written without a rule id on Edge). Recorded in the ADR's results as a known limit.
- m3 (Minor): the deck's accept merged into a figure's could pass the 30-id limit and refuse a deck whose parts are each valid. → Fixed: a deck holds 30 ids, a figure 60 (the deck's and its own); test added.
- m4 (Minor): the path of a title finding named `slides[i].title` for a question slide (written as `question`) and a "here" slide (its section's title). → Fixed: `deckFindings` takes the deck as written and names `question`, `item` or `section`; `LoadedDeck.written` carries it on the CLI and present.
- m5 (Minor): an agenda item's number (「K1 」) put before the title hid a callout that repeats the title. → Fixed: the number is taken off before the checks.
- n6 (nit): 「https://example.com の使い方」 was read as a label. → Fixed: a colon followed by `//` is not a label's.
- n7 (nit): an empty key's path ends in `accept.`. → Left (the message says the key must not be empty).
- n8 (nit, unverified by the reviewer): reasons may count towards the spec's text limit. → Left: a reason is text the writer sends, and the limit is on what a spec holds.
