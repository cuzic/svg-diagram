// A JSON spec as a one-slide PowerPoint file, where there is no file system and no native code, such as a Cloudflare Worker
// ("svg-diagram/pptx/edge"). The same writer as `svg-diagram pptx` (ADR 0027): boxes, tables and connectors become native shapes, the
// other bands pictures (SVG with a PNG fallback). What the Node shell does with resvg and node:zlib is the caller's here: it hands in the
// text engine (as for renderSpecEdge) and a function that turns an SVG into a PNG. The pictures' text is turned into outlines first, so
// neither the PNG nor the SVG depends on fonts.
import {renderBrowserDiagramWithCore} from './legacy-core.ts';
import {SpecError, layoutIssue, specToDiagram, type SpecIssue} from './spec.ts';
import {MAX_EDGE_HEIGHT, TextEngineError, guardedEngine, planFindings, type TextEngine} from './spec-edge-core.ts';
import {planSlide, fontsOf} from './pptx/slide.ts';
import {outlinePptxPictures, renderPptxEdgeWith, type PptxEdgeOptions, type PptxEdgeResult, type FigurePlan} from './pptx-edge-core.ts';
import {LayoutBudgetReached, withEdgeBudget, type LayoutWork} from './layout-work-budget.ts';
import type {Diagram} from './types/core.ts';
import {widenDiagram} from './deck-layout.ts';
import {askTextSize} from './flow-grow.ts';
import {definitionFor} from './full-definitions.ts';

export {zipPackage, type PptxEdgeOptions, type PptxEdgeResult, type FigurePlan} from './pptx-edge-core.ts';

export {TextEngineError, type TextEngine} from './spec-edge-core.ts';

type FigureOptions = Pick<PptxEdgeOptions, 'font' | 'maxHeight'>;

/** The spec as a slide plan, or the issues that stop it (with their places in the spec). Throws TextEngineError as renderPptxEdge does. */
export async function planFigureEdge(spec: unknown, engine: TextEngine, opts: FigureOptions = {}, width?: number, textSize?: number) {
  return (await withEdgeBudget(work => planFigureWithWork(spec, engine, opts, width, textSize, work))).result;
}

/** @internal The deck owns the budget and handles the signal for the entire slide. */
export async function planFigureWithWork(spec: unknown, engine: TextEngine, opts: FigureOptions, width?: number, textSize?: number, work?: LayoutWork): Promise<FigurePlan | {issues: SpecIssue[]}> {
  if (work) work.check();
  let d: Diagram;
  try { d = widenDiagram(specToDiagram(spec), width); askTextSize(d.bands, textSize, definitionFor); }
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

/**
 * The spec as a .pptx. A bad spec or a figure that cannot be laid out comes back as issues; a failure of the engine that was handed in
 * throws TextEngineError, and one of `rasterize` throws as it is. The drawing's own checks are renderSpecEdge's: run that first.
 */
export async function renderPptxEdge(spec: unknown, givenEngine: TextEngine, opts: PptxEdgeOptions): Promise<PptxEdgeResult> {
  const engine = guardedEngine(givenEngine);
  return renderPptxEdgeWith(opts, work => planFigureWithWork(spec, engine, opts, undefined, undefined, work));
}
