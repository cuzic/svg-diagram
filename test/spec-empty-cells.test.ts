// ADR 0128: a table's blank top-left heading (rowHeader) and blank cells pass; a compare with no reasons at all points to matrix.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {closeMeasurer, compare, diagram, renderDiagram, table} from '../lib/dsl.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

test.after(() => closeMeasurer());
const spec = (...parts: unknown[]) => ({version: 1, title: '例', parts});
const blankCorner = {type: 'table', rowHeader: true, columns: [{label: ''}, {label: 'ライト'}, {label: 'プロ'}], rows: [['月額', '980 円', ''], ['サポート', '', '専任担当']]};

test('table: the top-left heading may be blank with rowHeader, and a cell may be ""', () => {
  assert.deepEqual(validateSpec(spec(blankCorner)), []);
});

test('table: a blank heading elsewhere, or top-left without rowHeader, is still an error that says how to fix it', () => {
  const {rowHeader: _, ...plain} = blankCorner;
  const noRowHeader = validateSpec(spec(plain));
  assert.deepEqual(noRowHeader.map(i => i.path), ['parts[0].columns[0].label']);
  assert.match(noRowHeader[0]!.message, /rowHeader: true/);
  assert.deepEqual(validateSpec(spec({...blankCorner, columns: [{label: ''}, {label: ' '}, {label: 'プロ'}]})).map(i => i.path), ['parts[0].columns[1].label']);
  assert.deepEqual(validateSpec(spec({...blankCorner, rowHeader: false})).map(i => i.path), ['parts[0].columns[0].label']);
  // a blank cell is still one line
  assert.match(validateSpec(spec({...blankCorner, rows: [['月額', 'a\nb', '']]}))[0]!.message, /cannot be drawn/);
});

test('table: a blank cell draws nothing (no dash), and the description skips the blank heading', async () => {
  const {svg} = await renderDiagram(specToDiagram(spec(blankCorner)), {name: 'x.svg', budget: 'cacheOnly'});
  // the blank cells hold no text at all, and the drawn texts are exactly the written ones
  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
  assert.deepEqual(texts.filter(t => !t?.trim()), []);
  assert.ok(!texts.some(t => /^[-—–]$/.test(t ?? '')));
  assert.match(svg, /<desc id="svg-desc">[^<]*列 ライト、プロ/);
});

test('table html: a blank heading (corner or row heading) is a <td>, never an empty <th>', async () => {
  const d = diagram({theme: 'blue'}).add(table([{label: ''}, {label: '値'}], [['行', '1'], ['', '2']], {rowHeader: true}));
  const {html} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly', html: true});
  assert.doesNotMatch(html!, /<th scope="(col|row)"[^>]*><\/th>/);
  assert.match(html!, /<th scope="row"[^>]*>.*行/);
  assert.match(html!, /<th scope="col"[^>]*>.*値/);
});

test('compare: with no note anywhere and several bare ratings, one issue that points to matrix', () => {
  const issues = validateSpec(spec({type: 'compare', rows: ['コスト', '早さ'], cols: ['A', 'B'], cells: [[{mark: '○'}, {mark: '×'}], [{mark: '◎'}, {mark: '-'}]]}));
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.path, 'parts[0].cells');
  assert.match(issues[0]!.message, /matrix/);
});

test('compare: a rated cell without a reason among cells with reasons still says which cell, and names matrix', () => {
  const issues = validateSpec(spec({type: 'compare', rows: ['コスト'], cols: ['A', 'B'], cells: [[{mark: '○', note: '安い'}, {mark: '×'}]]}));
  assert.deepEqual(issues.map(i => i.path), ['parts[0].cells[0][1].note']);
  assert.match(issues[0]!.message, /every rating says why.*matrix/);
});

test('compare: one bare rating among unrated cells is a per-cell issue (likely a forgotten note)', () => {
  const issues = validateSpec(spec({type: 'compare', rows: ['コスト'], cols: ['A', 'B'], cells: [[{mark: '○'}, {mark: '-'}]]}));
  assert.deepEqual(issues.map(i => i.path), ['parts[0].cells[0][0].note']);
});

test('compare DSL: a rating with an empty reason names matrix', () => {
  assert.throws(() => compare(['コスト'], ['A'], [[['○', '']]]), /matrix\(\)/);
});

test('site writes a deck whose table has a blank corner and blank cells', () => {
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'site-empty-'));
  try {
    fs.writeFileSync(path.join(proj, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
    fs.writeFileSync(path.join(proj, 'deck.json'), JSON.stringify({title: '表', slides: [{title: '比較', figure: spec(blankCorner)}]}));
    const r = spawnSync(process.execPath, [path.resolve(import.meta.dirname, '..', 'site-diagram.ts'), 'deck.json', '--out', 'dist'], {cwd: proj, encoding: 'utf8', timeout: 120_000});
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(proj, 'dist', 'index.html')));
  } finally { fs.rmSync(proj, {recursive: true, force: true}); }
});
