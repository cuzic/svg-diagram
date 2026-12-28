import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, compare, diagram, harvey, heatmap} from '../lib/dsl.ts';
import {compareAlt, compareTexts, layoutCompare, resolveCompare} from '../lib/charts-compare.ts';
import {comparePart} from '../lib/spec-parts/selective/compare.ts';
import {compareBand} from '../lib/charts-dsl.ts';
import {layoutHarvey, resolveHarvey} from '../lib/charts-harvey.ts';
import {layoutRatingTable} from '../lib/charts-rating-table.ts';
import type {ChartGeom} from '../lib/charts-base.ts';
import type {LaidOutChart} from '../lib/charts.ts';
import {renderDiagram} from '../lib/dsl.ts';
import type {Diagram} from '../lib/types/index.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {chartTableOf} from '../lib/pptx/chart-table.ts';
import {must} from '../lib/must.ts';

test.after(() => closeMeasurer());

const chartOf = async (band: unknown, width?: number): Promise<{chart: LaidOutChart; problems: string[]}> => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', ...(width ? {width} : {})}).add(band as never));
  return {chart: laidOut.laidOut.find(b => b.type === 'chart') as LaidOutChart, problems: verdict.problems};
};
const textOf = (c: LaidOutChart, s: string) => c.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === s)!;
const dashes = (c: LaidOutChart) => c.items.flatMap(i => i.k === 'path' && i.dash ? [i.d.match(/^M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)$/)!.slice(1).map(Number) as [number, number, number, number]] : []);

test('compare(): a dashed line splits each cell, the mark centred on its left and the note on its right', async () => {
  const {chart, problems} = await chartOf(compare(['コスト', '拡張性'], ['案A', '案B'], [[['○', '既存設備を流用できる'], ['△', '追加ライセンスが必要になるので少し費用がかかります']], [['×', '不可'], ['best', '自由に拡張できる']]], {corner: '比較軸'}));
  assert.deepEqual(problems, []);
  const ds = dashes(chart);
  assert.equal(ds.length, 4, 'one dashed line per cell');
  for (const [x1, , x2] of ds) assert.equal(x1, x2, 'the line is vertical');
  const [[lineX, top, , bottom]] = ds as [[number, number, number, number]];
  const left = lineX - 36; // the mark column is 36px wide at the note size
  const mark = textOf(chart, '○'), note = textOf(chart, '既存設備を流用できる');
  assert.equal(mark.anchor, 'middle');
  assert.ok(Math.abs(mark.x - (left + lineX) / 2) <= 0.5, 'the mark is centred between the column edge and the dashed line');
  assert.ok(Math.abs(mark.y - mark.size * 0.36 - (top + bottom) / 2) <= 1, 'the mark is centred on the height of the line');
  assert.ok(note.anchor === 'start' && note.x > lineX, 'the note is right of the line');
  assert.ok(textOf(chart, '比較軸') && textOf(chart, '◎').bold && textOf(chart, '×').fill === 'danger');
});

test('compare(): a long note wraps and makes its row taller, and the mark stays in the middle of the row', async () => {
  const {chart, problems} = await chartOf(compare(['a', 'b'], ['X', 'Y', 'Z'], [[['○', 'とても長い説明文がここに入っていて、列の幅には一行で収まらないので折り返します'], null, ['△', '短い']], [['×', '短い'], ['○', '短い'], null]]), 800);
  assert.deepEqual(problems, []);
  const ds = dashes(chart), [, top, , bottom] = ds[0]!, [, top2, , bottom2] = ds[1]!;
  assert.equal(top, top2);
  assert.ok(bottom === bottom2 && bottom - top > 2 * textOf(chart, '○').size, 'the whole row grows');
  const m = textOf(chart, '△');
  assert.ok(Math.abs(m.y - m.size * 0.36 - (top + bottom) / 2) <= 1);
  assert.equal(chart.items.filter(i => i.k === 'text' && i.s === '—').length, 2, 'a null cell is a dash');
  assert.equal(ds.length, 4, 'and has no dashed line');
  for (const b of chart.boxes) assert.ok(b.x + b.w <= chart.x + chart.w + 0.5, `${b.label} stays inside`);
  for (const [x] of ds) for (const b of chart.boxes) assert.ok(b.x + b.w <= x || b.x >= x || b.y + b.h <= ds[0]![1], `${b.label} does not cross a dashed line`);
});

test('compare(): the description lists every rating and its reason; marks may be written by name', () => {
  const s = resolveCompare(['a'], ['X', 'Y'], [[['ok', '良い'], null]]);
  assert.equal(compareAlt(s), '比較表: a: X ○ 良い、Y 未評価');
  assert.ok(compareTexts(s).some(([t]) => t === '良い'));
  assert.equal(compareBand(['a'], ['X'], [[['○', '良い']]], {alt: '説明'}).alt, '説明');
});

test("compare(): ['-', note] is a note with no mark: no glyph, no dashed line, the note across the whole cell (ADR 0088 U3)", async () => {
  const {chart, problems} = await chartOf(compare(['Where it runs', 'Latency'], ['Option X', 'Option Y'], [
    [['-', 'managed service'], ['-', 'self-hosted']],
    [['◎', 'low'], ['△', 'high']],
  ]));
  assert.deepEqual(problems, []);
  assert.equal(dashes(chart).length, 2, 'only the rated cells have a dashed line');
  const managed = textOf(chart, 'managed service'), low = textOf(chart, 'low');
  assert.ok(managed.x < low.x, 'the note-only note starts left of a rated note in its column');
  const only = await chartOf(compare(['Where it runs'], ['Option X'], [[['-', 'managed service']]]));
  assert.deepEqual(only.problems, []);
  assert.ok(!only.chart.items.some(i => i.k === 'text' && ['◎', '○', '△', '×'].includes(i.s)), 'no mark glyph');
  assert.equal(dashes(only.chart).length, 0, 'no dashed line');
});

test('compare(): a note-only cell wraps at the full cell width (ADR 0088 U3)', () => {
  const note = 'ab cd ef gh ij kl mn op qr st uv wx yz 0123456789 AB'; // 52 chars: 2 lines rated, 1 line full-width
  const rated = layoutCompare(resolveCompare(['r'], ['X'], [[['○', note]]]), geom);
  const plain = layoutCompare(resolveCompare(['r'], ['X'], [[['-', note]]]), geom);
  const linesOf = (part: typeof rated) => part.items.filter((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.anchor === 'start' && i.s !== 'r');
  assert.ok(linesOf(plain).length < linesOf(rated).length, 'full width fits more per line');
  assert.equal(rated.items.filter(i => i.k === 'path' && i.dash).length, 1);
  assert.equal(plain.items.filter(i => i.k === 'path' && i.dash).length, 0);
  // pin the geometry with single-letter words (a break every 16px, so any wider wrap moves them)
  const fine = {...geom, widthOf: ((s: string) => [...s].length * 8) as unknown as ChartGeom['widthOf']};
  const salad = layoutCompare(resolveCompare(['r'], ['X', 'Y'], [[['-', 'a '.repeat(40).trim()], null]]), fine);
  const segs = (part: typeof rated) => part.items.flatMap(i => i.k === 'path' && !i.dash ? [...i.d.matchAll(/^M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)$/g)].map(m => m.slice(1).map(Number) as [number, number, number, number]) : []);
  const rules = segs(salad).filter(([x1, , x2]) => x1 === x2).map(([x]) => x as number).sort((a, b) => a - b);
  const colW = rules[1]! - rules[0]!;
  const wide = (s: string) => fine.widthOf(s, 14, 400, 'sans' as never);
  const ls = linesOf(salad);
  assert.deepEqual(ls.map(l => l.s), ['a '.repeat(23).trim(), 'a '.repeat(17).trim()]);
  for (const l of ls) {
    assert.ok(Math.abs(l.x - (rules[0]! + 8)) <= 0.5, `line starts at the column padding: ${l.x}`);
    assert.ok(wide(l.s) <= colW - 16 + 0.5, 'line fits the full width');
    assert.equal(l.fill, 'text');
  }
  // first and last baselines are symmetric about the row centre, like a rated note
  const horizontals = segs(salad).filter(([, y1, , y2]) => y1 === y2).map(([, y]) => y as number).sort((a, b) => a - b);
  const top = horizontals[0]!, bottom = horizontals[horizontals.length - 1]!;
  const first = ls[0]!, last = ls[ls.length - 1]!;
  assert.ok(Math.abs((first.y + last.y) / 2 - first.size * 0.36 - (top + bottom) / 2) <= 1, 'first and last baselines are symmetric about the row centre');
});

test("compare(): a note-only cell has no mark in the description or the measured texts (ADR 0088 U3)", () => {
  const s = resolveCompare(['Where it runs'], ['Option X', 'Option Y'], [[['-', 'managed service'], null]]);
  assert.equal(compareAlt(s), '比較表: Where it runs: Option X managed service、Option Y 未評価');
  assert.ok(!compareTexts(s).some(([t]) => ['◎', '○', '△', '×'].includes(t)));
  assert.ok(compareTexts(s).some(([t]) => t === 'managed service'));
});

test('compare(): ragged tables, bad marks and tables that cannot fit are refused with a reason', async () => {
  assert.throws(() => compare(['a', 'b'], ['x'], [[['○', 'n']]]), /needs 2 rows/);
  assert.throws(() => compare(['a'], ['x', 'y'], [[['○', 'n']]]), /needs 2 cells/);
  assert.throws(() => compare(['a'], ['x'], [[['?' as never, 'n']]]), /compare\(\).*has mark "\?"/);
  assert.throws(() => compare(['a'], ['x'], [[['?' as never, 'n']]]), (e: Error) => !e.message.includes("['-', note]"));
  assert.throws(() => compare(['a'], ['x'], [[['' as never, 'n']]]), /has no mark/);
  assert.throws(() => compare(['a'], ['x'], [[['' as never, 'n']]]), /\['-', note\] for a note with no mark/);
  assert.throws(() => compare(['a'], ['x'], [[[null as never, 'n']]]), /\['-', note\] for a note with no mark/);
  assert.throws(() => compare(['a'], ['x'], [[['—' as never, 'n']]]), /\['-', note\] for a note with no mark/);
  assert.throws(() => compare(['a'], ['x'], [[['ー' as never, 'n']]]), /\['-', note\] for a note with no mark/);
  assert.throws(() => compare(['a'], ['x'], [[['○', '']]]), /note/);
  assert.throws(() => compare(['a'], ['x'], [[['-', '']]]), /説明が空。未評価なら null/);
  assert.throws(() => compare(['a'], ['x'], [[['-', '  ']]]), /説明が空。未評価なら null/);
  assert.throws(() => compare(['a'], ['x'], [[['-', 3 as never]]]), /must be a non-empty string/);
  assert.throws(() => compare(['a'], ['x'], [['○' as never]]), /\[mark, note\]/);
  assert.throws(() => compare(['a', 'a'], ['x'], [[null], [null]]), /unique/);
  await assert.rejects(chartOf(compare(['a'], ['1', '2', '3', '4', '5', '6'], [[null, null, null, null, null, null]], {width: 300})), /do not fit/);
  await assert.rejects(chartOf(compare(['a'], ['x'], [[['○', 'n']]], {height: 10})), /too small/);
});

const geom: ChartGeom = {x: 0, y: 0, w: 800, size: 14, widthOf: (s: string) => [...s].length * 14, wrap: 'char'} as ChartGeom;

test('layoutRatingTable(): a ruled table splits the cell and tints the header; a plain one centres the rating in the column', () => {
  const t = {rows: ['r'], cols: ['A', 'B'], corner: '', cells: [[{rating: 1, note: 'n'}, null]]};
  const drawn: number[] = [];
  const look = {who: 'x', ratingW: 40, ratingH: 40, draw: (_c: unknown, cx: number) => { drawn.push(cx); }};
  const ruled = layoutRatingTable({...t, ruled: true}, look, geom), plain = layoutRatingTable({...t, ruled: false}, look, geom);
  const colW = (800 - (14 + 16)) / 2, left = 14 + 16;
  assert.deepEqual(drawn, [left + 20, left + colW / 2]);
  assert.equal(ruled.items.filter(i => i.k === 'path' && i.dash).length, 1);
  assert.ok(ruled.items.some(i => i.k === 'rect' && i.fill === 'accent'));
  assert.equal(plain.items.filter(i => i.k === 'path' && i.dash).length, 0);
  assert.ok(!plain.items.some(i => i.k === 'text' && i.s === 'n'), 'a plain table has no room for notes');
  assert.ok(!plain.items.some(i => i.k === 'rect'));
});

test('layoutCompare(): needs a mark column and room for the note in every option', () => {
  const part = layoutCompare(resolveCompare(['r'], ['A'], [[['△', 'n']]]), geom);
  assert.ok(part.items.some(i => i.k === 'text' && i.s === '△' && i.anchor === 'middle'));
  assert.throws(() => layoutCompare(resolveCompare(['r'], ['A', 'B', 'C', 'D'], [[null, null, null, null]]), {...geom, w: 300}), /do not fit/);
});

test('compare(): a long row header keeps its padding from the first column rule (C1)', () => {
  // bold text is wider than regular text, as in a real font; the row headers are drawn bold
  const widthOf = ((s: string, size: number, weight: number) => [...s].length * size * (weight >= 700 ? 0.62 : 0.55)) as unknown as ChartGeom['widthOf'];
  const names = ['Cloud Native Platform', 'Managed Database Service'], cell = ['○', 'ok'] as const;
  for (const w of [640, 800, 1000]) {
    const part = layoutCompare(resolveCompare(names, ['A', 'B', 'C', 'D'], names.map(() => [cell, cell, cell, cell]), {corner: 'Axis'}), {...geom, w, widthOf});
    const rules = part.items.flatMap(i => i.k === 'path' && !i.dash ? [...i.d.matchAll(/^M([\d.]+),[\d.]+ L([\d.]+),[\d.]+$/g)].filter(m => m[1] === m[2]).map(m => Number(m[1])) : []);
    const ruleX = Math.min(...rules);
    const heads = part.items.filter((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.anchor === 'start' && i.x < ruleX);
    assert.ok(heads.length >= 3, 'corner and both row names');
    for (const h of heads) {
      const right = h.x + widthOf(h.s, h.size, h.bold ? 700 : 400, '' as never);
      assert.ok(right + 8 <= ruleX + 0.5, `"${h.s}" ends at ${right}, rule at ${ruleX} (width ${w})`);
    }
  }
});

test('compare(): too many columns says how to fix it (C2)', () => {
  const cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  assert.throws(() => resolveCompare(['r'], cols, [cols.map(() => null)]), /7 columns is over the limit of 6.*transpose.*split into two figures/);
});

test('compare(): more than 6 columns and rows advises only splitting (m2)', () => {
  const cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G'], rows = ['1', '2', '3', '4', '5', '6', '7'];
  assert.throws(() => resolveCompare(rows, cols, rows.map(() => cols.map(() => null))), (e: Error) => /split into two figures/.test(e.message) && !/transpose/.test(e.message));
});

test('compare(): the spec schema tells how to fix too many columns (m2)', () => {
  const cols = (comparePart.schema as {properties: {cols: {description: string}}}).properties.cols;
  assert.match(cols.description, /transpose|as rows/);
});

test('compare(): narrow figures still draw a long single-word row name, and column heads keep their padding (M1, m1)', () => {
  const widthOf = ((s: string, size: number, weight: number) => [...s].length * size * (weight >= 700 ? 0.62 : 0.55)) as unknown as ChartGeom['widthOf'];
  const cell = ['○', 'ok'] as const, rows = ['Internationalizations', 'Telecommunications Infrastructure'];
  for (const w of [640, 720]) {
    const part = layoutCompare(resolveCompare(rows, ['Alpha', 'Beta', 'Gamma', 'Delta'], rows.map(() => [cell, cell, cell, cell])), {...geom, w, widthOf});
    const rules = part.items.flatMap(i => i.k === 'path' && !i.dash ? [...i.d.matchAll(/^M([\d.]+),[\d.]+ L([\d.]+),[\d.]+$/g)].filter(m => m[1] === m[2]).map(m => Number(m[1])) : []).sort((a, b) => a - b);
    const ruleX = rules[0]!;
    for (const h of part.items.filter((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.anchor === 'start' && i.x < ruleX)) assert.ok(h.x + widthOf(h.s, h.size, h.bold ? 700 : 400, '' as never) + 8 <= ruleX + 0.5, `"${h.s}" at width ${w}`);
    for (const h of part.items.filter((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.anchor === 'middle' && i.s === 'Alpha')) {
      const half = widthOf(h.s, h.size, 700, '' as never) / 2, colW = rules[1]! - rules[0]!;
      assert.ok(colW / 2 - half >= 8 - 0.5, `column head padding at width ${w}`);
    }
  }
});

test('compare(): a long single-word column head still draws in a 6-column table, with 8px padding when it fits (round 2 M1)', () => {
  const widthOf = ((s: string, size: number, weight: number) => [...s].length * size * (weight >= 700 ? 0.62 : 0.55)) as unknown as ChartGeom['widthOf'];
  const cell = ['○', 'ok'] as const, cols = ['Observability', 'B', 'C', 'D', 'E', 'F'];
  for (const w of [800, 960]) {
    const part = layoutCompare(resolveCompare(['Cost', 'Price'], cols, [cols.map(() => cell), cols.map(() => cell)]), {...geom, w, widthOf});
    const rules = part.items.flatMap(i => i.k === 'path' && !i.dash ? [...i.d.matchAll(/^M([\d.]+),[\d.]+ L([\d.]+),[\d.]+$/g)].filter(m => m[1] === m[2]).map(m => Number(m[1])) : []).sort((a, b) => a - b);
    const head = part.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === 'Observability')!;
    const gap = (rules[1]! - rules[0]!) / 2 - widthOf(head.s, head.size, 700, '' as never) / 2;
    assert.ok(gap >= 2 - 0.5, `the head stays inside its column at width ${w} (gap ${gap})`);
    const short = part.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === 'B')!;
    assert.ok((rules[1]! - rules[0]!) / 2 - widthOf('B', short.size, 700, '' as never) / 2 >= 8);
  }
});

test('compare(): more than 20 columns advises only splitting, as a transpose would exceed 20 rows (ADR 0088 U8)', () => {
  const cols = Array.from({length: 21}, (_, i) => `c${i}`);
  assert.throws(() => resolveCompare(['a', 'b', 'c'], cols, [0, 1, 2].map(() => cols.map(() => null))), (e: Error) => /split into two figures/.test(e.message) && !/transpose/.test(e.message));
});

test('compare(): 20 rows pass and 21 rows fail with the new message (ADR 0088 U8)', () => {
  const rows20 = Array.from({length: 20}, (_, i) => `r${i}`);
  assert.equal(resolveCompare(rows20, ['X', 'Y'], rows20.map(() => [['○', 'fine'] as const, null])).rows.length, 20);
  const rows21 = Array.from({length: 21}, (_, i) => `r${i}`);
  assert.throws(() => resolveCompare(rows21, ['X', 'Y'], rows21.map(() => [['○', 'fine'] as const, null])), /21 rows is over the limit of 20/);
});

test('compare(): 13 columns advise a transpose now that rows go to 20 (ADR 0088 U8)', () => {
  const cols = Array.from({length: 13}, (_, i) => `c${i}`);
  assert.throws(() => resolveCompare(['a', 'b', 'c'], cols, [0, 1, 2].map(() => cols.map(() => null))), /transpose/);
});

test('compare(): a spec allows 20 rows and refuses 21 rows and 21 cell rows (ADR 0088 U8)', () => {
  const rows20 = Array.from({length: 20}, (_, i) => `r${i}`);
  const cells20 = rows20.map(() => [{mark: '○', note: 'fine'}, {mark: '△', note: 'costly'}]);
  assert.deepEqual(validateSpec({version: 1, title: 't', parts: [{type: 'compare', rows: rows20, cols: ['X', 'Y'], cells: cells20}]}), []);
  const rows21 = Array.from({length: 21}, (_, i) => `r${i}`);
  const cells21 = rows21.map(() => [{mark: '○', note: 'fine'}, {mark: '△', note: 'costly'}]);
  assert.deepEqual(validateSpec({version: 1, title: 't', parts: [{type: 'compare', rows: rows21, cols: ['X', 'Y'], cells: cells21}]}).map(i => `${i.path}: ${i.message}`),
    ['parts[0].rows: has 21 items; the limit is 20', 'parts[0].cells: has 21 items; the limit is 20']);
});

test('compare(): 20 rows lay out taller with no strict findings, and the highlight badge still draws (ADR 0088 U8)', async () => {
  const rows = (n: number) => Array.from({length: n}, (_, i) => `r${i}`);
  const cells = (n: number) => rows(n).map(() => [['○', 'fine'] as const, ['△', 'costly'] as const]);
  const short = await chartOf(compare(rows(10), ['X', 'Y'], cells(10)));
  const tall = await chartOf(compare(rows(20), ['X', 'Y'], cells(20)));
  assert.deepEqual([short.problems, tall.problems], [[], []]);
  assert.ok(tall.chart.h > short.chart.h, 'twice the rows draws taller');
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(compare(rows(20), ['X', 'Y'], cells(20))));
  assert.deepEqual(verdict.findings, []);
  const hl = await chartOf(compare(rows(20), ['X', 'Y'], cells(20), {highlight: ['Y']}));
  assert.deepEqual(hl.problems, []);
  assert.equal(textOf(hl.chart, '推奨').fill, 'bg');
});

test("compare(): a spec {mark: '-', note} draws the same SVG as ['-', note] (ADR 0088 U3)", async () => {
  const part = {type: 'compare', rows: ['Where it runs', 'Latency'], cols: ['Option X', 'Option Y'], cells: [[{mark: '-', note: 'managed service'}, {mark: '-', note: 'self-hosted'}], [{mark: '◎', note: 'low'}, {mark: '△', note: 'high'}]]};
  const spec = {version: 1, title: 't', parts: [part]};
  assert.deepEqual(validateSpec(spec), []);
  const svgOf = async (d: Diagram) => (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).svg;
  const dsl = diagram({theme: 'blue', title: 't'}).add(compare(['Where it runs', 'Latency'], ['Option X', 'Option Y'], [[['-', 'managed service'], ['-', 'self-hosted']], [['◎', 'low'], ['△', 'high']]]));
  assert.equal(await svgOf(specToDiagram(spec)), await svgOf(dsl));
});

test("compare(): a spec {mark: '-'} without a note is still unrated, and an empty note is an error (ADR 0088 U3)", async () => {
  const cells = [[{mark: '-', note: 'managed service'}, {mark: '-'}]];
  assert.deepEqual(validateSpec({version: 1, title: 't', parts: [{type: 'compare', rows: ['r'], cols: ['X', 'Y'], cells}]}), []);
  const svgOf = async (d: Diagram) => (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).svg;
  const spec = {version: 1, title: 't', parts: [{type: 'compare', rows: ['r'], cols: ['X', 'Y'], cells}]};
  const dsl = diagram({theme: 'blue', title: 't'}).add(compare(['r'], ['X', 'Y'], [[['-', 'managed service'], null]]));
  assert.equal(await svgOf(specToDiagram(spec)), await svgOf(dsl));
  const bad = validateSpec({version: 1, title: 't', parts: [{type: 'compare', rows: ['r'], cols: ['X'], cells: [[{mark: '-', note: ''}]]}]});
  assert.equal(bad.length, 1);
  assert.equal(bad[0]!.path, 'parts[0].cells[0][0].note');
  const unrated = validateSpec({version: 1, title: 't', parts: [{type: 'compare', rows: ['r'], cols: ['X'], cells: [[{mark: '◎'}]]}]});
  assert.deepEqual(unrated.map(i => i.path), ['parts[0].cells[0][0].note']);
  assert.match(unrated[0]!.message, /every rating says why.*matrix/);
});

test('compare(): highlight frames the column like harvey and pins a 推奨 badge under its head (ADR 0088 U7)', async () => {
  const {chart, problems} = await chartOf(compare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y']}));
  assert.deepEqual(problems, []);
  const box = chart.items.find((i): i is Extract<typeof i, {k: 'rect'}> => i.k === 'rect' && i.op === 0.08)!;
  assert.deepEqual([box.fill, box.stroke, box.sw], ['accent', 'accent', 2]);
  const badge = textOf(chart, '推奨');
  assert.equal(badge.fill, 'bg');
  assert.ok(badge.bold);
  assert.ok(badge.y > textOf(chart, 'Y').y, 'the badge is under the column name');
  assert.ok(badge.y < textOf(chart, 'r').y, 'the badge is above the body');
  const pill = chart.items.find((i): i is Extract<typeof i, {k: 'path'}> => i.k === 'path' && i.d.includes('A'));
  assert.equal(pill?.fill, 'accent');
  const hp = layoutHarvey(resolveHarvey(['r'], ['X', 'Y'], [[1, 2]], {highlight: ['Y']}), geom);
  const hbox = hp.items.find((i): i is Extract<typeof i, {k: 'rect'}> => i.k === 'rect' && i.op === 0.08)!;
  assert.deepEqual([hbox.fill, hbox.stroke, hbox.sw, hbox.op], [box.fill, box.stroke, box.sw, box.op]);
  const plain = layoutCompare(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]]), geom);
  const hl = layoutCompare(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y']}), geom);
  const bodyT = (part: typeof plain) => Math.min(...part.items.flatMap(i => i.k === 'path' && !i.dash ? [...i.d.matchAll(/^M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)$/g)].filter(m => m[2] === m[4] && Number(m[3]) - Number(m[1]) > 700).map(m => Number(m[2])) : []));
  assert.equal(bodyT(hl) - bodyT(plain), 22, 'the header grows by one line plus the badge gaps');
  const gpill = hl.items.find((i): i is Extract<typeof i, {k: 'path'}> => i.k === 'path' && i.d.includes('A'))!;
  const pillTop = Number(gpill.d.match(/^M[\d.]+,([\d.]+)/)![1]);
  const pillBottom = Number(gpill.d.match(/A[\d.]+,[\d.]+ 0 0 1 [\d.]+,([\d.]+)H/)![1]);
  assert.ok(Math.abs(pillTop - (bodyT(hl) - 20)) <= 0.5, 'pill clears the names above');
  assert.ok(Math.abs(pillBottom - (bodyT(hl) - 2)) <= 0.5, 'pill clears the body rule below');
  const badgeTx = hl.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === '推奨')!;
  const nameY = hl.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === 'Y')!;
  assert.ok(Math.abs(badgeTx.x - nameY.x) <= 0.5, 'badge centres on the column');
  assert.ok(!('op' in gpill), 'pill stays opaque');
  // the label's text box stays inside the pill: the unmeasured model of lib/font-box.ts (0.88/0.24em covers
  // CJK ink and Latin descenders; the hExtents/win ascent is a line-box maximum no pill holds)
  const ascent = Math.round(geom.size * 0.88), descent = Math.round(geom.size * 0.24);
  const boxInPill = (part: typeof hl, label: string) => {
    const tx = part.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === label)!;
    const pl = part.items.find((i): i is Extract<typeof i, {k: 'path'}> => i.k === 'path' && i.d.includes('A'))!;
    const top = Number(pl.d.match(/^M[\d.]+,([\d.]+)/)![1]);
    const bottom = Number(pl.d.match(/A[\d.]+,[\d.]+ 0 0 1 [\d.]+,([\d.]+)H/)![1]);
    assert.ok(tx.y - ascent >= top - 0.5, `${label}: text box top stays in the pill`);
    assert.ok(tx.y + descent <= bottom + 0.5, `${label}: text box bottom stays in the pill`);
  };
  boxInPill(hl, '推奨');
  boxInPill(layoutCompare(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y'], highlightLabel: 'Typing'}), geom), 'Typing');
  const headY = (part: typeof plain) => part.items.find((i): i is Extract<typeof i, {k: 'text'}> => i.k === 'text' && i.s === 'Y')!.y;
  assert.equal(headY(hl), headY(plain), 'column names keep their baselines');
  assert.ok(compareTexts(resolveCompare(['r'], ['X'], [[['○', 'a']]], {highlight: ['X']})).some(([t, w]) => t === '推奨' && w === 700));
  assert.equal(
    compareAlt(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y']})),
    '比較表: r: X ○ a、Y × b（推奨: Y）');
  assert.equal(
    compareAlt(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['X', 'Y'], highlightLabel: 'Best'})),
    '比較表: r: X ○ a、Y × b（Best: X、Y）');
  assert.equal(
    compareAlt(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y', 'X', 'Y']})),
    '比較表: r: X ○ a、Y × b（推奨: X、Y）');
});

test('compare(): highlightLabel replaces the badge; bad labels and columns are refused (ADR 0088 U7)', async () => {
  const {chart, problems} = await chartOf(compare(['r'], ['X'], [[['○', 'a']]], {highlight: ['X'], highlightLabel: 'Best'}));
  assert.deepEqual(problems, []);
  assert.ok(textOf(chart, 'Best'));
  assert.throws(() => compare(['r'], ['X'], [[['○', 'a']]], {highlight: ['X'], highlightLabel: 'ABCDEFG'}), /6 or fewer/);
  assert.throws(() => compare(['r'], ['X'], [[['○', 'a']]], {highlight: ['X'], highlightLabel: ''}), /non-empty string/);
  assert.throws(() => compare(['r'], ['X'], [[['○', 'a']]], {highlightLabel: 'Best'}), /needs highlight/);
  assert.throws(() => compare(['r'], ['X'], [[['○', 'a']]], {highlight: ['Z']}), /not a column name/);
  const narrow = {...geom, w: 260};
  assert.throws(() => layoutCompare(resolveCompare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y'], highlightLabel: '六文字の札だ'}), narrow), /highlightLabel が列の幅に入らない/);
});

test('compare(): a spec highlight draws the same SVG, and bad highlights are issues (ADR 0088 U7)', async () => {
  const part = {type: 'compare', rows: ['r'], cols: ['X', 'Y'], cells: [[{mark: '○', note: 'a'}, {mark: '×', note: 'b'}]], highlight: ['Y'], highlightLabel: 'Best'};
  assert.deepEqual(validateSpec({version: 1, title: 't', parts: [part]}), []);
  const svgOf = async (d: Diagram) => (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).svg;
  const dsl = diagram({theme: 'blue', title: 't'}).add(compare(['r'], ['X', 'Y'], [[['○', 'a'], ['×', 'b']]], {highlight: ['Y'], highlightLabel: 'Best'}));
  assert.equal(await svgOf(specToDiagram({version: 1, title: 't', parts: [part]})), await svgOf(dsl));
  const unknown = validateSpec({version: 1, title: 't', parts: [{...part, highlight: ['Z']}]});
  assert.deepEqual(unknown.map(i => `${i.path}: ${i.message}`), ['parts[0].highlight[0]: "Z" is not a column (known: X, Y)']);
  const nolight = {type: 'compare', rows: ['r'], cols: ['X', 'Y'], cells: [[{mark: '○', note: 'a'}, {mark: '×', note: 'b'}]], highlightLabel: 'Best'};
  assert.deepEqual(validateSpec({version: 1, title: 't', parts: [nolight]}).map(i => `${i.path}: ${i.message}`), ['parts[0].highlightLabel: needs highlight (name a recommended column)']);
  assert.ok(validateSpec({version: 1, title: 't', parts: [{...part, highlightLabel: 'ABCDEFG'}]}).length > 0);
  assert.ok(validateSpec({version: 1, title: 't', parts: [{...part, highlight: ['X', 'Y', 'X', 'Y']}]}).length > 0);
});

test('compare(): transpose draws the options down the side and the criteria across the top; the cells are written the same way', async () => {
  const cells = [[['○', '既存設備'], ['×', '初期投資']], [['-', '一部のみ'], null]] as const;
  const s = resolveCompare(['コスト', '拡張性'], ['案A', '案B'], cells, {transpose: true, corner: '案'});
  assert.deepEqual([s.rows, s.cols, s.corner], [['案A', '案B'], ['コスト', '拡張性'], '案']);
  assert.deepEqual(s.cells, [[{mark: 'ok', note: '既存設備'}, {mark: null, note: '一部のみ'}], [{mark: 'ng', note: '初期投資'}, null]]);
  assert.equal(compareAlt(s), '比較表: 案A: コスト ○ 既存設備、拡張性 一部のみ / 案B: コスト × 初期投資、拡張性 未評価');
  const {chart, problems} = await chartOf(compare(['コスト', '拡張性'], ['案A', '案B'], cells, {transpose: true}));
  assert.deepEqual(problems, []);
  assert.ok(textOf(chart, '案A').y > textOf(chart, 'コスト').y + 1, 'an option is a row name, under the criteria heads');
  assert.ok(textOf(chart, '案B').y > textOf(chart, '案A').y + 1, 'the options are stacked');
  assert.ok(Math.abs(textOf(chart, 'コスト').y - textOf(chart, '拡張性').y) < 1 && textOf(chart, '拡張性').x > textOf(chart, 'コスト').x, 'the criteria run across the top');
});

test('compare(): transposed, the limits count the table as drawn (6 criteria, 20 options), and highlight is refused', () => {
  const opts = Array.from({length: 10}, (_, i) => `o${i}`), crit = ['a', 'b', 'c'];
  assert.equal(resolveCompare(crit, opts, crit.map(() => opts.map(() => null)), {transpose: true}).rows.length, 10, '10 options pass as rows');
  const crit7 = ['1', '2', '3', '4', '5', '6', '7'];
  assert.throws(() => resolveCompare(crit7, ['X'], crit7.map(() => [null]), {transpose: true}), /7 criteria are over the limit of 6 columns when transposed.*drop transpose/);
  const opts21 = Array.from({length: 21}, (_, i) => `o${i}`);
  assert.throws(() => resolveCompare(['a'], opts21, [opts21.map(() => null)], {transpose: true}), /21 options are over the limit of 20 rows/);
  assert.throws(() => resolveCompare(['a'], ['X', 'Y'], [[null, null]], {transpose: true, highlight: ['X']}), /cannot be used with transpose/);
});

test('compare(): a spec with transpose draws the same SVG as the DSL, and its limits are checked at their place', async () => {
  const opts = Array.from({length: 8}, (_, i) => `o${i}`), rows = ['a', 'b'];
  const cells = rows.map(() => opts.map(() => ({mark: '○', note: 'ok'})));
  const spec = {version: 1, title: 't', parts: [{type: 'compare', rows, cols: opts, cells, transpose: true}]};
  assert.deepEqual(validateSpec(spec), []);
  const svgOf = async (d: Diagram) => (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).svg;
  const dsl = diagram({theme: 'blue', title: 't'}).add(compare(rows, opts, rows.map(() => opts.map(() => ['○', 'ok'] as const)), {transpose: true}));
  assert.equal(await svgOf(specToDiagram(spec)), await svgOf(dsl));
  const msgs = (part: object) => validateSpec({version: 1, title: 't', parts: [{type: 'compare', ...part}]}).map(i => `${i.path}: ${i.message}`);
  assert.deepEqual(msgs({rows, cols: opts, cells}), ['parts[0].cols: has 8 options; at most 6: set transpose (the options as rows), or split into two figures']);
  const r7 = ['1', '2', '3', '4', '5', '6', '7'];
  assert.deepEqual(msgs({rows: r7, cols: ['X'], cells: r7.map(() => [{mark: '○', note: 'ok'}]), transpose: true}), ['parts[0].rows: has 7 criteria; transposed they are the columns, at most 6: drop transpose, or split into two figures']);
  assert.deepEqual(msgs({rows: ['a'], cols: ['X'], cells: [[{mark: '○', note: 'ok'}]], transpose: true, highlight: ['X']}), ['parts[0].highlight: marks a column, so it cannot be used with transpose']);
});

test('compare(): transposing a table that is not square moves every cell to the place of its option and criterion (review m3a)', () => {
  const cells = [[['◎', 'a1'], ['○', 'a2'], null], [['×', 'b1'], ['-', 'b2'], ['△', 'b3']]] as const;
  const s = resolveCompare(['a', 'b'], ['X', 'Y', 'Z'], cells, {transpose: true});
  assert.deepEqual([s.rows, s.cols, s.transposed], [['X', 'Y', 'Z'], ['a', 'b'], true]);
  assert.deepEqual(s.cells, [
    [{mark: 'best', note: 'a1'}, {mark: 'ng', note: 'b1'}],
    [{mark: 'ok', note: 'a2'}, {mark: null, note: 'b2'}],
    [null, {mark: 'mid', note: 'b3'}],
  ]);
  assert.equal(resolveCompare(['a', 'b'], ['X', 'Y', 'Z'], cells).transposed, undefined, 'only a transposed spec says so');
});

test('chartTableOf: a transposed compare table has the options as its rows and the criteria as its head (review m3b)', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue'}).add(compare(['価格', '機能'], ['A 社', 'B 社', 'C 社'], [[['◎', '安い'], ['○', '普通'], ['×', '高い']], [['△', '少ない'], null, ['-', '説明だけ']]], {transpose: true, corner: '会社'})));
  const chart = laidOut.laidOut.find(b => b.type === 'chart') as {tableSrc?: Parameters<typeof chartTableOf>[0]};
  const t = chartTableOf(must(chart.tableSrc));
  // corner + 2 criteria of (rating, note); head and 3 option rows
  assert.equal(t.colW.length, 5);
  assert.equal(t.cells.length, 4);
  assert.deepEqual(t.cells.map(r => r[0]?.lines.join('') ?? null), ['会社', 'A 社', 'B 社', 'C 社']);
  assert.deepEqual(t.cells[2]?.map(c => c?.lines.join('') ?? null), ['B 社', '○', '普通', '—', null]);
  assert.deepEqual(t.cells[3]?.map(c => c?.lines.join('') ?? null), ['C 社', '×', '高い', '説明だけ', null]);
});

test('compare(): the messages point at what to change: transpose for too many options, drop transpose or criteria when transposed (review m3c, n4, n5, n6)', async () => {
  const cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  assert.throws(() => resolveCompare(['r'], cols, [cols.map(() => null)]), /7 columns is over the limit of 6.*transpose: true \(the options as rows and the criteria as columns\), or split into two figures/);
  assert.throws(() => resolveCompare(['a'], ['X'], [[null]], {transpose: true, highlightLabel: 'おすすめ'}), /needs highlight \(which cannot be used with transpose: drop highlightLabel\)/);
  const msgs = (part: object) => validateSpec({version: 1, title: 't', parts: [{type: 'compare', ...part}]}).map(i => `${i.path}: ${i.message}`);
  assert.deepEqual(msgs({rows: ['a'], cols: ['X'], cells: [[{mark: '○', note: 'ok'}]], transpose: true, highlightLabel: 'おすすめ'}), ['parts[0].highlightLabel: needs highlight, which cannot be used with transpose (drop highlightLabel)']);
  const r7 = ['1', '2', '3', '4', '5', '6', '7'], c7 = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  assert.deepEqual(msgs({rows: r7, cols: c7, cells: r7.map(() => c7.map(() => ({mark: '-'}))), transpose: true}).filter(m => m.startsWith('parts[0].rows')), ['parts[0].rows: has 7 criteria; transposed they are the columns, at most 6: split into two figures'], 'no advice to drop transpose when the options would not fit either');
  assert.deepEqual(msgs({rows: r7, cols: c7, cells: r7.map(() => c7.map(() => ({mark: '-'})))}).filter(m => m.startsWith('parts[0].cols')), ['parts[0].cols: has 7 options; at most 6: split into two figures'], 'no advice to transpose when the criteria would not fit either');
  const crit = ['a', 'b', 'c', 'd', 'e', 'f'];
  await assert.rejects(chartOf(compare(crit, ['X'], crit.map(() => [['○', 'ok'] as const]), {transpose: true}), 300), /6 columns do not fit in \d+px \(raise width, or use fewer criteria, or drop transpose\)/);
  await assert.rejects(chartOf(compare(['r'], crit, [crit.map(() => ['○', 'ok'] as const)]), 300), /use fewer columns\)/);
});

test('#639: a column name or a note longer than its cell breaks inside the word (compare, heatmap)', async () => {
  const url = 'https://example.com/very/long/path/to/a/page';
  const cmp = await chartOf(compare(['軸'], ['案A', url, '案C', '案D'], [[['○', 'メモ'], ['○', url], ['△', 'メモ'], ['×', 'メモ']]]), 640);
  const pieces = (c: LaidOutChart) => c.items.filter(i => i.k === 'text' && i.s.length > 1 && i.s !== url && url.includes(i.s)).length;
  assert.deepEqual(cmp.problems, []);
  assert.ok(pieces(cmp.chart) >= 4, 'the column name and the note are drawn in pieces');
  const hm = await chartOf(heatmap(['行'], ['1月', url, '3月', '4月', '5月', '6月'], [[1, 2, 3, 4, 5, 6]], {min: 0, max: 6}), 640);
  assert.ok(pieces(hm.chart) >= 2, 'the heatmap column head breaks');
  const hr = await chartOf(heatmap([url, '行'], ['1月', '2月'], [[1, 2], [3, 4]], {min: 0, max: 6}), 640);
  assert.deepEqual(hr.problems, []);
  assert.ok(pieces(hr.chart) >= 2, 'the heatmap row label breaks');
  const hv = await chartOf(harvey(['軸'], ['A', 'B', 'C', 'D'], [[[4, url], 2, 3, 1]]), 640);
  assert.deepEqual(hv.problems, []);
  assert.ok(pieces(hv.chart) >= 2, 'a harvey note breaks');
});
