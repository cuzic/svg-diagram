// What a deck becomes between its checks and its drawing (ADR 0110 D7): every field drawn from the deck's own lists rewritten into the
// fields the layout draws. One chain, for the file loader (`serve`, `site`, `pptx-deck`) and the Edge renderer alike, so they draw the same.
import {withItems} from './deck-items.ts';
import {pageNumbersOn, withPageNumbers, withRefs} from './deck-refs.ts';
import {withMaps, withTrails} from './deck-sections.ts';
import {withQuestions} from './deck-question.ts';
import {withLists} from './deck-lists.ts';
import type {DeckSpec} from './deck-spec-core.ts';

/**
 * The deck as it is drawn: references as pages first (ADR 0111: the text of sections and items is then right where it is copied), items
 * (ADR 0110), maps (ADR 0098), question slides (ADR 0099), each slide's breadcrumb (ADR 0097), each list's plain text
 * (ADR 0127 D4), then its page number (ADR 0111 D6).
 */
export function prepareDeck<D extends DeckSpec>(deck: D): D {
  const drawn = withLists(withTrails(withQuestions(withMaps(withItems(withRefs(deck))))));
  return pageNumbersOn(deck) ? withPageNumbers(drawn) : drawn;
}
