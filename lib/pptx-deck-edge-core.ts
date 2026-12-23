// A deck (lib/deck-spec.ts) as one PowerPoint file of 16:9 slides, where there is no file system and no native code, such as a Cloudflare
// Worker ("svg-diagram/pptx/deck/edge", ADR 0055). Each figure is drawn as renderPptxEdge draws one (native shapes, pictures with a PNG
// fallback) and scaled onto its slide with the heading, lead, callouts, source and notes (lib/pptx/deck.ts).
import {prepareDeck} from './deck-prepare.ts';
import {deckAcceptFor, deckFindings, deckOutline, type DeckFinding} from './deck-rules.ts';
import {capped} from './spec-validation.ts';
import type {SpecIssue} from './spec-kit.ts';
import {autoColumns, cellPaths, columnKind, listOf, columnFallbackWarning, columnFigurePath, columnSpec, figurePath, figureProblemMessages, fitOf, sharedColumns, withAreaColumns, withCalloutObjects, type DeckSpec} from './deck-spec-core.ts';
import {DOC_LAYOUT_WIDTH, chooseColumns, columnWidths, figureRooms, fillSearch, maxScale, ruleIds, type FigureFit} from './deck-layout.ts';
import {growFigure} from './deck-grow.ts';
import {fillWidthMessage, fillWidthNote} from './deck-fill-width.ts';
import {guardedEngine, type TextEngine} from './spec-edge-core.ts';
import {zipPackage, type FigurePlan, type PptxEdgeOptions} from './pptx-edge-core.ts';
import {figurePartTypes, deckEntries, listPath, minTextPt, placeShapes, planDeckSlide, slideIssues, type DeckFigure, type PlannedSlide, type TextWidth} from './pptx/deck.ts';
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
  /** ADR 0095 C5: what the deck as a whole says to fix, by rule (accepted ones as info, with the reason). Empty without a file. */
  findings: DeckFinding[];
  /** ADR 0095 D1: the slides' titles in order, the cover left out: read them alone to see whether they make the argument. */
  outline: string[];
}

const noneAt = (issues: SpecIssue[]): DeckEdgeResult => ({pptx: null, issues: capped(issues), warnings: [], slides: [], findings: [], outline: []});

/**
 * The deck as a .pptx. A bad deck, a figure that cannot be laid out or a slide with no room for its figure comes back as issues; a failure of
 * the engine throws TextEngineError, and one of `rasterize` throws as it is. Each figure's own checks are renderSpecEdge's: run that first.
 */
/**
 * ADR 0095 C5: the deck's own findings and its outline, without drawing it, for a caller that draws the figures itself (MCP's render_deck).
 * The deck must be valid (validateDeck).
 */
export function deckReview(input: unknown): {findings: DeckFinding[]; outline: string[]} {
  const written = withCalloutObjects(input) as DeckSpec, prepared = prepareDeck(written);
  return {findings: deckFindings(prepared, written.accept, written), outline: deckOutline(prepared)};
}

export async function renderDeckPptxEdgeWith(input: unknown, givenEngine: TextEngine, opts: PptxEdgeOptions, services: {
  validate(input: unknown): SpecIssue[];
  /** `width`: a layout width past the spec's own 940 (a wide room, B6). */
  /** `textSize`: larger labels asked of the parts that can use them (the second drawing, ADR 0085 D2). */
  plan(spec: unknown, engine: TextEngine, width?: number, textSize?: number): Promise<FigurePlan | {issues: SpecIssue[]}>;
}): Promise<DeckEdgeResult> {
  const pngScale = opts.pngScale ?? 2;
  if (!(Number.isFinite(pngScale) && pngScale > 0)) throw new Error(`pngScale must be a positive number (got ${String(pngScale)})`);
  const invalid = services.validate(input);
  if (invalid.length) return noneAt(invalid);
  // ADR 0096 D1: a slide's areas drawn as columns that know their places; their messages placed back on the cells
  // ADR 0095 C6: the deck's accept handed to its figures, the ones prepareDeck makes (maps) too; the caller checks each figure with renderSpecEdge first: hand it deckAcceptFor's too
  const written = withCalloutObjects(input) as DeckSpec, prepared = deckAcceptFor(prepareDeck(written)), deck = withAreaColumns(prepared), paths = cellPaths(written), engine = guardedEngine(givenEngine), fonts = fontsOf(opts.font);
  const none = (found: SpecIssue[]): DeckEdgeResult => noneAt(found.map(paths.issue));
  const issues: SpecIssue[] = [];
  /** A figure planned as PowerPoint shapes: slide i's own, or its column j's (ADR 0058). */
  const fallbacks: SpecIssue[] = [];
  const width: TextWidth = (text, size, bold) => engine.textBox(text, 'sans', size, bold ? 700 : 400).w;
  /** ADR 0085 D2: `f` (laid out at layout width `at`, or the spec's own) planned again with larger labels when that comes out larger on the slide. */
  const grownPlan = async (spec: unknown, f: FigurePlan, room: {w: number; h: number} | null, cap: number, at?: number): Promise<FigurePlan> => {
    const sized = (p: FigurePlan) => ({w: p.width, h: p.height, flags: ruleIds(p.findings), clean: p.problems.length === 0, f: p});
    const out = await growFigure(spec, sized(f), room, cap, async size => {
      const again = await (at === undefined ? services.plan(spec, engine, undefined, size) : at > DOC_LAYOUT_WIDTH ? services.plan(spec, engine, at, size) : services.plan({...(spec as object), width: at}, engine, undefined, size));
      return 'issues' in again ? null : sized(again);
    });
    return out.f;
  };
  /** ADR 0106 D5: the `deck-fill-width` warning for a spec that gives its own width, planned as `f` in `room` on a 'fill' slide (no `accept` here: the project's is not read). */
  const fillWidth = async (spec: unknown, f: FigurePlan, room: {w: number; h: number}, cap: number, path: string): Promise<void> => {
    if (typeof spec !== 'object' || spec === null || Array.isArray(spec) || (spec as {width?: unknown}).width === undefined) return;
    const {width: _own, ...rest} = spec as Record<string, unknown>;
    const note = await fillWidthNote(room, cap, {w: f.width, h: f.height, flags: ruleIds(f.findings)}, async w => {
      const g = await (w === null ? services.plan(rest, engine) : w > DOC_LAYOUT_WIDTH ? services.plan(rest, engine, w) : services.plan({...rest, width: w}, engine));
      return 'issues' in g ? {ok: false, why: g.issues[0]?.message ?? ''} : {ok: true, w: g.width, h: g.height, value: null, flags: ruleIds(g.findings)};
    });
    if (note) fallbacks.push({path, message: fillWidthMessage(note, false, DOC_LAYOUT_WIDTH)});
  };
  const plan = async (i: number, spec: unknown, fit: FigureFit, room: {w: number; h: number} | null, j?: number, columnPx?: number): Promise<DeckFigure & {native: number} | undefined> => {
    if (spec === undefined) return undefined;
    const place = (p: string | null) => j === undefined ? figurePath(i, p) : columnFigurePath(i, j, p);
    // 'fill' (ADR 0060): a spec that gives no width of its own is laid out at the width that draws it largest in its room
    if (fit === 'fill' && room && typeof spec === 'object' && spec !== null && !Array.isArray(spec) && (spec as {width?: unknown}).width === undefined) {
      let firstIssues: SpecIssue[] = [];
      const found = await fillSearch(room, maxScale(fit), async w => {
        const f = await (w === null ? services.plan(spec, engine) : w > DOC_LAYOUT_WIDTH ? services.plan(spec, engine, w) : services.plan({...spec, width: w}, engine));
        if ('issues' in f) { if (w === null || w > DOC_LAYOUT_WIDTH) firstIssues = f.issues; return {ok: false, why: f.issues[0]?.message ?? ''}; }
        return {ok: true, w: f.width, h: f.height, value: f, flags: ruleIds(f.findings)};
      });
      if (!found.ok) { issues.push(...firstIssues.map(x => ({path: place(x.path), message: x.message}))); return undefined; }
      if (j !== undefined && found.width === null && found.narrower) fallbacks.push({path: place(''), message: columnFallbackWarning(found.narrower.width, found.narrower.why)});
      const f = await grownPlan(spec, found.value, room, maxScale(fit), found.width ?? undefined);
      if (f.problems.length) { issues.push(...figureProblemMessages(f.problems).map(message => ({path: place(''), message}))); return undefined; }
      return {plan: f.plan, w: f.width, h: f.height, native: f.native};
    }
    // a column's figure is laid out at the column's width when it gives none; when it does not fit there, at the document's (ADR 0059)
    const narrow = j !== undefined && columnPx !== undefined ? columnSpec(spec, columnPx) : {spec, auto: null};
    let f = await services.plan(narrow.spec, engine);
    let drewNarrow = true;
    // a problem that only the deck's own choice of width brings is like a spec error at that width (ADR 0059 D3: draw at the document's width and warn, never an error)
    if (narrow.auto !== null && ('issues' in f || f.problems.length)) {
      const why = 'issues' in f ? f.issues[0]?.message ?? '' : f.problems[0] ?? '', wide = await services.plan(spec, engine);
      if (!('issues' in wide) && !wide.problems.length) fallbacks.push({path: columnFigurePath(i, j as number, ''), message: columnFallbackWarning(narrow.auto, why)});
      f = wide;
      drewNarrow = false;
    }
    if (drewNarrow && !('issues' in f) && !f.problems.length) {
      if (fit === 'fill' && room && narrow.auto === null) await fillWidth(spec, f, room, maxScale(fit), place(''));
      f = await grownPlan(narrow.spec, f, room, maxScale(fit));
    }
    if ('issues' in f) { issues.push(...f.issues.map(x => ({path: j === undefined ? figurePath(i, x.path) : columnFigurePath(i, j, x.path), message: x.message}))); return undefined; }
    if (f.problems.length) { issues.push(...figureProblemMessages(f.problems).map(message => ({path: place(''), message}))); return undefined; }
    return {plan: f.plan, w: f.width, h: f.height, native: f.native};
  };
  const figures: (DeckFigure & {native: number} | undefined)[] = [], columnFigures: (DeckFigure & {native: number} | undefined)[][] = [], shares: (number[] | undefined)[] = [];
  for (const [i, s] of deck.slides.entries()) {
    const fit = fitOf(deck, s);
    if (s.columns && autoColumns(deck, s)) {
      // the columns' shares chosen from what they hold (ADR 0061)
      const columns = s.columns;
      const chosen = await chooseColumns({...s, columns}, width, maxScale(fit), async (j, w) => {
        const spec = columns[j]?.figure;
        const searchable = typeof spec === 'object' && spec !== null && !Array.isArray(spec) && (spec as {width?: unknown}).width === undefined;
        if (w !== null && !searchable) return {ok: false, why: 'the figure has a width of its own'};
        const f = await services.plan(w === null ? spec : {...(spec as object), width: w}, engine);
        if ('issues' in f) { if (w === null) issues.push(...f.issues.map(x => ({path: columnFigurePath(i, j, x.path), message: x.message}))); return {ok: false, why: f.issues[0]?.message ?? ''}; }
        const inner = /<\/p:grpSpPr>([\s\S]*)<\/p:spTree>/.exec(f.plan.xml)?.[1] ?? '';
        return {ok: true, w: f.width, h: f.height, value: f, flags: ruleIds(f.findings), minPt: minTextPt(placeShapes(inner, 1, 0, 0))};
      });
      if (!chosen.ok) { if (!issues.length) issues.push({path: chosen.column === undefined ? `slides[${i}].columns` : listPath(`slides[${i}].columns[${chosen.column}]`, chosen.item), message: chosen.why}); figures.push(undefined); columnFigures.push([]); shares.push(undefined); continue; }
      const bad = chosen.figures.flatMap((f, j) => f ? figureProblemMessages(f.value.problems).map(message => ({path: columnFigurePath(i, j, ''), message})) : []);
      if (bad.length) { issues.push(...bad); figures.push(undefined); columnFigures.push([]); shares.push(undefined); continue; }
      figures.push(undefined);
      // ADR 0085 D2: each column's figure planned again with larger labels where its room (now the shares are chosen) makes that worthwhile
      const room = figureRooms({...s, columns: sharedColumns(columns, chosen.shares)}, width);
      const grownColumns = await Promise.all(chosen.figures.map((f, j) => f ? grownPlan(columns[j]?.figure, f.value, room.columns[j] ?? null, maxScale(fit), f.value.width) : undefined));
      // ADR 0106 D5: a column figure that keeps the width it gives, in the room its chosen share leaves
      for (const [j, f] of chosen.figures.entries()) { const box = room.columns[j]; if (f && box) await fillWidth(columns[j]?.figure, f.value, box, maxScale(fit), columnFigurePath(i, j, '')); }
      columnFigures.push(grownColumns.map(f => f ? {plan: f.plan, w: f.width, h: f.height, native: f.native} : undefined));
      shares.push(chosen.shares);
      continue;
    }
    const cols0 = s.columns ? sharedColumns(s.columns) : undefined, rooms = figureRooms({...s, columns: cols0}, width);
    figures.push(await plan(i, s.figure, fit, rooms.figure));
    const cols: (DeckFigure & {native: number} | undefined)[] = [];
    const px = columnWidths(cols0 ?? [], s.grid);
    for (const [j, c] of (s.columns ?? []).entries()) cols.push(await plan(i, c.figure, fit, rooms.columns[j] ?? null, j, px[j]));
    columnFigures.push(cols);
    shares.push(undefined);
  }
  if (issues.length) return none(issues);
  const planned: PlannedSlide[] = deck.slides.map(({figure: _spec, columns, ...s}, i) => {
    const f = figures[i];
    const cols = columns && sharedColumns(columns, shares[i]).map((c, j) => ({caption: c.caption, text: c.text, ...listOf(c), width: c.width, figure: columnFigures[i]?.[j], ...(c.cell ? {cell: c.cell} : {})}));
    return planDeckSlide({...s, fit: fitOf(deck, deck.slides[i] ?? {}), ...(f ? {figure: f} : {}), ...(cols ? {columns: cols} : {})}, fonts, width);
  });
  const warnings: SpecIssue[] = [...fallbacks];
  planned.forEach((p, i) => {
    const r = slideIssues(p, i, figures[i] !== undefined, (deck.slides[i]?.columns ?? []).map(columnKind), {figure: figurePartTypes(deck.slides[i]?.figure), columns: (deck.slides[i]?.columns ?? []).map(c => figurePartTypes(c.figure)), same: deck.slides[i]?.columnScale === 'same'});
    issues.push(...r.errors);
    warnings.push(...r.warnings);
  });
  if (issues.length) return none(issues);
  const pngs: Uint8Array[][] = [];
  for (const p of planned) {
    const list: Uint8Array[] = [];
    for (const pic of p.pictures) list.push(await opts.rasterize(pic.pngSvg, pngScale));
    pngs.push(list);
  }
  const pptx = await zipPackage(deckEntries(planned, pngs, deck.title));
  return {pptx, issues: [], warnings: capped(warnings.map(paths.issue)), findings: deckFindings(prepared, written.accept, written), outline: deckOutline(prepared), slides: planned.map((p, i) => ({scale: p.scale, minTextPt: p.minTextPt, native: (figures[i]?.native ?? 0) + (columnFigures[i] ?? []).reduce((n, f) => n + (f?.native ?? 0), 0), pictures: p.pictures.length, columns: (p.columns ?? []).map(c => ({scale: c.scale, minTextPt: c.minTextPt}))}))};
}
