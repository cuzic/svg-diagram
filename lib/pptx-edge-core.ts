import {growParts} from './flow-grow.ts';
import {planPreparedPptx, type SelectiveSlideOptions} from './pptx/selective.ts';
import {layoutIssue} from './spec-result.ts';
import {prepareSpecLayout, SpecError} from './spec-selective.ts';
import {outlineText} from './svg-outline.ts';
import {MAX_EDGE_HEIGHT, TextEngineError, missingIssues, planFindings, type EdgeIssue, type TextEngine} from './spec-edge-core.ts';
import type {SpecIssue} from './spec-kit.ts';
import {packageEntries, type SlidePlan} from './pptx/package.ts';
import {zipEntries, type ZipEntry} from './pptx/zip.ts';
import {LAYOUT_BUDGET_MESSAGE, LAYOUT_BUDGET_RULE, LayoutBudgetReached, withEdgeBudget, type EdgeWorkReport, type LayoutWork} from './layout-work-budget.ts';

export interface FigurePlan {plan: SlidePlan; width: number; height: number; native: number; /** The checks the figure raised: `[rule-id] …` (what a deck's 'fill' compares, ADR 0060), and the flag ids of findings that carry one, with no brackets (`terminal-wrapped@0:3`, ADR 0137 D7). */ findings: string[]; /** Its problems (what stops a build), as `message [rule-id]`; a deck stops at them. */ problems: string[]}

export interface PptxEdgeOptions {
  /** Draws a picture's SVG (text already outlined) as a PNG `scale` times its size. Required by the format as the fallback of every picture. */
  rasterize: (svg: string, scale: number) => Uint8Array | Promise<Uint8Array>;
  /** Typeface written into the text of the native shapes (default BIZ UDPGothic, which Windows has). */
  font?: string;
  /** PNG fallback scale (default 2). */
  pngScale?: number;
  maxHeight?: number;
}

export interface PptxEdgeResult {
  /** The .pptx file, or null when the spec could not be used or laid out. */
  pptx: Uint8Array | null;
  /** Why there is no file. */
  issues: EdgeIssue[];
  /** Warnings about the exported figure, with its place in the result. */
  warnings: SpecIssue[];
  /** How many bands became native shapes and how many pictures. */
  native: number;
  pictures: number;
  work: EdgeWorkReport;
}

export type SelectedFigureOptions = Parameters<typeof prepareSpecLayout>[1] & SelectiveSlideOptions & Pick<PptxEdgeOptions, 'maxHeight'>;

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

/** A stand-alone plan reports the fallback in the same format as its other findings. */
export async function planEdgeWithBudget(draw: (work?: LayoutWork) => Promise<FigurePlan | {issues: SpecIssue[]}>): Promise<(FigurePlan | {issues: EdgeIssue[]}) & {work: EdgeWorkReport}> {
  const {result, simplified, work} = await withEdgeBudget(draw);
  if (simplified && !('issues' in result)) result.findings.unshift(`[${LAYOUT_BUDGET_RULE}] ${LAYOUT_BUDGET_MESSAGE}`);
  return {...result, work};
}

export function layoutBudgetWarning(first: number, last = first): SpecIssue {
  const slides = first === last ? `${first + 1} 枚目` : `${first + 1}〜${last + 1} 枚目`;
  return {path: `slides[${first}]`, message: `${LAYOUT_BUDGET_MESSAGE}（${slides}）`};
}

export async function renderPptxEdgeWith(opts: PptxEdgeOptions, draw: (work?: LayoutWork) => Promise<FigurePlan | {issues: SpecIssue[]}>, counter?: LayoutWork | null): Promise<PptxEdgeResult> {
  const pngScale = opts.pngScale ?? 2;
  if (!(Number.isFinite(pngScale) && pngScale > 0)) throw new Error(`pngScale must be a positive number (got ${String(pngScale)})`);
  const {result, simplified, work} = await withEdgeBudget(draw, counter);
  const warnings = simplified ? [layoutBudgetWarning(0)] : [];
  if ('issues' in result) return {pptx: null, issues: result.issues, warnings, native: 0, pictures: 0, work};
  const {plan, native} = result;
  const pngs: Uint8Array[] = [];
  for (const picture of plan.pictures) pngs.push(await opts.rasterize(picture.pngSvg, pngScale));
  return {pptx: await zipPackage(packageEntries(plan, pngs)), issues: [], warnings, native, pictures: plan.pictures.length, work};
}

/** Raw deflate where the runtime has CompressionStream (Workers, browsers, Node 18+); stored otherwise. */
async function deflateRaw(data: Uint8Array): Promise<Uint8Array | undefined> {
  if (typeof CompressionStream === 'undefined') return undefined;
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The entries zipped, the XML deflated where the runtime can (PNGs are stored: they are compressed already). */
export async function zipPackage(files: readonly {name: string; data: Uint8Array}[]): Promise<Uint8Array> {
  const entries: ZipEntry[] = [];
  for (const e of files) entries.push({...e, deflated: e.name.endsWith('.png') ? undefined : await deflateRaw(e.data)});
  return zipEntries(entries);
}

export function outlinePptxPictures(spec: unknown, plan: SlidePlan, engine: TextEngine): SpecIssue[] {
  // a picture's text as outlines, an emoji as text the viewer's emoji font draws; a character the font lacks is the spec's to fix, as in drawing
  const missing: {text: string; char: string}[] = [];
  const outline = (svg: string): string => { const o = outlineText(svg, engine.font, engine.textBox, {liveEmoji: true}); missing.push(...o.missing); return o.svg; };
  plan.pictures = plan.pictures.map(p => ({svg: outline(p.svg), pngSvg: outline(p.pngSvg)}));
  return missing.length ? missingIssues(spec, missing) : [];
}
