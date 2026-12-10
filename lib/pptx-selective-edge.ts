import {guardedEngine, type TextEngine} from './spec-edge-core.ts';
import {planEdgeWithBudget, planSelectedFigureWithWork, renderPptxEdgeWith, type PptxEdgeOptions, type PptxEdgeResult, type SelectedFigureOptions} from './pptx-edge-core.ts';

export {TextEngineError, type TextEngine} from './spec-edge-core.ts';
export type {SelectedFigureOptions} from './pptx-edge-core.ts';

type Options = SelectedFigureOptions & PptxEdgeOptions;

/** `width`: the deck's layout width past the spec's 940 (a wide slide room, B6); not an option, so a caller's or a figure's own width is never overridden. */
export async function planSelectedFigureEdge(spec: unknown, engine: TextEngine, opts: SelectedFigureOptions, wide?: number, textSize?: number) {
  return planEdgeWithBudget(work => planSelectedFigureWithWork(spec, engine, opts, wide, textSize, work));
}

/** Draw a spec using only the selected parts and PPTX adapters in a portable runtime. */
export async function renderPptxEdge(spec: unknown, givenEngine: TextEngine, opts: Options): Promise<PptxEdgeResult> {
  const engine = guardedEngine(givenEngine);
  return renderPptxEdgeWith(opts, work => planSelectedFigureWithWork(spec, engine, opts, undefined, undefined, work));
}
