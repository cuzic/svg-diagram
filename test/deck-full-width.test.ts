// ADR 0147 U1: a slide's `fit: 'full'` lays its one figure out again as wide as its room, so a table's lines run from x 56 to 1224 (the
// heading's left edge and the callouts' right edge). Invented wording throughout.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {contentWidth, maxScale, searchesWidth, stretchToRoom, type Drawn} from '../lib/deck-layout.ts';
import {fullWidthMessage} from '../lib/deck-fill-width.ts';
import {padless} from '../lib/deck-spec-core.ts';
import {renderDeckPptxEdge, validateDeck} from '../lib/pptx-deck-edge.ts';
import {renderDeckPptxEdgeWith} from '../lib/pptx-deck-edge-core.ts';
import {planFigureWithWork} from '../lib/pptx-edge-plan.ts';
import {LayoutWorkBudget} from '../lib/layout-work-budget.ts';
import {partCatalog} from '../lib/spec.ts';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {closeMeasurer} from '../lib/dsl.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
const ROOT = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-full-width-'));
test.after(async () => { fs.rmSync(tmp, {recursive: true, force: true}); await closeMeasurer(); });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EMU = 9525, LEFT = 56 * EMU, WIDTH = 1168 * EMU;

const HEAD = ['項目', '内容', '担当', '期日', '状態'];
const rows = (n: number) => Array.from({length: n}, (_, r) => [`項目 ${r + 1}`, '仮の説明の文', '係 A', '4 月', '進行中']);
const table = (n: number, extra: object = {}) => ({version: 1, title: '仮の表', ...extra, parts: [{type: 'table', columns: HEAD.map(label => ({label})), rows: rows(n)}]});
/** The three reasons of the ADR's background: a 940 table with its own width, a 12-row table held back by its height, a 3-row one by the cap. */
const reasons = (fit: string, padded: boolean, extra: object = {}) => {
  const pad = padded ? {pad: {x: 0}} : {};
  return [
    {title: '理由 1 の表', figure: table(6, {width: 940, ...pad, ...extra}), source: '出典: 仮の資料', fit},
    {title: '理由 2 の表', figure: table(12, {...pad, ...extra}), source: '出典: 仮の資料', fit},
    {title: '理由 3 の表', lead: '短い表のリード文。', figure: table(3, {...pad, ...extra}), callouts: [{label: '要点', text: '仮の要点の文。'}], source: '出典: 仮の資料', fit},
  ];
};
const slideXml = (pptx: Uint8Array | null, n: number) => unzipEntry(Buffer.from(pptx as Uint8Array), `ppt/slides/slide${n}.xml`).toString();
const box = (re: RegExp, xml: string) => { const m = re.exec(xml); assert.ok(m, `${re} in the slide`); return {x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4])}; };
const FRAME = /<p:graphicFrame>[\s\S]*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/;
const frame = (pptx: Uint8Array | null, n: number) => box(FRAME, slideXml(pptx, n));
/** The slide's own text and boxes (heading, lead, callouts, source, page number): name and place. */
const chrome = (xml: string) => [...xml.matchAll(/<p:cNvPr id="\d+" name="(title|lead|source|page number|callout[^"]*)"\/>[\s\S]*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/g)].map(m => m.slice(1).join(' '));
const near = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} is not within ${tol} of ${want}`);
const edge = (deck: object) => renderDeckPptxEdge(deck, realEngine(), {rasterize: () => PNG});

test('the pieces: searchesWidth, contentWidth, padless, fullWidthMessage', () => {
  assert.deepEqual((['fill', 'width', 'full'] as const).map(f => [searchesWidth(f), maxScale(f)]), [[true, 1.5], [false, 1.25], [true, 1.5]]);
  assert.equal(contentWidth(940, 4), 932);
  assert.deepEqual([padless({a: 1}), padless({pad: 12}), padless({pad: {x: 30, y: 8}})], [{a: 1, pad: {x: 0}}, {pad: {x: 0, y: 12}}, {pad: {x: 0, y: 8}}]);
  assert.deepEqual([fullWidthMessage({why: 'flags', flags: ['a-b', 'c']}), fullWidthMessage({why: 'place'})],
    ['[deck-full-width] 幅いっぱいに広げると新しい指摘(a-b、c)が出るので、広げずに描いた', '[deck-full-width] 幅いっぱいに広げると配置できないので、広げずに描いた']);
});

test('stretchToRoom: the figure laid out again as wide as its room at the same scale; kept, with why, when that fails', async () => {
  const box = {w: 1168, h: 400}, k = 1.2;
  const from = {ok: true as const, w: 932, h: 300, value: 'as found', flags: ['a']};
  const widths: number[] = [];
  const drawAt = (h: number, flags: string[] = ['a']) => async (width: number): Promise<Drawn<string>> => { widths.push(width); return {ok: true, w: width - 8, h, value: `at ${width}`, flags}; };
  assert.deepEqual(await stretchToRoom(box, k, from, drawAt(300), 4), {value: 'at 981', miss: null});
  assert.deepEqual(widths, [981], 'floor(1168 / 1.2) = 973, and the inset on each side: an integer');
  assert.deepEqual(await stretchToRoom(box, k, from, drawAt(333.7), 4), {value: 'at 981', miss: null}, '333.7 × 1.2 = 400.44: within the 0.5 px to spare');
  assert.deepEqual(await stretchToRoom(box, k, from, drawAt(340), 4), {value: 'as found', miss: {why: 'height'}});
  assert.deepEqual(await stretchToRoom(box, k, from, drawAt(300, ['a', 'b']), 4), {value: 'as found', miss: {why: 'flags', flags: ['b']}});
  assert.deepEqual(await stretchToRoom(box, k, from, async () => ({ok: false, why: 'x'}), 4), {value: 'as found', miss: {why: 'place'}});
  widths.length = 0;
  // already as wide as the room (its width set the scale), also for a room of an odd width: not drawn again
  assert.deepEqual(await stretchToRoom({w: 571.5, h: 900}, 571.5 / 410, {...from, w: 410}, drawAt(300), 4), {value: 'as found', miss: null});
  assert.deepEqual(await stretchToRoom(box, box.w / 932, from, drawAt(300), 4), {value: 'as found', miss: null});
  assert.deepEqual(widths, []);
});

test('the three reasons: the table\'s lines from x 56 px to 1224 px, centred in the room as before; the slide\'s text where fill puts it', async () => {
  const fill = await edge({pageNumbers: true, slides: reasons('fill', true)}), full = await edge({pageNumbers: true, slides: reasons('full', false)});
  assert.deepEqual([fill.issues, full.issues, full.warnings], [[], [], []]);
  // the inputs are the three reasons: held back by the room's width, by its height, by the cap
  near(fill.slides[0]?.scale ?? 0, 1168 / 940, 1e-9, 'reason 1 under fill: k = 1168 / 940');
  assert.ok((fill.slides[1]?.scale ?? 2) < 1168 / 940 - 0.01, 'reason 2 under fill: held back by the room\'s height');
  assert.equal(fill.slides[2]?.scale, 1.5, 'reason 3 under fill: the cap');
  assert.match(slideXml(full.pptx, 1), /name="page number"/);
  for (let n = 1; n <= 3; n++) {
    const was = frame(fill.pptx, n), now = frame(full.pptx, n), k = full.slides[n - 1]?.scale ?? 0;
    near(now.x, LEFT, k * EMU, `slide ${n}: x`);
    near(now.w, WIDTH, k * EMU, `slide ${n}: width`);
    near(now.y + now.h / 2, was.y + was.h / 2, EMU / 2, `slide ${n}: centred in the room's height as under fill`);
    assert.deepEqual(chrome(slideXml(full.pptx, n)), chrome(slideXml(fill.pptx, n)), `slide ${n}: the heading, lead, callouts and source`);
  }
  // reasons 2 and 3 keep their scale (and so their height); reason 1 gains its inset: 1168 / 932 over 1168 / 940
  assert.deepEqual([full.slides[1]?.scale, full.slides[2]?.scale], [fill.slides[1]?.scale, fill.slides[2]?.scale]);
  near(full.slides[0]?.scale ?? 0, 1168 / 932, 1e-9, 'reason 1: k');
  near(frame(full.pptx, 1).h / frame(fill.pptx, 1).h, (1168 / 932) / (fill.slides[0]?.scale ?? 1), 1e-3, 'reason 1: height');
  for (const n of [2, 3]) assert.deepEqual([frame(full.pptx, n).y, frame(full.pptx, n).h], [frame(fill.pptx, n).y, frame(fill.pptx, n).h], `slide ${n}: y and height`);
  assert.ok(frame(fill.pptx, 2).w < WIDTH - 60 * EMU && frame(fill.pptx, 3).w < WIDTH - 60 * EMU, 'pad {x: 0} alone does not reach the edges (reasons 2, 3)');
});

test('the deck\'s fit: \'full\' leaves columns as fill draws them (U1); a figure written as a column is not widened', async () => {
  const slide = {title: '二つの表', columns: [{figure: table(4)}, {figure: table(4, {width: 600})}]};
  const fill = await edge({fit: 'fill', slides: [slide]}), full = await edge({fit: 'full', slides: [slide]});
  assert.deepEqual([full.issues, full.warnings], [[], fill.warnings]);
  assert.equal(slideXml(full.pptx, 1), slideXml(fill.pptx, 1));
  assert.deepEqual(full.slides[0]?.columns, fill.slides[0]?.columns);
});

test('serve, the pptx-deck CLI and the edge place a full figure alike; a .ts table with its own width too; a .ts canvas figure as under fill', async () => {
  const ts = (name: string, opts: string) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, `import {diagram, table} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: '仮の表'${opts}}).add(table(${JSON.stringify(HEAD.map(label => ({label})))}, ${JSON.stringify(rows(6))}));\n`);
    return f;
  };
  const own = ts('own.ts', ', width: 940'), canvas = ts('canvas.ts', ", canvas: 'slide'"), fit = ts('fit.ts', ", width: 'fit'");
  const deckOf = (f: string) => ({slides: [...reasons(f, false), {title: '書いた幅の表', figure: own, fit: f}, {title: 'キャンバスの表', figure: canvas, fit: f}, {title: '詰めた幅の表', figure: fit, fit: f}]});
  const write = (name: string, deck: object) => { const f = path.join(tmp, `${name}.json`); fs.writeFileSync(f, JSON.stringify(deck)); return f; };
  const file = write('full', deckOf('full')), fillFile = write('fill', deckOf('fill'));
  const run = (f: string, out: string) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), f, '--out', out], {encoding: 'utf8', cwd: ROOT});
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stderr, /deck-full-width/);
    return new Uint8Array(fs.readFileSync(out));
  };
  const cli = run(file, path.join(tmp, 'full.pptx')), cliFill = run(fillFile, path.join(tmp, 'fill.pptx'));
  const loaded = loadDeck(file);
  assert.ok(loaded.ok);
  const shown = await renderDeck(loaded.loaded, cfg);
  assert.deepEqual(shown.errors, []);
  for (const n of [1, 2, 3, 4, 6]) {
    const f = frame(cli, n);
    near(f.x, LEFT, 1.5 * EMU, `CLI slide ${n}: x`);
    near(f.w, WIDTH, 1.5 * EMU, `CLI slide ${n}: width`);
    // serve: the figure's nested <svg> at its place, its viewBox its laid-out size; its lines 4 px inside that on either side
    const svg = shown.slides[n - 1]?.svg ?? '';
    const m = /<svg[^>]*viewBox="0 0 ([\d.]+) ([\d.]+)"[^>]* x="([-\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg);
    assert.ok(m, `serve slide ${n}: the figure`);
    const [vw, , x, , w] = m.slice(1).map(Number) as [number, number, number, number, number], ks = w / vw;
    near(x + 4 * ks, 56, ks, `serve slide ${n}: the lines' left edge`);
    near((vw - 8) * ks, 1168, ks, `serve slide ${n}: the lines' width`);
  }
  // the CLI and the edge measure with the same fonts here: their frames agree within a px
  const e = (await edge({slides: reasons('full', false)})).pptx;
  for (let n = 1; n <= 3; n++) { const a = frame(e, n), b = frame(cli, n); near(a.x, b.x, EMU, `edge vs CLI slide ${n}: x`); near(a.w, b.w, 2 * EMU, `edge vs CLI slide ${n}: width`); }
  assert.equal(slideXml(cli, 5), slideXml(cliFill, 5), 'a .ts canvas figure: as under fill');
});

test('deck-fill-width on a full slide: said where a fill slide with pad {x: 0} says it', async () => {
  const long = (n: number, extra: object) => ({version: 1, title: '仮の表', ...extra, parts: [{type: 'table', columns: HEAD.map(label => ({label})),
    rows: Array.from({length: n}, (_, r) => [`項目 ${r + 1}`, 'ここには少し長めの説明の文が入り、狭い幅では二行か三行に折り返します', '係 A', '4 月', 'もう少し長い説明の文がここに入ります'])}]});
  // told: a narrow table held back by its height; not: a 940 one held back by the room's width (nothing to gain by leaving the width out)
  const slides = (fit: string, padded: boolean) => [long(6, {width: 480}), long(3, {width: 940})].map(figure => ({title: '幅を書いた表', figure: {...figure, ...(padded ? {pad: {x: 0}} : {})}, fit}));
  const said = (r: Awaited<ReturnType<typeof edge>>) => r.warnings.filter(w => w.message.includes('deck-fill-width')).map(w => `${w.path}: ${w.message}`);
  const fill = await edge({slides: slides('fill', true)}), full = await edge({slides: slides('full', false)});
  assert.equal(said(fill).length, 1);
  assert.match(said(fill)[0] ?? '', /^slides\[0\]\.figure: /);
  assert.deepEqual(said(full), said(fill), 'the same slide, by the same gain');
});

test('deck-full-width: a figure that comes out too tall when widened is kept and said where the slide asks for full; accept and the deck\'s fit keep it quiet', async () => {
  const treemap = {version: 1, title: '仮の図', parts: [partCatalog().find(p => p.type === 'treemap')?.example]};
  const said = await edge({slides: [{title: '見出し', figure: treemap, fit: 'full'}]});
  assert.deepEqual(said.warnings.map(w => `${w.path}: ${w.message}`), ['slides[0].figure: [deck-full-width] 幅いっぱいに広げると高さが空きに入らないので、広げずに描いた']);
  const accepted = await edge({accept: {'deck-full-width': '仮の理由'}, slides: [{title: '見出し', figure: treemap, fit: 'full'}]});
  assert.deepEqual(accepted.warnings, []);
  const inherited = await edge({fit: 'full', slides: [{title: '見出し', figure: treemap}]});
  assert.deepEqual(inherited.warnings, []);
  // serve says it as the edge does
  const f = path.join(tmp, 'treemap.json');
  fs.writeFileSync(f, JSON.stringify({slides: [{title: '見出し', figure: treemap, fit: 'full'}]}));
  const loaded = loadDeck(f);
  assert.ok(loaded.ok);
  const ours = (ws: string[]) => ws.filter(w => w.includes('deck-full-width'));
  assert.deepEqual(ours((await renderDeck(loaded.loaded, cfg)).warnings), ['slides[0].figure: [deck-full-width] 幅いっぱいに広げると高さが空きに入らないので、広げずに描いた']);
  assert.deepEqual(ours((await renderDeck(loaded.loaded, {...cfg, accept: {'deck-full-width': '仮の理由'}})).warnings), []);
  for (const [name, deck] of [['inherited', {fit: 'full', slides: [{title: '見出し', figure: treemap}]}], ['accepted', {accept: {'deck-full-width': '仮の理由'}, slides: [{title: '見出し', figure: treemap, fit: 'full'}]}]] as const) {
    const g = path.join(tmp, `treemap-${name}.json`);
    fs.writeFileSync(g, JSON.stringify(deck));
    const l = loadDeck(g);
    assert.ok(l.ok);
    assert.deepEqual(ours((await renderDeck(l.loaded, cfg)).warnings), [], `serve: ${name}`);
  }
  assert.deepEqual(validateDeck({slides: [{layout: 'cover', title: '表紙', fit: 'full'}]}).map(i => i.path), ['slides[0].fit']);
  assert.deepEqual(validateDeck({fit: 'full', slides: [{title: 'a'}]}), []);
});

test('labels drawn larger (ADR 0085) stay that size when widened; the pptx-deck CLI says deck-full-width where the slide asks for full', async () => {
  const named = (...names: string[]) => names.map(name => ({name}));
  const venn = {version: 1, title: '仮の図', showTitle: false, parts: [{type: 'venn', sets: named('調達', '製造', '販売'), overlaps: [{sets: ['調達', '製造'], label: '品質'}, {sets: ['製造', '販売'], label: '納期'}], universe: '会社'}]};
  const treemap = {version: 1, title: '仮の図', parts: [partCatalog().find(p => p.type === 'treemap')?.example]};
  const sz = (pptx: Uint8Array | null) => [...slideXml(pptx, 1).matchAll(/<a:rPr\b[^>]*?\bsz="(\d+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b);
  const fill = await edge({slides: [{title: '見出し', figure: {...venn, pad: {x: 0}}, fit: 'fill'}]}), full = await edge({slides: [{title: '見出し', figure: venn, fit: 'full'}]});
  assert.notEqual(slideXml(full.pptx, 1), slideXml(fill.pptx, 1), 'widened');
  assert.deepEqual(sz(full.pptx), sz(fill.pptx), 'edge: the labels as large');
  const run = (name: string, deck: object) => {
    const f = path.join(tmp, `${name}.json`), out = path.join(tmp, `${name}.pptx`);
    fs.writeFileSync(f, JSON.stringify(deck));
    const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), f, '--out', out], {encoding: 'utf8', cwd: ROOT});
    assert.equal(r.status, 0, r.stderr);
    return {pptx: new Uint8Array(fs.readFileSync(out)), said: r.stderr.split('\n').filter(l => l.includes('deck-full-width'))};
  };
  const cliFull = run('venn-full', {slides: [{title: '見出し', figure: venn, fit: 'full'}, {title: '見出し', figure: treemap, fit: 'full'}]});
  const cliFill = run('venn-fill', {slides: [{title: '見出し', figure: {...venn, pad: {x: 0}}, fit: 'fill'}]});
  assert.deepEqual(sz(cliFull.pptx), sz(cliFill.pptx), 'CLI: the labels as large');
  assert.deepEqual(cliFull.said, ['⚠ slides[1].figure: [deck-full-width] 幅いっぱいに広げると高さが空きに入らないので、広げずに描いた']);
  assert.deepEqual(run('treemap-inherited', {fit: 'full', slides: [{title: '見出し', figure: treemap}]}).said, [], 'CLI: inherited');
});

test('a dark table: its panel under its lines, not in the slide\'s margin (pptx and serve)', async () => {
  const deck = {slides: [{title: '暗い表', figure: table(12, {appearance: 'dark'}), fit: 'full'}]};
  const r = await edge(deck);
  assert.deepEqual(r.issues, []);
  const panel = box(/name="figure background"\/>[\s\S]*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/, slideXml(r.pptx, 1)), k = r.slides[0]?.scale ?? 0;
  near(panel.x, LEFT, k * EMU, 'the panel\'s x');
  near(panel.w, WIDTH, k * EMU, 'the panel\'s width');
  const f = path.join(tmp, 'dark.json');
  fs.writeFileSync(f, JSON.stringify(deck));
  const loaded = loadDeck(f);
  assert.ok(loaded.ok);
  const svg = (await renderDeck(loaded.loaded, cfg)).slides[0]?.svg ?? '';
  // the figure's own page, in its viewBox's units: 4 px in from either side, where its lines are
  const m = /<svg[^>]*viewBox="0 0 ([\d.]+) [\d.]+"[^>]* x="[^>]*>[\s\S]*?<rect x="([\d.]+)" y="0" width="([\d.]+)"/.exec(svg);
  assert.ok(m, 'the figure\'s page');
  assert.deepEqual([Number(m[2]), Number(m[3])], [4, Number(m[1]) - 8]);
});

test('Claude Slides (ADR 0122): a full table, light or dark, raises no warning of the 128px margin', () => {
  const f = path.join(tmp, 'slides.json');
  fs.writeFileSync(f, JSON.stringify({slides: [{title: '明るい表', figure: table(12), fit: 'full'}, {title: '暗い表', figure: table(12, {appearance: 'dark'}), fit: 'full'}]}));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), f, '--out', path.join(tmp, 'slides-out'), '--created-at', '2026-01-01T00:00:00Z'], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /余白にかかる/);
});

test('once the edge simplifies its layouts (ADR 0094), a full figure is not widened', async () => {
  const services = {validate: validateDeck, plan: (spec: unknown, engine: Parameters<typeof planFigureWithWork>[1], width?: number, textSize?: number, work?: LayoutWorkBudget) => planFigureWithWork(spec, engine, {}, width, textSize, work)};
  const run = (slides: object[]) => renderDeckPptxEdgeWith({slides}, realEngine(), {rasterize: () => PNG}, services, new LayoutWorkBudget(Infinity, Infinity, true));
  const full = await run([reasons('full', false)[1] as object]), fill = await run([reasons('fill', true)[1] as object]);
  assert.deepEqual(frame(full.pptx, 1), frame(fill.pptx, 1));
});
