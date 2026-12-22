// A question slide (ADR 0099): `layout: "question"` with `question` and `answer`. The question is drawn where a heading is, the answer under it
// in its place of the lead, larger and in the accent colour; the speaker notes start with the question. Pure: the slide is rewritten into
// the fields lib/deck-layout.ts draws (title and answer), so `serve`, `site` and `pptx-deck` draw it alike.
import {text, type Json, type JsonSchema, type SpecIssue} from './spec-kit.ts';

/** The line the speaker notes start with. */
export const NOTES_QUESTION = '問い: ';

/** A slide's own fields (D1). */
export const questionFields = (): Record<string, JsonSchema> => ({
  question: text('Question layout only: the question the slide answers, drawn where the heading is (and copied to the head of the notes).', 120),
  answer: text('Question layout only: the answer, drawn under the question in place of the lead, larger and in the accent colour.', 300),
});

/** What the schema cannot say (D2): a question slide needs a question and has no title or lead of its own; the two fields are its only. */
export function questionIssues(input: unknown): SpecIssue[] {
  const slides = (input as Json | null)?.['slides'], issues: SpecIssue[] = [];
  if (!Array.isArray(slides)) return issues;
  slides.forEach((s: unknown, i) => {
    if (typeof s !== 'object' || s === null) return;
    const slide = s as Json;
    if (slide['layout'] === 'question') {
      if (slide['question'] === undefined) issues.push({path: `slides[${i}].question`, message: 'a question slide needs a question'});
      if (slide['title'] !== undefined) issues.push({path: `slides[${i}].title`, message: 'is not drawn on a question slide: the question is its heading (take the title out, or write it as the question)'});
      if (slide['lead'] !== undefined) issues.push({path: `slides[${i}].lead`, message: 'is not drawn on a question slide: the answer takes its place (write it as the answer)'});
      return;
    }
    for (const k of ['question', 'answer']) if (slide[k] !== undefined) issues.push({path: `slides[${i}].${k}`, message: 'is drawn only on a question slide: add "layout": "question" to the slide, or take it out'});
  });
  return issues;
}

type Slide = {layout?: string; question?: string; answer?: string; title?: string; notes?: string};

/** The deck with each question slide as the fields the layout draws: the question as its title, the answer, the notes headed by the question. */
export function withQuestions<D extends {slides: readonly object[]}>(deck: D): D {
  const slides = deck.slides as readonly Slide[];
  if (!slides.some(s => s.layout === 'question')) return deck;
  return {...deck, slides: slides.map(s => {
    if (s.layout !== 'question') return s;
    const {layout: _l, question, ...rest} = s;
    const notes = `${NOTES_QUESTION}${question ?? ''}${s.notes ? `\n${s.notes}` : ''}`;
    return {...rest, title: question, notes};
  })};
}
