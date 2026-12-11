// ADR 0104: bars with repeated measurements (`runs`): the bar at the median (or `value`), a line from the least to the greatest, a dot per run.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {bars, checkDiagram, closeMeasurer, diagram, renderDiagram} from '../lib/dsl.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import type {Diagram} from '../lib/types/index.ts';
import type {LaidOutBars} from '../lib/types/bars.ts';

test.after(() => closeMeasurer());

const laid = async (band: unknown) => (await checkDiagram(diagram({theme: 'blue', title: 't'}).add(band as never))).laidOut.laidOut[0] as unknown as LaidOutBars;
const svgOf = async (d: unknown) => (await renderDiagram(d as Diagram, {name: 'x.svg', budget: 'cacheOnly'})).svg;
const RUNS = [{label: 'A', runs: [0.48, 0.61, 0.55]}, {label: 'B', runs: [0.7, 0.7, 0.66, 0.72]}];

test('a bar of runs stands at their median: the middle value, or the mean of the middle two', () => {
  assert.equal(bars([{label: 'a', runs: [0.48, 0.61, 0.55]}]).data[0]?.value, 0.55);
  assert.equal(bars([{label: 'a', runs: [4, 1, 3, 2]}]).data[0]?.value, 2.5);
});

test('bars({runs}), vertical: the bar at the median, a line from the least to the greatest, a dot per run, the value above the line', async () => {
  const b = await laid(bars(RUNS, {dir: 'v', max: 1, valueFormat: 2, height: 260}));
  const ink = b.ink!, bar = b.bars[0]!, base = bar.y + bar.h, per = bar.h / 0.55, yOf = (v: number) => base - v * per;
  assert.equal(b.texts.find(t => t.bar === 0 && t.bold)?.text, '0.55');
  const line = ink.lines.find(l => l.x1 === l.x2 && Math.abs(l.x1 - (bar.x + bar.w / 2)) < 0.01)!;
  assert.ok(Math.abs(Math.min(line.y1, line.y2) - yOf(0.61)) < 0.01 && Math.abs(Math.max(line.y1, line.y2) - yOf(0.48)) < 0.01);
  assert.equal(ink.dots.length, 7);
  // two equal runs (0.7, 0.7) are both seen: side by side
  const sevens = ink.dots.filter(d => Math.abs(d.y - yOf(0.7)) < 0.01 && d.x > b.bars[1]!.x - 10);
  assert.equal(sevens.length, 2);
  assert.ok(Math.abs(sevens[0]!.x - sevens[1]!.x) >= 8);
  const value = b.labelBoxes.find(l => l.label === '0.55')!;
  assert.ok(value.y + value.h <= yOf(0.61) - 4 + 0.01, 'the value is above the top of the line');
});

test('bars({runs}), horizontal: the value past the greatest run; value: given, the bar stands there', async () => {
  const b = await laid(bars([{label: 'A', value: 0.5, runs: [0.48, 0.61, 0.55]}], {max: 1, valueFormat: 2}));
  const bar = b.bars[0]!, per = bar.w / 0.5;
  assert.equal(b.texts.find(t => t.bold)?.text, '0.50');
  assert.ok(b.labelBoxes.find(l => l.label === '0.50')!.x >= bar.x + 0.61 * per + 4);
});

test('runs are refused with range, stack, reveal, and outside 2 to 20 values of 0 or more', () => {
  const r = (d: object, o: object = {}) => () => bars([{label: 'A', ...d}] as never, o);
  assert.throws(r({runs: [1]}), /2 to 20/);
  assert.throws(r({runs: [1, -1]}), />= 0/);
  assert.throws(r({runs: [1, 2], range: [0, 1]}), /both runs and range/);
  assert.throws(r({runs: [1, 2]}, {stack: true}), /do not stack/);
  assert.throws(r({runs: [1, 2], reveal: 1}), /reveal/);
  assert.throws(r({runs: [1, 5]}, {max: 3}), /exceeds max/);
});

test('the JSON spec: runs without value draw as the DSL; neither value nor runs is reported', async () => {
  const spec = (...parts: unknown[]) => ({version: 1, title: '例', parts});
  assert.deepEqual(validateSpec(spec({type: 'bars', dir: 'v', data: RUNS})), []);
  assert.equal(await svgOf(specToDiagram(spec({type: 'bars', dir: 'v', data: RUNS, decimals: 2}))), await svgOf(diagram({theme: 'blue', title: '例'}).add(bars(RUNS, {dir: 'v', valueFormat: 2}))));
  assert.deepEqual(validateSpec(spec({type: 'bars', data: [{label: 'a'}]})).map(i => i.path), ['parts[0].data[0]']);
  assert.deepEqual(validateSpec(spec({type: 'bars', data: [{label: 'a', runs: [1]}]})).map(i => i.path), ['parts[0].data[0].runs']);
});

test('vertical runs up to the top of the axis (max left out): the value above the line stays in the figure', async () => {
  const r = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(bars([{label: 'A', runs: [3, 5, 9]}, {label: 'B', value: 4}], {dir: 'v'})));
  assert.equal(r.verdict.ok, true, JSON.stringify(r.verdict).slice(0, 400));
});

test('a bar dimmed by a spotlight dims its runs line and dots', async () => {
  const svg = await svgOf(diagram({theme: 'blue', title: 't', spotlight: 'b'}).add(bars([{label: 'A', id: 'a', runs: [3, 5, 9]}, {label: 'B', id: 'b', value: 4}], {dir: 'v', max: 12})));
  const dots = [...svg.matchAll(/<path d="M[\d.]+,[\d.]+ a4,4[^"]*" fill="[^"]+" stroke="([^"]+)"/g)].map(m => m[1]);
  assert.equal(dots.length, 3);
  assert.equal(new Set(dots).size, 1);
  assert.notEqual(dots[0], '#22201b');
});
