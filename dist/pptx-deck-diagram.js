#!/usr/bin/env node
// svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]
// A deck (lib/deck-spec.ts, ADR 0055) as one PowerPoint file of 16:9 slides. A slide's `figure` is a JSON spec, or the path of a diagram
// source (.ts) or of a spec file (.json), relative to the deck file. Measured and drawn as `svg-diagram pptx` does (the project's fonts,
// resvg for the PNG fallbacks); ./lib/pptx-deck-edge.ts is the same writer for a Worker.
import fs from 'node:fs';
import path from 'node:path';
import { installResolveHook } from './lib/resolve-hook.js';
import { loadConfig } from './lib/config.js';
import { chooseColumns, columnWidths, figureRooms, maxScale } from './lib/deck-layout.js';
import { closeMeasurer, configureMeasure, measureAll, splitAtoms, textWidth } from './lib/measure.js';
import { autoColumns, columnFigurePath, figurePath, figureProblemErrors, fitOf, sharedColumns } from './lib/deck-spec-core.js';
import { figureKey } from './lib/deck-file.js';
import { loadDeckSelective } from './lib/deck-load-selective.js';
import { drawColumnFigure, growColumnFigure, renderDeckFigure } from './lib/deck-render-figure.js';
import { figureMinPt } from './lib/pptx/deck-figure.js';
import { figurePartTypes, deckEntries, deckTexts, planDeckSlide, slideIssues } from './lib/pptx/deck.js';
import { planSlide, fontsOf } from './lib/pptx/slide.js';
import { fontFilesOf, rasterize } from './lib/pptx/emit.js';
import { zipStore } from './lib/pptx/zip-node.js';
installResolveHook();
const USAGE = 'Usage: svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]';
const args = process.argv.slice(2), values = ['--out', '--png-scale', '--font'];
const usage = (message) => { console.error(message ? `✗ ${message}\n${USAGE}` : USAGE); process.exit(2); };
for (const [i, arg] of args.entries()) {
    if (arg.startsWith('--') && !values.includes(arg))
        usage(`unknown option ${arg}`);
    if (values.includes(arg) && (args[i + 1] === undefined || args[i + 1]?.startsWith('--')))
        usage(`${arg} needs a value`);
}
const value = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const files = args.filter((arg, i) => !arg.startsWith('--') && !values.includes(args[i - 1] ?? ''));
if (files.length !== 1 || !files[0]?.endsWith('.json'))
    usage('pptx-deck takes one deck .json file');
const scaleText = value('--png-scale'), pngScale = scaleText === undefined ? 2 : Number(scaleText);
if (!(Number.isFinite(pngScale) && pngScale > 0))
    usage(`--png-scale needs a positive number (got ${scaleText})`);
const font = value('--font');
const deckFile = path.resolve(files[0]), dir = path.dirname(deckFile);
const fail = (lines) => { for (const l of lines)
    console.error(`✗ ${l}`); process.exit(1); };
try {
    const got = await loadDeckSelective(deckFile);
    if (!got.ok)
        fail(got.errors);
    const { deck, sources } = got.loaded;
    const cfg = loadConfig(dir);
    configureMeasure(cfg);
    const fonts = fontsOf(font), rasterFonts = fontFilesOf(cfg.fonts);
    const errors = [];
    // the slide's own text is measured as the figures are: in one batch, by atoms (lib/atoms.ts); first, as it decides each figure's room
    const requests = new Map();
    const key = (atom, size, weight) => `${size}|${weight}|${atom}`;
    for (const s of deck.slides)
        for (const t of deckTexts(s))
            for (const atom of splitAtoms(t.text))
                requests.set(key(atom, t.size, t.bold ? 700 : 400), { text: atom, size: t.size, weight: t.bold ? 700 : 400 });
    const measured = await measureAll(requests);
    const widthOf = (atom, size, weight) => measured.get(key(atom, size, weight))?.w ?? atom.length * size;
    const width = (text, size, bold) => textWidth(widthOf, text, size, bold ? 700 : 400);
    /** A figure drawn and planned as PowerPoint shapes: slide i's own, or its column j's (ADR 0058), fitted to its room (ADR 0059, 0060). */
    const drawFigure = async (i, spec, fit, room, j, columnPx) => {
        const source = sources.get(figureKey(i, j));
        if (spec === undefined && !source)
            return undefined;
        const r = await renderDeckFigure(i, spec, source, cfg, { column: j, ...(fit === 'fill' && room ? { fill: { box: room, cap: maxScale(fit) } } : { columnPx }), ...(room ? { grow: { box: room, cap: maxScale(fit) } } : {}) });
        if (!r.ok) {
            errors.push(...r.errors);
            return undefined;
        }
        const place = j === undefined ? figurePath(i, '') : columnFigurePath(i, j, '');
        if (r.result.verdict.problems.length) {
            errors.push(...figureProblemErrors(j === undefined ? figurePath(i, null) : columnFigurePath(i, j, null), r.result.verdict.problems));
            return undefined;
        }
        for (const warning of [...(r.fallback ? [r.fallback] : []), ...r.result.verdict.warnings])
            console.error(`⚠ ${place}: ${warning}`);
        return { plan: planSlide(r.result.laidOut, fonts), w: Math.max(96, r.result.laidOut.width), h: Math.max(96, r.result.laidOut.canvasHeight) };
    };
    const figures = [], columnFigures = [], shares = [];
    const asDeckFigure = (r) => ({ plan: planSlide(r.laidOut, fonts), w: Math.max(96, r.laidOut.width), h: Math.max(96, r.laidOut.canvasHeight) });
    for (const [i, s] of deck.slides.entries()) {
        const fit = fitOf(deck, s);
        if (s.columns && autoColumns(deck, s)) {
            // the columns' shares chosen from what they hold (ADR 0061)
            const columns = s.columns, failures = [];
            const chosen = await chooseColumns({ ...s, columns }, width, maxScale(fit), async (j, w) => {
                const c = columns[j];
                const d = await drawColumnFigure(i, j, c?.figure, sources.get(figureKey(i, j)), cfg, w, figureMinPt);
                if (!d.ok && w === null && d.errors)
                    failures[j] = d.errors;
                return d;
            });
            if (!chosen.ok) {
                errors.push(...failures.flat(), ...(failures.length ? [] : [`slides[${i}].columns: ${chosen.why}`]));
                figures.push(undefined);
                columnFigures.push([]);
                shares.push(undefined);
                continue;
            }
            const bad = chosen.figures.flatMap((f, j) => f ? figureProblemErrors(columnFigurePath(i, j, null), f.value.verdict.problems) : []);
            if (bad.length) {
                errors.push(...bad);
                figures.push(undefined);
                columnFigures.push([]);
                shares.push(undefined);
                continue;
            }
            figures.push(undefined);
            // ADR 0085 D2: each column's figure drawn again with larger labels where its room (now the shares are chosen) makes that worthwhile
            const room = figureRooms({ ...s, columns: sharedColumns(columns, chosen.shares) }, width);
            const results = await Promise.all(chosen.figures.map((f, j) => f ? growColumnFigure(i, j, columns[j]?.figure, sources.get(figureKey(i, j)), cfg, f.value, room.columns[j] ?? null, maxScale(fit)) : undefined));
            results.forEach((r, j) => { if (r)
                for (const warning of r.verdict.warnings)
                    console.error(`⚠ ${columnFigurePath(i, j, '')}: ${warning}`); });
            columnFigures.push(results.map(r => r ? asDeckFigure(r) : undefined));
            shares.push(chosen.shares);
            continue;
        }
        const cols0 = s.columns ? sharedColumns(s.columns) : undefined, rooms = figureRooms({ ...s, columns: cols0 }, width);
        figures.push(await drawFigure(i, s.figure, fit, rooms.figure));
        const cols = [];
        const px = columnWidths(cols0 ?? []);
        for (const [j, c] of (s.columns ?? []).entries())
            cols.push(c.text === undefined ? await drawFigure(i, c.figure, fit, rooms.columns[j] ?? null, j, px[j]) : undefined);
        columnFigures.push(cols);
        shares.push(undefined);
    }
    if (errors.length)
        fail(errors);
    const planned = deck.slides.map(({ figure: _f, columns, ...s }, i) => {
        const f = figures[i];
        const cols = columns && sharedColumns(columns, shares[i]).map((c, j) => ({ caption: c.caption, text: c.text, width: c.width, figure: columnFigures[i]?.[j] }));
        return planDeckSlide({ ...s, fit: fitOf(deck, deck.slides[i] ?? {}), ...(f ? { figure: f } : {}), ...(cols ? { columns: cols } : {}) }, fonts, width);
    });
    const reports = planned.map((p, i) => slideIssues(p, i, figures[i] !== undefined, (deck.slides[i]?.columns ?? []).map(c => c.text === undefined ? 'figure' : 'text'), { figure: figurePartTypes(deck.slides[i]?.figure), columns: (deck.slides[i]?.columns ?? []).map(c => figurePartTypes(c.figure)) }));
    const noRoom = reports.flatMap(r => r.errors.map(e => `${e.path}: ${e.message}`));
    if (noRoom.length)
        fail(noRoom);
    for (const r of reports)
        for (const w of r.warnings)
            console.error(`⚠ ${w.path}: ${w.message}`);
    const pngs = planned.map(p => p.pictures.map(pic => rasterize(pic.pngSvg, rasterFonts, pngScale)));
    const out = value('--out') ?? path.join(dir, path.basename(deckFile, '.json') + '.pptx');
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, zipStore(deckEntries(planned, pngs, deck.title)));
    console.log(`wrote ${out} (${planned.length} slides)`);
}
finally {
    await closeMeasurer();
}
