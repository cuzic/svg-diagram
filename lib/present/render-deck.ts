// A deck's slides as outlined SVGs, for `serve` (ADR 0056 D2, D5): the figures drawn as `pptx-deck` draws them, the slide's text wrapped
// with the same measuring, everything placed by lib/deck-layout.ts and outlined with the project's font files (lib/font-metrics.ts).
import {deckFindings, figureAccept} from '../deck-rules.ts';
import {createHash} from 'node:crypto';
import {chooseColumns, columnWidths, LIST_NO_ROOM, SLIDE_H, SLIDE_W, deckTexts, figurePartTypes, figureRooms, maxScale, planDeckLayout, roomMessage, searchesWidth, smallTextWarning, type FigureFit, type TextWidth} from '../deck-layout.ts';
import {autoColumns, cellPaths, listOf, columnFigurePath, figurePath, figureProblemErrors, fitOf, sharedColumns, withAreaColumns} from '../deck-spec-core.ts';
import {figureKey, hasSource, type LoadedDeck} from '../deck-file.ts';
import {drawColumnFigure, fillWidthWarning, growColumnFigure, renderDeckFigure, seedVideos, widenColumnFigures} from '../deck-render-figure.ts';
import {figureMinPt} from '../pptx/deck-figure.ts';
import {currentMeasure, defaultMeasureSettings, measureAll, splitAtoms, textWidth} from '../measure.ts';
import {measureWithFonts, outlineFontFromFiles, textBox} from '../font-metrics.ts';
import {listPath, minTextPt, minTextRun, placeShapes} from '../pptx/deck.ts';
import {fontsOf, planSlide} from '../pptx/slide.ts';
import type {Diagram, MeasureRequest} from '../types/core.ts';
import type {RenderResult} from '../types/verdicts.ts';
import type {LaidOutDiagram} from '../types/index.ts';
import type {Config} from '../types/project.ts';
import {slideSvg, slideText} from './slide-svg.ts';
import {copiesOnSlide, MAX_SLIDE_COPIES, videoOnSlide, type SlideCopy, type SlideVideo} from '../deck-video.ts';
import {definitionOfBand} from '../full-definitions.ts';
import type {Band} from '../types/index.ts';
import {checkSlideSvg} from './svg-allow.ts';

export interface RenderedSlide {
  /** The slide's SVG, and its SHA-256 (hex): the slide's URL is /s/<hash>.svg. */
  svg: string;
  hash: string;
  /** What the slide says, for <img alt>. */
  text: string;
  /** ADR 0124: the videos laid over the slide's pictures of them, where it has any. */
  videos?: SlideVideo[];
  /** ADR 0137 D6: the copy buttons of the slide's commands, where it has any. */
  copies?: SlideCopy[];
  title: string;
  notes: string;
}
export interface RenderedDeck {
  title: string;
  /** One per slide; null where the slide could not be drawn (its problems are in `errors`). */
  slides: (RenderedSlide | null)[];
  /** Problems, each with its place: a slide with one is not drawn. */
  errors: string[];
  warnings: string[];
  /** The slides taken from a cache, not drawn (ADR 0140 D4). */
  reused: number[];
}

const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
const key = (atom: string, size: number, weight: number) => `${size}|${weight}|${atom}`;

/** A slide drawn before, and what it was warned about (each warning's place after `slides[i]`, which is added for where the slide is now). */
export interface CachedSlide {slide: Omit<RenderedSlide, 'notes'>; warnings: {at: string; text: string}[]}
/** Drawn slides kept by what they were drawn from, so a save redraws only the slides it changed (ADR 0056 D5). */
export type SlideCache = Map<string, CachedSlide>;
/**
 * ADR 0140 D1: slides kept across runs (`site`'s cache), a .ts figure's slide too. `part` is the slide as drawn (no notes), its fit and the
 * settings, hashed; the store adds what else the slide depends on and what it read while it was drawn (`drawing`).
 */
export interface SlideStore {
  get(i: number, part: string): CachedSlide | null;
  drawing<T>(i: number, draw: () => Promise<T>): Promise<T>;
  put(i: number, part: string, slide: CachedSlide): void;
}

interface DrawnFigure {svg: string; w: number; h: number; /** ADR 0147 D2: the margin left and right that may go into the slide's (figure px). */ inset?: number; title: string; laidOut: LaidOutDiagram; warnings: string[]}

/**
 * Every slide of `loaded` drawn. `fresh`: re-read the .ts figures (a watcher). `cache`: slides drawn before, by their input; a slide without
 * a .ts figure is taken from it when its input (all but the notes), the project's settings and `fontStamp` are the same. A slide with a .ts
 * figure (its own or a column's) is always drawn (what it imports is not in the key). The cache keeps only this deck's slides afterwards.
 */
/** What to say when the unsupported feature is one a WordArt option draws with (every preset works on slides; these two options do not). */
const WORDART_HINT: Readonly<Record<string, string>> = {
  'letter-spacing': ' (a WordArt with `spacing` is one: all WordArt presets work on slides, but not `spacing`)',
  rotate: ' (a WordArt with `arc` is one: all WordArt presets work on slides, but not `arc`)',
};

export async function renderDeck(loaded: LoadedDeck, project: Config, opts: {fresh?: boolean; cache?: SlideCache; fontStamp?: string; store?: SlideStore} = {}): Promise<RenderedDeck> {
  // ADR 0095 C6: the deck's accept over the project's, its figure rules handed to every figure (a .ts one has no spec to hold them)
  const accept = {...project.accept, ...loaded.deck.accept}, cfg: Config = {...project, accept: figureAccept(accept)};
  const {sources} = loaded, named = (k: string) => loaded.exports?.get(k), deck = withAreaColumns(loaded.deck), paths = cellPaths(loaded.deck); // ADR 0096 D1: cells drawn as placed columns
  const errors: string[] = [], warnings: string[] = [];
  const read = seedVideos(new Map<string, Promise<Diagram>>(), loaded.videos, cfg); // ADR 0106 D1: each .ts figure read once in this render
  const {cache, store} = opts, settings = JSON.stringify([cfg, opts.fontStamp ?? '']);
  const parts = deck.slides.map(s => { const {notes: _n, ...drawn} = s; return sha256(JSON.stringify([drawn, fitOf(deck, s), settings])); });
  const keys = parts.map((p, i) => cache && !hasSource(sources, i) ? p : null);
  const hit = keys.map((k, i) => (k && cache?.get(k)) || store?.get(i, parts[i] as string) || null);
  // the slide's own text is measured as `pptx-deck` measures it: in one batch, by atoms (only the slides to draw)
  const requests = new Map<string, MeasureRequest>();
  deck.slides.forEach((s, i) => { if (!hit[i]) for (const t of deckTexts(s)) for (const atom of splitAtoms(t.text)) requests.set(key(atom, t.size, t.bold ? 700 : 400), {text: atom, size: t.size, weight: t.bold ? 700 : 400}); });
  // the settings at the start: a .ts figure's loadDiagram may configureMeasure() on the way
  const measuring = defaultMeasureSettings(), measured = await measureAll(requests, measuring), byFonts = currentMeasure(measuring).backend === 'font';
  // ADR 0140 D2a′: an atom no slide asked for (a smaller size tried to fit) is measured on the spot, as the batch would have, so a slide's
  // widths do not depend on what the other slides asked for. Chromium is batched only, so there it keeps the guess (and nothing is cached).
  const widthOf = (atom: string, size: number, weight: number): number => {
    const k = key(atom, size, weight);
    if (!measured.has(k) && byFonts) {
      try {
        const m = measureWithFonts(new Map([[k, {text: atom, size, weight}]]), measuring.fonts).get(k);
        if (m) measured.set(k, m);
      } catch (e) { if (measuring.explicit) throw e; } // no font file (the batch had nothing to measure, so it did not fall back): the guess, as Chromium
    }
    return measured.get(k)?.w ?? atom.length * size;
  };
  const width: TextWidth = (text, size, bold) => textWidth(widthOf, text, size, bold ? 700 : 400);
  /** ADR 0147 D1, D8: how a figure under 'full' is drawn (with no margin left and right; widened); warned of only where the slide says it. */
  const fullOf = (i: number, fit: FigureFit) => fit === 'full' ? {warn: deck.slides[i]?.fit === 'full'} : undefined;
  /** A figure drawn: slide i's own, or its column j's (ADR 0058); undefined when there is none, null when it failed. */
  const render = async (i: number, spec: unknown, fit: FigureFit, room: {w: number; h: number} | null, j?: number, columnPx?: number) => {
    const source = sources.get(figureKey(i, j));
    if (spec === undefined && !source) return undefined;
    const full = fullOf(i, fit);
    const r = await renderDeckFigure(i, spec, source, cfg, {fresh: opts.fresh, loaded: read, column: j, name: named(figureKey(i, j)), ...(searchesWidth(fit) && room ? {fill: {box: room, cap: maxScale(fit)}} : {columnPx}), ...(room ? {grow: {box: room, cap: maxScale(fit)}} : {}), ...(full ? {full} : {})});
    if (!r.ok) { errors.push(...r.errors); return null; }
    if (r.result.verdict.problems.length) { errors.push(...figureProblemErrors(j === undefined ? figurePath(i, null) : columnFigurePath(i, j, null), r.result.verdict.problems)); return null; }
    return r;
  };
  const drawnOf = (r: {result: RenderResult; fallback?: string; fillWidth?: string; fullWidth?: string; inset?: number}): DrawnFigure => {
    const lo = r.result.laidOut;
    return {svg: r.result.svg, w: Math.max(96, lo.width), h: Math.max(96, lo.canvasHeight), ...(r.inset ? {inset: r.inset} : {}), title: lo.title ?? '', laidOut: lo, warnings: [...(r.fallback ? [r.fallback] : []), ...(r.fillWidth ? [r.fillWidth] : []), ...(r.fullWidth ? [r.fullWidth] : []), ...r.result.verdict.warnings]};
  };
  const draw = async (...a: Parameters<typeof render>): Promise<DrawnFigure | undefined | null> => { const r = await render(...a); return r && drawnOf(r); };
  /** Slide i's column (or cell) figures as drawn (`drawn[j]`); under 'full' (ADR 0147 D7) each laid out again as wide as its room. */
  const widenColumns = async (i: number, figures: readonly unknown[], fit: FigureFit, same: boolean, rooms: readonly ({w: number; h: number} | null)[], drawn: readonly (Awaited<ReturnType<typeof render>>)[]): Promise<(DrawnFigure | undefined | null)[]> => {
    const full = fullOf(i, fit);
    const wide = full && drawn.some(Boolean) && !drawn.includes(null) ? await widenColumnFigures(i, drawn.map((r, j) => r ? {spec: figures[j], source: sources.get(figureKey(i, j)), name: named(figureKey(i, j)), ...r, inset: r.inset ?? 0} : undefined), rooms, maxScale(fit), same, cfg, {fresh: opts.fresh, loaded: read, warn: full.warn}) : [];
    return drawn.map((r, j) => r && drawnOf({...r, ...wide[j]}));
  };
  const font = outlineFontFromFiles(cfg.fonts);
  const box = (t: string, family: Parameters<typeof textBox>[1], size: number, weight: number) => textBox(t, family, size, weight, cfg.fonts);
  const pptxFonts = fontsOf(undefined);
  /** The smallest text of a figure scaled by k, counted as the .pptx counts it (ADR 0056 D2: the same warning on both). */
  const smallText = (f: DrawnFigure, k: number, sourceLines: number, spec: unknown, column = false, same = false): string | null => {
    const plan = planSlide(f.laidOut, pptxFonts), inner = /<\/p:grpSpPr>([\s\S]*)<\/p:spTree>/.exec(plan.xml)?.[1] ?? '';
    const placed = placeShapes(inner, k, 0, 0), run = minTextRun(placed)?.text;
    return smallTextWarning({scale: k, minTextPt: minTextPt(placed), ...(run ? {minText: run} : {}), sourceLines, parts: figurePartTypes(spec), column, same});
  };
  /** Slide i's columns' shares chosen from what they hold and their figures drawn (ADR 0061): undefined when its columns are not left to choice, null when that failed. */
  const choose = async (s: typeof deck.slides[number], i: number): Promise<{shares: number[]; figures: (DrawnFigure | undefined)[]} | undefined | null> => {
    if (!s.columns || !autoColumns(deck, s)) return undefined;
    const columns = s.columns, failures: string[][] = [];
    const chosen = await chooseColumns({...s, columns}, width, maxScale(fitOf(deck, s)), async (j, w) => {
      const d = await drawColumnFigure(i, j, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, w, figureMinPt, opts.fresh, read, named(figureKey(i, j)), fullOf(i, fitOf(deck, s)));
      if (!d.ok && w === null && d.errors) failures[j] = d.errors;
      return d;
    });
    if (!chosen.ok) { errors.push(...failures.flat(), ...(failures.length ? [] : [`${chosen.column === undefined ? `slides[${i}].columns` : listPath(`slides[${i}].columns[${chosen.column}]`, chosen.item)}: ${chosen.why}`])); return null; }
    const bad = chosen.figures.flatMap((f, j) => f ? figureProblemErrors(columnFigurePath(i, j, null), f.value.verdict.problems) : []);
    if (bad.length) { errors.push(...bad); return null; }
    // ADR 0085 D2: each column's figure drawn again with larger labels where its room (now the shares are chosen) makes that worthwhile
    const room = figureRooms({...s, columns: sharedColumns(columns, chosen.shares)}, width);
    const fit = fitOf(deck, s), full = fullOf(i, fit);
    const results = await Promise.all(chosen.figures.map((f, j) => f ? growColumnFigure(i, j, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, room.columns[j] ?? null, maxScale(fit), opts.fresh, {full, loaded: read, name: named(figureKey(i, j))}) : undefined));
    // ADR 0106 D5: a column figure that keeps the width it gives, in the room its chosen share leaves
    const said = await Promise.all(chosen.figures.map((f, j) => { const box = room.columns[j]; return f && box ? fillWidthWarning(i, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, {box, cap: maxScale(fit)}, {fresh: opts.fresh, column: j, loaded: read, name: named(figureKey(i, j)), ...(full ? {full} : {})}) : undefined; }));
    // ADR 0147 D7: under 'full', each column's figure laid out again as wide as its room
    const wide = full ? await widenColumnFigures(i, results.map((g, j) => g && {spec: columns[j]?.figure, source: sources.get(figureKey(i, j)), name: named(figureKey(i, j)), ...g}), room.columns, maxScale(fit), s.columnScale === 'same', cfg, {fresh: opts.fresh, loaded: read, warn: full.warn}) : [];
    return {shares: chosen.shares, figures: results.map((g, j) => {
      if (!g) return undefined;
      const r = wide[j]?.result ?? g.result, lo = r.laidOut, note = said[j], late = wide[j]?.fullWidth;
      return {svg: r.svg, w: Math.max(96, lo.width), h: Math.max(96, lo.canvasHeight), ...(g.inset ? {inset: g.inset} : {}), title: lo.title ?? '', laidOut: lo, warnings: [...(note ? [note] : []), ...(late ? [late] : []), ...r.verdict.warnings]};
    })};
  };
  /** ADR 0140 D3: one slide through every stage (its columns' shares, its figures, its layout), so what it reads is its own (D1) and the next one waits. */
  const drawSlide = async (s0: typeof deck.slides[number], i: number): Promise<CachedSlide | null> => {
    const here = `slides[${i}]`;
    const chosen = await choose(s0, i);
    if (chosen === null) return null;
    const s = {...s0, columns: s0.columns && sharedColumns(s0.columns, chosen?.shares)}, room = figureRooms(s, width);
    const f = chosen ? undefined : await draw(i, s.figure, fitOf(deck, s), room.figure ?? null);
    const cols = chosen ? chosen.figures : await widenColumns(i, (s.columns ?? []).map(c => c.figure), fitOf(deck, s), s.columnScale === 'same', room.columns,
      await Promise.all((s.columns ?? []).map((c, j, all) => c.text === undefined ? render(i, c.figure, fitOf(deck, s), room.columns[j] ?? null, j, columnWidths(all, s.grid)[j]) : undefined)));
    if (f === null || cols.some(c => c === null)) return null;
    const said: {at: string; text: string}[] = [...(f?.warnings ?? []).map(text => ({at: '.figure', text})),
      ...cols.flatMap((c, j) => (c?.warnings ?? []).map(text => ({at: `.columns[${j}].figure`, text})))];
    const layout = planDeckLayout(s, f, width, s.columns?.map((c, j) => ({caption: c.caption, text: c.text, ...listOf(c), width: c.width, figure: cols[j] ?? undefined, ...(c.cell ? {cell: c.cell} : {})})), s.columnScale, fitOf(deck, s));
    if (layout.sourceError) { errors.push(`${here}.source: ${layout.sourceError}`); return null; }
    if (layout.gridError) { errors.push(`${here}.rows: ${layout.gridError}`); return null; }
    if (layout.noRoom) { errors.push(`${here}: ${roomMessage(f !== undefined || cols.some(Boolean), s.layout === 'cover')}`); return null; }
    const crowded = layout.columns.flatMap((c, j) => c.noRoom ? [s.columns?.[j]?.list ? `${listPath(`${here}.columns[${j}]`, c.noRoomItem)}: ${LIST_NO_ROOM}` : s.columns?.[j]?.text !== undefined
      ? `${here}.columns[${j}].text: the text does not fit the column: shorten it, or give the column a larger width`
      : `${here}.columns[${j}]: the heading, lead, callouts and source leave the column's figure no room: shorten them, or split the slide`] : []);
    if (crowded.length) { errors.push(...crowded); return null; }
    if (f && layout.figure) { const w = smallText(f, layout.figure.k, layout.sourceLines, s.figure); if (w) said.push({at: '.figure', text: w}); }
    layout.columns.forEach((c, j) => { const cf = cols[j]; if (cf && c.figure) { const w = smallText(cf, c.figure.k, layout.sourceLines, s.columns?.[j]?.figure, true, s.columnScale === 'same'); if (w) said.push({at: `.columns[${j}].figure`, text: w}); } });
    const out = slideSvg(layout, f ? {svg: f.svg} : undefined, font, box, cols.map(c => c ? {svg: c.svg} : undefined));
    for (const m of out.missing) errors.push(`${here}: no font has a glyph for 「${m.char}」 (in 「${m.text}」): name a font that has it in .svg-diagram.json "fonts"`);
    for (const u of out.unsupported) errors.push(`${here}: text drawn with ${u} cannot be outlined, so the slide would lose it: take it out of the figure${WORDART_HINT[u] ?? ''}`);
    if (out.liveEmoji.length) said.push({at: '', text: `emoji ${[...new Set(out.liveEmoji)].join(' ')} are left to the viewer's emoji font (no outline for them), so their width may differ from the measured one`});
    const allowed = checkSlideSvg(out.svg);
    if (!allowed.ok) for (const p of allowed.problems) errors.push(`${here}: the slide SVG has ${p.what} (${p.where})`);
    if (out.missing.length || out.unsupported.length || !allowed.ok) return null;
    // ADR 0137 D6: each command's copy button, at its room on the slide (a band definition's copyTargets)
    const copiesOf = (d: DrawnFigure | null | undefined, place: {x: number; y: number; k: number} | null | undefined) => d && place
      ? copiesOnSlide(d.laidOut, b => definitionOfBand(b as Band)?.copyTargets?.(b as never), place, {w: SLIDE_W, h: SLIDE_H}) : [];
    const copies = [...copiesOf(f, layout.figure), ...layout.columns.flatMap((c, j) => copiesOf(cols[j], c.figure))];
    if (copies.length > MAX_SLIDE_COPIES) said.push({at: '', text: `${copies.length} commands to copy: a page shows the copy buttons of the first ${MAX_SLIDE_COPIES} only. Split the slide`});
    const firstTitle = f?.title ?? cols.find(c => c)?.title;
    const video = (k: string, d: DrawnFigure | null | undefined, place: {x: number; y: number; k: number} | null | undefined) => {
      const v = loaded.videos?.get(k);
      return v && d && place ? [videoOnSlide(v, d.laidOut, place, {w: SLIDE_W, h: SLIDE_H})] : [];
    };
    const videos = [...video(figureKey(i), f, layout.figure), ...layout.columns.flatMap((c, j) => video(figureKey(i, j), cols[j], c.figure))];
    const slide = {svg: out.svg, hash: sha256(out.svg), text: slideText(s, f?.title, cols.map(c => c?.title)), title: s.title ?? firstTitle ?? '', ...(videos.length ? {videos} : {}), ...(copies.length ? {copies} : {})};
    return {slide, warnings: said};
  };
  const slides: (RenderedSlide | null)[] = [], reused: number[] = [];
  for (const [i, s] of deck.slides.entries()) {
    const here = `slides[${i}]`, cached = hit[i];
    if (cached) reused.push(i);
    const got = cached ?? await (store ? store.drawing(i, () => drawSlide(s, i)) : drawSlide(s, i));
    if (got) {
      for (const w of got.warnings) warnings.push(`${here}${w.at}: ${w.text}`);
      const k = keys[i];
      if (!cached && k) cache?.set(k, got);
      if (!cached) store?.put(i, parts[i] as string, got);
    }
    slides.push(got ? {...got.slide, notes: s.notes ?? ''} : null);
    if (!cached) await new Promise(r => setImmediate(r)); // the native memory of what resvg drew is freed only from the event loop
  }
  if (cache) { const live = new Set(keys.filter((k): k is string => k !== null)); for (const k of cache.keys()) if (!live.has(k)) cache.delete(k); }
  for (const f of deckFindings(loaded.deck, accept, loaded.written)) warnings.push(`[${f.rule}] ${f.path}: ${f.message}`);
  return {title: deck.title ?? '', slides, errors: errors.map(paths.line), warnings: warnings.map(paths.line), reused};
}
