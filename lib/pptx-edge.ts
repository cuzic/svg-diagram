// A JSON spec as a one-slide PowerPoint file, where there is no file system and no native code, such as a Cloudflare Worker
// ("svg-diagram/pptx/edge"). The same writer as `svg-diagram pptx` (ADR 0027): boxes, tables and connectors become native shapes, the
// other bands pictures (SVG with a PNG fallback). What the Node shell does with resvg and node:zlib is the caller's here: it hands in the
// text engine (as for renderSpecEdge) and a function that turns an SVG into a PNG. The pictures' text is turned into outlines first, so
// neither the PNG nor the SVG depends on fonts.
import {planFigureWithWork, type FigureOptions} from './pptx-edge-plan.ts';
import {planEdgeWithBudget, renderPptxEdgeWith, type PptxEdgeOptions, type PptxEdgeResult} from './pptx-edge-core.ts';
import {guardedEngine, type TextEngine} from './spec-edge-core.ts';

export {zipPackage, type PptxEdgeOptions, type PptxEdgeResult, type FigurePlan} from './pptx-edge-core.ts';

export {TextEngineError, type TextEngine} from './spec-edge-core.ts';

/** The spec as a slide plan, or the issues that stop it (with their places in the spec). Throws TextEngineError as renderPptxEdge does. */
export async function planFigureEdge(spec: unknown, engine: TextEngine, opts: FigureOptions = {}, width?: number, textSize?: number) {
  return planEdgeWithBudget(work => planFigureWithWork(spec, engine, opts, width, textSize, work));
}

/**
 * The spec as a .pptx. A bad spec or a figure that cannot be laid out comes back as issues; a failure of the engine that was handed in
 * throws TextEngineError, and one of `rasterize` throws as it is. The drawing's own checks are renderSpecEdge's: run that first.
 */
export async function renderPptxEdge(spec: unknown, givenEngine: TextEngine, opts: PptxEdgeOptions): Promise<PptxEdgeResult> {
  const engine = guardedEngine(givenEngine);
  return renderPptxEdgeWith(opts, work => planFigureWithWork(spec, engine, opts, undefined, undefined, work));
}
