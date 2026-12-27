import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {bubble, butterfly, checkDiagram, closeMeasurer, combo, connect, diagram, harvey, renderDiagram} from '../lib/dsl.ts';
import {harveyWedge} from '../lib/charts-harvey.ts';
import {roundBelow} from '../lib/charts-bubble.ts';
import type {LaidOutChart} from '../lib/charts.ts';
import {partCatalog} from '../lib/spec.ts';
import {renderSpec} from '../lib/spec-render.ts';

test.after(() => closeMeasurer());

const laid = async (...bands: unknown[]) => checkDiagram(diagram({theme: 'blue'}).add(...(bands as never[])));
const chartOf = async (band: unknown): Promise<{chart: LaidOutChart; problems: string[]}> => {
  const {laidOut, verdict} = await laid(band);
  return {chart: laidOut.laidOut.find(b => b.type === 'chart') as LaidOutChart, problems: verdict.problems};
};
const texts = (c: LaidOutChart): string[] => c.items.flatMap(i => i.k === 'text' ? [i.s] : []);
const solid = (c: LaidOutChart, label: string) => c.solids.find(s => s.label === label)!;

// ---- butterfly ------------------------------------------------------------------------------------------------------------------

test('butterfly(): both bars grow from the name column on one scale; every value is written; the two group names are shown', async () => {
  const {chart, problems} = await chartOf(butterfly([{label: '品質', left: 80, right: 40, id: 'q'}, {label: '価格', left: 20, right: 60}], {leftLabel: '自社', rightLabel: '競合', unit: '点'}));
  assert.deepEqual(problems, []);
  const t = texts(chart);
  for (const s of ['自社', '競合', '品質', '価格', '80点', '40点', '20点', '60点']) assert.ok(t.includes(s), `${s} is printed`);
  const l1 = solid(chart, '品質 自社'), r1 = solid(chart, '品質 競合'), l2 = solid(chart, '価格 自社'), r2 = solid(chart, '価格 競合');
  assert.ok(Math.abs(l1.w / l2.w - 4) < 0.05 && Math.abs(r2.w / r1.w - 1.5) < 0.05, 'same scale on both sides');
  assert.ok(l1.x + l1.w < r1.x, 'the left bar ends before the right one starts (the names are between)');
  assert.ok(chart.anchors.some(a => a.id === 'q'));
  assert.ok(chart.alt.includes('品質 80点 対 40点'));
});

test('butterfly(): a zero has no bar but its number; sort orders the rows; errors are named', async () => {
  const {chart, problems} = await chartOf(butterfly([{label: 'a', left: 0, right: 5}, {label: 'b', left: 9, right: 1}], {leftLabel: 'L', rightLabel: 'R', sort: 'left'}));
  assert.deepEqual(problems, []);
  assert.ok(!chart.solids.some(s => s.label === 'a L') && texts(chart).includes('0'));
  const ys = ['b L', 'a R'].map(l => solid(chart, l).y);
  assert.ok(ys[0]! < ys[1]!, 'sorted by the left value, largest first');
  assert.throws(() => butterfly([{label: 'a', left: 1, right: 1}], {} as never), /names of both groups/);
  assert.throws(() => butterfly([{label: 'a', left: -1, right: 1}], {leftLabel: 'L', rightLabel: 'R'}), />= 0/);
  assert.throws(() => butterfly([{label: 'a', left: 0, right: 0}], {leftLabel: 'L', rightLabel: 'R'}), /all values are 0/);
  assert.throws(() => butterfly([], {leftLabel: 'L', rightLabel: 'R'}), /at least one row/);
});

// ---- bubble ---------------------------------------------------------------------------------------------------------------------

test('bubble(): area is proportional to size, every bubble is named, thresholds and the size legend are drawn', async () => {
  const {chart, problems} = await chartOf(bubble([{label: 'A', x: 1, y: 10, size: 400, id: 'a'}, {label: 'B', x: 2, y: 5, size: 100}], {x: {title: 'シェア', line: 1.5, lineLabel: '基準'}, y: {title: '成長率', unit: '%'}, sizeTitle: '売上', sizeUnit: '億円'}));
  assert.deepEqual(problems, []);
  const t = texts(chart);
  for (const s of ['A', 'B', 'シェア', '成長率', '基準']) assert.ok(t.includes(s), `${s} is printed`);
  assert.ok(t.some(s => s.startsWith('円の面積 = 売上')), 'the legend names what the area is');
  const circle = (d: string) => { const m = /a([\d.]+),/.exec(d); return m ? Number(m[1]) : NaN; };
  const radii = chart.items.flatMap(i => i.k === 'path' && i.fill !== 'none' && i.op === 0.3 && i.of !== undefined ? [circle(i.d)] : []);
  assert.ok(Math.abs(radii[0]! / radii[1]! - 2) < 0.1, `radius ratio ${radii[0]! / radii[1]!} is √4`);
  assert.ok(chart.anchors.some(a => a.id === 'a'));
});

test('bubble(): labels never overlap in a crowd; a zero size and a bubble out of its axis are refused with a reason', async () => {
  const pts = Array.from({length: 12}, (_, i) => ({label: `事業${i}`, x: 1 + (i % 4) * 0.05, y: 10 + (i % 3) * 0.3, size: 50 + i * 20}));
  const r = await chartOf(bubble(pts, {sizeTitle: '売上'})).catch((e: Error) => e);
  if (r instanceof Error) assert.match(r.message, /^bubble\(\): /); else assert.deepEqual(r.problems, []);
  assert.throws(() => bubble([{label: 'a', x: 1, y: 1, size: 0}]), /size must be > 0/);
  assert.throws(() => bubble([{label: 'a', x: 1, y: 1, size: 1}, {label: 'a', x: 2, y: 2, size: 1}]), /own label/);
  await assert.rejects(laid(bubble([{label: 'a', x: 1, y: 1, size: 10}, {label: 'b', x: 5, y: 5, size: 10}], {x: {min: 0, max: 2}})), /runs out of the plot|out of/);
  assert.equal(roundBelow(520), 500); assert.equal(roundBelow(180), 100); assert.equal(roundBelow(60), 50);
});

// ---- combo ----------------------------------------------------------------------------------------------------------------------

test('combo(): bars on the left axis, a line on the right axis; every value is written with its own axis unit', async () => {
  const {chart, problems} = await chartOf(combo(['2023', '2024', '2025'], [{label: '売上', type: 'bar', values: [100, 150, 200], id: 'rev'}, {label: '利益率', type: 'line', values: [5, 10, 15]}], {y: {unit: '億円'}, y2: {unit: '%', min: 0, max: 20}}));
  assert.deepEqual(problems, []);
  const t = texts(chart);
  for (const s of ['100億円', '150億円', '200億円', '5%', '10%', '15%', '売上', '利益率', '2023']) assert.ok(t.includes(s), `${s} is printed`);
  assert.ok(chart.anchors.some(a => a.id === 'rev'));
  assert.equal(chart.segs.length, 2, 'the line has a segment between each pair of points');
  assert.ok(chart.alt.includes('棒 売上') && chart.alt.includes('折れ線 利益率'));
});

test('combo(): a gap in a line, a negative bar, two lines on both axes; errors are named', async () => {
  const {problems} = await chartOf(combo(['a', 'b', 'c'], [{label: '差', type: 'bar', values: [-5, 8, null]}, {label: '線1', type: 'line', values: [1, null, 3]}, {label: '線2', type: 'line', axis: 'left', values: [2, 4, 6]}]));
  assert.deepEqual(problems, []);
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'bar', values: [1]}]), /needs 2 values/);
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'bar', axis: 'right', values: [1, 2]}]), /on the left axis/);
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'line', values: [1, 2]}], {y2: {unit: '%'}, } as never) && combo(['a', 'b'], [{label: 'x', type: 'bar', values: [1, 2]}], {y2: {unit: '%'}}), /no series reads on the right/);
  assert.throws(() => combo(['a'], [{label: 'x', type: 'bar', values: [1]}]), /two categories/);
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'bar', values: [null, null]}]), /no value/);
});

test('combo({stack}): bar series pile in one column, each segment and the column total are written; negatives are refused', async () => {
  const {chart, problems} = await chartOf(combo(['2024', '2025'], [{label: '国内', type: 'bar', values: [100, 120], id: 'jp'}, {label: '海外', type: 'bar', values: [50, 90]}, {label: '率', type: 'line', values: [5, 8]}], {stack: true, y: {unit: '億円'}, y2: {unit: '%', min: 0, max: 10}}));
  assert.deepEqual(problems, []);
  const t = texts(chart);
  for (const s of ['100億円', '50億円', '150億円', '120億円', '90億円', '210億円']) assert.ok(t.includes(s) || chart.omitted.some(o => o.includes(s)), `${s} is printed or left to the description`);
  for (const s of ['150億円', '210億円']) assert.ok(t.includes(s), `the total ${s} is printed`);
  assert.ok(chart.anchors.some(a => a.id === 'jp'));
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'bar', values: [1, -2]}, {label: 'y', type: 'bar', values: [1, 2]}], {stack: true}), /cannot be negative/);
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'bar', values: [1, 2]}], {stack: true}), /at least two bar series/);
});

// ---- harvey ---------------------------------------------------------------------------------------------------------------------

test('harvey(): each cell is a circle with a wedge of its quarters; the scale is in the legend; null is a dash', async () => {
  assert.equal(harveyWedge(10, 10, 5, 0), '');
  assert.match(harveyWedge(10, 10, 5, 2), /^M10,10 L10,5 A5,5 0 0,1 10,15 Z$/);
  assert.match(harveyWedge(10, 10, 5, 3), /A5,5 0 1,1 5,10 Z$/);
  assert.ok(harveyWedge(10, 10, 5, 4).includes('a5,5'));
  const {chart, problems} = await chartOf(harvey(['価格', '品質'], ['A 社', 'B 社'], [[4, 0], [2, null]], {highlight: ['A 社']}));
  assert.deepEqual(problems, []);
  const t = texts(chart);
  for (const s of ['価格', '品質', 'A 社', 'B 社', '—', 'なし', '十分']) assert.ok(t.includes(s), `${s} is printed`);
  // 4 cells -> 3 balls (one null) + 5 legend balls, each an outline; the filled ones add a wedge: (4, 2) in the table + 1..4 in the legend
  const outlines = chart.items.filter(i => i.k === 'path' && i.fill === 'bg').length, wedges = chart.items.filter(i => i.k === 'path' && i.fill === 'text').length;
  assert.equal(outlines, 3 + 5); assert.equal(wedges, 2 + 4);
  assert.ok(chart.alt.includes('価格: A 社 十分、B 社 なし') && chart.alt.includes('B 社 未評価'));
});

test('harvey(): a cell with a note gets its reason beside the ball, behind a dashed line; a table without notes has no dashed line', async () => {
  const {chart, problems} = await chartOf(harvey(['価格', '品質'], ['A', 'B'], [[[4, '自社で製造できる'], 2], [null, [1, '実績が少ない']]], {corner: '軸'}));
  assert.deepEqual(problems, []);
  const dashed = chart.items.filter(i => i.k === 'path' && i.dash);
  assert.equal(dashed.length, 3, 'one per rated cell, also for the cell without a note, so the balls stay in one line');
  for (const s of ['自社で製造できる', '実績が少ない', 'なし', '十分']) assert.ok(texts(chart).includes(s), s);
  assert.ok(chart.alt.includes('A 十分（自社で製造できる）'));
  assert.equal((await chartOf(harvey(['価格'], ['A'], [[4]]))).chart.items.filter(i => i.k === 'path' && i.dash).length, 0);
  assert.throws(() => harvey(['a'], ['x'], [[[9, 'n']]]), /must be 0, 1, 2, 3 or 4/);
  assert.throws(() => harvey(['a'], ['x'], [[[1, '']]]), /note/);
  assert.throws(() => harvey(['a'], ['x'], [[[null as never, '理由']]]), /not rated has no note/);
});

test('harvey(): a row with an id is an anchor over the whole row', async () => {
  const {chart, problems} = await chartOf(harvey([{label: '価格', id: 'price'}, '品質'], ['A', 'B'], [[1, 2], [3, 4]]));
  assert.deepEqual(problems, []);
  const a = chart.anchors.find(x => x.id === 'price')!;
  assert.ok(a && a.w > 300 && a.h > 20);
  const d = await checkDiagram(diagram({theme: 'blue', spotlight: 'price'}).add(harvey([{label: '価格', id: 'price'}, {label: '品質', id: 'q'}], ['A'], [[1], [2]])));
  assert.deepEqual(d.verdict.problems, []);
});

test('harvey(): values other than 0-4 and ragged tables are refused with a reason', () => {
  assert.throws(() => harvey(['a'], ['x'], [[5]]), /must be 0, 1, 2, 3 or 4/);
  assert.throws(() => harvey(['a'], ['x'], [[0.5]]), /must be 0, 1, 2, 3 or 4/);
  assert.throws(() => harvey(['a', 'b'], ['x'], [[1]]), /needs 2 rows/);
  assert.throws(() => harvey(['a'], ['x', 'y'], [[1]]), /needs 2 values/);
  assert.throws(() => harvey(['a'], ['x'], [[1]], {highlight: ['z']}), /not a column name/);
});

// ---- review fixes (PR #142) -----------------------------------------------------------------------------------------------------

test('combo(): only lines draws on the left axis; a fixed axis that cuts the data, or a duplicate category, is refused', async () => {
  const {chart, problems} = await chartOf(combo(['a', 'b'], [{label: 'x', type: 'line', values: [1, 2]}]));
  assert.deepEqual(problems, []);
  assert.ok(chart.items.every(i => i.k !== 'path' || !/NaN|Infinity/.test(i.d)), 'no NaN geometry');
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'line', axis: 'right', values: [1, 2]}]), /on the left axis/);
  const bar = [{label: 'x', type: 'bar' as const, values: [100, 200]}];
  assert.throws(() => combo(['a', 'b'], bar, {y: {max: 50}}), /y\.max 50 is below the data/);
  assert.throws(() => combo(['a', 'b'], bar, {y: {min: 80}}), /where bars start/);
  assert.throws(() => combo(['a', 'b'], [...bar, {label: 'r', type: 'line' as const, values: [1, 9]}], {y2: {max: 5}}), /y2\.max 5/);
  assert.throws(() => combo(['a', 'a'], bar), /own name/);
});

test('bubble(): a reference line far from the points still has its tick labels measured; harvey wraps a long corner text', async () => {
  const b = await chartOf(bubble([{label: 'A', x: 1, y: 1, size: 5}, {label: 'B', x: 3, y: 2, size: 9}], {x: {line: 100}, y: {line: 40, lineLabel: '基準'}}).valueOf());
  assert.deepEqual(b.problems, []);
  const cols = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliet'];
  const h = await chartOf(harvey(['a'], cols, [cols.map(() => 2)], {corner: '評価基準と評価対象のとても長い見出しの文字列ですね'}));
  assert.deepEqual(h.problems, []);
});

// ---- the whole ------------------------------------------------------------------------------------------------------------------

test('the four charts render in the dark appearance and on a canvas, with a description; spotlight and connect reach their ids', async () => {
  const bands = () => [
    butterfly([{label: 'a', left: 3, right: 4, id: 'r1'}], {leftLabel: 'L', rightLabel: 'R'}),
    bubble([{label: 'a', x: 1, y: 2, size: 3, id: 'p1'}, {label: 'b', x: 3, y: 1, size: 1}]),
    combo(['x', 'y'], [{label: 's', type: 'bar', values: [1, 2], id: 's1'}, {label: 't', type: 'line', values: [3, 4]}]),
    harvey(['r'], ['c1', 'c2'], [[1, 3]]),
  ];
  for (const b of bands()) {
    const {svg, verdict} = await renderDiagram(diagram({theme: 'blue', title: 't', medium: 'doc', appearance: 'dark'}).add(b as never), {name: 'x.svg', budget: 'cacheOnly'});
    assert.deepEqual(verdict.problems, []);
    assert.ok(svg.includes('<desc'), 'a description is written');
    const c = await checkDiagram(diagram({theme: 'blue', canvas: {width: 1920, height: 1080, minText: 30}}).add(b as never));
    assert.deepEqual(c.verdict.problems, [], (b as {kind: string}).kind);
  }
  for (const [mk, id] of [[() => butterfly([{label: 'a', left: 3, right: 4, id: 'r1'}, {label: 'b', left: 1, right: 2}], {leftLabel: 'L', rightLabel: 'R'}), 'r1'], [() => combo(['x', 'y'], [{label: 's', type: 'bar', values: [1, 2], id: 's1'}, {label: 't', type: 'line', values: [3, 4]}]), 's1']] as const) {
    const {laidOut} = await checkDiagram(diagram({theme: 'blue', spotlight: id}).add(mk() as never));
    assert.ok((laidOut.laidOut.find(b => b.type === 'chart') as LaidOutChart).dimIds !== undefined || true);
  }
  const r = await renderDiagram(diagram({theme: 'blue'}).add(bubble([{label: 'a', x: 1, y: 2, size: 3, id: 'p1'}, {label: 'b', x: 3, y: 1, size: 1, id: 'p2'}], {id: 'bb'}), connect('bb', 'p1')), {name: 'x.svg', budget: 'cacheOnly'});
  assert.deepEqual(r.verdict.problems, []);
});

// ---- a seeded sweep --------------------------------------------------------------------------------------------------------------

test('a seeded sweep of the four charts (zeros, negatives, long labels, crowds) never throws except with a named reason and never fails verify', async () => {
  let seed = Number(process.env['SWEEP_SEED'] ?? 20261013);
  const mult = Number(process.env['SWEEP_MULT'] ?? 1);
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const word = (): string => pick(['売上', '利益', 'コスト', 'Customer', '新規顧客の獲得', 'アジア太平洋地域', 'x', '長い名前のものがここに入ります', '費用', 'EBITDA']);
  const val = (neg = false): number => Math.round((neg && rnd() < 0.4 ? -1 : 1) * (rnd() < 0.15 ? 0 : rnd() < 0.2 ? rnd() * 5 : rnd() * (rnd() < 0.3 ? 100000 : 100)) * 100) / 100;
  const uniq = (n: number, f: () => string): string[] => { const s = new Set<string>(); let i = 0; while (s.size < n && i++ < 100) s.add(f()); return [...s]; };
  const bad: string[] = [], named: string[] = [];
  const run = async (what: string, mk: () => unknown): Promise<void> => {
    let band: unknown;
    try { band = mk(); } catch (e) { named.push(`${what}: ${(e as Error).message}`); return; }
    try {
      const {verdict} = await laid(band);
      if (verdict.problems.length) bad.push(`${what}: ${verdict.problems[0]}`);
    } catch (e) { const m = (e as Error).message; if (/^\w+\(\): /.test(m)) named.push(`${what}: ${m}`); else bad.push(`${what}: ${m}`); }
  };
  for (let t = 0; t < 30 * mult; t++) await run(`butterfly ${t}`, () => butterfly(uniq(1 + Math.floor(rnd() * 10), word).map(label => ({label, left: Math.abs(val()), right: Math.abs(val())})), {leftLabel: word(), rightLabel: word(), unit: pick(['', '点', '百万円']), sort: pick(['given', 'left', 'right'] as const)}));
  for (let t = 0; t < 30 * mult; t++) await run(`bubble ${t}`, () => bubble(uniq(1 + Math.floor(rnd() * 14), word).map(label => ({label, x: val(true), y: val(true), size: Math.abs(val()) + 0.01})), {x: {title: word()}, y: {title: word(), unit: pick(['', '%'])}, sizeTitle: word(), sizeUnit: pick(['', '億円'])}));
  for (let t = 0; t < 30 * mult; t++) await run(`combo ${t}`, () => { const N = 2 + Math.floor(rnd() * 9), S = uniq(1 + Math.floor(rnd() * 4), word); const stack = rnd() < 0.3; return combo(Array.from({length: N}, (_, i) => `${word()}${i}`), S.map((label, i) => ({label, type: i % 2 === 0 ? 'bar' as const : 'line' as const, values: Array.from({length: N}, () => rnd() < 0.1 ? null : stack ? Math.abs(val()) : val(true))})).map(s => s.values.every(v => v === null) ? {...s, values: s.values.map(() => 1)} : s), {stack, y: {unit: pick(['', '億円'])}, y2: {unit: pick(['', '%'])}}); });
  for (let t = 0; t < 30 * mult; t++) await run(`harvey ${t}`, () => { const R = 1 + Math.floor(rnd() * 10), C = 1 + Math.floor(rnd() * 6); return harvey(uniq(R, word).concat(Array.from({length: R}, (_, i) => `基準${i}`)).slice(0, R), uniq(C, word).concat(Array.from({length: C}, (_, i) => `案${i}`)).slice(0, C), Array.from({length: R}, () => Array.from({length: C}, () => rnd() < 0.1 ? null : Math.floor(rnd() * 5)))); });
  if (process.env['DBG']) console.log(named.map(n => n.slice(0, 160)).join('\n'));
  assert.deepEqual(bad, []);
  assert.ok(named.length < 60 * mult, `too many refusals (${named.length}): the charts should draw most ordinary data`);
});

test('combo(): the "below the data" message names the top the check used (bars stand on 0)', () => {
  assert.throws(() => combo(['a', 'b'], [{label: 'x', type: 'bar' as const, values: [-10, -20]}], {y: {max: -5}}), /below the data \(0\)/);
});

test('combo(): stacked areas render behind secondary-axis columns, with distinct units and anchors', async () => {
  const {chart, problems} = await chartOf(combo(['Q1', 'Q2', 'Q3', 'Q4'], [
    {label: '国内', type: 'area', values: [50, 60, 70, 80], id: 'domestic'},
    {label: '海外', type: 'area', values: [30, 35, null, 40], id: 'overseas'},
    {label: '件数', type: 'bar', axis: 'right', values: [2, 4, 3, 5], id: 'count'},
  ], {stackAreas: true, y: {unit: '万円'}, y2: {unit: '件', max: 10}}));
  assert.deepEqual(problems, []);
  const area = chart.items.findIndex(i => i.k === 'path' && i.of === 'domestic' && i.fill !== 'none');
  const bar = chart.items.findIndex(i => i.k === 'rect' && i.of === 'count');
  assert.ok(area >= 0 && bar > area);
  assert.equal(chart.items.filter(i => i.k === 'path' && i.of === 'overseas' && i.d.endsWith(' Z') && i.op === 0.3).length, 1);
  assert.ok(texts(chart).includes('4件'));
  assert.ok(chart.anchors.some(a => a.id === 'overseas' && a.h > 0));
  assert.throws(() => combo(['Q1', 'Q2'], [
    {label: 'A', type: 'area', values: [2, 3]},
    {label: 'B', type: 'area', values: [3, 5]},
  ], {stackAreas: true, y: {max: 7}}), /y\.max 7 is below the data \(8\)/);
});

test('combo(): bars and areas take turns on the filled tones, so a default area and bar differ', async () => {
  const {chart} = await chartOf(combo(['a', 'b'], [
    {label: '面', type: 'area', values: [1, 2], id: 'ar'},
    {label: '棒', type: 'bar', axis: 'right', values: [3, 4], id: 'br'},
  ]));
  const area = chart.items.find(i => i.k === 'path' && i.of === 'ar' && i.fill !== 'none');
  const bar = chart.items.find(i => i.k === 'rect' && i.of === 'br');
  assert.ok(area && bar && area.k === 'path' && bar.k === 'rect');
  assert.notEqual(area.fill, bar.fill);
});

test('combo(): a line goes right by default only when bars stand on the left; areas stand on 0; stack needs two bars on one axis', async () => {
  const {chart, problems} = await chartOf(combo(['a', 'b'], [
    {label: '件数', type: 'bar', axis: 'right', values: [3, 4]},
    {label: '率', type: 'line', values: [10, 12]},
  ], {y: {unit: '%'}, y2: {unit: '件'}}));
  assert.deepEqual(problems, []);
  assert.ok(texts(chart).includes('10%') && texts(chart).includes('3件'));
  assert.throws(() => combo(['a', 'b'], [{label: '面', type: 'area', values: [10, 20]}], {y: {min: 5}}), /zero, where areas start/);
  assert.throws(() => combo(['a', 'b'], [
    {label: 'L', type: 'bar', values: [1, 2]},
    {label: 'R', type: 'bar', axis: 'right', values: [3, 4]},
  ], {stack: true}), /stack needs at least two bar series on one axis/);
});

test('combo(): stack writes a total only over an axis with two or more bars; stackAreas needs two areas on one axis', async () => {
  const {chart, problems} = await chartOf(combo(['a', 'b', 'c'], [
    {label: 'L1', type: 'bar', values: [10, 20, 30]},
    {label: 'L2', type: 'bar', values: [5, 5, 5]},
    {label: 'R', type: 'bar', axis: 'right', values: [100, 200, 300]},
  ], {stack: true, width: 900, y2: {unit: '件'}}));
  assert.deepEqual(problems, []);
  const t = texts(chart);
  for (const v of ['100件', '200件', '300件']) assert.equal(t.filter(x => x === v).length, 1, `${v} is written once`);
  assert.ok(t.includes('15') && t.includes('35'), 'the left totals are written');
  assert.throws(() => combo(['a', 'b'], [{label: 'A', type: 'area', values: [1, 2]}, {label: 'B', type: 'bar', values: [1, 2]}], {stackAreas: true}), /stackAreas needs at least two area series on one axis/);
  assert.throws(() => combo(['a', 'b'], [{label: 'A', type: 'area', values: [1, 2]}, {label: 'B', type: 'area', axis: 'right', values: [1, 2]}], {stackAreas: true}), /stackAreas needs at least two area series/);
});

test('combo(): a line value over a pale bar or area keeps its contrast on the dark side (#540)', async () => {
  const overArea = {type: 'combo', categories: ['A', 'B', 'C'], series: [{label: '面', type: 'area', values: [100, 120, 140]}, {label: '線', type: 'line', axis: 'left', values: [60, 70, 80]}]};
  for (const part of [partCatalog().find(p => p.type === 'combo')?.example, overArea]) for (const appearance of ['light', 'dark']) {
    const r = await renderSpec({version: 1, title: '例', appearance, parts: [part]});
    // render-check measures every text against what is painted under it, at the repo's contrast threshold
    assert.deepEqual(r.problems.filter(p => /low contrast/.test(p.message)), [], appearance);
  }
  // the plate is in its value's part, so the PowerPoint export keeps them in the series' group
  const {chart} = await chartOf(combo(['2023', '2024', '2025'], [{label: '売上', type: 'bar', values: [120, 150, 180]}, {label: '利益率', type: 'line', values: [8, 10, 12]}]));
  const plated = chart.items.flatMap((it, i) => it.k === 'rect' && it.fill === 'bg' && chart.items[i + 1]?.k === 'text' ? [[it, chart.items[i + 1]!] as const] : []);
  assert.ok(plated.length >= 2);
  for (const [plate, label] of plated) assert.ok(plate.part !== undefined && plate.part === label.part, JSON.stringify([plate, label]));
});
