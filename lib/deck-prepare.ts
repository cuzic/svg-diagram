// What a deck becomes between its checks and its drawing (ADR 0110 D7): every field drawn from the deck's own lists rewritten into the
// fields the layout draws. One chain, for the file loader (`serve`, `site`, `pptx-deck`) and the Edge renderer alike, so they draw the same.
import {withItems} from './deck-items.ts';
import {withMaps, withTrails} from './deck-sections.ts';
import {withQuestions} from './deck-question.ts';
import type {DeckSpec} from './deck-spec-core.ts';

/** The deck as it is drawn: items (ADR 0110), maps (ADR 0098), question slides (ADR 0099), then each slide's breadcrumb (ADR 0097). */
export function prepareDeck<D extends DeckSpec>(deck: D): D {
  return withTrails(withQuestions(withMaps(withItems(deck))));
}
