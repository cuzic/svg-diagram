// A deck (lib/deck-spec.ts) as one PowerPoint file of 16:9 slides, where there is no file system and no native code, such as a Cloudflare
// Worker ("svg-diagram/pptx/deck/edge", ADR 0055). Each figure is drawn as renderPptxEdge draws one (native shapes, pictures with a PNG
// fallback) and scaled onto its slide with the heading, lead, callouts, source and notes (lib/pptx/deck.ts).
import {prepareDeck} from './deck-prepare.ts';
import {deckAcceptFor, deckFindings, deckOutline, figureAccept, type DeckFinding} from './deck-rules.ts';
import {capped} from './spec-validation.ts';
import type {SpecIssue} from './spec-kit.ts';
import {autoColumns, cellPaths, columnKind, listOf, columnFallbackWarning, columnFigurePath, columnSpec, figurePath, figureProblemMessages, fitOf, sharedColumns, withAreaColumns, withCalloutObjects, type DeckSpec} from './deck-spec-core.ts';
import {DOC_LAYOUT_WIDTH, chooseColumns, columnWidths, contentWidth, figureRooms, fillSearch, maxScale, ruleIds, searchesWidth, stretchToRoom, type FigureFit} from './deck-layout.ts';
import {FULL_WIDTH_RULE, fillWidthMessage, fillWidthNote, fullWidthMessage} from './deck-fill-width.ts';
import {PAD_FLOOR} from './tokens.ts';
import {growFigure, growsText} from './deck-grow.ts';
import {figureReserve, futureSlideWork} from './edge-deck-work.ts';
import {deckTooHeavyIssue, edgeBudget, LAYOUT_SLIDE_WORK, LayoutBudgetReached, LayoutTooHeavy, reportEdgeWork, type EdgeWorkReport, type LayoutWork} from './layout-work-budget.ts';
import {guardedEngine, type EdgeIssue, type TextEngine} from './spec-edge-core.ts';
import {layoutBudgetWarning, zipPackage, type FigurePlan, type PptxEdgeOptions} from './pptx-edge-core.ts';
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
  issues: EdgeIssue[];
  /** The file is made, but a slide may be hard to read (a figure scaled until its text is small). */
  warnings: SpecIssue[];
  slides: DeckSlideResult[];
  /** ADR 0095 C5: what the deck as a whole says to fix, by rule (accepted ones as info, with the reason). Empty without a file. */
  findings: DeckFinding[];
  /** ADR 0095 D1: the slides' titles in order, the cover left out: read them alone to see whether they make the argument. */
  outline: string[];
  work: EdgeWorkReport;
}

const deckFigure = ({plan, width: w, height: h, native}: FigurePlan, inset = 0) => ({plan, w, h, native, ...(inset ? {inset} : {})});
const isSpecObject = (spec: unknown) => typeof spec === 'object' && spec !== null && !Array.isArray(spec);
const searchable = (spec: unknown) => isSpecObject(spec) && (spec as {width?: unknown}).width === undefined;
/** A plan as fillSearch takes it: its width without its `inset` on either side (ADR 0147 D2). */
const drawn = (f: FigurePlan, inset = 0) => ({ok: true as const, w: contentWidth(f.width, inset), h: f.height, value: f, flags: ruleIds(f.findings)});
/** ADR 0147 D2: a spec with no margin left and right (its top and bottom as written), as lib/deck-render-figure.ts makes it. */
const padless = (spec: unknown): unknown => {
  const pad = (spec as {pad?: unknown}).pad;
  return {...spec as object, pad: typeof pad === 'number' ? {x: 0, y: pad} : {...(typeof pad === 'object' && pad !== null ? pad : {}), x: 0}};
};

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
  plan(spec: unknown, engine: TextEngine, width?: number, textSize?: number, work?: LayoutWork): Promise<FigurePlan | {issues: SpecIssue[]}>;
}, mode: LayoutWork | null = edgeBudget()): Promise<DeckEdgeResult> {
  const noneAt = (issues: EdgeIssue[], warnings: SpecIssue[] = []): DeckEdgeResult =>
    ({pptx: null, issues: capped(issues), warnings, slides: [], findings: [], outline: [], work: reportEdgeWork(mode)});
  const pngScale = opts.pngScale ?? 2;
  if (!(Number.isFinite(pngScale) && pngScale > 0)) throw new Error(`pngScale must be a positive number (got ${String(pngScale)})`);
  const invalid = services.validate(input);
  if (invalid.length) return noneAt(invalid);
  // ADR 0096 D1: a slide's areas drawn as columns that know their places; their messages placed back on the cells
  // ADR 0095 C6: the deck's accept handed to its figures, the ones prepareDeck makes (maps) too; the caller checks each figure with renderSpecEdge first: hand it deckAcceptFor's too
  const written = withCalloutObjects(input) as DeckSpec, prepared = deckAcceptFor(prepareDeck(written)), deck = withAreaColumns(prepared), paths = cellPaths(written), engine = guardedEngine(givenEngine), fonts = fontsOf(opts.font);
  const none = (found: EdgeIssue[], warnings: SpecIssue[] = []): DeckEdgeResult => noneAt(found.map(paths.issue), warnings.map(paths.issue));
  const issues: SpecIssue[] = [];
  /** A figure planned as PowerPoint shapes: slide i's own, or its column j's (ADR 0058). */
  const fallbacks: SpecIssue[] = [];
  const work = mode ?? undefined;
  let simplifiedFrom = work?.simplified ? 0 : undefined;
  const acceptDefault = (spec: unknown) => !!work?.simplified && figurePartTypes(spec).some(kind => kind === 'causeTree' || kind === 'whyWhyTree');
  const draw = (spec: unknown, at?: number, size?: number) => services.plan(spec, engine, at, size, work);
  const drawAt = (spec: unknown, at: number | null = null, size?: number) => at === null ? draw(spec, undefined, size)
    : at > DOC_LAYOUT_WIDTH ? draw(spec, at, size) : draw({...spec as object, width: at}, undefined, size);
  const report = (xs: SpecIssue[], path: (p: string) => string) => issues.push(...xs.map(x => ({path: path(x.path), message: x.message})));
  const width: TextWidth = (text, size, bold) => engine.textBox(text, 'sans', size, bold ? 700 : 400).w;
  /** ADR 0085 D2: `f` (laid out at layout width `at`, or the spec's own) planned again with larger labels when that comes out larger on the slide. */
  const grownPlan = async (spec: unknown, f: FigurePlan, room: {w: number; h: number} | null, cap: number, at?: number, inset = 0): Promise<{plan: FigurePlan; textSize?: number}> => {
    const sized = (p: FigurePlan) => ({...drawn(p, inset), clean: p.problems.length === 0});
    let asked: number | undefined;
    const out = await growFigure(spec, sized(f), room, cap, async size => {
      asked = size;
      const again = await drawAt(spec, at, size);
      return 'issues' in again ? null : sized(again);
    });
    return out.value === f ? {plan: f} : {plan: out.value, textSize: asked};
  };
  // ADR 0147 D8: the deck's accept silences deck-full-width (a figure rule, so it is in figureAccept's)
  const accepted = figureAccept(written.accept);
  /** ADR 0147 D3 (2., 3.): the slide's one figure under 'full' (`f`, with the larger labels `textSize` when planned so) planned again as wide as its room; not once the layouts are simplified. */
  const widenedPlan = async (spec: unknown, f: FigurePlan, room: {w: number; h: number}, cap: number, inset: number, textSize: number | undefined, warn: boolean, path: string): Promise<FigurePlan> => {
    if (!inset || work?.simplified || f.problems.length) return f;
    const from = drawn(f, inset), k = Math.min(room.w / from.w, room.h / from.h, cap);
    const out = await stretchToRoom(room, k, from, async w => {
      const g = await drawAt(spec, w, textSize);
      return 'issues' in g ? {ok: false, why: g.issues[0]?.message ?? ''} : drawn(g, inset);
    }, inset);
    if (out.miss && warn && !accepted[FULL_WIDTH_RULE]) fallbacks.push({path, message: fullWidthMessage(out.miss)});
    return out.value;
  };
  /** ADR 0106 D5: the `deck-fill-width` warning for a spec that gives its own width, planned as `f` in `room` on a 'fill' slide (no `accept` here: the project's is not read). */
  const fillWidth = async (spec: unknown, f: FigurePlan, room: {w: number; h: number}, cap: number, path: string, inset = 0): Promise<void> => {
    // ADR 0094 A3-2: until simplification, drawAt charges the same trials (including bisection) as the main search.
    if (work?.simplified) return;
    if (typeof spec !== 'object' || spec === null || Array.isArray(spec) || (spec as {width?: unknown}).width === undefined) return;
    const {width: _own, ...rest} = spec as Record<string, unknown>;
    const note = await fillWidthNote(room, cap, drawn(f, inset), async w => {
      const g = await drawAt(rest, w);
      return 'issues' in g ? {ok: false, why: g.issues[0]?.message ?? ''} : {...drawn(g, inset), value: null};
    }, false, inset);
    if (note) fallbacks.push({path, message: fillWidthMessage(note, false, DOC_LAYOUT_WIDTH)});
  };
  const plan = async (i: number, spec: unknown, fit: FigureFit, room: {w: number; h: number} | null, j?: number, columnPx?: number, warnFull = false): Promise<DeckFigure & {native: number} | undefined> => {
    if (spec === undefined) return undefined;
    // ADR 0147 D1, D2: under 'full' the slide's one figure loses its margin left and right once, here (U1: a column's is drawn as under 'fill')
    const inset = fit === 'full' && j === undefined && room && isSpecObject(spec) ? PAD_FLOOR : 0;
    if (inset) spec = padless(spec);
    const place = (p: string | null) => j === undefined ? figurePath(i, p) : columnFigurePath(i, j, p);
    let f: FigurePlan | {issues: SpecIssue[]};
    // 'fill' (ADR 0060): a spec that gives no width of its own is laid out at the width that draws it largest in its room
    if (searchesWidth(fit) && room && searchable(spec)) {
      let firstIssues: SpecIssue[] = [];
      const found = await fillSearch(room, maxScale(fit), async w => {
        const f = await drawAt(spec, w);
        if ('issues' in f) { if (w === null || w > DOC_LAYOUT_WIDTH) firstIssues = f.issues; return {ok: false, why: f.issues[0]?.message ?? ''}; }
        return drawn(f, inset);
      }, undefined, acceptDefault(spec), inset);
      if (!found.ok) { report(firstIssues, place); return undefined; }
      if (j !== undefined && found.width === null && found.narrower) fallbacks.push({path: place(''), message: columnFallbackWarning(found.narrower.width, found.narrower.why)});
      const g = await grownPlan(spec, found.value, room, maxScale(fit), found.width ?? undefined, inset);
      f = await widenedPlan(spec, g.plan, room, maxScale(fit), inset, g.textSize, warnFull, place(''));
    } else {
      // A column's figure without its own width is tried at the column's width (ADR 0059).
      const narrow = columnPx === undefined ? {spec, auto: null} : columnSpec(spec, columnPx);
      f = await draw(narrow.spec);
      if (narrow.auto !== null && ('issues' in f || f.problems.length)) {
        const why = 'issues' in f ? f.issues[0]?.message ?? '' : f.problems[0] ?? '';
        f = await draw(spec);
        if (!('issues' in f) && !f.problems.length) fallbacks.push({path: place(''), message: columnFallbackWarning(narrow.auto, why)});
      } else if (!('issues' in f) && !f.problems.length) {
        if (searchesWidth(fit) && room && narrow.auto === null) await fillWidth(spec, f, room, maxScale(fit), place(''), inset);
        const g = await grownPlan(narrow.spec, f, room, maxScale(fit), undefined, inset);
        // ADR 0147 D4: a figure that gives its own width is widened as one the deck searched
        f = room ? await widenedPlan(narrow.spec, g.plan, room, maxScale(fit), inset, g.textSize, warnFull, place('')) : g.plan;
      }
    }
    if ('issues' in f) { report(f.issues, place); return undefined; }
    if (f.problems.length) { issues.push(...figureProblemMessages(f.problems).map(message => ({path: place(''), message}))); return undefined; }
    return deckFigure(f, inset);
  };
  const figures: (DeckFigure & {native: number} | undefined)[] = [], columnFigures: (DeckFigure & {native: number} | undefined)[][] = [], shares: (number[] | undefined)[] = [];
  const drawSlide = async (i: number, s: DeckSpec['slides'][number]): Promise<void> => {
    const fit = fitOf(deck, s);
    if (s.columns && autoColumns(deck, s)) {
      // the columns' shares chosen from what they hold (ADR 0061)
      const columns = s.columns;
      const chosen = await chooseColumns({...s, columns}, width, maxScale(fit), async (j, w) => {
        const spec = columns[j]?.figure;
        if (w !== null && !searchable(spec)) return {ok: false, why: 'the figure has a width of its own'};
        const f = await draw(w === null ? spec : {...spec as object, width: w});
        if ('issues' in f) { if (w === null) report(f.issues, p => columnFigurePath(i, j, p)); return {ok: false, why: f.issues[0]?.message ?? ''}; }
        const inner = /<\/p:grpSpPr>([\s\S]*)<\/p:spTree>/.exec(f.plan.xml)?.[1] ?? '';
        return {...drawn(f), minPt: minTextPt(placeShapes(inner, 1, 0, 0))};
      }, j => acceptDefault(columns[j]?.figure));
      if (!chosen.ok) { if (!issues.length) issues.push({path: chosen.column === undefined ? `slides[${i}].columns` : listPath(`slides[${i}].columns[${chosen.column}]`, chosen.item), message: chosen.why}); return; }
      const bad = chosen.figures.flatMap((f, j) => f ? figureProblemMessages(f.value.problems).map(message => ({path: columnFigurePath(i, j, ''), message})) : []);
      if (bad.length) { issues.push(...bad); return; }
      // ADR 0085 D2: each column's figure planned again with larger labels where its room (now the shares are chosen) makes that worthwhile
      const room = figureRooms({...s, columns: sharedColumns(columns, chosen.shares)}, width);
      const grow = async (f: typeof chosen.figures[number], j: number) => f
        ? deckFigure((await grownPlan(columns[j]?.figure, f.value, room.columns[j] ?? null, maxScale(fit), f.value.width)).plan)
        : undefined;
      if (work) {
        // Keep figure state in column order. As before, an engine error takes precedence over a budget signal.
        const grown = [];
        let signal: LayoutBudgetReached | undefined;
        for (const [j, f] of chosen.figures.entries()) {
          try { grown.push(await grow(f, j)); }
          catch (error) {
            if (!(error instanceof LayoutBudgetReached)) throw error;
            signal ??= error;
          }
        }
        if (signal) throw signal;
        columnFigures[i] = grown;
      } else columnFigures[i] = await Promise.all(chosen.figures.map(grow));
      // ADR 0106 D5: a column figure that keeps the width it gives, in the room its chosen share leaves
      for (const [j, f] of chosen.figures.entries()) { const box = room.columns[j]; if (f && box) await fillWidth(columns[j]?.figure, f.value, box, maxScale(fit), columnFigurePath(i, j, '')); }
      shares[i] = chosen.shares;
      return;
    }
    const cols0 = s.columns ? sharedColumns(s.columns) : undefined, rooms = figureRooms({...s, columns: cols0}, width);
    figures[i] = await plan(i, s.figure, fit, rooms.figure, undefined, undefined, s.fit === 'full');
    const cols: (DeckFigure & {native: number} | undefined)[] = [];
    const px = columnWidths(cols0 ?? [], s.grid);
    for (const [j, c] of (s.columns ?? []).entries()) cols.push(await plan(i, c.figure, fit, rooms.columns[j] ?? null, j, px[j]));
    columnFigures[i] = cols;
  };
  const future = work && !work.simplified ? futureSlideWork(deck.slides, slide => {
    const fit = fitOf(deck, slide), rooms = slide.columns ?? [slide];
    return rooms.reduce((units, {figure}) => units + figureReserve(figure, fit, rooms.length) * (growsText(figure) ? 2 : 1), 0);
  }) : [];
  try {
    for (const [i, slide] of deck.slides.entries()) {
      if (work) {
        work.future = future[i] ?? 0;
        work.beginFigure(0);
        work.add(LAYOUT_SLIDE_WORK);
      }
      const issueCount = issues.length, fallbackCount = fallbacks.length;
      for (;;) {
        try {
          await drawSlide(i, slide);
          work?.check();
          break;
        } catch (error) {
          if (!work || !(error instanceof LayoutBudgetReached) || error instanceof LayoutTooHeavy || work.simplified || !work.exceeded) throw error;
          issues.length = issueCount;
          fallbacks.length = fallbackCount;
          figures.length = columnFigures.length = shares.length = i;
          simplifiedFrom = i;
          work.simplified = true;
        }
      }
    }
  } catch (error) {
    if (!(error instanceof LayoutTooHeavy) && !work?.tooHeavy) throw error;
    return none([deckTooHeavyIssue(reportEdgeWork(work))]);
  }
  const lastFigure = deck.slides.findLastIndex(s => s.figure !== undefined || s.columns?.some(c => c.figure !== undefined));
  const budgetWarnings = simplifiedFrom === undefined || lastFigure < simplifiedFrom ? [] : [layoutBudgetWarning(simplifiedFrom, lastFigure)];
  if (issues.length) return none(issues, budgetWarnings);
  const planned: PlannedSlide[] = deck.slides.map(({figure: _spec, columns, ...s}, i) => {
    const f = figures[i];
    const cols = columns && sharedColumns(columns, shares[i]).map((c, j) => ({caption: c.caption, text: c.text, ...listOf(c), width: c.width, figure: columnFigures[i]?.[j], ...(c.cell ? {cell: c.cell} : {})}));
    return planDeckSlide({...s, fit: fitOf(deck, deck.slides[i] ?? {}), ...(f ? {figure: f} : {}), ...(cols ? {columns: cols} : {})}, fonts, width);
  });
  const warnings: SpecIssue[] = [...budgetWarnings, ...fallbacks];
  planned.forEach((p, i) => {
    const r = slideIssues(p, i, figures[i] !== undefined, (deck.slides[i]?.columns ?? []).map(columnKind), {figure: figurePartTypes(deck.slides[i]?.figure), columns: (deck.slides[i]?.columns ?? []).map(c => figurePartTypes(c.figure)), same: deck.slides[i]?.columnScale === 'same'});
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
  return {pptx, issues: [], warnings: capped(warnings.map(paths.issue)), findings: deckFindings(prepared, written.accept, written), outline: deckOutline(prepared), work: reportEdgeWork(work), slides: planned.map((p, i) => ({scale: p.scale, minTextPt: p.minTextPt, native: (figures[i]?.native ?? 0) + (columnFigures[i] ?? []).reduce((n, f) => n + (f?.native ?? 0), 0), pictures: p.pictures.length, columns: (p.columns ?? []).map(c => ({scale: c.scale, minTextPt: c.minTextPt}))}))};
}
