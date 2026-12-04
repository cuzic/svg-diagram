import assert from 'node:assert/strict';
import test from 'node:test';
import {gapSegments, layoutWithLanes, routeLayered, routeMemos} from '../lib/layered-route.ts';
import {causeTree, diagram, renderInBrowser} from '../lib/web.ts';

const P = (x: number, y: number) => ({x, y});

test('a gap remembers the original number and endpoints of each segment within its one-pixel margin', () => {
  const r = [P(-15, 0), P(-2, 0), P(-2, 7), P(-1, 7), P(-1, 14), P(11, 14), P(11, 21), P(12, 21), P(12, 28)];
  const signature: number[] = [];
  gapSegments(r, 0, 10, n => signature.push(n));
  assert.deepEqual(signature, [3, -2, 7, -1, 7, 4, -1, 7, -1, 14, 5, -1, 14, 11, 14, 6, 11, 14, 11, 21, 7, 11, 21, 12, 21]);
});

function figure(seed: number, prefix = '') {
  let state = seed;
  const rnd = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const n = 6 + Math.floor(rnd() * 6);
  const nodes = Array.from({length: n}, (_, k) => ({id: `${prefix}n${k}`, label: `Node ${k} ` + 'detail '.repeat(1 + Math.floor(rnd() * 2))}));
  const links = [];
  for (let j = 1; j < n; j++) {
    const from = nodes.slice(0, j).filter(() => rnd() < 0.35).map(n => n.id);
    if (!from.length) from.push(nodes[Math.floor(rnd() * j)]!.id);
    const to = nodes[j]!.id;
    if (seed % 2 && from.length > 1) links.push({from, to});
    else for (const id of from) links.push({from: id, to});
  }
  const opts = {theme: 'blue' as const, title: `Figure ${seed}`, ...(seed % 8 < 6 ? {width: seed % 3 ? 740 : 940} : {canvas: {width: 1920, height: 1080, minText: 18}})};
  return diagram(opts).add(causeTree(nodes, links, {dir: seed % 3 ? 'up' : 'down', fold: true}));
}

const draw = (spec: ReturnType<typeof figure>) => renderInBrowser(spec, {measure: ({text, size}) => ({w: text.length * size * 0.56, h: size})});

class ObservedMap<K, V> extends Map<K, V> {
  misses = 0;
  hits = 0;
  constructor(mode: 'use' | 'skip' | 'check') {
    super();
    this.mode = mode;
  }
  private readonly mode: 'use' | 'skip' | 'check';
  override get(key: K): V | undefined {
    const value = super.get(key);
    if (this.mode !== 'use' || value === undefined) this.misses++;
    else this.hits++;
    return this.mode === 'use' ? value : undefined;
  }
  override set(key: K, value: V): this {
    if (this.mode === 'skip') return this;
    if (this.mode === 'check' && super.has(key)) {
      assert.deepEqual(value, super.get(key), 'the same memo input yielded a different result when computed again');
    }
    return super.set(key, value);
  }
}

type Stage = NonNullable<ReturnType<ReturnType<typeof routeMemos.create>['stage']['get']>>;

class CheckedStages extends ObservedMap<string, Stage> {
  // Run the stage body even if its result was recorded, to compare the actual output
  // when the cluster memo is warm with the output when the cluster is computed afresh.
  override has(): boolean { return false; }
}

test('60 cause trees match a fresh computation with both route memos disabled', async t => {
  let enabled = true;
  const calls: {stage: ObservedMap<string, Stage>; track: ObservedMap<string, number[] | null>}[] = [];
  t.mock.method(routeMemos, 'create', () => {
    const stage = new ObservedMap<string, Stage>(enabled ? 'use' : 'skip');
    const track = new ObservedMap<string, number[] | null>(enabled ? 'use' : 'check');
    const memo = {stage, track};
    calls.push(memo);
    return memo;
  });
  for (let seed = 1; seed <= 60; seed++) {
    const spec = figure(seed);
    enabled = true;
    const cached = await draw(spec);
    enabled = false;
    const fresh = await draw(spec);
    assert.equal(cached.svg, fresh.svg, `seed ${seed}`);
  }
  assert.ok(calls.some(({track}) => track.hits > 0));
});

test('the same band in one layout reuses work across routing attempts', async t => {
  const stages: ObservedMap<string, Stage>[] = [];
  t.mock.method(routeMemos, 'create', () => {
    const stage = new ObservedMap<string, Stage>('use');
    stages.push(stage);
    return {stage, track: new Map()};
  });
  const one = figure(35);
  const two = {...one, bands: [...one.bands, ...figure(35, 'other-').bands]};
  await draw(one);
  await draw(two);
  assert.equal(stages.length, 2);
  const [first, second] = stages;
  assert.ok(first && second && first.misses > 0);
  assert.ok(second.misses < 2 * first.misses);
  assert.ok(second.hits > first.hits);
});

test('draws get fresh route memos even after another figure or a failed layout', async t => {
  const create = routeMemos.create;
  const first = figure(35), other = figure(36);
  const made: ReturnType<typeof create>[] = [];
  t.mock.method(routeMemos, 'create', () => {
    const memo = create();
    made.push(memo);
    return memo;
  });
  const svg = (await draw(first)).svg;
  assert.equal((await draw(first)).svg, svg);
  assert.notEqual((await draw(other)).svg, svg);
  const bad = figure(36).add(causeTree([{id: 'x', label: 'X'}], [{from: 'missing', to: 'x'}]));
  await assert.rejects(draw(bad), /missing/);
  assert.equal((await draw(first)).svg, svg);
  assert.equal(made.length, 5);
  assert.equal(new Set(made.map(m => m.stage)).size, 5);
  assert.equal(new Set(made.map(m => m.track)).size, 5);
  assert.ok(made[0]?.stage.size);
});

test('the track memo distinguishes the same cluster with a different bend in the next gap', () => {
  const sizes = [[74, 59], [88, 45], [74, 67], [82, 44], [85, 51], [76, 61], [93, 51], [99, 69], [73, 64]] as const;
  const nodes = sizes.map(([w, h], i) => ({id: `n${i}`, size: {w, h}}));
  const pairs = [[0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 3], [1, 6], [1, 7], [3, 6], [4, 5], [4, 7], [5, 7], [5, 8], [6, 8]] as const;
  const edges = pairs.map(([from, to]) => ({from: `n${from}`, to: `n${to}`}));
  const lay = layoutWithLanes(nodes, edges, {dir: 'right', gap: 28, levelGap: 64});
  const groups = new Map([[1, 3], [5, 3], [3, 5], [9, 5], [4, 6], [6, 6], [7, 7], [10, 7], [12, 8], [13, 8]]);
  const route = (memo: ReturnType<typeof routeMemos.create>) => routeLayered(lay, p => p, 22, i => groups.get(i), undefined,
    true, false, false, false, false, 1, false, {headRun: 26, turnRun: 30, andPorts: true}, true, 1, memo);

  // The seven turns choose the same tracks at both spacings. One of their arrows bends at
  // x=486 or x=493 in the next gap, so both scorings must have their own entries.
  const stage = new CheckedStages('check');
  const track = new ObservedMap<string, number[] | null>('check');
  const expected = route({stage, track});
  const placement = [303, 303, 317, 303, 317, 331, 331];
  const entries = [...track].filter(([, xs]) => xs?.length === placement.length && xs.every((x, k) => Math.round(x) === placement[k]));
  assert.equal(entries.length, 2);
  assert.deepEqual(route({stage, track: new Map(track)}), expected);
  assert.deepEqual(route({stage, track: new Map([...track].reverse())}), expected);
});

test('a rejected placement leaves the same gap turns with a cold or warm cluster memo', () => {
  const sizes = [[60, 52], [98, 65], [84, 67], [98, 61], [61, 56], [68, 56], [79, 69], [69, 71], [77, 67]] as const;
  const nodes = sizes.map(([w, h], i) => ({id: `n${i}`, size: {w, h}}));
  const pairs = [[0, 2], [0, 3], [1, 4], [1, 5], [1, 6], [1, 7], [1, 8], [2, 3], [2, 4], [2, 7], [3, 4], [3, 5], [3, 6], [3, 7], [4, 5], [4, 6], [5, 8], [6, 7]] as const;
  const edges = pairs.map(([from, to]) => ({from: `n${from}`, to: `n${to}`}));
  const lay = layoutWithLanes(nodes, edges, {dir: 'right', gap: 28, levelGap: 64, alap: {keep: []}});
  const groups = new Map<number, number>();
  const byHead = new Map<string, number[]>();
  lay.edges.forEach((edge, i) => byHead.set(edge.to, [...byHead.get(edge.to) ?? [], i]));
  for (const [head, cohort] of byHead) {
    if (cohort.length >= 2) for (const i of cohort.slice(0, 2)) groups.set(i, Number(head.slice(1)));
  }
  const stage = new CheckedStages('check');
  const track = new ObservedMap<string, number[] | null>('check');
  const route = (memo: ReturnType<typeof routeMemos.create>) => routeLayered(lay, p => p, 22, i => groups.get(i),
    undefined, true, false, true, true, true, 1, false, {headRun: 26, turnRun: 30, andPorts: true}, true, 1, memo);
  const expected = route({stage, track});
  assert.ok([...track.values()].includes(null));
  assert.deepEqual(route({stage, track: new Map([...track].reverse())}), expected);
});
