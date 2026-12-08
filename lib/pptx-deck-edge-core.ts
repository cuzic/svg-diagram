// A deck (lib/deck-spec.ts) as one PowerPoint file of 16:9 slides, where there is no file system and no native code, such as a Cloudflare
// Worker ("svg-diagram/pptx/deck/edge", ADR 0055). Each figure is drawn as renderPptxEdge draws one (native shapes, pictures with a PNG
// fallback) and scaled onto its slide with the heading, lead, callouts, source and notes (lib/pptx/deck.ts).
import {capped} from './spec-validation.ts';
import type {SpecIssue} from './spec-kit.ts';
import {autoColumns, columnFallbackWarning, columnFigurePath, columnSpec, figurePath, figureProblemMessages, fitOf, sharedColumns, withCalloutObjects, type DeckSpec} from './deck-spec-core.ts';
import {DOC_LAYOUT_WIDTH, chooseColumns, columnWidths, figureRooms, fillSearch, maxScale, ruleIds, type FigureFit} from './deck-layout.ts';
import {growFigure, growsText} from './deck-grow.ts';
import {edgeBudget, LAYOUT_PART_WORK, LAYOUT_SLIDE_WORK, LayoutBudgetReached, LayoutTooHeavy, placementWork, type LayoutWork} from './layout-work-budget.ts';
import {guardedEngine, type TextEngine} from './spec-edge-core.ts';
import {layoutBudgetWarning, zipPackage, type FigurePlan, type PptxEdgeOptions} from './pptx-edge-core.ts';
import {figurePartTypes, deckEntries, minTextPt, placeShapes, planDeckSlide, slideIssues, type DeckFigure, type PlannedSlide, type TextWidth} from './pptx/deck.ts';
import {fontsOf} from './pptx/slide-core.ts';

export interface DeckSlideResult {
  /** How much the figure was scaled onto the slide, and its smallest text after (pt); null without a figure. */
  scale: number | null;
  minTextPt: number | null;
  /** Bands that became native shapes, and pictures. */
  native: number;
  pictures: number;
  /** Per column (ADR 0058): its figure's scale and smallest text (null for a text column). */
  columns: {scale: number | null; minTextPt: number | null}[];
}

export interface DeckEdgeResult {
  /** The .pptx file, or null when the deck could not be used or a figure could not be laid out. */
  pptx: Uint8Array | null;
  /** Why there is no file, with places such as `slides[1].figure.parts[0].nodes[2]`. */
  issues: SpecIssue[];
  /** The file is made, but a slide may be hard to read (a figure scaled until its text is small). */
  warnings: SpecIssue[];
  slides: DeckSlideResult[];
}

const none = (issues: SpecIssue[], warnings: SpecIssue[] = []): DeckEdgeResult => ({pptx: null, issues: capped(issues), warnings, slides: []});
const deckFigure = ({plan, width: w, height: h, native}: FigurePlan) => ({plan, w, h, native});
const hasWidth = (spec: unknown) => (spec as {width?: number} | undefined)?.width !== undefined;
const drawn = (f: FigurePlan) => ({ok: true as const, w: f.width, h: f.height, value: f, flags: ruleIds(f.findings)});

// Medians of simplified deck layouts, normalized by the placement charge (bench/edge-budget).
// For each fit, the median is grouped by whether rooms share the slide. The two- and three-column medians
// round to the same factor. Count each column separately when adding the reserves.
const reserveFactors: Record<string, readonly number[]> = {
  causeTree: [54, 69, 145, 89],
  pdpc: [3, 5, 54, 3],
  flowchart: [51, 103, 184, 51],
  whyWhyTree: [5, 5, 14, 43],
  relationDiagram: [4, 4, 7, 32],
  classDiagram: [2, 2, 6, 19],
};
const basicReserveFactors = [1, 1, 3, 5];

function figureReserve(spec: unknown, fit: FigureFit, columns: number): number {
  const {parts = []} = (spec ?? {}) as {parts?: {type: string; nodes?: unknown[]; links?: {from?: unknown}[]; edges?: {from?: unknown}[]}[]};
  const slot = (fit === 'fill' && !hasWidth(spec) ? 2 : 0) + Number(columns > 1);
  let units = 0;
  for (const part of parts) {
    const factors = reserveFactors[part.type];
    if (!Array.isArray(factors)) { units += (basicReserveFactors[slot] ?? 1) * LAYOUT_PART_WORK; continue; }
    const edges = (part.links ?? part.edges ?? []).reduce((n, edge) => n + (Array.isArray(edge.from) ? edge.from.length : 1), 0);
    units += (factors[slot] ?? 1) * (LAYOUT_PART_WORK + placementWork(part.nodes?.length ?? 0, edges));
  }
  return units * (growsText(spec) ? 2 : 1);
}

/**
 * The deck as a .pptx. A bad deck, a figure that cannot be laid out or a slide with no room for its figure comes back as issues; a failure of
 * the engine throws TextEngineError, and one of `rasterize` throws as it is. Each figure's own checks are renderSpecEdge's: run that first.
 */
export async function renderDeckPptxEdgeWith(input: unknown, givenEngine: TextEngine, opts: PptxEdgeOptions, services: {
  validate(input: unknown): SpecIssue[];
  /** `width`: a layout width past the spec's own 940 (a wide room, B6). */
  /** `textSize`: larger labels asked of the parts that can use them (the second drawing, ADR 0085 D2). */
  plan(spec: unknown, engine: TextEngine, width?: number, textSize?: number, work?: LayoutWork): Promise<FigurePlan | {issues: SpecIssue[]}>;
}, mode: LayoutWork | null = edgeBudget()): Promise<DeckEdgeResult> {
  const pngScale = opts.pngScale ?? 2;
  if (!(Number.isFinite(pngScale) && pngScale > 0)) throw new Error(`pngScale must be a positive number (got ${String(pngScale)})`);
  const invalid = services.validate(input);
  if (invalid.length) return none(invalid);
  const deck = withCalloutObjects(input) as DeckSpec, engine = guardedEngine(givenEngine), fonts = fontsOf(opts.font);
  const issues: SpecIssue[] = [];
  /** A figure planned as PowerPoint shapes: slide i's own, or its column j's (ADR 0058). */
  const fallbacks: SpecIssue[] = [];
  const work = mode ?? undefined;
  let simplifiedFrom = work?.simplified ? 0 : undefined;
  const draw = (spec: unknown, at?: number, size?: number) => services.plan(spec, engine, at, size, work);
  const drawAt = (spec: unknown, at: number | null = null, size?: number) => at === null ? draw(spec, undefined, size)
    : at > DOC_LAYOUT_WIDTH ? draw(spec, at, size) : draw({...spec as object, width: at}, undefined, size);
  const report = (xs: SpecIssue[], path: (p: string) => string) => issues.push(...xs.map(x => ({path: path(x.path), message: x.message})));
  const width: TextWidth = (text, size, bold) => engine.textBox(text, 'sans', size, bold ? 700 : 400).w;
  /** ADR 0085 D2: `f` (laid out at layout width `at`, or the spec's own) planned again with larger labels when that comes out larger on the slide. */
  const grownPlan = async (spec: unknown, f: FigurePlan, room: {w: number; h: number} | null, cap: number, at?: number): Promise<FigurePlan> => {
    const sized = (p: FigurePlan) => ({...drawn(p), clean: p.problems.length === 0});
    const out = await growFigure(spec, sized(f), room, cap, async size => {
      const again = await drawAt(spec, at, size);
      return 'issues' in again ? null : sized(again);
    });
    return out.value;
  };
  const plan = async (i: number, spec: unknown, fit: FigureFit, room: {w: number; h: number} | null, j?: number, columnPx?: number): Promise<DeckFigure & {native: number} | undefined> => {
    if (spec === undefined) return undefined;
    const place = (p: string | null) => j === undefined ? figurePath(i, p) : columnFigurePath(i, j, p);
    let f: FigurePlan | {issues: SpecIssue[]};
    // 'fill' (ADR 0060): a spec that gives no width of its own is laid out at the width that draws it largest in its room
    if (fit === 'fill' && room && !hasWidth(spec)) {
      let firstIssues: SpecIssue[] = [];
      const found = await fillSearch(room, maxScale(fit), async w => {
        const f = await drawAt(spec, w);
        if ('issues' in f) { if (w === null || w > DOC_LAYOUT_WIDTH) firstIssues = f.issues; return {ok: false, why: f.issues[0]?.message ?? ''}; }
        return drawn(f);
      });
      if (!found.ok) { report(firstIssues, place); return undefined; }
      if (j !== undefined && found.width === null && found.narrower) fallbacks.push({path: place(''), message: columnFallbackWarning(found.narrower.width, found.narrower.why)});
      f = await grownPlan(spec, found.value, room, maxScale(fit), found.width ?? undefined);
    } else {
      // A column's figure without its own width is tried at the column's width (ADR 0059).
      const narrow = columnPx === undefined ? {spec, auto: null} : columnSpec(spec, columnPx);
      f = await draw(narrow.spec);
      if (narrow.auto !== null && ('issues' in f || f.problems.length)) {
        const why = 'issues' in f ? f.issues[0]?.message ?? '' : f.problems[0] ?? '';
        f = await draw(spec);
        if (!('issues' in f) && !f.problems.length) fallbacks.push({path: place(''), message: columnFallbackWarning(narrow.auto, why)});
      } else if (!('issues' in f) && !f.problems.length) f = await grownPlan(narrow.spec, f, room, maxScale(fit));
    }
    if ('issues' in f) { report(f.issues, place); return undefined; }
    if (f.problems.length) { issues.push(...figureProblemMessages(f.problems).map(message => ({path: place(''), message}))); return undefined; }
    return deckFigure(f);
  };
  const figures: (DeckFigure & {native: number} | undefined)[] = [], columnFigures: (DeckFigure & {native: number} | undefined)[][] = [], shares: (number[] | undefined)[] = [];
  const drawSlide = async (i: number, s: DeckSpec['slides'][number]): Promise<void> => {
    const fit = fitOf(deck, s);
    if (s.columns && autoColumns(deck, s)) {
      // the columns' shares chosen from what they hold (ADR 0061)
      const columns = s.columns;
      const chosen = await chooseColumns({...s, columns}, width, maxScale(fit), async (j, w) => {
        const spec = columns[j]?.figure;
        if (w !== null && hasWidth(spec)) return {ok: false, why: 'the figure has a width of its own'};
        const f = await drawAt(spec, w);
        if ('issues' in f) { if (w === null) report(f.issues, p => columnFigurePath(i, j, p)); return {ok: false, why: f.issues[0]?.message ?? ''}; }
        const inner = /<\/p:grpSpPr>([\s\S]*)<\/p:spTree>/.exec(f.plan.xml)?.[1] ?? '';
        return {...drawn(f), minPt: minTextPt(placeShapes(inner, 1, 0, 0))};
      });
      if (!chosen.ok) { if (!issues.length) issues.push({path: `slides[${i}].columns`, message: chosen.why}); return; }
      const bad = chosen.figures.flatMap((f, j) => f ? figureProblemMessages(f.value.problems).map(message => ({path: columnFigurePath(i, j, ''), message})) : []);
      if (bad.length) { issues.push(...bad); return; }
      // ADR 0085 D2: each column's figure planned again with larger labels where its room (now the shares are chosen) makes that worthwhile
      const room = figureRooms({...s, columns: sharedColumns(columns, chosen.shares)}, width);
      // A shared counter and line-scale state must see the columns in deck order, even with an asynchronous text engine.
      let previous = Promise.resolve();
      const grownColumns = await Promise.allSettled(chosen.figures.map((f, j) => {
        if (!f) return;
        const grow = () => grownPlan(columns[j]?.figure, f.value, room.columns[j] ?? null, maxScale(fit), f.value.width);
        if (!work) return grow();
        const next = previous.then(grow);
        previous = next.then(() => {}, () => {});
        return next;
      }));
      // Finish all columns before changing the shared mode. An engine failure still takes precedence over the budget signal.
      const failure = grownColumns.find(r => r.status === 'rejected' && !(r.reason instanceof LayoutBudgetReached));
      if (failure?.status === 'rejected') throw failure.reason;
      columnFigures[i] = grownColumns.map(r => {
        if (r.status === 'rejected') throw r.reason;
        return r.value && deckFigure(r.value);
      });
      shares[i] = chosen.shares;
      return;
    }
    const cols0 = s.columns ? sharedColumns(s.columns) : undefined, rooms = figureRooms({...s, columns: cols0}, width);
    figures[i] = await plan(i, s.figure, fit, rooms.figure);
    const cols: (DeckFigure & {native: number} | undefined)[] = [];
    const px = columnWidths(cols0 ?? []);
    for (const [j, c] of (s.columns ?? []).entries()) cols.push(await plan(i, c.figure, fit, rooms.columns[j] ?? null, j, px[j]));
    columnFigures[i] = cols;
  };
  const future: number[] = [];
  if (work && !work.simplified) {
    let units = 0;
    for (const slide of deck.slides.toReversed()) {
      future.push(units);
      const fit = fitOf(deck, slide), columns = slide.columns ?? [];
      units += LAYOUT_SLIDE_WORK + figureReserve(slide.figure, fit, 0);
      for (const column of columns) units += figureReserve(column.figure, fit, columns.length);
    }
    future.reverse();
  }
  try {
    for (const [i, slide] of deck.slides.entries()) {
      if (!work) { await drawSlide(i, slide); continue; }
      work.future = future[i] ?? 0;
      work.beginFigure(0);
      work.add(LAYOUT_SLIDE_WORK);
      const issueCount = issues.length, fallbackCount = fallbacks.length;
      try {
        await drawSlide(i, slide);
        work.check();
      }
      catch (error) {
        if (!(error instanceof LayoutBudgetReached) || error instanceof LayoutTooHeavy || work.simplified || !work.exceeded) throw error;
        issues.length = issueCount;
        fallbacks.length = fallbackCount;
        simplifiedFrom = i;
        work.simplified = true;
        await drawSlide(i, slide);
        work.check();
      }
    }
  } catch (error) {
    if (!(error instanceof LayoutTooHeavy) && !(work && work.tooHeavy)) throw error;
    return none([{path: '', message: 'デッキが重すぎて、時間内に描けない。デッキを分ける'}]);
  }
  const budgetWarnings = simplifiedFrom === undefined ? [] : [layoutBudgetWarning(simplifiedFrom, deck.slides.length - 1)];
  if (issues.length) return none(issues, budgetWarnings);
  const planned: PlannedSlide[] = deck.slides.map(({figure: _spec, columns, ...s}, i) => {
    const f = figures[i];
    const cols = columns && sharedColumns(columns, shares[i]).map((c, j) => ({caption: c.caption, text: c.text, width: c.width, figure: columnFigures[i]?.[j]}));
    return planDeckSlide({...s, fit: fitOf(deck, deck.slides[i] ?? {}), ...(f ? {figure: f} : {}), ...(cols ? {columns: cols} : {})}, fonts, width);
  });
  const warnings: SpecIssue[] = [...budgetWarnings, ...fallbacks];
  planned.forEach((p, i) => {
    const slide = deck.slides[i], columns = slide?.columns ?? [];
    const r = slideIssues(p, i, figures[i] !== undefined, columns.map(c => c.text === undefined ? 'figure' : 'text'), {figure: figurePartTypes(slide?.figure), columns: columns.map(c => figurePartTypes(c.figure))});
    issues.push(...r.errors);
    warnings.push(...r.warnings);
  });
  if (issues.length) return none(issues, budgetWarnings);
  const pngs: Uint8Array[][] = [];
  for (const p of planned) {
    const list: Uint8Array[] = [];
    for (const pic of p.pictures) list.push(await opts.rasterize(pic.pngSvg, pngScale));
    pngs.push(list);
  }
  const pptx = await zipPackage(deckEntries(planned, pngs, deck.title));
  return {pptx, issues: [], warnings: capped(warnings), slides: planned.map((p, i) => ({scale: p.scale, minTextPt: p.minTextPt, native: (figures[i]?.native ?? 0) + (columnFigures[i] ?? []).reduce((n, f) => n + (f?.native ?? 0), 0), pictures: p.pictures.length, columns: (p.columns ?? []).map(c => ({scale: c.scale, minTextPt: c.minTextPt}))}))};
}
