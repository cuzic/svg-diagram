import test from 'node:test';
import './helpers/strict-width.ts'; // a label the layout did not register for measuring throws instead of measuring 0 wide
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {box, build, caption, checkDiagram, closeMeasurer, connect, diagram, quadrant, renderDiagram} from '../lib/dsl.ts';
import {QUADRANT_PRESETS, quadrantBand, quadrantDefaults, sizeRefs} from '../lib/quadrant.ts';
import {quadrantProblems} from '../lib/verify-quadrant.ts';
import type {LaidOutQuadrant, QuadrantItem, QuadrantPreset} from '../lib/quadrant.ts';

test.after(() => closeMeasurer());

const laid = async (...bands: unknown[]) => checkDiagram(diagram({theme: 'blue'}).add(...(bands as never[])));
const figure = async (...bands: unknown[]): Promise<LaidOutQuadrant> => {
  const {laidOut, verdict} = await laid(...bands);
  assert.deepEqual(verdict.problems, []);
  return laidOut.laidOut.find(b => b.type === 'quadrant') as LaidOutQuadrant;
};
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

// ---- the model --------------------------------------------------------------------------------------------------------------

test('presets: every one fills axes, grid, captions and tones, and the grid has the framework\'s shape', () => {
  const shape: Record<QuadrantPreset, [number, number]> = {bcg: [2, 2], ge: [3, 3], ansoff: [2, 2], nineBox: [3, 3], impactEffort: [2, 2], risk: [3, 3], stakeholder: [2, 2], positioning: [2, 2], eisenhower: [2, 2], actMatrix: [2, 2]};
  assert.deepEqual([...QUADRANT_PRESETS].sort(), Object.keys(shape).sort());
  for (const name of QUADRANT_PRESETS) {
    const q = quadrant.preset(name);
    assert.deepEqual([q.cols, q.rows], shape[name], name);
    assert.ok(q.x.title && q.y.title, name);
    assert.equal(q.cells.length, q.rows);
    for (const row of q.cells) assert.equal(row.length, q.cols);
    if (name !== 'positioning') for (const row of q.cells) for (const c of row) assert.ok(c.title, `${name}: every cell is named in words`);
  }
  assert.deepEqual(quadrant({preset: 'bcg'}).cells.flat().map(c => c.title), ['花形', '問題児', '金のなる木', '負け犬']);
  assert.equal(quadrant.preset('bcg').x.reversed, true); // share is drawn high -> low
  assert.deepEqual(quadrant.preset('ansoff').cells.flat().map(c => c.title), ['市場浸透', '新製品開発', '新市場開拓', '多角化']);
  assert.equal(quadrant.preset('positioning').crosshair, true);
  // ACT Matrix: up = the five senses, right = toward; read from the bottom-left (inner experience) round to the toward moves
  const act = quadrant.preset('actMatrix');
  assert.deepEqual(act.cells.flat().map(c => c.title), ['離れる行動', '向かう行動', '内側の体験', '大切な人や物事']);
  assert.deepEqual([act.y.title, act.y.high, act.y.low, act.crosshair, act.centre], ['どこで起きるか', '五感で感じる（外）', '心の中（内）', true, '気づいている自分']);
});

test('quadrantDefaults: the grid and crosshair quadrant() draws (given, else the preset, else the cells, else 2 x 2), and a preset\'s centre', () => {
  assert.deepEqual(quadrantDefaults({}), {grid: [2, 2], crosshair: false});
  assert.deepEqual(quadrantDefaults({preset: 'positioning'}), {grid: [2, 2], crosshair: true});
  assert.deepEqual(quadrantDefaults({preset: 'ge', crosshair: true}), {grid: [3, 3], crosshair: true});
  assert.deepEqual(quadrantDefaults({preset: 'actMatrix'}), {grid: [2, 2], crosshair: true, presetCentre: '気づいている自分'});
  assert.deepEqual(quadrantDefaults({preset: 'actMatrix', grid: [3, 2], crosshair: false}).grid, [3, 2]);
  assert.deepEqual(quadrantDefaults({cells: [[{title: 'a'}], [{title: 'b'}], [{title: 'c'}]]}).grid, [2, 3]);
  // and quadrant() agrees
  for (const preset of QUADRANT_PRESETS) {
    const b = quadrantBand({preset, items: []}), d = quadrantDefaults({preset});
    assert.deepEqual([[b.cols, b.rows], b.crosshair, b.centre], [d.grid, d.crosshair, d.presetCentre], preset);
  }
});

test('centre: a word where the crosshair lines meet, kept clear of the captions and items; only on a 2 x 2 crosshair', async () => {
  const items: QuadrantItem[] = [{label: '不安', cell: [0, 1]}, {label: '先延ばし', cell: [0, 0]}, {label: '家族', cell: [1, 1]}, {label: '電話する', cell: [1, 0]}, {label: '真ん中', at: [0.5, 0.5]}];
  const q = await figure(quadrant.preset('actMatrix', {items})), word = q.texts.find(t => t.text === '気づいている自分');
  assert.ok(word && word.bold && word.anchor === 'middle');
  const cross = {x: q.lines.find(l => l.x1 === l.x2)?.x1 ?? 0, y: q.lines.find(l => l.y1 === l.y2)?.y1 ?? 0};
  assert.ok(Math.abs(word.x - cross.x) < 1, 'centred on the vertical line');
  const chip = q.chips[0]!;
  assert.ok(chip.x < cross.x && chip.x + chip.w > cross.x && chip.y < cross.y && chip.y + chip.h > cross.y, 'its chip covers the crossing');
  const centreBox = q.labelBoxes.find(b => b.label === '気づいている自分')!;
  for (const b of q.labelBoxes) if (b !== centreBox) assert.ok(!(b.x < centreBox.x + centreBox.w && centreBox.x < b.x + b.w && b.y < centreBox.y + centreBox.h && centreBox.y < b.y + b.h), `${b.label} overlaps the centre`);
  for (const q2 of q.bubbles) assert.ok(Math.hypot(q2.x - cross.x, q2.y - cross.y) > 20, `${q2.label} keeps off the centre`);
  assert.equal(quadrant.preset('actMatrix', {centre: ''}).centre, undefined, "'' leaves the preset's out");
  assert.equal(quadrant({x: {title: 'x'}, y: {title: 'y'}, crosshair: true, centre: '私'}).centre, '私');
  assert.throws(() => quadrant({x: {title: 'x'}, y: {title: 'y'}, centre: '私'}), /crosshair: true/);
  assert.throws(() => quadrant({x: {title: 'x'}, y: {title: 'y'}, crosshair: true, grid: [3, 3], centre: '私'}), /2 x 2/);
  assert.throws(() => quadrant.preset('actMatrix', {grid: [3, 3]}), /centre: ''/);
  assert.equal(quadrant.preset('actMatrix', {grid: [3, 3], centre: ''}).centre, undefined);
  assert.equal(quadrant({x: {title: 'x'}, y: {title: 'y'}, centre: '  '}).centre, undefined, 'a centre of spaces is none');
});

test('risk preset: the rating of every cell is written, and equals likelihood x impact', () => {
  const q = quadrant.preset('risk');
  const word = (s: number) => s >= 9 ? '重大' : s >= 6 ? '高' : s >= 3 ? '中' : '低';
  q.cells.forEach((row, r) => row.forEach((c, k) => assert.equal(c.title, `リスク ${word((3 - r) * (k + 1))}`)));
  assert.deepEqual(new Set(q.cells.flat().map(c => c.tone)), new Set(['plain', 'changed', 'accent', 'danger']));
});

test('options override a preset (axis fields, one cell), and a preset\'s captions give way to a different grid', () => {
  const q = quadrant({preset: 'bcg', x: {title: '自社シェア'}, cells: [[{title: 'スター'}]]});
  assert.equal(q.x.title, '自社シェア');
  assert.equal(q.x.low, '低'); // the rest of the axis stays
  assert.equal(q.cells[0]![0]!.title, 'スター');
  assert.equal(q.cells[0]![0]!.tone, 'accent');
  assert.equal(q.cells[0]![1]!.title, '問題児');
  const g = quadrant({preset: 'bcg', grid: [3, 2]});
  assert.deepEqual([g.cols, g.rows], [3, 2]);
  assert.equal(g.cells.flat().filter(c => c.title).length, 0);
  assert.deepEqual([quadrant({x: {title: 'a'}, y: {title: 'b'}, cells: [[{}, {}, {}], [{}, {}, {}]]}).cols], [3]);
});

test('validation: every mistake names the item and what to write', () => {
  const ok = {x: {title: 'x'}, y: {title: 'y'}};
  assert.throws(() => quadrant({preset: 'nope' as never}), /unknown preset "nope"/);
  assert.throws(() => quadrant({y: {title: 'y'}}), /axis x needs a title/);
  assert.throws(() => quadrant({...ok, grid: [0, 2]}), /grid must be whole numbers/);
  assert.throws(() => quadrant({...ok, grid: [1, 1]}), /one cell is not a matrix/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a'}]}), /exactly one of cell/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', cell: [0, 0], at: [0.1, 0.1]}]}), /exactly one of cell/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', cell: [2, 0]}]}), /outside the 2 x 2 grid/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', at: [1.2, 0]}]}), /from 0 to 1/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', at: [0, 0], size: 0}]}), /size must be a number > 0/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', id: 'q', at: [0, 0]}, {label: 'b', id: 'q', at: [1, 1]}]}), /"q" is used twice/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', id: 'q', at: [0, 0]}], arrows: [{from: 'q', to: 'z'}]}), /to "z" is not the id of an item/);
  assert.throws(() => quadrant({...ok, sizeTitle: '売上', items: [{label: 'a', at: [0, 0]}]}), /no item has a size/);
  assert.throws(() => quadrant({...ok, grid: [2, 2], cells: [[{}, {}, {}]]}), /cells row 1 has 3 cells but the grid has 2/);
});

test('sizeRefs: round reference values not above the largest size', () => {
  assert.deepEqual(sizeRefs(300), [200, 20]);
  assert.deepEqual(sizeRefs(120), [100, 10]);
  assert.deepEqual(sizeRefs(4000), [2000, 200]);
  assert.deepEqual(sizeRefs(0.7), [0.5, 0.05]);
});

// ---- layout -----------------------------------------------------------------------------------------------------------------

test('coordinates are value space: a reversed axis flips the picture but not the numbers', async () => {
  const mk = (reversed: boolean) => quadrant({x: {title: 'x', reversed}, y: {title: 'y', reversed}, items: [{label: 'P', at: [0.9, 0.9]}]});
  const a = await figure(mk(false)), b = await figure(mk(true));
  const c = (f: LaidOutQuadrant) => ({x: f.bubbles[0]!.x, y: f.bubbles[0]!.y, mx: f.plot.x + f.plot.w / 2, my: f.plot.y + f.plot.h / 2});
  assert.ok(c(a).x > c(a).mx && c(a).y < c(a).my, 'high x is right, high y is up');
  assert.ok(c(b).x < c(b).mx && c(b).y > c(b).my, 'reversed: high x is left, high y is down');
});

test('an item stays in the cell its coordinates name, and the cell index is as drawn', async () => {
  const f = await figure(quadrant.preset('bcg', {items: [{label: 'S', at: [0.9, 0.9]}, {label: 'D', at: [0.1, 0.1]}, {label: 'Q', cell: [1, 0]}]}));
  const inCell = (i: number) => f.cells.findIndex(c => f.bubbles[i]!.x >= c.x && f.bubbles[i]!.x <= c.x + c.w && f.bubbles[i]!.y >= c.y && f.bubbles[i]!.y <= c.y + c.h);
  assert.equal(inCell(0), 0, 'high share, high growth = 花形 (top-left)');
  assert.equal(inCell(1), 3, 'low share, low growth = 負け犬 (bottom-right)');
  assert.equal(inCell(2), 1);
});

test('a coordinate item never lies on the caption of its cell', async () => {
  const f = await figure(quadrant.preset('bcg', {items: [{label: 'top', at: [0.9, 1]}, {label: 'top2', at: [0.1, 1]}]}));
  const caps = f.labelBoxes.filter(b => b.kind === 'caption');
  for (const q of f.bubbles) for (const c of caps) assert.ok(Math.hypot(q.x - Math.max(c.x, Math.min(q.x, c.x + c.w)), q.y - Math.max(c.y, Math.min(q.y, c.y + c.h))) >= q.cr);
});

test('bubble area is proportional to size', async () => {
  const f = await figure(quadrant({x: {title: 'x'}, y: {title: 'y'}, sizeTitle: '売上', sizeUnit: '億円', items: [{label: 'a', at: [0.2, 0.2], size: 100}, {label: 'b', at: [0.8, 0.8], size: 25}, {label: 'c', at: [0.8, 0.2], size: 400}]}));
  const [a, b, c] = f.bubbles;
  near(a!.r ** 2 / b!.r ** 2, 4, 1e-9);
  near(c!.r ** 2 / a!.r ** 2, 4, 1e-9);
  assert.ok(f.texts.some(t => t.text === '円の面積 = 売上'));
  assert.ok(f.texts.some(t => t.text === '200億円'), 'the legend names a round reference size');
  const ref = f.marks.find(m => m.ring)!; // the largest reference circle, drawn with the same scale
  near(ref.r ** 2 / c!.r ** 2, 200 / 400, 1e-9);
});

test('items of a group get their own shape and colour and a legend; the shapes have equal area', async () => {
  const f = await figure(quadrant({x: {title: 'x'}, y: {title: 'y'}, groups: ['自社', '競合', '新規', '海外'], items: [
    {label: 'a', at: [0.1, 0.1], group: '自社'}, {label: 'b', at: [0.4, 0.1], group: '競合'}, {label: 'c', at: [0.7, 0.1], group: '新規'}, {label: 'd', at: [0.9, 0.9], group: '海外'},
  ]}));
  assert.deepEqual(f.bubbles.map(b => b.shape), ['circle', 'square', 'diamond', 'triangle']);
  assert.equal(new Set(f.bubbles.map(b => `${b.shape}/${b.tone}`)).size, 4);
  for (const g of ['自社', '競合', '新規', '海外']) assert.ok(f.texts.some(t => t.text === g), `legend entry ${g}`);
  assert.equal(f.marks.filter(m => !m.ring).length, 4);
  near(f.bubbles[0]!.r, f.bubbles[1]!.r);
});

test('cell-placed items fill their cell without overlap, and the rows grow when the cell is crowded', async () => {
  const items: QuadrantItem[] = Array.from({length: 14}, (_v, i) => ({label: `項目${i + 1}の名前`, cell: [0, 0] as [number, number]}));
  const small = await figure(quadrant.preset('bcg', {items: items.slice(0, 2), height: 300}));
  const big = await figure(quadrant.preset('bcg', {items, height: 300}));
  assert.ok(big.plot.h > small.plot.h, 'the plot grew to hold 14 items');
  const cell = big.cells[0];
  for (const q of big.bubbles) assert.ok(q.x >= cell!.x && q.x <= cell!.x + cell!.w && q.y >= cell!.y && q.y <= cell!.y + cell!.h);
});

test('items given the same coordinates are pushed apart, and those that moved far are reported', async () => {
  const f = await figure(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: Array.from({length: 6}, (_v, i) => ({label: `P${i}`, at: [0.7, 0.7] as [number, number]}))}));
  assert.equal(f.moved.length, 5);
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) assert.ok(Math.hypot(f.bubbles[i]!.x - f.bubbles[j]!.x, f.bubbles[i]!.y - f.bubbles[j]!.y) >= f.bubbles[i]!.cr + f.bubbles[j]!.cr);
});

test('a label of one word wider than its cell is broken in it (ADR 0120 D1), not refused', async () => {
  await assert.doesNotReject(laid(quadrant({x: {title: 'x'}, y: {title: 'y'}, grid: [8, 1], items: [{label: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', cell: [0, 0]}]})));
});

test('an impossible crowd throws a message naming the item', async () => {
  const items = Array.from({length: 120}, (_v, i) => ({label: `長めのラベル${i}`, at: [0.5, 0.5] as [number, number], size: 50}));
  await assert.rejects(laid(quadrant({x: {title: 'x'}, y: {title: 'y'}, items})), /even with the rows grown/);
});

test('arrows: between items (trimmed to the edges) and to a coordinate, with a label chip kept off items', async () => {
  const f = await figure(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: [{id: 'a', label: 'A', at: [0.2, 0.2], size: 10}, {id: 'b', label: 'B', at: [0.8, 0.8], size: 10}], arrows: [{from: 'a', to: 'b', label: '1 年後'}, {from: 'b', to: [0.8, 0.2], dashed: true}]}));
  assert.equal(f.arrows.length, 2);
  const [a, b] = f.bubbles;
  near(Math.hypot(f.arrows[0]!.x1 - a!.x, f.arrows[0]!.y1 - a!.y), a!.cr + 3, 1e-6);
  near(Math.hypot(f.arrows[0]!.x2 - b!.x, f.arrows[0]!.y2 - b!.y), b!.cr + 3, 1e-6);
  assert.equal(f.arrows[1]!.dashed, true);
  assert.equal(f.chips.length, 1);
  await assert.rejects(laid(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: [{id: 'a', label: 'A', at: [0.2, 0.2]}], arrows: [{from: 'a', to: [0.2, 0.2]}]})), /too short/);
});

test('an arrow that would cross an item label makes the label take another side', async () => {
  const f = await figure(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: [{id: 'a', label: 'ラベルA', at: [0.2, 0.5]}, {id: 'b', label: 'ラベルB', at: [0.8, 0.5]}], arrows: [{from: 'a', to: 'b'}]}));
  const a = f.labelBoxes.find(b => b.label === 'ラベルA')!;
  const arrow = f.arrows[0];
  assert.ok(!(arrow!.y1 >= a.y - 1 && arrow!.y1 <= a.y + a.h + 1 && a.x + a.w > arrow!.x1 && a.x < arrow!.x2), 'the label is not on the arrow');
});

// ---- the figure in a diagram ------------------------------------------------------------------------------------------------

test('item ids are anchors: connect() reaches them, spotlight lights one and dims the rest', async () => {
  const q = quadrant({id: 'q', x: {title: 'x'}, y: {title: 'y'}, items: [{id: 'a', label: 'A', at: [0.2, 0.2]}, {id: 'b', label: 'B', at: [0.8, 0.8]}, {label: 'C', at: [0.8, 0.2]}]});
  const d = diagram({theme: 'blue', spotlight: 'a'}).add(q, box({id: 'n', title: '注記'}), connect('n:top', 'a:bottom'));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.deepEqual(verdict.problems, []);
  const f = laidOut.laidOut.find(b => b.type === 'quadrant') as LaidOutQuadrant;
  assert.deepEqual(f.bubbles.map(b => !!b.dim), [false, true, true]);
  assert.equal(laidOut.connects.length, 1);
  await assert.rejects(checkDiagram(diagram({theme: 'blue'}).add(q, connect('n', 'zzz') as never)), /zzz|unknown/);
});

test('the figure takes reveal like any band and its item ids come with it', async () => {
  const d = diagram({theme: 'blue'}).add(caption('a'), quadrant({id: 'q', reveal: 2, x: {title: 'x'}, y: {title: 'y'}, items: [{id: 'a', label: 'A', at: [0.2, 0.2]}]}), box({id: 'n', title: 'n', reveal: 1}), connect('n:top', 'a:bottom'));
  const r = await renderDiagram(d, {name: 'q.svg', budget: 'cacheOnly'});
  assert.equal(r.laidOut.maxReveal, 2);
  assert.equal(r.laidOut.connects[0]!.reveal, 2);
});

test('dark appearance and a narrow figure render without a problem', async () => {
  const r = await renderDiagram(diagram({theme: 'blue', appearance: 'dark', width: 640}).add(quadrant.preset('bcg', {items: [{label: 'A', at: [0.5, 0.5], size: 5}], sizeTitle: 'x'})), {name: 'q.svg', budget: 'cacheOnly'});
  assert.deepEqual(r.verdict.problems, []);
  assert.ok(r.svg.includes('花形'));
});

test('lint rules: tone-only items warn, a moved item warns, groups do not', async () => {
  const base = {x: {title: 'x'}, y: {title: 'y'}};
  const tone = await laid(quadrant({...base, items: [{label: 'a', at: [0.2, 0.2], tone: 'danger'}, {label: 'b', at: [0.8, 0.8], tone: 'muted'}]}));
  assert.ok(tone.verdict.findings.some(f => f.rule === 'quadrant-tone-only'));
  const grouped = await laid(quadrant({...base, items: [{label: 'a', at: [0.2, 0.2], group: 'g1'}, {label: 'b', at: [0.8, 0.8], group: 'g2'}]}));
  assert.ok(!grouped.verdict.findings.some(f => f.rule === 'quadrant-tone-only'));
  const crowd = await laid(quadrant({...base, items: Array.from({length: 6}, (_v, i) => ({label: `長い名前の項目${i}`, at: [0.5, 0.5] as [number, number], size: 80}))}));
  assert.ok(crowd.verdict.findings.some(f => f.rule === 'quadrant-item-moved'));
});

test('every preset passes verify, the rules without a single warning, and the strict SVG lint', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quadrant-'));
  const items: Record<QuadrantPreset, QuadrantItem[]> = {
    bcg: [{id: 'a', label: 'クラウド', at: [0.8, 0.8], size: 120}, {label: 'パッケージ', at: [0.8, 0.2], size: 300}, {label: '新規 AI', cell: [1, 0], size: 40}],
    ge: [{label: '決済', at: [0.9, 0.9], size: 80}, {label: '物流', at: [0.5, 0.5], size: 200}, {label: '旧店舗', cell: [2, 2], size: 40}],
    ansoff: [{label: '増量パック', cell: [0, 0]}, {label: '無糖', cell: [1, 0]}, {label: '海外', cell: [0, 1]}, {label: '健康食品', cell: [1, 1]}],
    nineBox: [{label: '田中', cell: [2, 0]}, {label: '佐藤', at: [0.5, 0.5]}, {label: '鈴木', at: [0.1, 0.1]}],
    impactEffort: [{label: '自動取込', at: [0.8, 0.8], size: 30}, {label: '刷新', at: [0.2, 0.9], size: 90}],
    risk: [{label: 'R1 変更', cell: [1, 0]}, {label: 'R2 離脱', cell: [2, 0]}, {label: 'R3 停電', cell: [2, 2]}],
    stakeholder: [{label: 'CFO', at: [0.9, 0.9], group: '社内'}, {label: '官庁', at: [0.2, 0.9], group: '社外'}],
    positioning: [{label: '自社', at: [0.6, 0.7], group: '自社'}, {label: '競合', at: [0.3, 0.2], group: '競合'}],
    eisenhower: [{label: '障害対応', cell: [0, 0]}, {label: '勉強', cell: [1, 0]}, {label: '雑務', cell: [0, 1]}],
    actMatrix: [{label: '失敗したらどうしよう', cell: [0, 1]}, {label: '発言を控える', cell: [0, 0]}, {label: 'チームの役に立つ', cell: [1, 1]}, {label: '一つ質問する', cell: [1, 0]}],
  };
  for (const name of QUADRANT_PRESETS) {
    const d = diagram({theme: 'blue', title: name}).add(quadrant.preset(name, {items: items[name], allowEmpty: true, sizeTitle: items[name].some(i => i.size) ? '値' : undefined}));
    const {verdict} = await checkDiagram(d);
    assert.deepEqual(verdict.problems, [], name);
    assert.deepEqual(verdict.warnings, [], name);
    await build(d, path.join(dir, `${name}.svg`)); // build() runs lint-svg --strict and throws on a finding
    assert.ok(fs.readFileSync(path.join(dir, `${name}.svg`), 'utf8').includes('<svg'), name);
  }
});

// ---- a seeded sweep: random items, random labels, no overlap, ever ----------------------------------------------------------

test('a seeded sweep of items at random coordinates / cells with random sizes and labels: nothing overlaps, nothing throws', async () => {
  let seed = 20261012;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const words = ['クラウド', 'A', 'パッケージ販売', 'Long label name here', '旧システム', 'AI 新規事業', '海外', '保守', 'Quick', '研究開発の拠点'];
  const bad: string[] = [];
  const presets: (QuadrantPreset | undefined)[] = [undefined, 'bcg', 'ge', 'ansoff', 'nineBox', 'risk', 'positioning', 'stakeholder'];
  for (let t = 0; t < 120; t++) {
    const preset = presets[t % presets.length];
    const n = 1 + Math.floor(rnd() * 10), sized = rnd() < 0.5, grouped = rnd() < 0.4;
    const base = preset ? quadrant.preset(preset) : undefined;
    const cols = base?.cols ?? 2 + Math.floor(rnd() * 3), rows = base?.rows ?? 2 + Math.floor(rnd() * 2);
    const items: QuadrantItem[] = Array.from({length: n}, (_v, i) => {
      const label = `${words[Math.floor(rnd() * words.length)]}${i}`;
      const common = {label, ...(sized ? {size: 1 + Math.floor(rnd() * 500)} : {}), ...(grouped ? {group: `G${Math.floor(rnd() * 4)}`} : {})};
      return rnd() < 0.5 ? {...common, at: [rnd(), rnd()] as [number, number]} : {...common, cell: [Math.floor(rnd() * cols), Math.floor(rnd() * rows)] as [number, number]};
    });
    try {
      const band = preset ? quadrant.preset(preset, {items, ...(sized ? {sizeTitle: '値'} : {})}) : quadrant({x: {title: '横軸', low: '低', high: '高', reversed: rnd() < 0.3}, y: {title: '縦軸', low: '低', high: '高', reversed: rnd() < 0.3}, grid: [cols, rows], items, ...(sized ? {sizeTitle: '値'} : {})});
      const {laidOut, verdict} = await laid(band);
      if (verdict.problems.length) bad.push(`#${t} ${preset ?? 'free'} ${cols}x${rows} n=${n}: ${verdict.problems[0]}`);
      const f = laidOut.laidOut.find(b => b.type === 'quadrant') as LaidOutQuadrant;
      // an independent check of the geometry (not verify's): circles and label boxes are pairwise apart
      f.bubbles.forEach((q, i) => {
        for (let j = i + 1; j < f.bubbles.length; j++) if (Math.hypot(q.x - f.bubbles[j]!.x, q.y - f.bubbles[j]!.y) < q.cr + f.bubbles[j]!.cr) bad.push(`#${t}: bubbles ${i} and ${j} overlap`);
      });
      const boxes = f.labelBoxes;
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (Math.min(a!.x + a!.w, b!.x + b!.w) - Math.max(a!.x, b!.x) > 0.5 && Math.min(a!.y + a!.h, b!.y + b!.h) - Math.max(a!.y, b!.y) > 0.5) bad.push(`#${t}: labels "${a!.label}" and "${b!.label}" overlap`);
      }
    } catch (e) { bad.push(`#${t} ${preset ?? 'free'} ${cols}x${rows} n=${n}: ${(e as Error).message}`); }
  }
  assert.deepEqual(bad, []);
});

// ---- review fixes -----------------------------------------------------------------------------------------------------------

const insideRect = (r: {x: number; y: number; w: number; h: number}, c: {x: number; y: number; w: number; h: number}) => r.x >= c.x && r.y >= c.y && r.x + r.w <= c.x + c.w && r.y + r.h <= c.y + c.h;

test('an item pushed aside never straddles a cell border: its mark and its label stay inside its own cell', async () => {
  const cases = [
    quadrant({x: {title: 'x'}, y: {title: 'y'}, items: Array.from({length: 8}, (_v, i) => ({label: `P${i}`, at: [0.3, 0.3] as [number, number], size: 100}))}),
    quadrant.preset('ge', {items: Array.from({length: 40}, (_v, i) => ({label: `社${i}`, at: [((i * 37) % 100) / 100, ((i * 61) % 100) / 100] as [number, number], size: 1 + (i % 7) * 10}))}),
    quadrant({x: {title: 'x'}, y: {title: 'y'}, crosshair: true, items: [{label: '境目の上', at: [0.5, 0.5]}, {label: '角', at: [1, 1]}, {label: '原点', at: [0, 0]}]}),
  ];
  for (const band of cases) {
    const f = await figure(band);
    for (const q of f.bubbles) assert.ok(insideRect({x: q.x - q.cr, y: q.y - q.cr, w: 2 * q.cr, h: 2 * q.cr}, f.cells[q.cell]!), `"${q.label}" crosses its cell border`);
    for (const b of f.labelBoxes) if (b.kind === 'item') assert.ok(insideRect(b, f.cells[f.bubbles[b.item!]!.cell]!), `the label of "${b.label}" leaves its cell`);
  }
});

test('verify reports an item mark or label that runs out of its cell', async () => {
  const {laidOut} = await laid(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: [{label: 'A', at: [0.2, 0.2]}]}));
  const f = laidOut.laidOut.find(b => b.type === 'quadrant') as LaidOutQuadrant;
  const cell = f.cells[f.bubbles[0]!.cell];
  f.bubbles[0]!.y = cell!.y + cell!.h; // the centre on the bottom edge
  const box = f.labelBoxes.find(b => b.kind === 'item')!;
  box.x = cell!.x + cell!.w - 2;
  const problems = quadrantProblems(f).join('\n');
  assert.match(problems, /item "A" crosses the border of its cell/);
  assert.match(problems, /the label of "A" runs out of its cell/);
});

test('groups 5 to 8 are hollow, so no two groups differ by colour alone', async () => {
  const names = Array.from({length: 8}, (_v, i) => `G${i}`);
  const f = await figure(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: names.map((g, i) => ({label: g, group: g, at: [0.1 + (i % 4) * 0.25, i < 4 ? 0.8 : 0.3] as [number, number]}))}));
  assert.deepEqual(f.bubbles.map(b => b.hollow), [false, false, false, false, true, true, true, true]);
  const look = (b: {shape: string; hollow?: boolean}) => `${b.shape}/${b.hollow ? 'hollow' : 'filled'}`;
  assert.equal(new Set(f.bubbles.map(look)).size, 8, 'shape + fill alone tell the 8 groups apart');
  assert.deepEqual(f.marks.filter(m => !m.ring).map(m => !!m.hollow), [false, false, false, false, true, true, true, true]);
  const {svg} = await renderDiagram(diagram({theme: 'blue'}).add(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: names.map((g, i) => ({label: g, group: g, at: [0.1 + (i % 4) * 0.25, i < 4 ? 0.8 : 0.3] as [number, number]}))})), {name: 'q.svg', budget: 'cacheOnly'});
  assert.ok(/stroke-width="3"/.test(svg), 'a hollow marker is an outline');
});

test('validation (review): mixed sizes / groups, unknown tones, duplicate group names, non-finite height', () => {
  const ok = {x: {title: 'x'}, y: {title: 'y'}};
  assert.throws(() => quadrant({...ok, items: [{label: 'a', at: [0.1, 0.1], size: 5}, {label: 'b', cell: [0, 0]}]}), /item 2 "b": has no size, but other items do/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', at: [0.1, 0.1], group: 'G'}, {label: 'b', at: [0.9, 0.9]}]}), /item 2 "b": has no group, but other items do/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', at: [0.1, 0.1], tone: 'blue' as never}]}), /tone must be accent \/ text \/ muted \/ danger/);
  assert.throws(() => quadrant({...ok, cells: [[{title: 'a', tone: 'solid' as never}]]}), /cell \[0, 0\] has tone "solid"/);
  assert.throws(() => quadrant({...ok, groups: ['A', 'A'], items: [{label: 'a', at: [0.1, 0.1], group: 'A'}]}), /groups lists a name twice/);
  assert.throws(() => quadrant({...ok, items: [{label: 'a', at: [0.1, 0.1], group: 3 as never}]}), /group must be a non-empty string/);
  assert.throws(() => quadrant({...ok, height: Infinity}), /height must be a finite number/);
  assert.throws(() => quadrant({...ok, sizeUnit: '円', items: [{label: 'a', at: [0.1, 0.1]}]}), /no item has a size/);
});

test('a crowded cell grows its row to fit every cell-placed item instead of giving up', async () => {
  const f = await figure(quadrant.preset('ge', {items: Array.from({length: 60}, (_v, i) => ({label: `人${i}`, cell: [0, 0] as [number, number]}))}));
  assert.equal(f.bubbles.length, 60);
  for (const q of f.bubbles) assert.equal(q.cell, 0);
});

test('a size far below the largest is drawn at the least radius and reported by quadrant-size-floor', async () => {
  const r = await laid(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: [{label: 'big', at: [0.2, 0.2], size: 1000}, {label: 'tiny', at: [0.8, 0.8], size: 1}]}));
  const f = r.laidOut.laidOut.find(b => b.type === 'quadrant') as LaidOutQuadrant;
  assert.deepEqual(f.floored, ['tiny']);
  assert.ok(r.verdict.findings.some(x => x.rule === 'quadrant-size-floor' && x.message.includes('tiny')));
  const fine = await laid(quadrant({x: {title: 'x'}, y: {title: 'y'}, items: [{label: 'big', at: [0.2, 0.2], size: 100}, {label: 'half', at: [0.8, 0.8], size: 50}]}));
  assert.ok(!fine.verdict.findings.some(x => x.rule === 'quadrant-size-floor'));
});

test('cells are drawn with equal gaps, and a crosshair lies on the cell edges', async () => {
  const gaps = (svg: string) => {
    const xs = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" rx="[08]"/g)].map(m => m.slice(1).map(Number));
    const top = Math.min(...xs.map(r => r[1]!)), row = xs.filter(r => r[1] === top).sort((a, b) => a[0]! - b[0]!);
    return {row, gaps: row.slice(1).map((r, i) => r[0]! - (row[i]![0]! + row[i]![2]!))};
  };
  const g = await renderDiagram(diagram({theme: 'blue'}).add(quadrant({x: {title: 'x'}, y: {title: 'y'}, grid: [7, 2]})), {name: 'q.svg', budget: 'cacheOnly'});
  const {gaps: gs} = gaps(g.svg);
  assert.equal(gs.length, 6);
  assert.equal(new Set(gs).size, 1, `gaps ${gs.join(', ')}`);
  const c = await renderDiagram(diagram({theme: 'blue'}).add(quadrant({x: {title: 'x'}, y: {title: 'y'}, grid: [3, 2], crosshair: true})), {name: 'q.svg', budget: 'cacheOnly'});
  const {row} = gaps(c.svg);
  const lineXs = [...c.svg.matchAll(/<path d="M(\d+),\d+ L(\d+),\d+"/g)].filter(m => m[1] === m[2]).map(m => Number(m[1]));
  assert.deepEqual(lineXs, row.slice(1).map(r => r[0]));
});

test('nineBox reads like the usual talent grid: performance across, potential up, the star top-right', () => {
  const q = quadrant.preset('nineBox');
  assert.equal(q.x.title, '業績');
  assert.equal(q.y.title, '潜在能力');
  assert.equal(q.cells[0]![2]!.title, 'スター');
  assert.equal(q.cells[0]![0]!.title, '原石'); // high potential, low performance
  assert.equal(q.cells[2]![2]!.title, '専門人材'); // high performance, low potential
  assert.equal(q.cells[2]![0]!.title, '要対応');
  q.cells.forEach((row, r) => row.forEach((c, k) => assert.equal(c.note, `業績 ${['低', '中', '高'][k]} × 潜在 ${['高', '中', '低'][r]}`)));
});

// ---- quadrant-empty-cell ----------------------------------------------------------------------------------------------------

const AX = {x: {title: 'X', low: '低', high: '高'}, y: {title: 'Y', low: '低', high: '高'}};
const emptyRule = async (q: unknown) => (await checkDiagram(diagram({theme: 'blue', title: 't'}).add(q as never))).verdict.findings.filter(f => f.rule === 'quadrant-empty-cell');

test('quadrant-empty-cell: a cell with no item is reported by name; allowEmpty opts a cell (or all) out', async () => {
  const items = [{label: 'a', cell: [0, 0]}, {label: 'b', at: [0.9, 0.1]}] as QuadrantItem[];
  const f = await emptyRule(quadrant.preset('bcg', {items}));
  assert.equal(f.length, 1);
  assert.equal(f[0]!.severity, 'warn');
  assert.match(f[0]!.message, /「[^」]+」、「[^」]+」/); // two of the four cells are empty, named by their captions
  assert.deepEqual(await emptyRule(quadrant.preset('bcg', {items, allowEmpty: true})), []);
  const all = await emptyRule(quadrant({...AX, items: [{label: 'a', cell: [0, 0]}]}));
  assert.equal(all.length, 1);
  for (const c of ['[1, 0]', '[0, 1]', '[1, 1]']) assert.ok(all[0]!.message.includes(c), all[0]!.message); // 0-based, as allowEmpty takes them
  assert.ok(!all[0]!.message.includes('[0, 0]'), all[0]!.message);
  assert.deepEqual(await emptyRule(quadrant({...AX, items: [{label: 'a', cell: [0, 0]}], allowEmpty: [[1, 0], [0, 1], [1, 1]]})), []);
  assert.equal((await emptyRule(quadrant({...AX, items: [{label: 'a', cell: [0, 0]}], allowEmpty: [[1, 0]]}))).length, 1);
  assert.throws(() => quadrant({...AX, items, allowEmpty: [[5, 0]]}), /allowEmpty/);
  assert.throws(() => quadrant({...AX, items, allowEmpty: false as never}), /allowEmpty must be true or a list/);
});

test('quadrant-empty-cell: accept turns it into info', async () => {
  const d = diagram({theme: 'blue', title: 't', accept: {'quadrant-empty-cell': '空きが答え'}}).add(quadrant({...AX, items: [{label: 'a', cell: [0, 0]}]}));
  const f = (await checkDiagram(d)).verdict.findings.filter(x => x.rule === 'quadrant-empty-cell');
  assert.ok(f.length === 1 && f[0]!.severity === 'info');
});

// ---- regions (free-shaped, e.g. a diagonal band) ----------------------------------------------------------------------------

const flowRegions = [
  {title: '不安', tone: 'changed' as const, points: [[0, 0.25], [0, 1], [0.75, 1]] as [number, number][]},
  {title: 'フロー', note: '挑戦とスキルが釣り合う', tone: 'accent' as const, points: [[0, 0], [0.25, 0], [1, 0.75], [1, 1], [0.75, 1], [0, 0.25]] as [number, number][], at: [0.62, 0.38] as [number, number]},
];

test('regions: pixel polygons follow the value space (1 = high, also when the axis is reversed), and captions are written', async () => {
  const f = await figure(quadrant.preset('positioning', {x: {title: 'x'}, y: {title: 'y'}, regions: flowRegions, items: [{label: 'P', at: [0.5, 0.5]}]}));
  assert.equal(f.regions.length, 2);
  const [px, py] = f.regions[0]!.points[2]!; // [0.75, 1]: three quarters across, at the top of the plot
  near(px, f.plot.x + 0.75 * f.plot.w);
  near(py, f.plot.y);
  assert.ok(f.texts.some(t => t.text === 'フロー' && t.bold) && f.texts.some(t => t.text === '挑戦とスキルが釣り合う'));
  const r = await figure(quadrant.preset('positioning', {x: {title: 'x', reversed: true}, y: {title: 'y'}, regions: flowRegions}));
  near(r.regions[0]!.points[2]![0], r.plot.x + 0.25 * r.plot.w); // high x is on the left
  const {svg} = await renderDiagram(diagram({theme: 'blue'}).add(quadrant.preset('positioning', {x: {title: 'x'}, y: {title: 'y'}, regions: flowRegions})), {name: 'q.svg', budget: 'cacheOnly'});
  assert.ok(svg.includes('<polygon'));
});

test('regions: items keep clear of a region caption, and an empty cell is not reported (the regions are the classes)', async () => {
  const f = await figure(quadrant.preset('positioning', {x: {title: 'x'}, y: {title: 'y'}, regions: flowRegions, items: [{label: '近い点', at: [0.62, 0.4]}]}));
  assert.deepEqual(f.emptyCells, []);
  const cap = f.labelBoxes.find(b => b.kind === 'caption' && b.label.includes('フロー'));
  const dot = f.bubbles[0]!;
  assert.ok(cap && Math.hypot(dot.x - Math.max(cap.x, Math.min(dot.x, cap.x + cap.w)), dot.y - Math.max(cap.y, Math.min(dot.y, cap.y + cap.h))) >= dot.cr);
});

test('regions: need crosshair, cells without captions, a title, 3+ corners in 0..1', () => {
  const base = {x: {title: 'x'}, y: {title: 'y'}};
  assert.throws(() => quadrant({...base, regions: flowRegions}), /crosshair: true/);
  assert.throws(() => quadrant({...base, preset: 'bcg', crosshair: true, regions: flowRegions}), /no title \/ note/);
  assert.throws(() => quadrant.preset('positioning', {...base, regions: [{title: '', points: [[0, 0], [1, 0], [1, 1]]}]}), /needs a title/);
  assert.throws(() => quadrant.preset('positioning', {...base, regions: [{title: 'a', points: [[0, 0], [1, 0]]}]}), /at least 3 corners/);
  assert.throws(() => quadrant.preset('positioning', {...base, regions: [{title: 'a', points: [[0, 0], [1, 0], [2, 1]]}]}), /from 0 to 1/);
  assert.throws(() => quadrant.preset('positioning', {...base, regions: [{title: 'a', points: [[0, 0], [1, 0], [1, 1]], at: [3, 0]}]}), /at must be/);
});
