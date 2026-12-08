import {guardedEngine, MAX_EDGE_HEIGHT, planFindings, TextEngineError, type TextEngine} from './spec-edge-core.ts';
import {outlinePptxPictures, renderPptxEdgeWith, type PptxEdgeOptions, type PptxEdgeResult, type FigurePlan} from './pptx-edge-core.ts';
import {LayoutBudgetReached, withEdgeBudget, type LayoutWork} from './layout-work-budget.ts';
import {growParts} from './flow-grow.ts';
import {prepareSpecLayout, SpecError} from './spec-selective.ts';
import type {SpecIssue} from './spec-kit.ts';
import {layoutIssue} from './spec-result.ts';
import {planPreparedPptx, type SelectiveSlideOptions} from './pptx/selective.ts';

export {TextEngineError, type TextEngine} from './spec-edge-core.ts';

export type SelectedFigureOptions = Parameters<typeof prepareSpecLayout>[1] & SelectiveSlideOptions & Pick<PptxEdgeOptions, 'maxHeight'>;
type Options = SelectedFigureOptions & PptxEdgeOptions;

/** `width`: the deck's layout width past the spec's 940 (a wide slide room, B6); not an option, so a caller's or a figure's own width is never overridden. */
export async function planSelectedFigureEdge(spec: unknown, engine: TextEngine, opts: SelectedFigureOptions, wide?: number, textSize?: number) {
  return (await withEdgeBudget(work => planSelectedFigureWithWork(spec, engine, opts, wide, textSize, work))).result;
}

/** @internal The deck owns the budget and handles the signal for the entire slide. */
export async function planSelectedFigureWithWork(spec: unknown, engine: TextEngine, opts: SelectedFigureOptions, wide?: number, textSize?: number, work?: LayoutWork): Promise<FigurePlan | {issues: SpecIssue[]}> {
  if (work) work.check();
  const maxHeight = opts.maxHeight ?? MAX_EDGE_HEIGHT;
  let prepared: Awaited<ReturnType<ReturnType<typeof prepareSpecLayout>>>;
  try { prepared = await prepareSpecLayout(spec, textSize === undefined ? opts : {...opts, parts: growParts(opts.parts, textSize)}, wide)(engine.measure, maxHeight, work); }
  catch (error) {
    if (error instanceof SpecError) return {issues: [...error.issues]};
    if (error instanceof TextEngineError || error instanceof LayoutBudgetReached) throw error;
    return {issues: [layoutIssue(spec, error)]};
  }
  if (prepared.placed.canvasHeight > maxHeight) {
    return {issues: [{path: '', message: `the figure is ${prepared.placed.canvasHeight}px tall; the limit is ${maxHeight}px`}]};
  }
  const {plan, native} = planPreparedPptx(prepared, {...opts, title: opts.title ?? prepared.placed.title});
  const issues = outlinePptxPictures(spec, plan, engine);
  if (issues.length) return {issues};
  const {width, canvasHeight, heightFit} = prepared.placed;
  return {plan, native, width: Math.max(96, width), height: Math.max(96, canvasHeight), findings: planFindings(prepared.verdict, heightFit), problems: prepared.verdict.problems};
}

/** Draw a spec using only the selected parts and PPTX adapters in a portable runtime. */
export async function renderPptxEdge(spec: unknown, givenEngine: TextEngine, opts: Options): Promise<PptxEdgeResult> {
  const engine = guardedEngine(givenEngine);
  return renderPptxEdgeWith(opts, work => planSelectedFigureWithWork(spec, engine, opts, undefined, undefined, work));
}
