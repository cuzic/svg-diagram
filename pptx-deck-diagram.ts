#!/usr/bin/env node
// svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]
// A deck (lib/deck-spec.ts, ADR 0055) as one PowerPoint file of 16:9 slides. A slide's `figure` is a JSON spec, or the path of a diagram
// source (.ts) or of a spec file (.json), relative to the deck file. Measured and drawn as `svg-diagram pptx` does (the project's fonts,
// resvg for the PNG fallbacks); ./lib/pptx-deck-edge.ts is the same writer for a Worker.
import fs from 'node:fs';
import path from 'node:path';
import {installResolveHook} from './lib/resolve-hook.ts';
import {loadConfig} from './lib/config.ts';
import {chooseColumns, columnWidths, figureRooms, maxScale, type FigureFit} from './lib/deck-layout.ts';
import {closeMeasurer, configureMeasure, measureAll, splitAtoms, textWidth} from './lib/measure.ts';
import {autoColumns, cellPaths, columnFigurePath, figurePath, figureProblemErrors, fitOf, sharedColumns, withAreaColumns} from './lib/deck-spec-core.ts';
import {figureKey} from './lib/deck-file.ts';
import {withVideoNotes} from './lib/deck-video.ts';
import {deckFindings, figureAccept} from './lib/deck-rules.ts';
import {loadDeckSelective} from './lib/deck-load-selective.ts';
import {drawColumnFigure, fillWidthWarning, growColumnFigure, renderDeckFigure, seedVideos} from './lib/deck-render-figure.ts';
import {figureMinPt} from './lib/pptx/deck-figure.ts';
import {figurePartTypes, deckEntries, deckTexts, planDeckSlide, slideIssues, type DeckFigure, type TextWidth} from './lib/pptx/deck.ts';
import {planSlide, fontsOf} from './lib/pptx/slide.ts';
import {fontFilesOf, rasterize} from './lib/pptx/emit.ts';
import {zipStore} from './lib/pptx/zip-node.ts';
import type {Diagram, MeasureRequest} from './lib/types/core.ts';
import type {RenderResult} from './lib/types/verdicts.ts';
import {iconPictureWarnings} from './lib/pptx/icon-shape.ts';

installResolveHook();
const USAGE = 'Usage: svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]';
const args = process.argv.slice(2), values = ['--out', '--png-scale', '--font'];
const usage = (message?: string): never => { console.error(message ? `✗ ${message}\n${USAGE}` : USAGE); process.exit(2); };
for (const [i, arg] of args.entries()) {
  if (arg.startsWith('--') && !values.includes(arg)) usage(`unknown option ${arg}`);
  if (values.includes(arg) && (args[i + 1] === undefined || args[i + 1]?.startsWith('--'))) usage(`${arg} needs a value`);
}
const value = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const files = args.filter((arg, i) => !arg.startsWith('--') && !values.includes(args[i - 1] ?? ''));
if (files.length !== 1 || !files[0]?.endsWith('.json')) usage('pptx-deck takes one deck .json file');
const scaleText = value('--png-scale'), pngScale = scaleText === undefined ? 2 : Number(scaleText);
if (!(Number.isFinite(pngScale) && pngScale > 0)) usage(`--png-scale needs a positive number (got ${scaleText})`);
const font = value('--font');

const deckFile = path.resolve(files[0] as string), dir = path.dirname(deckFile);
const fail = (lines: string[]): never => { for (const l of lines) console.error(`✗ ${l}`); process.exit(1); };

try {
  const got = await loadDeckSelective(deckFile);
  if (!got.ok) fail(got.errors);
  const {deck: written, sources, videos} = (got as Extract<typeof got, {ok: true}>).loaded, deck = withVideoNotes(withAreaColumns(written), videos);
  const placed = cellPaths(written).line; // ADR 0096 D1: messages about cells placed back on them
  const project = loadConfig(dir);
  // ADR 0095 C6: the deck's accept over the project's, its figure rules handed to every figure (a .ts one has no spec to hold them)
  const accept = {...project.accept, ...written.accept}, cfg = {...project, accept: figureAccept(accept)};
  configureMeasure(cfg);
  const fonts = fontsOf(font), rasterFonts = fontFilesOf(cfg.fonts);
  const errors: string[] = [];
  const read = seedVideos(new Map<string, Promise<Diagram>>(), videos, cfg); // ADR 0106 D1, ADR 0124: each .ts figure read once in this render
  // the slide's own text is measured as the figures are: in one batch, by atoms (lib/atoms.ts); first, as it decides each figure's room
  const requests = new Map<string, MeasureRequest>();
  const key = (atom: string, size: number, weight: number) => `${size}|${weight}|${atom}`;
  for (const s of deck.slides) for (const t of deckTexts(s)) for (const atom of splitAtoms(t.text)) requests.set(key(atom, t.size, t.bold ? 700 : 400), {text: atom, size: t.size, weight: t.bold ? 700 : 400});
  const measured = await measureAll(requests);
  const widthOf = (atom: string, size: number, weight: number): number => measured.get(key(atom, size, weight))?.w ?? atom.length * size;
  const width: TextWidth = (text, size, bold) => textWidth(widthOf, text, size, bold ? 700 : 400);
  /** A figure drawn and planned as PowerPoint shapes: slide i's own, or its column j's (ADR 0058), fitted to its room (ADR 0059, 0060). */
  const drawFigure = async (i: number, spec: unknown, fit: FigureFit, room: {w: number; h: number} | null, j?: number, columnPx?: number): Promise<DeckFigure | undefined> => {
    const source = sources.get(figureKey(i, j));
    if (spec === undefined && !source) return undefined;
    const r = await renderDeckFigure(i, spec, source, cfg, {column: j, loaded: read, ...(fit === 'fill' && room ? {fill: {box: room, cap: maxScale(fit)}} : {columnPx}), ...(room ? {grow: {box: room, cap: maxScale(fit)}} : {})});
    if (!r.ok) { errors.push(...r.errors); return undefined; }
    const place = j === undefined ? figurePath(i, '') : columnFigurePath(i, j, '');
    if (r.result.verdict.problems.length) { errors.push(...figureProblemErrors(j === undefined ? figurePath(i, null) : columnFigurePath(i, j, null), r.result.verdict.problems)); return undefined; }
    for (const warning of [...(r.fallback ? [r.fallback] : []), ...(r.fillWidth ? [r.fillWidth] : []), ...r.result.verdict.warnings, ...iconPictureWarnings(r.result.svg)]) console.error(`⚠ ${placed(`${place}: ${warning}`)}`);
    return {plan: planSlide(r.result.laidOut, fonts), w: Math.max(96, r.result.laidOut.width), h: Math.max(96, r.result.laidOut.canvasHeight)};
  };
  const figures: (DeckFigure | undefined)[] = [], columnFigures: (DeckFigure | undefined)[][] = [], shares: (number[] | undefined)[] = [];
  const asDeckFigure = (r: RenderResult): DeckFigure => ({plan: planSlide(r.laidOut, fonts), w: Math.max(96, r.laidOut.width), h: Math.max(96, r.laidOut.canvasHeight)});
  for (const [i, s] of deck.slides.entries()) {
    const fit = fitOf(deck, s);
    if (s.columns && autoColumns(deck, s)) {
      // the columns' shares chosen from what they hold (ADR 0061)
      const columns = s.columns, failures: string[][] = [];
      const chosen = await chooseColumns({...s, columns}, width, maxScale(fit), async (j, w) => {
        const c = columns[j];
        const d = await drawColumnFigure(i, j, c?.figure, sources.get(figureKey(i, j)), cfg, w, figureMinPt, undefined, read);
        if (!d.ok && w === null && d.errors) failures[j] = d.errors;
        return d;
      });
      if (!chosen.ok) { errors.push(...failures.flat(), ...(failures.length ? [] : [`slides[${i}].columns: ${chosen.why}`])); figures.push(undefined); columnFigures.push([]); shares.push(undefined); continue; }
      const bad = chosen.figures.flatMap((f, j) => f ? figureProblemErrors(columnFigurePath(i, j, null), f.value.verdict.problems) : []);
      if (bad.length) { errors.push(...bad); figures.push(undefined); columnFigures.push([]); shares.push(undefined); continue; }
      figures.push(undefined);
      // ADR 0085 D2: each column's figure drawn again with larger labels where its room (now the shares are chosen) makes that worthwhile
      const room = figureRooms({...s, columns: sharedColumns(columns, chosen.shares)}, width);
      const results = await Promise.all(chosen.figures.map((f, j) => f ? growColumnFigure(i, j, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, room.columns[j] ?? null, maxScale(fit)) : undefined));
      // ADR 0106 D5: a column figure that keeps the width it gives, in the room its chosen share leaves
      const said = await Promise.all(chosen.figures.map((f, j) => { const box = room.columns[j]; return f && box ? fillWidthWarning(i, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, {box, cap: maxScale(fit)}, {column: j, loaded: read}) : undefined; }));
      results.forEach((r, j) => { if (r) for (const warning of [...(said[j] ? [said[j]] : []), ...r.verdict.warnings]) console.error(`⚠ ${placed(`${columnFigurePath(i, j, '')}: ${warning}`)}`); });
      columnFigures.push(results.map(r => r ? asDeckFigure(r) : undefined));
      shares.push(chosen.shares);
      continue;
    }
    const cols0 = s.columns ? sharedColumns(s.columns) : undefined, rooms = figureRooms({...s, columns: cols0}, width);
    figures.push(await drawFigure(i, s.figure, fit, rooms.figure));
    const cols: (DeckFigure | undefined)[] = [];
    const px = columnWidths(cols0 ?? [], s.grid);
    for (const [j, c] of (s.columns ?? []).entries()) cols.push(c.text === undefined ? await drawFigure(i, c.figure, fit, rooms.columns[j] ?? null, j, px[j]) : undefined);
    columnFigures.push(cols);
    shares.push(undefined);
  }
  if (errors.length) fail(errors.map(placed));
  const planned = deck.slides.map(({figure: _f, columns, ...s}, i) => {
    const f = figures[i];
    const cols = columns && sharedColumns(columns, shares[i]).map((c, j) => ({caption: c.caption, text: c.text, width: c.width, figure: columnFigures[i]?.[j], ...(c.cell ? {cell: c.cell} : {})}));
    return planDeckSlide({...s, fit: fitOf(deck, deck.slides[i] ?? {}), ...(f ? {figure: f} : {}), ...(cols ? {columns: cols} : {})}, fonts, width);
  });
  const reports = planned.map((p, i) => slideIssues(p, i, figures[i] !== undefined, (deck.slides[i]?.columns ?? []).map(c => c.text === undefined ? 'figure' : 'text'), {figure: figurePartTypes(deck.slides[i]?.figure), columns: (deck.slides[i]?.columns ?? []).map(c => figurePartTypes(c.figure))}));
  const noRoom = reports.flatMap(r => r.errors.map(e => `${e.path}: ${e.message}`));
  if (noRoom.length) fail(noRoom.map(placed));
  for (const r of reports) for (const w of r.warnings) console.error(`⚠ ${placed(`${w.path}: ${w.message}`)}`);
  for (const f of deckFindings(written, accept, (got as Extract<typeof got, {ok: true}>).loaded.written)) console.error(`⚠ [${f.rule}] ${f.path}: ${f.message}`);
  const pngs = planned.map(p => p.pictures.map(pic => rasterize(pic.pngSvg, rasterFonts, pngScale)));
  const out = value('--out') ?? path.join(dir, path.basename(deckFile, '.json') + '.pptx');
  fs.mkdirSync(path.dirname(path.resolve(out)), {recursive: true});
  fs.writeFileSync(out, zipStore(deckEntries(planned, pngs, deck.title)));
  console.log(`wrote ${out} (${planned.length} slides)`);
} finally { await closeMeasurer(); }
