// ADR 0088 U6 (D7): a warning when two legend swatches with different meanings render
// identically (e.g. tone new vs accent). The colours stay as they are. Invented wording only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, diagram, legend} from '../lib/dsl.ts';
import {NO_TONES} from '../lib/tokens.ts';
import type {LaidOutLegend} from '../lib/types/containers.ts';
import {documentAcceptHint} from '../lib/document-findings.ts';
import {legendSwatchLayoutFindings} from '../lib/verify-legend-swatch.ts';

test.after(() => closeMeasurer());

const findingsOf = async (d: ReturnType<typeof diagram>) =>
  (await checkDiagram(d)).verdict.findings.filter(f => f.rule === 'legend-swatch-identical');
const swatches = (items: Parameters<typeof legend>[0]) =>
  diagram({theme: 'blue'}).add(box({title: '本文'}), legend(items));

test('legend new/A and accent/B warn with the fix in the message', async () => {
  const hits = await findingsOf(swatches([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  assert.deepEqual(hits.map(f => [f.severity, f.message]), [['warn', '凡例の『A』と『B』の見本が同じに見える。片方のトーンを替える（または diagram({tones}) か .svg-diagram.json の "tones" で色を替える）']]);
});

test('legend swatches that differ in any field stay quiet', async () => {
  const quiet = [
    [[{tone: 'new', label: 'A'}, {tone: 'changed', label: 'B'}]],
    [[{tone: 'new', label: 'A'}, {tone: 'accent', label: 'A'}]],
    [[{role: 'obstacle', label: 'A'}, {tone: 'plain', label: 'B'}]],
    [[{role: 'root', label: 'A'}, {tone: 'accent', label: 'B'}]],
    [[{mark: 'core', label: 'A'}, {tone: 'plain', label: 'B'}]],
    [[{role: 'trim', label: 'A'}, {tone: 'changed', label: 'B'}]],
    [[{tone: 'changed', label: 'A'}, {tone: 'plain', label: 'B'}]],
    [[{line: 'solid', label: 'A'}, {line: 'solid', label: 'B'}]],
    [[{edge: 'and', label: 'A'}, {edge: 'back', label: 'B'}]],
    [[{ftaEvent: 'basic', label: 'A'}, {ftaGate: 'and', label: 'B'}]],
  ] as const;
  for (const [items] of quiet) assert.deepEqual(await findingsOf(swatches(items as never)), [], JSON.stringify(items));
});

test('a role swatch identical to a tone swatch warns', async () => {
  const hits = await findingsOf(swatches([{role: 'de', label: 'A'}, {tone: 'new', label: 'B'}]));
  assert.equal(hits.length, 1);
});

test('swatches from the same tone point to a different role or accept, not tones', async () => {
  const same = await findingsOf(swatches([{role: 'de', label: 'A'}, {role: 'io', label: 'B'}]));
  assert.equal(same.length, 1);
  assert.ok(same[0]!.message.includes('accept'), same[0]!.message);
  assert.ok(!same[0]!.message.includes('diagram({tones})'), same[0]!.message);
  const mixed = await findingsOf(swatches([{role: 'de', label: 'A'}, {tone: 'new', label: 'B'}]));
  assert.equal(mixed.length, 1);
  assert.ok(mixed[0]!.message.includes('accept'), mixed[0]!.message);
  const marks = await findingsOf(swatches([{mark: 'core', label: 'A'}, {mark: 'core', label: 'B'}]));
  assert.equal(marks.length, 1);
  assert.ok(marks[0]!.message.includes('accept'), marks[0]!.message);
});

test('swatches that only look alike through an override keep the tones advice', async () => {
  const d = diagram({theme: 'blue', tones: {changed: {fill: '#dce9f7', stroke: '#1d5fa8'}}}).add(
    box({title: '本文'}), legend([{tone: 'changed', label: 'A'}, {tone: 'new', label: 'B'}]));
  const hits = await findingsOf(d);
  assert.equal(hits.length, 1);
  assert.ok(hits[0]!.message.includes('diagram({tones})'), hits[0]!.message);
});

test('a spec mindmap with new/accent tones names the config tones route', async () => {
  const {renderSpec} = await import('../lib/spec-render.ts');
  const r = await renderSpec({version: 1, title: 'T', legend: 'auto', parts: [{type: 'mindmap', root: {label: 'R', children: [{label: 'A', tone: 'new'}, {label: 'B', tone: 'accent'}]}}]});
  const hits = (r.findings ?? []).filter(f => f.rule === 'legend-swatch-identical');
  assert.equal(hits.length, 1);
  assert.ok(hits[0]!.message.includes('.svg-diagram.json'), hits[0]!.message);
  assert.ok(!hits[0]!.message.includes('diagram({tones})'), 'a spec has no tones: ' + hits[0]!.message);
});

test('on a host with no CLI (MCP) the tones route is left out whole: only retuning one tone is offered', async () => {
  const {inSpecWording} = await import('../lib/spec-result.ts');
  const m = '凡例の『A』と『B』の見本が同じに見える。片方のトーンを替える（または diagram({tones}) か .svg-diagram.json の "tones" で色を替える）';
  assert.equal(inSpecWording(m, new Set(), true), '凡例の『A』と『B』の見本が同じに見える。片方のトーンを替える');
  assert.equal(inSpecWording(m, new Set()), '凡例の『A』と『B』の見本が同じに見える。片方のトーンを替える（または .svg-diagram.json の "tones" で色を替える）');
});

test('a spec cause tree with same-tone roles points to accept', async () => {
  const {renderSpec} = await import('../lib/spec-render.ts');
  const r = await renderSpec({version: 1, title: 'T', legend: 'auto', parts: [{type: 'causeTree', nodes: [{id: 'a', label: 'First', role: 'de'}, {id: 'b', label: 'Second', role: 'io'}], links: [{from: 'a', to: 'b'}]}]});
  const hits = (r.findings ?? []).filter(f => f.rule === 'legend-swatch-identical');
  assert.equal(hits.length, 1);
  assert.ok(hits[0]!.message.includes('accept'), hits[0]!.message);
  assert.ok(!hits[0]!.message.includes('diagram({tones})'), hits[0]!.message);
});

test('retuning a tone clears the warning', async () => {
  const d = diagram({theme: 'blue', tones: {new: {fill: '#ffffff'}}}).add(
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  assert.deepEqual(await findingsOf(d), []);
});

test('a collision only on the dark side warns under appearance auto', async () => {
  const d = diagram({theme: 'blue', appearance: 'auto', tones: {new: {fill: '#111111', dark: {fill: '#222222'}}, accent: {fill: '#333333', dark: {fill: '#222222'}}}}).add(
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  const hits = await findingsOf(d);
  assert.equal(hits.length, 1);
  assert.ok(hits[0]!.message.includes('暗い配色'), hits[0]!.message);
  const light = diagram({theme: 'blue', tones: {new: {fill: '#111111'}, accent: {fill: '#333333'}}}).add(
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  assert.deepEqual(await findingsOf(light), []);
});

test('a collision only in the dark colours warns under appearance dark, without a suffix', async () => {
  const tones = {new: {fill: '#111111', dark: {fill: '#222222'}}, accent: {fill: '#333333', dark: {fill: '#222222'}}};
  const dark = diagram({theme: 'blue', appearance: 'dark', tones}).add(
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  const hits = await findingsOf(dark);
  assert.equal(hits.length, 1);
  assert.ok(!hits[0]!.message.includes('暗い配色'), hits[0]!.message);
  const light = diagram({theme: 'blue', appearance: 'light', tones}).add(
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  assert.deepEqual(await findingsOf(light), []);
});

test('a collision on both sides warns once, unmarked, under appearance auto', async () => {
  const d = diagram({theme: 'blue', appearance: 'auto'}).add(
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]));
  const hits = await findingsOf(d);
  assert.equal(hits.length, 1);
  assert.ok(!hits[0]!.message.includes('暗い配色'), hits[0]!.message);
});

test('an auto legend with identical swatches warns too', async () => {
  const d = diagram({theme: 'blue', legend: 'auto'}).add(box({title: 'A', tone: 'new'}), box({title: 'B', tone: 'accent'}));
  assert.equal((await findingsOf(d)).length, 1);
});

test('boxes without a legend are out of scope', async () => {
  const d = diagram({theme: 'blue', legend: false}).add(box({title: 'A', tone: 'new'}), box({title: 'B', tone: 'accent'}));
  assert.deepEqual(await findingsOf(d), []);
});

test('the rule is registered for the accept hint', () => {
  assert.ok(documentAcceptHint('legend-swatch-identical')?.includes('check --explain legend-swatch-identical'));
});

test('an uppercase override matches a lowercase built-in', async () => {
  const d = diagram({theme: 'blue', tones: {changed: {fill: '#DCE9F7', stroke: '#1D5FA8'}}}).add(
    box({title: '本文'}), legend([{tone: 'changed', label: 'A'}, {tone: 'new', label: 'B'}]));
  assert.equal((await findingsOf(d)).length, 1);
});

test('legendSwatchLayoutFindings compares one legend in the given paint', () => {
  const laid = {
    type: 'legend', x: 0, y: 0, w: 0, h: 0,
    items: [
      {label: 'A', tone: 'new', textW: 0, w: 0, x: 0, y: 0},
      {label: 'B', tone: 'accent', textW: 0, w: 0, x: 0, y: 0},
    ],
  } as never as LaidOutLegend;
  const hits = legendSwatchLayoutFindings(laid, {theme: 'blue', tones: NO_TONES, appearance: 'light'});
  assert.equal(hits.length, 1);
  assert.equal(hits[0]!.rule, 'legend-swatch-identical');
});
