// text-narrow-wrap: a box whose text wraps into 3+ lines averaging under 4 characters reads like vertical text: a warning naming the node.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {loadDeck} from '../lib/deck-load.ts';
import {checkDiagram, closeMeasurer, diagram, node, row} from '../lib/dsl.ts';
import {narrowRun, narrowWrapFindings} from '../lib/narrow-wrap-findings.ts';
import {configureMeasure} from '../lib/measure.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

installResolveHook();
const cfg = {measure: 'font', fonts: JA_FONTS} as const;
configureMeasure(cfg);
test.after(() => closeMeasurer());

const SUB = '確認の手順を順に示す補足の文章';
const fig = (width: number, cols: number[]) => diagram({theme: 'blue', title: '試験', legend: false, width}).add(row([
  node({id: 'slim', icon: 'vm', label: '入口', sub: SUB}),
  node({id: 'roomy', icon: 'vm', label: '本体', sub: SUB}),
], {cols}));
const hits = async (d: ReturnType<typeof fig>) => (await checkDiagram(d)).verdict.findings.filter(f => f.rule === 'text-narrow-wrap');

test('a narrow column that wraps the sub into 1-2 characters per line warns, naming the node; a roomy one does not', async () => {
  const f = await hits(fig(320, [1, 15]));
  assert.equal(f.length, 1);
  assert.equal(f[0]!.severity, 'warn');
  assert.match(f[0]!.message, /「slim」/);
  assert.match(f[0]!.message, /広げる/);
  assert.deepEqual(await hits(fig(940, [3, 13])), []);
});

test('an authored line break: a narrow paragraph after a short one is still judged on its own', () => {
  const run = (text: string, lines: string[]) => narrowWrapFindings({laidOut: [{type: 'box', id: 'p', wrappedRuns: [{text, lines}]}] as never}).length;
  assert.equal(run('見出し\nあいうえおかきく', ['見出し', 'あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く']), 1);
  assert.equal(run('一\n二\n三\n四', ['一', '二', '三', '四']), 0, 'one character per authored paragraph is the author\'s choice');
});

test('an authored line break keeps the author\'s lines (no warning), and accept keeps the finding with the reason', async () => {
  const d = diagram({theme: 'blue', title: '試験', legend: false, width: 320}).add(row([
    node({id: 'brk', icon: 'vm', label: '入口', sub: '一\n二\n三\n四'}), node({id: 'b', icon: 'vm', label: '本体', sub: SUB})], {cols: [1, 15]}));
  assert.deepEqual((await hits(d)).filter(f => f.message.includes('「brk」')), []);
  const acc = (await checkDiagram(diagram({theme: 'blue', title: '試験', legend: false, width: 320, accept: {'text-narrow-wrap': '狭い列で良い'}}).add(row([
    node({id: 'slim', icon: 'vm', label: '入口', sub: SUB}), node({id: 'b', icon: 'vm', label: '本体', sub: SUB})], {cols: [1, 15]})))).verdict.findings.filter(f => f.rule === 'text-narrow-wrap');
  assert.match(acc[0]!.message, /許容: 狭い列で良い/);
});

test('the warning reaches a deck render', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'narrow-wrap-'));
  try {
    fs.writeFileSync(path.join(dir, 'fig.ts'), `import {diagram, node, row} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: '試験', legend: false, width: 320}).add(row([node({id: 'slim', icon: 'vm', label: '入口', sub: ${JSON.stringify(SUB)}}), node({id: 'roomy', icon: 'vm', label: '本体', sub: ${JSON.stringify(SUB)}})], {cols: [1, 15]}));\n`);
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: '幅', figure: 'fig.ts'}]}));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.ok(got.ok, JSON.stringify(got));
    const r = await renderDeck(got.loaded, cfg);
    assert.ok(r.warnings.some(w => w.includes('text-narrow-wrap') && w.includes('slim')), r.warnings.join('\n'));
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('narrowWrapFindings: the 3-line / under-4-average rule boundaries', () => {
  const box = (lines: string[], extra = {}) => ({type: 'box', id: 'b', wrappedRuns: [{text: lines.join(''), lines, ...extra}]});
  const n = (lines: string[]) => narrowWrapFindings({laidOut: [box(lines)] as never}).length;
  assert.equal(n(['あい', 'うえ', 'おか']), 1, '3 lines of 2');
  assert.equal(n(['あいう', 'えおか', 'きくけ']), 1, 'average 3 is under 4');
  assert.equal(n(['あいうえ', 'おかきく', 'けこさし']), 0, 'average 4 is fine');
  assert.equal(n(['あい', 'うえ']), 0, 'two lines are not judged');
  const two = {type: 'box', id: 'b', wrappedRuns: [{text: 'ああああ', lines: ['あ', 'あ', 'あ', 'あ']}, {text: 'いいいい', lines: ['い', 'い', 'い', 'い']}]};
  assert.equal(narrowWrapFindings({laidOut: [two] as never}).length, 1, 'two narrow runs in one box: one finding');
  assert.equal(n(['あ', 'い', 'うえおかきくけこさしすせそ']), 0, 'one long line lifts the average');
});

test('specFindings() carries text-narrow-wrap into renderSpec; without it the finding is absent', async () => {
  const {renderSpec, specFindings} = await import('../lib/spec-selective.ts');
  const {stepsPart} = await import('../lib/spec-parts/selective/steps.ts');
  const measure = ({text, size}: {text: string; size: number}) => ({w: [...text].length * size, h: size});
  const items = Array.from({length: 6}, (_, i) => ({title: `工程${i}`, body: '確認の手順を順に示す補足の文章'}));
  const input = {version: 1, title: 'st', width: 320, legend: false, parts: [{type: 'steps', items}]};
  const has = (r: Awaited<ReturnType<typeof renderSpec>>) => r.verdict.findings.some(f => f.rule === 'text-narrow-wrap');
  assert.equal(has(await renderSpec(input, {measure, parts: [stepsPart]})), false);
  assert.equal(has(await renderSpec(input, {measure, parts: [stepsPart], ...specFindings()})), true);
});

test('narrowRun judges each authored paragraph on its own (ADR 0112 reuses it to place steps icons)', () => {
  assert.deepEqual(narrowRun({text: '内容を確かめる', lines: ['内', '容', 'を', '確か', 'める']}), {avg: 7 / 5, n: 5});
  assert.equal(narrowRun({text: '内容を確かめる', lines: ['内容を', '確かめる']}), undefined);
  // the first paragraph is wide, the second reads as vertical text
  assert.deepEqual(narrowRun({text: '依頼を受け付ける\n確かめる', lines: ['依頼を受け付ける', '確', 'か', 'める']}), {avg: 4 / 3, n: 3});
});
