// ADR 0144 D1 (U1): diagram({textScale}) grows a document figure's text, not its margins, gaps, lines or width.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bars, box, causeTree, checkDiagram, closeMeasurer, connect, curve, diagram, renderDiagram, row, swimlane, wf, wireframe} from '../lib/dsl.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {TAG_SIZE} from '../lib/tokens.ts';
import {docSmallTextFindings} from '../lib/canvas-findings.ts';
import type {LaidOutBpmn} from '../lib/types/diagrams.ts';
import type {DiagramData} from '../lib/types/index.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const doc = (opts: Record<string, unknown> = {}) => diagram({theme: 'blue', title: 't', legend: false, ...opts} as never);
const check = (d: unknown) => checkDiagram(d as DiagramData);
const render = (d: unknown, html = false) => renderDiagram(d as never, {name: 'd.svg', budget: 'cacheOnly', ...(html ? {html: true} : {})});
const linked = (opts: Record<string, unknown> = {}) => doc(opts).add(
  box({id: 'a', title: '入口', body: '受け付ける'}), box({id: 'b', title: '出口'}), connect('a:bottom', 'b:top', {label: '渡す'}));

test('at width 940 and textScale 1.25 the content is still 900 wide; the margins and the gap stay', async () => {
  for (const textScale of [undefined, 1.25]) {
    const {laidOut} = await check(linked(textScale ? {textScale} : {}));
    const [a, b] = laidOut.laidOut.filter(l => l.type === 'box') as {x: number; y: number; w: number; h: number}[];
    assert.equal(laidOut.width, 940);
    assert.equal(a!.x, 20, 'the left margin is 20');
    assert.equal(a!.w, 900, 'the content is 940 − 2 × 20');
    assert.deepEqual([laidOut.padX, laidOut.padY, laidOut.gap], [20, 20, 16]);
    assert.ok(b!.y > a!.y + a!.h);
  }
});

test('textScale 1.25: the roles grow (14px → 18px) and so do the connector label and the tag', async () => {
  const {laidOut} = await check(linked({textScale: 1.25}));
  assert.equal(laidOut.roles.body, 18);
  assert.equal(laidOut.roles.title, 19);
  assert.equal(laidOut.roles.connectLabel, 18);
  assert.equal(laidOut.roles.tag, Math.round(TAG_SIZE * 1.25));
  const {svg} = await render(linked({textScale: 1.25}));
  assert.match(svg, /font-size="18"[^>]*>渡す</, 'the connector label is drawn at 18px');
});

test('the line widths do not change', async () => {
  const widths = (svg: string) => [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map(m => m[1]).sort().join();
  assert.equal(widths((await render(linked({textScale: 1.25}))).svg), widths((await render(linked())).svg));
});

test('a chart that names no labelRole draws its labels at the note role', async () => {
  const chart = (opts: Record<string, unknown>) => doc(opts).add(bars([{label: '甲', value: 3}, {label: '乙', value: 5}], {max: 5}));
  const {svg} = await render(chart({textScale: 1.25}));
  assert.match(svg, /font-size="18"[^>]*>甲</);
  assert.match((await render(chart({}))).svg, /font-size="14"[^>]*>甲</);
  // as on a canvas: the scaled figure is laid out as if it named labelRole: 'note' (the bars grow to hold the label)
  const named = doc({textScale: 1.25}).add(bars([{label: '甲', value: 3}, {label: '乙', value: 5}], {max: 5, labelRole: 'note'}));
  assert.equal((await render(chart({textScale: 1.25}))).svg, (await render(named)).svg);
});

test('swimlane: the event / gateway marks grow with the text', async () => {
  const lanes = [{id: 'c', label: 'Customer'}, {id: 's', label: 'Shop'}];
  const fig = (opts: Record<string, unknown>) => doc(opts).add(swimlane(lanes, [
    {id: 'st', lane: 'c', kind: 'start', title: 'Order'},
    {id: 'x', lane: 's', kind: 'xor', title: 'Stock?'},
    {id: 'e', lane: 'c', kind: 'end', title: 'Done', col: 3},
  ] as never, {flows: [{from: 'st', to: 'x'}, {from: 'x', to: 'e'}]} as never));
  const marks = async (opts: Record<string, unknown>) => Object.fromEntries(((await check(fig(opts))).laidOut.laidOut.filter(b => b.type === 'bpmn') as LaidOutBpmn[])
    .flatMap(b => b.nodes.filter(n => n.kind !== 'task').map(n => [n.kind, n.w])));
  assert.deepEqual(await marks({}), {start: 36, xor: 44, end: 36});
  assert.deepEqual(await marks({textScale: 1.25}), {start: 45, xor: 55, end: 45});
  const auto = (opts: Record<string, unknown>) => doc(opts).add(swimlane(lanes, [
    {id: 'st', lane: 'c', kind: 'start', title: 'Order'},
    {id: 't', lane: 's', title: 'Check', icon: 'monitor'},
    {id: 'e', lane: 'c', kind: 'end', title: 'Done'},
  ] as never, {cols: 'auto', flows: [{from: 'st', to: 't'}, {from: 't', to: 'e'}]} as never));
  const icon = async (opts: Record<string, unknown>) => ((await check(auto(opts))).laidOut.laidOut.find(b => b.type === 'bpmn') as LaidOutBpmn).icons[0]!.size;
  assert.equal(await icon({}), 20);
  assert.equal(await icon({textScale: 1.25}), 25);
});

test('a part that does not follow the text scale is named in the info doc-small-text; a figure at scale 1 has none', async () => {
  const fig = (opts: Record<string, unknown>) => doc(opts).add(box({title: '本文'}), wireframe(wf.btn('a', {n: 1}), {title: 'S'}));
  const found = (await check(fig({textScale: 1.25}))).verdict.findings.filter(f => f.rule === 'doc-small-text');
  assert.equal(found.length, 1);
  assert.equal(found[0]!.severity, 'info');
  assert.match(found[0]!.message, /wireframe/);
  assert.match(found[0]!.message, /18px/);
  const rules = (await check(fig({textScale: 1.25}))).verdict.findings.map(f => f.rule);
  assert.ok(!rules.includes('slide-min-text'));
  assert.deepEqual((await check(fig({}))).verdict.findings.filter(f => f.rule === 'doc-small-text'), []);
  assert.deepEqual((await check(linked({textScale: 1.25}))).verdict.findings.filter(f => f.rule === 'doc-small-text'), []);
});

test('textScale out of range, not finite, or with canvas / slide / fill / day throws', () => {
  for (const textScale of [0.9, 1.6, Number.NaN, Number.POSITIVE_INFINITY, '1.2']) {
    assert.throws(() => doc({textScale}), /textScale/, String(textScale));
  }
  assert.doesNotThrow(() => doc({textScale: 1}));
  assert.doesNotThrow(() => doc({textScale: 1.5}));
  assert.throws(() => doc({textScale: 1.25, canvas: 'slide'}), /textScale/);
  assert.throws(() => doc({textScale: 1.25, slide: {page: 1, heading: 'h'}}), /textScale/);
  assert.throws(() => doc({textScale: 1.25, fill: true, slide: {page: 1, heading: 'h'}}), /textScale/);
  assert.throws(() => diagram({day: 1, title: 't', textScale: 1.25} as never), /textScale/);
});

test('diagram() keeps textScale as written (no default filled in)', () => {
  assert.equal((doc() as DiagramData).textScale, undefined);
  assert.equal((doc({textScale: 1.25}) as DiagramData).textScale, 1.25);
});

test('the document checks still run: aspect-tall', async () => {
  const tall = doc({textScale: 1.25}).add(...Array.from({length: 16}, (_, i) => box({title: `項目 ${i + 1}`, body: `説明 ${i + 1}`})));
  assert.ok((await check(tall)).verdict.findings.some(f => f.rule === 'aspect-tall'));
});

test('SVG, HTML and PPTX draw the same text sizes', async () => {
  const fig = doc({textScale: 1.25}).add(row([box({title: '入口', body: '受け付ける'}), box({title: '出口', body: '返す'})]));
  const {svg, html, laidOut} = await render(fig, true);
  assert.match(svg, /font-size="19"[^>]*>入口</);
  assert.match(svg, /font-size="18"[^>]*>受け付ける</);
  assert.match(html!, /font-size:19px[^>]*>入口</);
  assert.match(html!, /font-size:18px[^>]*>受け付ける</);
  const slide = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  assert.match(slide, /sz="1425"[^>]*>[\s\S]*?<a:t>入口<\/a:t>/);
  assert.match(slide, /sz="1350"[^>]*>[\s\S]*?<a:t>受け付ける<\/a:t>/);
});

test('docSmallTextFindings: nothing without sources; five sources named, the rest counted', () => {
  assert.deepEqual(docSmallTextFindings(1.25, []), []);
  const [f] = docSmallTextFindings(1.25, Array.from({length: 7}, (_, i) => `box「b${i}」の 14px`));
  assert.equal(f!.rule, 'doc-small-text');
  assert.match(f!.message, /b4」の 14px、ほか 2 件/);
  assert.doesNotMatch(f!.message, /b5/);
});

test("a cause tree's core badge (fixed 14px) is named by doc-small-text", async () => {
  const tree = (opts: Record<string, unknown>) => doc(opts).add(causeTree(
    [{id: 'late', label: '納期に遅れる', role: 'ude'}, {id: 'cost', label: '費用が増える', role: 'ude'}, {id: 'wip', label: '仕掛りが多い'}, {id: 'kpi', label: '稼働率で評価', role: 'root'}] as never,
    [{from: 'kpi', to: 'wip'}, {from: 'wip', to: 'late'}, {from: 'wip', to: 'cost'}] as never, {coreDriver: true} as never));
  const {svg} = await render(tree({textScale: 1.25}));
  assert.match(svg, /font-size="14"[^>]*>中核</);
  const found = (await check(tree({textScale: 1.25}))).verdict.findings.filter(f => f.rule === 'doc-small-text');
  assert.equal(found.length, 1);
  assert.match(found[0]!.message, /cause.*14px/);
});

test('curve: the axis labels follow the text scale (18px at 1.25, 14px without), and doc-small-text does not name them', async () => {
  const fig = (opts: Record<string, unknown>) => doc(opts).add(curve([{y: 0.2}, {y: 0.9}], {yTopLabel: 'High', yBottomLabel: 'Low', xLabel: 'Time'}));
  const labels = (svg: string) => [...svg.matchAll(/font-size="(\d+)" fill="[^"]+">(High|Low|Time)</g)].map(m => Number(m[1]));
  assert.deepEqual(labels((await render(fig({}))).svg), [14, 14, 14]);
  assert.deepEqual(labels((await render(fig({textScale: 1.25}))).svg), [18, 18, 18]);
  assert.deepEqual((await check(fig({textScale: 1.25}))).verdict.findings.filter(f => f.rule === 'doc-small-text'), []);
});
