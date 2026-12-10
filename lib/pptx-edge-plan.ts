// The full spec catalog is only needed by the non-selective PPTX entries.
import {definitionFor} from './full-definitions.ts';
import {LayoutBudgetReached, type LayoutWork} from './layout-work-budget.ts';
import {renderBrowserDiagramWithCore} from './legacy-core.ts';
import type {Diagram} from './types/core.ts';
import {widenDiagram} from './deck-layout.ts';
import {askTextSize} from './flow-grow.ts';
import {outlinePptxPictures, type FigurePlan, type PptxEdgeOptions} from './pptx-edge-core.ts';
import {fontsOf, planSlide} from './pptx/slide.ts';
import {MAX_EDGE_HEIGHT, TextEngineError, planFindings, type TextEngine} from './spec-edge-core.ts';
import {SpecError, layoutIssue, specToDiagram, type SpecIssue} from './spec.ts';

export type FigureOptions = Pick<PptxEdgeOptions, 'font' | 'maxHeight'>;

/** @internal The deck owns the budget and handles the signal for the entire slide. */
export async function planFigureWithWork(spec: unknown, engine: TextEngine, opts: FigureOptions, width?: number, textSize?: number, work?: LayoutWork, configure?: (diagram: Diagram) => Diagram): Promise<FigurePlan | {issues: SpecIssue[]}> {
  if (work) work.check();
  let d: Diagram;
  try {
    d = specToDiagram(spec);
    if (configure) d = configure(d);
    d = widenDiagram(d, width);
    askTextSize(d.bands, textSize, definitionFor);
  }
  catch (e) {
    if (e instanceof SpecError) return {issues: [...e.issues]};
    throw e;
  }
  const maxHeight = opts.maxHeight ?? MAX_EDGE_HEIGHT;
  let r: Awaited<ReturnType<typeof renderBrowserDiagramWithCore>>;
  try { r = await renderBrowserDiagramWithCore(d, {measure: engine.measure, maxHeight}, work); }
  catch (e) {
    if (e instanceof TextEngineError || e instanceof LayoutBudgetReached) throw e;
    return {issues: [layoutIssue(spec, e)]};
  }
  if (r.height > maxHeight) return {issues: [{path: '', message: `the figure is ${r.height}px tall; the limit is ${maxHeight}px`}]};
  const plan = planSlide(r.laidOut, fontsOf(opts.font));
  const missing = outlinePptxPictures(spec, plan, engine);
  if (missing.length) return {issues: missing};
  const {laidOut, verdict} = r;
  return {plan, width: Math.max(96, r.width), height: Math.max(96, r.height), native: laidOut.laidOut.length - plan.pictures.length, findings: planFindings(verdict, laidOut.heightFit), problems: verdict.problems};
}
