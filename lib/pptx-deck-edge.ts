import {validateDeck} from './deck-spec.ts';
import {renderDeckPptxEdgeWith} from './pptx-deck-edge-core.ts';
import type {DeckEdgeResult} from './pptx-deck-edge-core.ts';
import {planFigureWithWork} from './pptx-edge-plan.ts';
import type {PptxEdgeOptions} from './pptx-edge-core.ts';
import type {TextEngine} from './spec-edge-core.ts';

export {TextEngineError, type TextEngine} from './spec-edge-core.ts';
export {deckSchema, validateDeck, MAX_SLIDES, type DeckSpec, type DeckSlide} from './deck-spec.ts';
export {deckReview, type DeckEdgeResult, type DeckSlideResult} from './pptx-deck-edge-core.ts';
/** ADR 0095 C6: the deck's accept on each figure spec, for the caller that checks the figures itself (renderSpecEdge) before drawing the deck. */
export {deckAcceptFor, type DeckFinding} from './deck-rules.ts';
export type DeckEdgeOptions = PptxEdgeOptions;

export function renderDeckPptxEdge(input: unknown, engine: TextEngine, opts: DeckEdgeOptions): Promise<DeckEdgeResult> {
  return renderDeckPptxEdgeWith(input, engine, opts, {validate: validateDeck, plan: (spec, guarded, width, textSize, work) => planFigureWithWork(spec, guarded, opts, width, textSize, work)});
}
