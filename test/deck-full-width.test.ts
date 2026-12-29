// ADR 0147: a slide's `fit: 'full'` lays its one figure out again as wide as its room, so a table's lines run from x 56 to 1224 (the
// heading's left edge and the callouts' right edge) (U1); its columns' and cells' figures as wide as theirs (U2). Invented wording throughout.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {columnScales, contentWidth, maxScale, searchesWidth, stretchColumns, stretchToRoom, type Drawn} from '../lib/deck-layout.ts';
import {fullWidthMessage} from '../lib/deck-fill-width.ts';
import {autoColumns, padless} from '../lib/deck-spec-core.ts';
import {renderDeckPptxEdge, validateDeck} from '../lib/pptx-deck-edge.ts';
import {renderDeckPptxEdgeWith} from '../lib/pptx-deck-edge-core.ts';
import {planFigureWithWork} from '../lib/pptx-edge-plan.ts';
import {LayoutWorkBudget} from '../lib/layout-work-budget.ts';
import {partCatalog} from '../lib/spec.ts';
import {configureMeasure} from '../lib/measure.ts';
import {withWidthFullHint} from '../lib/spec-validation.ts';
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
  // the columns' shares are chosen under 'full' as under 'fill' (ADR 0061), not left at 1:1
  const two = {columns: [{figure: {}}, {figure: {}}]};
  assert.deepEqual((['fill', 'width', 'full'] as const).map(fit => autoColumns({fit, slides: []}, two)), [true, false, true]);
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

const frames = (pptx: Uint8Array | null, n: number) => [...slideXml(pptx, n).matchAll(new RegExp(FRAME.source, 'g'))].map(m => ({x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4])}));
/** ADR 0147 U2: columns (left to choice, written, a column held back to k < 1 so laid out past 940, 'same') and cells. */
const columnSlides = (fit: string) => [
  {title: '二つの表', fit, columns: [{figure: table(4)}, {figure: table(8, {width: 600})}]},
  {title: '長い表', fit, columns: [{figure: table(4), width: 1}, {figure: table(30), width: 1}]},
  {title: 'そろえた倍率', fit, columnScale: 'same', columns: [{figure: table(4), width: 1}, {figure: table(9), width: 1}]},
  {title: 'マスの表', fit, areas: ['a b', 'c c'], cells: [{area: 'a', figure: table(3)}, {area: 'b', figure: table(3)}, {area: 'c', text: '仮の文。'}]},
  {title: 'そろえた倍率で比を選ぶ', fit, columnScale: 'same', columns: [{figure: table(4)}, {figure: table(9)}]},
];

test('columnScales and stretchColumns: each column at its own scale, or under same at the least; a figure with no inset kept but counted', async () => {
  const rooms = [{w: 572, h: 400}, {w: 572, h: 400}, null];
  assert.deepEqual(columnScales([{w: 400, h: 100, inset: 4}, {w: 600, h: 500}, undefined], rooms, 1.5, false), [572 / 392, 0.8, undefined]);
  assert.deepEqual(columnScales([{w: 400, h: 100, inset: 4}, {w: 600, h: 500}, undefined], rooms, 1.5, true), [0.8, 0.8, undefined]);
  const widths: number[][] = [];
  const out = await stretchColumns(rooms, 1.5, true, [{ok: true, w: 392, h: 100, value: 'a', flags: [], inset: 4}, {ok: true, w: 600, h: 500, value: 'b', flags: [], inset: 0}, undefined],
    async (j, width) => { widths.push([j, width]); return {ok: true, w: width - 8, h: 100, value: `a at ${width}`, flags: []}; });
  assert.deepEqual(out, [{value: 'a at 723', miss: null}, {value: 'b', miss: null}, undefined]);
  assert.deepEqual(widths, [[0, 723]], 'floor(572 / 0.8) + 8, at the scale the figure without an inset sets');
});

test('columns and cells (U2): each figure\'s lines from its column\'s (or cell\'s) left edge to its right; past 940 where k < 1; same keeps one scale', async () => {
  const fill = await edge({slides: columnSlides('fill')}), full = await edge({slides: columnSlides('full')});
  assert.deepEqual([fill.issues, full.issues], [[], []]);
  assert.deepEqual(full.warnings.filter(w => w.message.includes('deck-full-width')), []);
  for (let n = 1; n <= 5; n++) {
    const [a, b] = frames(full.pptx, n), ks = (full.slides[n - 1]?.columns ?? []).map(c => c.scale ?? 0), k = Math.max(...ks);
    assert.ok(a && b, `slide ${n}: two tables`);
    near(a.x, LEFT, k * EMU, `slide ${n}: the first table's left edge`);
    near(b.x + b.w, LEFT + WIDTH, k * EMU, `slide ${n}: the second table's right edge`);
    near(b.x - (a.x + a.w), 24 * EMU, 2 * k * EMU, `slide ${n}: the gap between the columns`);
    assert.ok(frames(fill.pptx, n).some(f => f.w < 560 * EMU), `slide ${n}: fill leaves room on the side of a column`);
  }
  // slide 2: the long table is held back by its height (k < 1), so its column is laid out past 940 at the scale it had
  const long = full.slides[1]?.columns?.[1]?.scale ?? 1;
  assert.ok(long < 0.6, `k ${long}`);
  near(long, fill.slides[1]?.columns?.[1]?.scale ?? 0, 1e-9, 'the long table\'s scale');
  assert.ok(frames(full.pptx, 2)[1]!.w / EMU / long > 940, 'laid out past 940');
  for (const n of [2, 4]) { const same = (full.slides[n]?.columns ?? []).map(c => c.scale); assert.equal(same[0], same[1], `slide ${n + 1}, same: one scale`); }
});

test('columns and cells (U2): the pptx-deck CLI and serve place them as the edge does', async () => {
  const f = path.join(tmp, 'columns.json'), out = path.join(tmp, 'columns.pptx');
  fs.writeFileSync(f, JSON.stringify({slides: columnSlides('full')}));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), f, '--out', out], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  const cli = new Uint8Array(fs.readFileSync(out)), e = (await edge({slides: columnSlides('full')})).pptx;
  const loaded = loadDeck(f);
  assert.ok(loaded.ok);
  const shown = await renderDeck(loaded.loaded, cfg);
  assert.deepEqual(shown.errors, []);
  for (let n = 1; n <= 5; n++) {
    const a = frames(cli, n), b = frames(e, n);
    assert.equal(a.length, 2, `CLI slide ${n}`);
    a.forEach((fa, j) => { const fb = b[j]!; near(fa.x, fb.x, 1.5 * EMU, `CLI vs edge slide ${n} column ${j}: x`); near(fa.w, fb.w, 2 * EMU, `CLI vs edge slide ${n} column ${j}: width`); });
    // serve: each figure's nested <svg>, its lines 4 px (in its viewBox) inside it on either side
    const lines = [...(shown.slides[n - 1]?.svg ?? '').matchAll(/<svg[^>]*viewBox="0 0 ([\d.]+) [\d.]+"[^>]* x="([-\d.]+)" y="[\d.]+" width="([\d.]+)"/g)]
      .map(m => { const [vw, x, w] = m.slice(1).map(Number) as [number, number, number], ks = w / vw; return {left: x + 4 * ks, right: x + w - 4 * ks, ks}; });
    assert.equal(lines.length, 2, `serve slide ${n}`);
    near(lines[0]!.left, 56, lines[0]!.ks, `serve slide ${n}: the first figure's left edge`);
    near(lines[1]!.right, 1224, lines[1]!.ks, `serve slide ${n}: the second figure's right edge`);
  }
});

test('a cell\'s deck-full-width (U2): said at the cell (pptx and serve) where the slide asks for full, not where the deck does', async () => {
  // a wide, low cell: the treemap is held back by its height, and laid out as wide as the cell it comes out too tall
  const treemap = {version: 1, title: '仮の図', parts: [partCatalog().find(p => p.type === 'treemap')?.example]};
  const slide = {title: '見出し', areas: ['a', 'b'], cells: [{area: 'a', figure: treemap}, {area: 'b', text: '仮の文。'}]};
  const said = (r: Awaited<ReturnType<typeof edge>>) => r.warnings.filter(w => w.message.includes('deck-full-width')).map(w => `${w.path}: ${w.message}`);
  const message = 'slides[0].cells[0].figure: [deck-full-width] 幅いっぱいに広げると高さが空きに入らないので、広げずに描いた';
  assert.deepEqual(said(await edge({slides: [{...slide, fit: 'full'}]})), [message]);
  assert.deepEqual(said(await edge({fit: 'full', slides: [slide]})), []);
  assert.deepEqual(said(await edge({accept: {'deck-full-width': '仮の理由'}, slides: [{...slide, fit: 'full'}]})), []);
  const f = path.join(tmp, 'cell-treemap.json');
  fs.writeFileSync(f, JSON.stringify({slides: [{...slide, fit: 'full'}]}));
  const loaded = loadDeck(f);
  assert.ok(loaded.ok);
  assert.deepEqual((await renderDeck(loaded.loaded, cfg)).warnings.filter(w => w.includes('deck-full-width')), [message]);
  for (const [name, deck] of [['inherited', {fit: 'full', slides: [slide]}], ['accepted', {accept: {'deck-full-width': '仮の理由'}, slides: [{...slide, fit: 'full'}]}]] as const) {
    const g = path.join(tmp, `cell-treemap-${name}.json`);
    fs.writeFileSync(g, JSON.stringify(deck));
    const l = loadDeck(g);
    assert.ok(l.ok);
    assert.deepEqual((await renderDeck(l.loaded, cfg)).warnings.filter(w => w.includes('deck-full-width')), [], `serve: ${name}`);
  }
  const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), f, '--out', path.join(tmp, 'cell-treemap.pptx')], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stderr.split('\n').filter(l => l.includes('deck-full-width')), [`⚠ ${message}`], 'the pptx-deck CLI');
});

test('a column\'s labels drawn larger (ADR 0085) stay that size when widened; deck-full-width on columns whose shares are chosen (edge, CLI, serve)', async () => {
  const ex = (type: string) => ({version: 1, title: '仮の図', showTitle: false, parts: [partCatalog().find(p => p.type === type)?.example]});
  const named = (...names: string[]) => names.map(name => ({name}));
  const venn = {version: 1, title: '仮の図', showTitle: false, parts: [{type: 'venn', sets: named('調達', '製造', '販売'), overlaps: [{sets: ['調達', '製造'], label: '品質'}, {sets: ['製造', '販売'], label: '納期'}], universe: '会社'}]};
  // three callouts leave a low room: the cycle's labels are drawn larger, and the venn laid out as wide as its column comes out too tall
  const callouts = Array.from({length: 3}, (_, i) => ({label: '要点', text: `仮の要点の文がここに入り、少し長めに書いて二行に折り返すようにする、その ${i} 番目の文です。さらに長くして三行目まで届くようにしておく。`}));
  const grow = (fit: string, figure: object) => ({title: '大きな文字', fit, callouts, columns: [{figure, width: 1}, {text: '仮の文。', width: 1}]});
  // also with the shares chosen (no width on the columns): another path to the widening
  const chosen = (fit: string, figure: object) => ({title: '大きな文字', fit, callouts, columns: [{figure}, {text: '仮の文。'}]});
  const deck = {slides: [grow('full', ex('cycle')), grow('fill', {...ex('cycle'), pad: {x: 0}}), {title: '選ぶ比', fit: 'full', callouts, columns: [{figure: venn}, {text: '仮の文。'}]},
    chosen('full', ex('cycle')), chosen('fill', {...ex('cycle'), pad: {x: 0}})]};
  const sz = (pptx: Uint8Array | null, n: number) => [...slideXml(pptx, n).matchAll(/<a:rPr\b[^>]*?\bsz="(\d+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b);
  const message = 'slides[2].columns[0].figure: [deck-full-width] 幅いっぱいに広げると高さが空きに入らないので、広げずに描いた';
  const e = await edge(deck);
  assert.deepEqual(e.issues, []);
  assert.deepEqual(sz(e.pptx, 1), sz(e.pptx, 2), 'edge: the labels as large as fill draws them');
  assert.deepEqual(sz(e.pptx, 4), sz(e.pptx, 5), 'edge, shares chosen: the labels as large');
  assert.deepEqual(e.warnings.filter(w => w.message.includes('deck-full-width')).map(w => `${w.path}: ${w.message}`), [message]);
  const f = path.join(tmp, 'column-grow.json'), out = path.join(tmp, 'column-grow.pptx');
  fs.writeFileSync(f, JSON.stringify(deck));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), f, '--out', out], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  const cli = new Uint8Array(fs.readFileSync(out));
  assert.deepEqual(sz(cli, 1), sz(cli, 2), 'CLI: the labels as large as fill draws them');
  assert.deepEqual(sz(cli, 4), sz(cli, 5), 'CLI, shares chosen: the labels as large');
  assert.deepEqual(r.stderr.split('\n').filter(l => l.includes('deck-full-width')), [`⚠ ${message}`]);
  const loaded = loadDeck(f);
  assert.ok(loaded.ok);
  const shown = await renderDeck(loaded.loaded, cfg);
  assert.deepEqual(shown.warnings.filter(w => w.includes('deck-full-width')), [message], 'serve');
  // serve outlines the text: each glyph is scaled to its size, so the slide's scales are its text sizes
  const scales = (n: number) => [...(shown.slides[n - 1]?.svg ?? '').matchAll(/scale\(([\d.]+)/g)].map(m => m[1]).sort();
  assert.deepEqual(scales(1), scales(2), 'serve: the labels as large as fill draws them');
  assert.deepEqual(scales(4), scales(5), 'serve, shares chosen: the labels as large');
});

test('.ts figures in columns (U2, pptx-deck CLI and serve): with and without a width of their own; a canvas column kept but counted under same', async () => {
  const head = JSON.stringify(HEAD.map(label => ({label})));
  const ts = (name: string, opts: string, n: number) => {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, `import {diagram, table} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: '仮の表'${opts}}).add(table(${head}, ${JSON.stringify(rows(n))}));\n`);
    return f;
  };
  // both held back by the cap (k 1.5) in a 572 px column: widened at that scale, the text as large
  const free = ts('col-free.ts', '', 4), own = ts('col-own.ts', ', width: 300', 4), canvas = ts('col-canvas.ts', ", canvas: 'slide'", 3);
  const f = path.join(tmp, 'ts-columns.json'), out = path.join(tmp, 'ts-columns.pptx');
  fs.writeFileSync(f, JSON.stringify({slides: [
    {title: '.ts の段', fit: 'full', columns: [{figure: free}, {figure: own}]},
    {title: 'キャンバスの段', fit: 'full', columnScale: 'same', columns: [{figure: canvas, width: 1}, {figure: table(4), width: 1}]},
  ]}));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), f, '--out', out], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  const cli = new Uint8Array(fs.readFileSync(out)), loaded = loadDeck(f);
  assert.ok(loaded.ok);
  const shown = await renderDeck(loaded.loaded, cfg);
  assert.deepEqual(shown.errors, []);
  const [a, b] = frames(cli, 1);
  near(a!.x, LEFT, 1.5 * EMU, 'CLI: the first .ts table\'s left edge');
  near(b!.x + b!.w, LEFT + WIDTH, 1.5 * EMU, 'CLI: the second .ts table\'s right edge');
  near(frames(cli, 2).at(-1)!.x + frames(cli, 2).at(-1)!.w, LEFT + WIDTH, 1.5 * EMU, 'CLI: the spec table beside the canvas, at the common scale');
  const placed = (n: number) => [...(shown.slides[n - 1]?.svg ?? '').matchAll(/<svg[^>]*viewBox="0 0 ([\d.]+) [\d.]+"[^>]* x="([-\d.]+)" y="[\d.]+" width="([\d.]+)"/g)]
    .map(m => { const [vw, x, w] = m.slice(1).map(Number) as [number, number, number], ks = w / vw; return {x, w, ks}; });
  const [sa, sb] = placed(1);
  near(sa!.x + 4 * sa!.ks, 56, sa!.ks, 'serve: the first .ts table\'s left edge');
  near(sb!.x + sb!.w - 4 * sb!.ks, 1224, sb!.ks, 'serve: the second .ts table\'s right edge');
  assert.deepEqual([sa!.ks, sb!.ks].map(k => Math.round(k * 1000) / 1000), [1.5, 1.5], 'serve: both at the scale they were found at');
  const [sc, sd] = placed(2);
  near(sc!.ks, sd!.ks, 1e-3, 'serve: same, one scale');
  near(sd!.x + sd!.w - 4 * sd!.ks, 1224, sd!.ks, 'serve: the spec table beside the canvas');
});

test('a spec\'s "width": "full" says to write fit: "full" on the slide (issue #767)', () => {
  const issues = validateDeck({slides: [{title: '見出し', figure: table(3, {width: 'full'})}]});
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.path, 'slides[0].figure.width');
  assert.match(issues[0]?.message ?? '', /^must be an integer \(got "full"\): .*"fit": "full" on the slide/);
  // only a figure's own width, only for "full"
  const x = [{path: 'width', message: 'm'}, {path: 'parts[0].width', message: 'm'}];
  assert.deepEqual(withWidthFullHint(x, {width: 'full'}).map(i => i.message === 'm'), [false, true]);
  assert.equal(withWidthFullHint(x, {width: 'wide'}), x);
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

test('a dark table: its panel under its lines, not in the slide\'s margin (pptx and serve; a column\'s too)', async () => {
  const deck = {slides: [{title: '暗い表', figure: table(12, {appearance: 'dark'}), fit: 'full'}]};
  const r = await edge(deck);
  assert.deepEqual(r.issues, []);
  const panel = box(/name="figure background"\/>[\s\S]*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/, slideXml(r.pptx, 1)), k = r.slides[0]?.scale ?? 0;
  near(panel.x, LEFT, k * EMU, 'the panel\'s x');
  near(panel.w, WIDTH, k * EMU, 'the panel\'s width');
  // a column's (U2): its panel under its lines, from the slide's left edge of content
  const cols = await edge({slides: [{title: '暗い段', fit: 'full', columns: [{figure: table(6, {appearance: 'dark'}), width: 1}, {text: '仮の文。', width: 1}]}]});
  const cp = box(/name="figure background"\/>[\s\S]*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/, slideXml(cols.pptx, 1)), ck = cols.slides[0]?.columns?.[0]?.scale ?? 0;
  near(cp.x, LEFT, ck * EMU, 'a column\'s panel: x');
  near(cp.x + cp.w, frames(cols.pptx, 1)[0]!.x + frames(cols.pptx, 1)[0]!.w, ck * EMU, 'a column\'s panel: its right edge at its lines\'');
  const f = path.join(tmp, 'dark.json');
  fs.writeFileSync(f, JSON.stringify(deck));
  const loaded = loadDeck(f);
  assert.ok(loaded.ok);
  const svg = (await renderDeck(loaded.loaded, cfg)).slides[0]?.svg ?? '';
  // the figure's own page, in its viewBox's units: 4 px in from either side, where its lines are
  const m = /<svg[^>]*viewBox="0 0 ([\d.]+) [\d.]+"[^>]* x="[^>]*>[\s\S]*?<rect x="([\d.]+)" y="0" width="([\d.]+)"/.exec(svg);
  assert.ok(m, 'the figure\'s page');
  assert.deepEqual([Number(m[2]), Number(m[3])], [4, Number(m[1]) - 8]);
  const g = path.join(tmp, 'dark-column.json');
  fs.writeFileSync(g, JSON.stringify({slides: [{title: '暗い段', fit: 'full', columns: [{figure: table(6, {appearance: 'dark'}), width: 1}, {text: '仮の文。', width: 1}]}]}));
  const lc = loadDeck(g);
  assert.ok(lc.ok);
  const cs = /<svg[^>]*viewBox="0 0 ([\d.]+) [\d.]+"[^>]* x="[^>]*>[\s\S]*?<rect x="([\d.]+)" y="0" width="([\d.]+)"/.exec((await renderDeck(lc.loaded, cfg)).slides[0]?.svg ?? '');
  assert.ok(cs, 'serve: the column figure\'s page');
  assert.deepEqual([Number(cs[2]), Number(cs[3])], [4, Number(cs[1]) - 8], 'serve: a column\'s page under its lines');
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
  // two long tables, held back by their height: not widened, they keep the scale and place of fill with pad {x: 0}
  const columns = (fit: string, pad: object) => ({title: '二つの表', fit, columns: [{figure: table(30, pad), width: 1}, {figure: table(24, pad), width: 1}]});
  const full = await run([reasons('full', false)[1] as object, columns('full', {})]), fill = await run([reasons('fill', true)[1] as object, columns('fill', {pad: {x: 0}})]);
  assert.deepEqual(frame(full.pptx, 1), frame(fill.pptx, 1));
  assert.deepEqual(frames(full.pptx, 2), frames(fill.pptx, 2), 'nor a column\'s');
});
