// A deck file (lib/deck-spec.ts, ADR 0055) planned as slides of DrawingML: each figure drawn, fitted to its room and planned with `plan`
// (lib/pptx/slide.ts planSlide for PowerPoint; lib/slides/read.ts planMarked for Claude's Slides, ADR 0122), then the slides laid out.
// Shared by pptx-deck-diagram.ts and slides-diagram.ts. Node only: reads the deck's figure files and measures with the project's fonts.
import path from 'node:path';
import {loadConfig} from './config.ts';
import {chooseColumns, columnWidths, figureRooms, maxScale, searchesWidth, type FigureFit} from './deck-layout.ts';
import {configureMeasure, measureAll, splitAtoms, textWidth} from './measure.ts';
import {autoColumns, cellPaths, columnKind, listOf, columnFigurePath, figurePath, figureProblemErrors, fitOf, sharedColumns, withAreaColumns} from './deck-spec-core.ts';
import {figureKey} from './deck-file.ts';
import {deckFindings, figureAccept} from './deck-rules.ts';
import {loadDeckSelective} from './deck-load-selective.ts';
import {drawColumnFigure, fillWidthWarning, growColumnFigure, renderDeckFigure, seedVideos, widenColumnFigures} from './deck-render-figure.ts';
import {withVideoNotes} from './deck-video.ts';
import {figureMinPt} from './pptx/deck-figure.ts';
import {figurePartTypes, deckTexts, listPath, planDeckSlide, slideIssues, type DeckFigure, type PlannedSlide, type TextWidth} from './pptx/deck.ts';
import {fontsOf} from './pptx/slide.ts';
import type {Fonts} from './pptx/xml.ts';
import type {SlidePlan} from './pptx/package.ts';
import type {Config} from './types/project.ts';
import type {Diagram, MeasureRequest} from './types/core.ts';
import type {LaidOutDiagram} from './types/index.ts';
import type {RenderResult} from './types/verdicts.ts';
import type {DeckSpec} from './deck-spec-core.ts';
import {iconPictureWarnings} from './pptx/icon-shape.ts';

export interface DeckPlanOptions {font?: string; plan: (ld: LaidOutDiagram, fonts: Fonts) => SlidePlan; warn: (line: string) => void}
export type DeckPlanned = {ok: true; planned: PlannedSlide[]; deck: DeckSpec; cfg: Config; width: TextWidth} | {ok: false; errors: string[]};

export async function planDeckFile(deckFile: string, opts: DeckPlanOptions): Promise<DeckPlanned> {
  const dir = path.dirname(deckFile);
  const got = await loadDeckSelective(deckFile);
  if (!got.ok) return {ok: false, errors: got.errors};
  const {deck: written, sources, videos, exports} = (got as Extract<typeof got, {ok: true}>).loaded, named = (k: string) => exports?.get(k), deck = withVideoNotes(withAreaColumns(written), videos);
  const placed = cellPaths(written).line; // ADR 0096 D1: messages about cells placed back on them
  const project = loadConfig(dir);
  // ADR 0095 C6: the deck's accept over the project's, its figure rules handed to every figure (a .ts one has no spec to hold them)
  const accept = {...project.accept, ...written.accept}, cfg = {...project, accept: figureAccept(accept)};
  configureMeasure(cfg);
  const fonts = fontsOf(opts.font);
  const errors: string[] = [];
  const read = seedVideos(new Map<string, Promise<Diagram>>(), videos, cfg); // ADR 0106 D1, ADR 0124: each .ts figure read once in this render
  // the slide's own text is measured as the figures are: in one batch, by atoms (lib/atoms.ts); first, as it decides each figure's room
  const requests = new Map<string, MeasureRequest>();
  const key = (atom: string, size: number, weight: number) => `${size}|${weight}|${atom}`;
  for (const s of deck.slides) for (const t of deckTexts(s)) for (const atom of splitAtoms(t.text)) requests.set(key(atom, t.size, t.bold ? 700 : 400), {text: atom, size: t.size, weight: t.bold ? 700 : 400});
  const measured = await measureAll(requests);
  const widthOf = (atom: string, size: number, weight: number): number => measured.get(key(atom, size, weight))?.w ?? atom.length * size;
  const width: TextWidth = (text, size, bold) => textWidth(widthOf, text, size, bold ? 700 : 400);
  /** ADR 0147 D1, D8: how a figure under 'full' is drawn (with no margin left and right; widened); warned of only where the slide says it. */
  const fullOf = (i: number, fit: FigureFit) => fit === 'full' ? {warn: deck.slides[i]?.fit === 'full'} : undefined;
  /** A figure drawn: slide i's own, or its column j's (ADR 0058), fitted to its room (ADR 0059, 0060); undefined when there is none or it failed (errors says why). */
  const renderFigure = async (i: number, spec: unknown, fit: FigureFit, room: {w: number; h: number} | null, j?: number, columnPx?: number) => {
    const source = sources.get(figureKey(i, j));
    if (spec === undefined && !source) return undefined;
    const full = fullOf(i, fit);
    const r = await renderDeckFigure(i, spec, source, cfg, {column: j, loaded: read, name: named(figureKey(i, j)), ...(searchesWidth(fit) && room ? {fill: {box: room, cap: maxScale(fit)}} : {columnPx}), ...(room ? {grow: {box: room, cap: maxScale(fit)}} : {}), ...(full ? {full} : {})});
    if (!r.ok) { errors.push(...r.errors); return undefined; }
    if (r.result.verdict.problems.length) { errors.push(...figureProblemErrors(j === undefined ? figurePath(i, null) : columnFigurePath(i, j, null), r.result.verdict.problems)); return undefined; }
    return r;
  };
  /** A figure as drawn, its warnings told and planned as PowerPoint shapes. */
  const finish = (i: number, j: number | undefined, r: {result: RenderResult; fallback?: string; fillWidth?: string; fullWidth?: string; inset?: number} | undefined): DeckFigure | undefined => {
    if (!r) return undefined;
    const place = j === undefined ? figurePath(i, '') : columnFigurePath(i, j, '');
    for (const warning of [...(r.fallback ? [r.fallback] : []), ...(r.fillWidth ? [r.fillWidth] : []), ...(r.fullWidth ? [r.fullWidth] : []), ...r.result.verdict.warnings, ...iconPictureWarnings(r.result.svg)]) opts.warn(placed(`${place}: ${warning}`));
    return asDeckFigure(r.result, r.inset);
  };
  const figures: (DeckFigure | undefined)[] = [], columnFigures: (DeckFigure | undefined)[][] = [], shares: (number[] | undefined)[] = [];
  const asDeckFigure = (r: RenderResult, inset?: number): DeckFigure => ({plan: opts.plan(r.laidOut, fonts), w: Math.max(96, r.laidOut.width), h: Math.max(96, r.laidOut.canvasHeight), ...(inset ? {inset} : {})});
  for (const [i, s] of deck.slides.entries()) {
    const fit = fitOf(deck, s), full = fullOf(i, fit);
    if (s.columns && autoColumns(deck, s)) {
      // the columns' shares chosen from what they hold (ADR 0061)
      const columns = s.columns, failures: string[][] = [];
      const chosen = await chooseColumns({...s, columns}, width, maxScale(fit), async (j, w) => {
        const c = columns[j];
        const d = await drawColumnFigure(i, j, c?.figure, sources.get(figureKey(i, j)), cfg, w, figureMinPt, undefined, read, named(figureKey(i, j)), full);
        if (!d.ok && w === null && d.errors) failures[j] = d.errors;
        return d;
      });
      if (!chosen.ok) { errors.push(...failures.flat(), ...(failures.length ? [] : [`${chosen.column === undefined ? `slides[${i}].columns` : listPath(`slides[${i}].columns[${chosen.column}]`, chosen.item)}: ${chosen.why}`])); figures.push(undefined); columnFigures.push([]); shares.push(undefined); continue; }
      const bad = chosen.figures.flatMap((f, j) => f ? figureProblemErrors(columnFigurePath(i, j, null), f.value.verdict.problems) : []);
      if (bad.length) { errors.push(...bad); figures.push(undefined); columnFigures.push([]); shares.push(undefined); continue; }
      figures.push(undefined);
      // ADR 0085 D2: each column's figure drawn again with larger labels where its room (now the shares are chosen) makes that worthwhile
      const room = figureRooms({...s, columns: sharedColumns(columns, chosen.shares)}, width);
      const results = await Promise.all(chosen.figures.map((f, j) => f ? growColumnFigure(i, j, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, room.columns[j] ?? null, maxScale(fit), undefined, {full, loaded: read, name: named(figureKey(i, j))}) : undefined));
      // ADR 0106 D5: a column figure that keeps the width it gives, in the room its chosen share leaves
      const said = await Promise.all(chosen.figures.map((f, j) => { const box = room.columns[j]; return f && box ? fillWidthWarning(i, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, {box, cap: maxScale(fit)}, {column: j, loaded: read, name: named(figureKey(i, j)), ...(full ? {full} : {})}) : undefined; }));
      // ADR 0147 D7: under 'full', each column's figure laid out again as wide as its room
      const wide = full ? await widenColumnFigures(i, results.map((g, j) => g && {spec: columns[j]?.figure, source: sources.get(figureKey(i, j)), name: named(figureKey(i, j)), ...g}), room.columns, maxScale(fit), s.columnScale === 'same', cfg, {loaded: read, warn: full.warn}) : [];
      results.forEach((g, j) => { const w = wide[j]; if (g) for (const warning of [...(said[j] ? [said[j]] : []), ...(w?.fullWidth ? [w.fullWidth] : []), ...(w?.result ?? g.result).verdict.warnings]) opts.warn(placed(`${columnFigurePath(i, j, '')}: ${warning}`)); });
      columnFigures.push(results.map((g, j) => g && asDeckFigure(wide[j]?.result ?? g.result, g.inset)));
      shares.push(chosen.shares);
      continue;
    }
    const cols0 = s.columns ? sharedColumns(s.columns) : undefined, rooms = figureRooms({...s, columns: cols0}, width);
    figures.push(finish(i, undefined, await renderFigure(i, s.figure, fit, rooms.figure)));
    const drawn: Awaited<ReturnType<typeof renderFigure>>[] = [];
    const px = columnWidths(cols0 ?? [], s.grid);
    for (const [j, c] of (s.columns ?? []).entries()) drawn.push(c.text === undefined ? await renderFigure(i, c.figure, fit, rooms.columns[j] ?? null, j, px[j]) : undefined);
    // ADR 0147 D7: under 'full', each column's (or cell's) figure laid out again as wide as its room
    const wide = full && drawn.some(Boolean) ? await widenColumnFigures(i, drawn.map((r, j) => r && {spec: s.columns?.[j]?.figure, source: sources.get(figureKey(i, j)), name: named(figureKey(i, j)), ...r, inset: r.inset ?? 0}), rooms.columns, maxScale(fit), s.columnScale === 'same', cfg, {loaded: read, warn: full.warn}) : [];
    columnFigures.push(drawn.map((r, j) => r && finish(i, j, {...r, ...wide[j]})));
    shares.push(undefined);
  }
  if (errors.length) return {ok: false, errors: errors.map(placed)};
  const planned = deck.slides.map(({figure: _f, columns, ...s}, i) => {
    const f = figures[i];
    const cols = columns && sharedColumns(columns, shares[i]).map((c, j) => ({caption: c.caption, text: c.text, ...listOf(c), width: c.width, figure: columnFigures[i]?.[j], ...(c.cell ? {cell: c.cell} : {})}));
    return planDeckSlide({...s, fit: fitOf(deck, deck.slides[i] ?? {}), ...(f ? {figure: f} : {}), ...(cols ? {columns: cols} : {})}, fonts, width);
  });
  const reports = planned.map((p, i) => slideIssues(p, i, figures[i] !== undefined, (deck.slides[i]?.columns ?? []).map(columnKind), {figure: figurePartTypes(deck.slides[i]?.figure), columns: (deck.slides[i]?.columns ?? []).map(c => figurePartTypes(c.figure))}));
  const noRoom = reports.flatMap(r => r.errors.map(e => `${e.path}: ${e.message}`));
  if (noRoom.length) return {ok: false, errors: noRoom.map(placed)};
  for (const r of reports) for (const w of r.warnings) opts.warn(placed(`${w.path}: ${w.message}`));
  for (const f of deckFindings(written, accept, (got as Extract<typeof got, {ok: true}>).loaded.written)) opts.warn(`[${f.rule}] ${f.path}: ${f.message}`);
  return {ok: true, planned, deck, cfg, width};
}
