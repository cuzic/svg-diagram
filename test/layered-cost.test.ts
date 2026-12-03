import assert from 'node:assert/strict';
import test from 'node:test';
import {crossingsAt, layoutLayered} from '../lib/graph-layout.ts';
import type {LayeredOpts, Pt} from '../lib/graph-layout.ts';
import {arrowOf, corridorLoad, gapFor, layoutWithLanes, scoreOf2} from '../lib/layered-route.ts';
import {crossingsOfRuns, runsOfPath, runsTogether} from '../lib/polyline-metrics.ts';

const rngOf = (seed: number) => (n: number): number => Math.floor((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32 * n);

function oldCrossings(row: string[], succ: Map<string, string[]>, pos: Map<string, number>): number {
  const links: [number, number][] = [];
  for (const u of row) for (const v of succ.get(u)!) links.push([pos.get(u)!, pos.get(v)!]);
  let crossings = 0;
  for (const [i, a] of links.entries()) for (const b of links.slice(i + 1)) {
    if ((a[0] - b[0]) * (a[1] - b[1]) < 0) crossings++;
  }
  return crossings;
}

test('crossingsAt matches the old count for random rows, with repeated endpoints and reused scratch space', () => {
  const int = rngOf(551), seen: number[] = [];
  for (let k = 0; k < 500; k++) {
    const from = Array.from({length: int(12)}, (_, i) => 'u' + i);
    const to = Array.from({length: 1 + int(12)}, (_, i) => 'v' + i);
    const pos = new Map([...from.map((u, i) => [u, i] as const), ...to.map((v, i) => [v, i] as const)]);
    const succ = new Map(from.map(u => [u, Array.from({length: int(9)}, () => to[int(to.length)]!)]));
    assert.equal(crossingsAt(from, succ, pos, seen), oldCrossings(from, succ, pos), `row ${k}`);
  }
});

type Segment = {p: Pt; q: Pt};
function oldParallel(u: Segment, v: Segment, lane: number, ends: boolean): boolean {
  const level = u.p.y === u.q.y;
  if (level !== (v.p.y === v.q.y) || (level ? u.p.x === u.q.x : u.p.y === u.q.y)) return false;
  const [axis, across] = level ? ['x', 'y'] as const : ['y', 'x'] as const;
  const gap = Math.abs(u.p[across] - v.p[across]);
  const a0 = Math.min(u.p[axis], u.q[axis]), a1 = Math.max(u.p[axis], u.q[axis]);
  const b0 = Math.min(v.p[axis], v.q[axis]), b1 = Math.max(v.p[axis], v.q[axis]);
  return ends ? gap < 0.5 && Math.max(a0, b0) - Math.min(a1, b1) < lane : gap < lane && Math.min(a1, b1) - Math.max(a0, b0) > 4;
}

function oldScore(mine: Pt[][][], rest: Pt[][][], lane: number) {
  const arrow = (st: Pt[][]) => {
    const points = st.flat(), xs = points.map(p => p.x), ys = points.map(p => p.y);
    return {x0: Math.min(...xs) - 4, x1: Math.max(...xs) + 4, y0: Math.min(...ys) - 4, y1: Math.max(...ys) + 4,
      runs: st.map(r => runsOfPath(r)), segs: st.flatMap(r => r.slice(1).map((q, i) => ({p: r[i]!, q})))};
  };
  const cluster = mine.map(arrow), others = rest.map(arrow);
  let cross = 0, par = 0, real = 0, touch = 0;
  for (const [i, x] of cluster.entries()) for (const y of cluster.slice(i + 1).concat(others)) {
    if (!(x.x0 <= y.x1 && y.x0 <= x.x1 && x.y0 <= y.y1 && y.y0 <= x.y1)) continue;
    for (const a of x.runs) for (const b of y.runs) real += crossingsOfRuns(a, b);
    if (x.segs.some(u => y.segs.some(v => runsTogether(u, v)))) cross++;
    else if (x.segs.some(u => y.segs.some(v => oldParallel(u, v, lane, true)))) touch++;
    if (x.segs.some(u => y.segs.some(v => oldParallel(u, v, lane, false)))) par++;
  }
  return {cross: cross + real, par, real, touch};
}

test('scoreOf2 matches the old score on random stretches', () => {
  const int = rngOf(70);
  const stretch = (): Pt[] => {
    let x = int(40) / 2, y = int(40) / 2;
    return Array.from({length: 2 + int(8)}, () => {
      const dir = int(6), step = (int(40) - 20) / 2;
      if (dir < 3) x += step;
      if (dir > 2) y += step;
      if (dir === 5) x += step;
      return {x, y};
    });
  };
  const arrows = () => Array.from({length: int(5)}, () => Array.from({length: 1 + int(3)}, stretch));
  for (let k = 0; k < 500; k++) {
    const mine = arrows(), rest = arrows(), lane = 6 + int(15);
    assert.deepEqual(scoreOf2(mine.map(arrowOf), rest.map(arrowOf), lane), oldScore(mine, rest, lane), `cluster ${k}`);
  }
});

test('scoreOf2 keeps strict cutoffs for gap, overlap and distance between ends', () => {
  const run = (a: number, b: number, y: number): Pt[][] => [[{x: a, y}, {x: b, y}]];
  const mine = [run(0, 10, 0)], lane = 6;
  for (const [name, rest] of [
    ['gap 4', [run(0, 10, 4)]], ['overlap 4', [run(6, 20, 0)]],
    ['gap 0.5', [run(11, 20, 0.5)]], ['lane gap', [run(0, 10, lane)]],
    ['lane end gap', [run(10 + lane, 20, 0)]],
  ] as const) {
    assert.deepEqual(scoreOf2(mine.map(arrowOf), rest.map(arrowOf), lane), oldScore(mine, [...rest], lane), name);
  }
});

test('regap matches two placements, including folds, self-loops, outer lanes and default gaps', () => {
  const nodes = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({id, size: {w: 42 + i * 4, h: 26 + i * 2}}));
  const edges = ['ab', 'bc', 'cd', 'ad', 'da', 'cc', 'ed'].map(([from, to]) => ({from: from!, to: to!}));
  for (const dir of ['right', 'down'] as const) for (const levelGap of [undefined, 20, 150]) {
    const opts = {
      dir, coord: 'bk', transpose: true, back: [4], outer: {which: 'declared', gap: 18, step: 14, side: 'low'}, fold: 100,
      ...(levelGap === undefined ? {} : {levelGap}),
    } satisfies LayeredOpts & {back: number[]};
    const first = layoutLayered(nodes, edges, opts);
    for (const chip of [0, 100]) {
      const need = gapFor(corridorLoad(first), chip);
      const want = need > (levelGap ?? 0) ? layoutLayered(nodes, edges, {...opts, levelGap: need}) : first;
      assert.deepEqual(layoutWithLanes(nodes, edges, opts, chip), want, `${dir}, ${levelGap}, chip ${chip}`);
    }
  }
});
