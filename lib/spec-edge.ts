// Drawing a JSON spec where there is no file system and no native code, such as a Cloudflare Worker ("svg-diagram/spec/edge"). The caller hands in
// the text engine; the result is an SVG with its text as outlines, so the picture does not depend on the fonts of whoever opens it.
import {renderBrowserDiagramWithCore} from './legacy-core.ts';
import {SpecError, partCatalog, specToDiagram} from './spec.ts';
import {fieldsOf} from './spec-result.ts';
import {guardedEngine, MAX_EDGE_HEIGHT, unusedSpecEdge, renderDeckSpecEdgeWith, renderEdgeResult} from './spec-edge-core.ts';
import type {RenderSpecEdgeResult, TextEngine} from './spec-edge-core.ts';
import type {LayoutWork} from './layout-work-budget.ts';
import {idPrefixProblem, prepareForEmbedding} from './svg-ids.ts';
import type {EmbedOptions} from './svg-ids.ts';
import type {Diagram} from './types/core.ts';

export {guardedEngine, MAX_EDGE_HEIGHT, missingIssues, TextEngineError} from './spec-edge-core.ts';
export {lightSideOf} from './appearance-auto.ts';
export type {TextEngine} from './spec-edge-core.ts';
export {harfbuzzTextEngine} from './text-engine-hb.ts';
export type {EngineFonts, FontData, HarfBuzzLike} from './text-engine-hb.ts';
export type {OutlineFont} from './svg-outline.ts';
export type {RenderSpecResult} from './spec-result.ts';
export type {RenderDeckSpecEdgeResult, RenderSpecEdgeResult} from './spec-edge-core.ts';
export {EDGE_TIME_LIMIT_MS, EDGE_HEAVY_UNITS, type EdgeWorkReport} from './layout-work-budget.ts';

type EdgeOptions = {maxHeight?: number} & EmbedOptions;

/**
 * Draw and check a spec, and turn its text into outlines. A bad spec, a figure that does not fit, or a character the font lacks comes back in the
 * result, with its place. A failure of the engine that was handed in throws TextEngineError.
 */
export async function renderSpecEdge(spec: unknown, givenEngine: TextEngine, opts: EdgeOptions = {}): Promise<RenderSpecEdgeResult> {
  return drawSpecEdge(spec, guardedEngine(givenEngine), opts);
}

/** Draw the figures of an already validated deck in slide order with one shared budget. */
export async function renderDeckSpecEdge(slides: readonly {figure?: unknown}[], givenEngine: TextEngine, opts: EdgeOptions = {}) {
  const engine = guardedEngine(givenEngine);
  return renderDeckSpecEdgeWith(slides, (figure, work) => drawSpecEdge(figure, engine, opts, work));
}

async function drawSpecEdge(spec: unknown, engine: TextEngine, opts: EdgeOptions, counter?: LayoutWork | null): Promise<RenderSpecEdgeResult> {
  const bad = opts.idPrefix === undefined ? null : idPrefixProblem(opts.idPrefix);
  if (bad) return unusedSpecEdge([{path: '', message: bad}], counter);
  let d: Diagram;
  try { d = specToDiagram(spec); }
  catch (e) {
    if (e instanceof SpecError) return unusedSpecEdge([...e.issues], counter);
    throw e;
  }
  const r = await renderEdgeResult(spec, engine, opts.maxHeight ?? MAX_EDGE_HEIGHT, (measure, maxHeight, work) => renderBrowserDiagramWithCore(d, {measure, maxHeight}, work), counter, fieldsOf(partCatalog()));
  return r.svg === null ? r : {...r, svg: prepareForEmbedding(r.svg, opts)};
}
