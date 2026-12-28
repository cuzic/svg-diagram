// ADR 0120 D3/D5/D7: framed text measured again against its frame, and which parts declare their text and frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {framedTextFindings, framedTextRequests, NEAR_RULE_PX} from '../lib/framed-text.ts';
import {box, checkDiagram, closeMeasurer, diagram, table} from '../lib/dsl.ts';
import type {InventoryItem} from '../lib/types/inventory.ts';
import {tableItems} from '../lib/inventory-table.ts';
import {must} from '../lib/must.ts';

test.after(() => closeMeasurer());

const item = (x: number, anchor: 'start' | 'middle' | 'end' = 'start', ruled = true): InventoryItem => ({kind: 'framed-text', owner: 'b', size: 10,
  lines: [{x, y: 20, anchor, size: 10, runs: [{text: 'ab', weight: 400, font: 'sans'}, {text: 'c', weight: 700, font: 'sans'}]}],
  frame: {x: 0, y: 0, w: 100, h: 40}, ruled: {left: true, right: ruled, top: true, bottom: true}});
const measure = (t: string) => ({w: t.length * 10, h: 12});

test('the line is measured whole, in its pieces\' weights; past a ruled side is a problem, within 2px a warn (D3)', () => {
  assert.deepEqual(framedTextRequests([item(10)]), [{text: 'ab', size: 10, weight: 400, font: 'sans'}, {text: 'c', size: 10, weight: 700, font: 'sans'}]);
  assert.deepEqual(framedTextFindings([item(10)], measure), {problems: [], warns: []});
  const near = framedTextFindings([item(69)], measure); // right edge 99: 1px from the ink
  assert.equal(near.problems.length, 0);
  assert.match(near.warns[0]!.message, /「abc」が右の線まで 1px/);
  assert.equal(near.warns[0]!.rule, 'text-near-rule');
  assert.match(framedTextFindings([item(103, 'end')], measure).problems[0]?.message ?? '', /右の線を 3px 越える/, 'anchored at its end');
  assert.deepEqual(framedTextFindings([item(50, 'middle')], measure), {problems: [], warns: []}, 'centred on its x');
  assert.match(framedTextFindings([item(75)], measure).problems[0]!.message, /^\[text-crosses-rule\] b: 「abc」が右の線を 5px 越える/);
  assert.deepEqual(framedTextFindings([item(75, 'start', false)], measure), {problems: [], warns: []}, 'a side that is no rule is not checked');
  assert.equal(NEAR_RULE_PX, 2);
});

test('top and bottom: the letters\' ink (0.88 and 0.25 of the size), and only a crossing counts (D3, owner 2026-12-22)', () => {
  const at = (y: number) => ({...item(10), lines: [{x: 10, y, anchor: 'start' as const, size: 10, runs: [{text: 'a', weight: 400, font: 'sans' as const}]}]}) as InventoryItem;
  assert.match(framedTextFindings([at(39)], measure).problems[0]?.message ?? '', /下の線を 1\.5px 越える/);
  assert.deepEqual(framedTextFindings([at(37)], measure), {problems: [], warns: []}, '0.5px above the bottom rule: no warn there');
  assert.deepEqual(framedTextFindings([at(9)], measure), {problems: [], warns: []}, '0.2px below the top rule: no warn there');
  assert.match(framedTextFindings([at(8)], measure).problems[0]?.message ?? '', /上の線を 0\.8px 越える/);
});

test('a box and a table cell declare their text and frame; a frameless box does not (D5)', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue'}).add(box({title: '箱'}), box({title: '枠なし', frame: false}), table([{label: '列'}], [['値']])));
  const framed = laidOut.inventory.items.filter(i => i.kind === 'framed-text');
  assert.deepEqual(framed.map(i => i.lines.map(l => l.runs.map(r => r.text).join(''))), [['箱'], ['列'], ['値']]);
  assert.ok(laidOut.inventory.items.some(i => i.kind === 'whole' && i.band === 'table'), 'the table keeps its whole rectangle');
});

test('a dense table (4px above and below its text) passes, on a slide too (D3)', async () => {
  for (const canvas of [undefined, 'slide'] as const) {
    const {verdict} = await checkDiagram(diagram({theme: 'blue', ...(canvas ? {canvas} : {})}).add(table([{label: '項目'}], [['値']], {dense: true})));
    assert.deepEqual([verdict.problems, verdict.findings.filter(f => f.rule === 'text-near-rule')], [[], []], canvas ?? 'doc');
  }
});

test('a box with almost no padding: its text near the frame is a warn at the box (D3)', async () => {
  const b = box({title: '箱の字', padX: 2});
  const {verdict} = await checkDiagram(diagram({theme: 'blue'}).add(b));
  assert.equal(verdict.findings.filter(f => f.rule === 'text-near-rule').length, 1, JSON.stringify(verdict.findings.map(f => f.message)));
  assert.ok(verdict.ok);
});

// D7: which parts declare framed text. The README's list of the parts this check does not reach yet is this test's second list.
const DECLARES = /\b(boxItems|childBoxes|rowItems|tableItems)\b/;
const DECLARED = ['areas', 'banner', 'box', 'grid', 'group-row', 'row', 'table'];
test('D7: the parts that declare their framed text, and the wraps that do not break a long word (D1)', () => {
  const dir = path.resolve(import.meta.dirname, '../lib/bands');
  const declared = fs.readdirSync(dir).filter(f => f.endsWith('.ts')).map(f => f.slice(0, -3)).filter(name => {
    const src = fs.readFileSync(path.join(dir, `${name}.ts`), 'utf8');
    const imports = [...src.matchAll(/from '\.\.\/([\w-]+)\.ts'/g)].map(m => fs.readFileSync(path.resolve(dir, `../${m[1]}.ts`), 'utf8'));
    return DECLARES.test(src) || imports.some(s => /inventory:\s*\w*(boxItems|childBoxes|rowItems|tableItems)|export const \w+Output[\s\S]*inventory: rowItems/.test(s));
  });
  assert.deepEqual(declared.sort(), DECLARED, 'update DECLARED and the README list (この検査がまだ効かない部品)');
  const noBreakLong = fs.readdirSync(path.resolve(import.meta.dirname, '../lib'), {recursive: true}).map(String).filter(f => f.endsWith('.ts') && f !== 'wrap.ts')
    .filter(f => /breakLong(: | = )false/.test(fs.readFileSync(path.resolve(import.meta.dirname, '../lib', f), 'utf8'))).sort();
  assert.deepEqual(noBreakLong, ['charts-base.ts', 'comic/reserve.ts']);
});

test('tableItems: a cell\'s frame is inside the rules around it (the outer border 2.5, the rules 2)', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue'}).add(table([{label: 'a'}, {label: 'b'}], [['1', '2']])));
  const t = laidOut.laidOut.find(b => b.type === 'table');
  assert.ok(t && t.type === 'table');
  const cells = tableItems(t, {owner: 't', widthOf: () => 0}).filter(i => i.kind === 'framed-text');
  assert.deepEqual(cells.map(c => c.owner), ['t/0,0', 't/0,1', 't/1,0', 't/1,1']);
  const [first, second] = cells as Extract<InventoryItem, {kind: 'framed-text'}>[];
  assert.equal(first!.frame.x, t.x + 1.25);
  assert.equal(second!.frame.x, must(t.colX[1]) + 1);
});
