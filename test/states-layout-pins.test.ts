// ADR 0123 (the test plan of U1, "変わらないこと"): 50 seeded state diagrams with no `route` (3 to 7 states, self-loops, returns, skipping arrows,
// `returns` on and off, the three `dir`s) lay out exactly as main (9859ec5f) laid them out, before `route` existed. A fixed text width, so the pins do
// not depend on the fonts. test/fixtures/states-layout-pins.json holds main's layouts; `PINS_WRITE=1` writes it again (only on a main that is known good).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {stateDiagram} from '../lib/dsl.ts';
import {layoutStatesBand} from '../lib/states.ts';
import type {LaidOutStates, StatesBand, Transition} from '../lib/types/diagrams.ts';
import {rng} from './helpers/rng.ts';

const fixedW = (t: string, size: number): number => t.length * size * 0.6;
const ROLES = {body: 14, note: 12} as never;
const FILE = new URL('./fixtures/states-layout-pins.json', import.meta.url);

function randomStates(seed: number): StatesBand {
  const r = rng(seed), n = r.int(3, 7), ids = Array.from({length: n}, (_, i) => `s${i}`);
  const states = ids.map(id => ({id, label: `状態${id}`, ...(r.bool(0.1) ? {shape: 'circle' as const} : {})}));
  const ts: Transition[] = [];
  for (let i = 0; i + 1 < n; i++) ts.push({from: `s${i}`, to: `s${i + 1}`, ...(r.bool(0.6) ? {label: `進む${i}`} : {})});
  const extra = r.int(0, 4);
  for (let k = 0; k < extra; k++) {
    const a = r.int(0, n - 1), b = r.int(0, n - 1);
    if (a === b && states[a]?.shape === 'circle') continue;
    ts.push({from: `s${a}`, to: `s${b}`, ...(r.bool(0.5) ? {label: a === b ? 'くり返す' : `戻る${k}`} : {})});
  }
  const dir = r.pick(['right', 'down', 'auto'] as const), returns = r.bool(0.4) ? {returns: 'outer' as const} : {};
  return stateDiagram(states, ts, {dir, ...returns, ...(r.bool(0.3) ? {initial: 's0'} : {})}) as StatesBand;
}

const pinOf = (t: LaidOutStates) => ({w: t.w, h: t.h, nodes: t.nodes.map(n => [n.x, n.y, n.w, n.h]), edges: t.edges.map(e => e.points.map(p => [p.x, p.y])), labels: t.labels.map(l => [l.x, l.y])});
const layout = (seed: number) => {
  try { return pinOf(layoutStatesBand(randomStates(seed), 0, 0, 1400, fixedW as never, ROLES, {wrap: 'phrase', keepWords: false})); } catch (e) { return {error: String((e as Error).message)}; }
};

test('ADR 0123: state diagrams without route lay out as main did (50 seeded figures)', () => {
  const now = Array.from({length: 50}, (_, k) => layout(1000 + k));
  if (process.env['PINS_WRITE'] === '1') writeFileSync(FILE, JSON.stringify(now) + '\n');
  const pins = JSON.parse(readFileSync(FILE, 'utf8')) as unknown[];
  now.forEach((p, k) => assert.deepEqual(p, pins[k], `seed ${1000 + k}`));
});
