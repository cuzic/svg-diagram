// On a canvas the swimlane's event / gateway marks, the task icons of an auto swimlane, the state icons and the curve's axis labels
// grow with the text (geometryScale), as sequence participant icons do (#531); off a canvas they keep their sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, curve, diagram, renderDiagram, stateDiagram, swimlane} from '../lib/dsl.ts';
import {renderLegacyDiagramWithCore} from '../lib/legacy-core.ts';
import {autoSizes} from '../lib/layout-swimlane-auto.ts';
import {canvasFontScale, geometryScaleOf} from '../lib/tokens.ts';
import type {LaidOutBpmn, LaidOutStates} from '../lib/types/diagrams.ts';
import type {LaidOutCurve} from '../lib/types/figures.ts';

test.after(() => closeMeasurer());

const canvas = {width: 1664, height: 1400, minText: 32, fit: 'content'} as const;
const g = canvasFontScale(32);
const laidOf = async (part: unknown, opts: object) => (await checkDiagram(diagram({theme: 'blue', title: 't', ...opts}).add(part as never))).laidOut.laidOut;

const LANES = [{id: 'c', label: 'Customer'}, {id: 's', label: 'Shop'}];
const explicit = () => swimlane(LANES, [
  {id: 'st', lane: 'c', kind: 'start', title: 'Order'},
  {id: 'x', lane: 's', kind: 'xor', title: 'Stock?'},
  {id: 'e', lane: 'c', kind: 'end', title: 'Done', col: 3},
] as never, {flows: [{from: 'st', to: 'x'}, {from: 'x', to: 'e'}]} as never);
const auto = (dir?: 'v') => swimlane(LANES, [
  {id: 'st', lane: 'c', kind: 'start', title: 'Order'},
  {id: 't', lane: 's', title: 'Check', icon: 'monitor'},
  {id: 'x', lane: 's', kind: 'xor', title: 'Stock?'},
  {id: 'e', lane: 'c', kind: 'end', title: 'Done'},
] as never, {cols: 'auto', ...(dir ? {dir} : {}), flows: [{from: 'st', to: 't'}, {from: 't', to: 'x'}, {from: 'x', to: 'e'}]} as never);
const markSizes = (laid: {type: string}[]) => Object.fromEntries((laid.filter(b => b.type === 'bpmn') as LaidOutBpmn[]).flatMap(b => b.nodes.filter(n => n.kind !== 'task').map(n => [n.kind, n.w])));

test('swimlane on explicit columns: the event / gateway marks grow with the text on a canvas (#531)', async () => {
  assert.deepEqual(markSizes(await laidOf(explicit(), {})), {start: 36, xor: 44, end: 36});
  assert.deepEqual(markSizes(await laidOf(explicit(), {canvas})), {start: Math.round(36 * g), xor: Math.round(44 * g), end: Math.round(36 * g)});
});

for (const dir of [undefined, 'v'] as const) {
  test(`swimlane cols: 'auto'${dir ? " dir: 'v'" : ''}: the task icon and the marks grow with the text on a canvas`, async () => {
    const iconOf = (laid: {type: string}[]) => (laid.find(b => b.type === 'bpmn') as LaidOutBpmn).icons[0]!.size;
    const plain = await laidOf(auto(dir), {}), big = await laidOf(auto(dir), {canvas});
    assert.equal(iconOf(plain), 20);
    assert.equal(iconOf(big), Math.round(20 * g));
    assert.deepEqual(markSizes(plain), {start: 36, xor: 44, end: 36});
    assert.deepEqual(markSizes(big), {start: Math.round(36 * g), xor: Math.round(44 * g), end: Math.round(36 * g)});
  });
}

test('stateDiagram: a state icon grows with the text on a canvas', async () => {
  const states = () => stateDiagram([{id: 'a', label: 'Locked', icon: 'lock'}, {id: 'b', label: 'Open', icon: 'key', shape: 'circle'}], [{from: 'a', to: 'b'}]);
  const sizes = (laid: {type: string}[]) => (laid.find(b => b.type === 'states') as LaidOutStates).icons.map(i => i.size);
  assert.deepEqual(sizes(await laidOf(states(), {})), [24, 24]);
  assert.deepEqual(sizes(await laidOf(states(), {canvas})), [Math.round(24 * g), Math.round(24 * g)]);
});

test('curve: the axis labels are drawn at the size they are measured and reported at, and grow on a canvas', async () => {
  const fig = (opts: object) => diagram({theme: 'blue', title: 't', ...opts}).add(curve([{y: 0.2}, {y: 0.9}], {yTopLabel: 'High', yBottomLabel: 'Low', xLabel: 'Time'}));
  const labels = (svg: string) => [...svg.matchAll(/font-size="(\d+)" fill="[^"]+">(High|Low|Time)</g)].map(m => Number(m[1]));
  const plain = await renderDiagram(fig({}), {name: 'c.svg', budget: 'cacheOnly'});
  assert.deepEqual(labels(plain.svg), [14, 14, 14]);
  const big = await renderDiagram(fig({canvas}), {name: 'c.svg', budget: 'cacheOnly'});
  const size = (big.laidOut.laidOut.find(b => b.type === 'curve') as LaidOutCurve).labelSize;
  assert.equal(size, Math.round(14 * g));
  assert.deepEqual(labels(big.svg), [size, size, size]);
  assert.deepEqual(big.verdict.findings.filter(f => f.rule === 'slide-min-text'), []);
});

test('geometryScaleOf / autoSizes: 1 and the fixed sizes off a canvas, the font scale on one', () => {
  assert.equal(geometryScaleOf(undefined), 1);
  assert.equal(geometryScaleOf({minText: 32}), g);
  assert.deepEqual(autoSizes(), {icon: 20, iconH: 24, event: 36, gate: 44});
  assert.deepEqual(autoSizes(2), {icon: 40, iconH: 48, event: 72, gate: 88});
});

test('swimlane on explicit columns: a grown mark stays 4px inside a narrow column (review M1)', async () => {
  const many = () => swimlane(LANES, [
    {id: 'st', lane: 'c', kind: 'start', title: 'Go'},
    {id: 'x', lane: 's', kind: 'xor', title: 'Ok?'},
    {id: 'nb', lane: 's', title: 'Next', col: 3},
    {id: 'e', lane: 'c', kind: 'end', title: 'End', col: 14},
  ] as never, {fit: 'shrink', flows: [{from: 'st', to: 'x'}, {from: 'x', to: 'nb'}, {from: 'nb', to: 'e'}]} as never);
  const cells = (await laidOf(many(), {canvas: {width: 1280, height: 720, minText: 32}})).filter(b => b.type === 'bpmn') as LaidOutBpmn[];
  assert.equal(cells.length, 3);
  for (const c of cells) assert.ok(c.nodes[0]!.w <= Math.floor(c.w - 8), `${c.nodes[0]!.kind}: ${c.nodes[0]!.w} in a ${c.w}px column`);
});

test('curve: off a canvas a fill figure keeps its 14px axis labels (review M2)', async () => {
  const laid = await renderLegacyDiagramWithCore(diagram({theme: 'blue', title: 't', slide: {page: 'pages/p.md', heading: 'h'}, fill: true} as never).add(curve([{y: 0.2}, {y: 0.9}], {xLabel: 'Time'})),
    {measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}), budget: {maxHeight: 700, contentWidth: 1200}} as never);
  assert.ok((laid.fontScale ?? 1) > 1, 'the fill scales the text');
  assert.match(laid.svg, /font-size="14" fill="[^"]+">Time</);
});

test('curve: on a canvas the band grows so the plot keeps at least its unscaled height (review m1 of PR #656)', async () => {
  const plotH = (laid: {type: string}[]) => { const c = laid.find(b => b.type === 'curve') as LaidOutCurve; return c.axisBottom - c.axisTop; };
  const part = (height?: number) => curve([{y: 0.2}, {y: 0.9}], {yTopLabel: 'High', xLabel: 'Time', height});
  const plain = await laidOf(part(), {});
  assert.equal(plotH(plain), 220 - 42, 'g = 1 keeps the plot as it was');
  assert.equal((plain.find(b => b.type === 'curve') as LaidOutCurve).h, 220, 'g = 1 keeps the band height');
  for (const minText of [32, 64]) {
    const laid = await laidOf(part(), {canvas: {...canvas, height: 4000, minText}});
    assert.equal(plotH(laid), plotH(plain), `minText ${minText}: the plot keeps its unscaled height`);
  }
});

test('curve: a band too short or too narrow for its axes is reported and drawn flat, never reversed (review M1 m1)', async () => {
  const run = async (o: {height?: number; width?: number}, opts: object) => {
    const r = await renderDiagram(diagram({theme: 'blue', title: 't', ...opts}).add(curve([{y: 0.2}, {y: 0.9}], {xLabel: 'Time', ...o})), {name: 'c.svg', budget: 'cacheOnly'});
    return {c: r.laidOut.laidOut.find(b => b.type === 'curve') as LaidOutCurve, found: r.verdict.findings.some(f => f.rule === 'curve-plot-size' && /curve/.test(f.message))};
  };
  for (const opts of [{}, {canvas}]) {
    for (const o of [{height: 10}, {height: 42}, {width: 30}]) {
      const {c, found} = await run(o, opts);
      assert.ok(c.axisBottom >= c.axisTop && c.axisRight >= c.axisX, `${JSON.stringify(o)}: axis ${c.axisX}..${c.axisRight} x ${c.axisTop}..${c.axisBottom}`);
      assert.ok(c.axisBottom <= c.y + c.h, `${JSON.stringify(o)}: the axes stay inside the band's height`);
      assert.ok(found, `${JSON.stringify(o)} is reported`);
    }
    assert.equal((await run({height: 43}, opts)).found, false, 'height 43 leaves a plot');
    assert.equal((await run({width: 120}, opts)).found, false, 'width 120 leaves a plot');
  }
  assert.throws(() => curve([{y: 0.2}, {y: 0.9}], {height: 0}), /positive/);
});
