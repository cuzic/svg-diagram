// ADR 0123: a transition's route: 'outer' (a lane outside the states, face to face; forward arrows on the low side, returns on the high side) and the
// states-outer-hint that names the transitions to write it on.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {arrowDiagram, checkDiagram, closeMeasurer, diagram, flowchart, renderDiagram, stateDiagram} from '../lib/dsl.ts';
import {bendsOf, crossingsOf, parallelRuns} from '../lib/polyline-metrics.ts';
import {evalConnector, fitConnector} from '../lib/pptx/geom.ts';
import {faceEnds} from '../lib/layered-route.ts';
import type {LayeredLayout} from '../lib/graph-layout.ts';
import {statesOuterFindings} from '../lib/verify-states-outer.ts';
import {validateSpec} from '../lib/spec.ts';
import type {LaidOutStates, StateItem, Transition} from '../lib/types/diagrams.ts';

test.after(() => closeMeasurer());

type Pt = {x: number; y: number};
const S = (id: string, label = id, extra: Partial<StateItem> = {}): StateItem => ({id, label, ...extra});
const LIB = [S('a', '予約受付'), S('b', '取り置き'), S('c', '貸出中')];
const O = {route: 'outer'} as const;
// the library's book reservation (ADR 0123): a -> b -> c, the shortcut a -> c and the returns c -> b, c -> a
const libT = (r: object = O): Transition[] => [
  {from: 'a', to: 'b', label: '在庫あり'}, {from: 'b', to: 'c', label: '来館'},
  {from: 'a', to: 'c', label: '窓口で即貸出', ...r}, {from: 'c', to: 'b', label: '延長申請', ...r}, {from: 'c', to: 'a', label: '返却後に再予約', ...r},
];

const laid = async (band: unknown, opts: object = {}) => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: '例', ...opts}).add(band as never));
  return {t: laidOut.laidOut.find(b => b.type === 'states') as LaidOutStates, verdict};
};
const edge = (t: LaidOutStates, from: string, to: string) => {
  const e = t.edges.find(x => x.from === from && x.to === to);
  assert.ok(e, `${from} -> ${to}`);
  return e;
};
const node = (t: LaidOutStates, id: string) => { const a = t.anchors.find(x => x.id === id); assert.ok(a, id); return a; };
const arrows = (t: LaidOutStates): Pt[][] => t.edges.filter(e => e.from !== e.to).map(e => e.points);
const crossings = (t: LaidOutStates): number => crossingsOf(arrows(t), {margin: 2, tol: 0.5});
const runs = (t: LaidOutStates): number => new Set(parallelRuns(arrows(t), 4).map(r => `${r.a}:${r.b}`)).size;
const bends = (t: LaidOutStates): number => arrows(t).reduce((n, r) => n + bendsOf(r), 0);
const segDist = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy);
};
const distTo = (p: Pt, pts: Pt[]): number => Math.min(...pts.slice(1).map((q, k) => segDist(p, pts[k]!, q)));
/** every label's middle is at least 4px nearer its own arrow than any other arrow */
const labelsOwnTheirArrows = (t: LaidOutStates): void => {
  for (const l of t.labels) {
    const c = {x: l.x + l.w / 2, y: l.y + l.h / 2}, own = distTo(c, t.edges[l.edge]!.points);
    t.edges.forEach((e, k) => { if (k !== l.edge) assert.ok(distTo(c, e.points) >= own + 4, `label ${l.text}: ${own} from its arrow, ${distTo(c, e.points)} from ${e.from} -> ${e.to}`); });
  }
};

test('ADR 0123 repro (dir right): the shortcut above, the two returns below, nested; 0 crossings, 0 runs, 6 bends, the states in a row', async () => {
  const before = await laid(stateDiagram(LIB, libT({}), {dir: 'right'}));
  assert.deepEqual([crossings(before.t), runs(before.t), bends(before.t)], [2, 1, 12]); // main: tangled
  const {t, verdict} = await laid(stateDiagram(LIB, libT(), {dir: 'right'}));
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual([crossings(t), runs(t), bends(t)], [0, 0, 6]);
  const ys = ['a', 'b', 'c'].map(id => node(t, id).y + node(t, id).h / 2);
  assert.ok(ys.every(y => Math.abs(y - ys[0]!) < 0.5), `centres ${ys}`);
  const top = Math.min(...t.nodes.map(n => n.y)), bottom = Math.max(...t.nodes.map(n => n.y + n.h));
  const ac = edge(t, 'a', 'c').points, cb = edge(t, 'c', 'b').points, ca = edge(t, 'c', 'a').points;
  assert.ok(ac.every(p => p.y <= top + 0.5));
  for (const pts of [ac, cb, ca]) assert.equal(bendsOf(pts), 2);
  assert.ok(cb.every(p => p.y >= bottom - 0.5) && ca.every(p => p.y >= bottom - 0.5));
  assert.ok(Math.max(...ca.map(p => p.y)) > Math.max(...cb.map(p => p.y)), 'c -> a takes the lane outside c -> b');
  assert.ok(ca[0]!.x > cb[0]!.x, 'on the bottom of c, c -> a (outer) is right of c -> b (inner)');
  labelsOwnTheirArrows(t);
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: '例'}).add(stateDiagram(LIB, libT(), {dir: 'right'})), {name: 's.svg', budget: 'cacheOnly'});
  assert.match(svg, /返却後に再予約/);
});

test('ADR 0123 repro (dir down): forward on the left, returns on the right, 0 crossings, ends 6px inside the faces', async () => {
  const {t, verdict} = await laid(stateDiagram(LIB, libT(), {dir: 'down'}));
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual([crossings(t), runs(t)], [0, 0]);
  const left = Math.min(...t.nodes.map(n => n.x)), right = Math.max(...t.nodes.map(n => n.x + n.w));
  assert.ok(edge(t, 'a', 'c').points.every(p => p.x <= left + 0.5));
  for (const [f, to] of [['c', 'b'], ['c', 'a']] as const) assert.ok(edge(t, f, to).points.every(p => p.x >= right - 0.5));
  // the two returns share the right side of c (36px tall): each end 6px inside it
  const c = node(t, 'c');
  for (const e of [edge(t, 'c', 'b'), edge(t, 'c', 'a')]) assert.ok(e.points[0]!.y >= c.y + 6 - 0.01 && e.points[0]!.y <= c.y + c.h - 6 + 0.01);
  labelsOwnTheirArrows(t);
});

test('ADR 0123 D2: dir auto turning down keeps the sides (forward left, returns right)', async () => {
  const {t} = await laid(stateDiagram(LIB, libT(), {dir: 'auto'}), {width: 520});
  assert.ok(node(t, 'b').y > node(t, 'a').y + node(t, 'a').h, 'turned down');
  const left = Math.min(...t.nodes.map(n => n.x)), right = Math.max(...t.nodes.map(n => n.x + n.w));
  assert.ok(edge(t, 'a', 'c').points.every(p => p.x <= left + 0.5));
  assert.ok(edge(t, 'c', 'a').points.every(p => p.x >= right - 0.5));
});

test('ADR 0123 D3.6: a self-loop with a label on b: the shortcut lane runs above the loop and its label; a loop on c keeps the middle of its top', async () => {
  const states = [S('a', '予約受付'), S('b', '取り置き'), S('c', '貸出中で延長を待っている状態')];
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'a', to: 'c', label: '即貸出', ...O}, {from: 'b', to: 'b', label: '再連絡'}, {from: 'c', to: 'c', label: '督促'}];
  const {t, verdict} = await laid(stateDiagram(states, ts, {dir: 'right'}));
  assert.deepEqual(verdict.problems, []);
  const lane = Math.min(...edge(t, 'a', 'c').points.map(p => p.y)), loop = edge(t, 'b', 'b').points, chip = t.labels.find(l => l.text === '再連絡')!;
  assert.ok(lane < Math.min(...loop.map(p => p.y)) && lane < chip.y, 'the lane is above the loop and its label');
  assert.equal(crossingsOf([edge(t, 'a', 'c').points, loop, edge(t, 'c', 'c').points]), 0);
  // the end of a -> c on c's top keeps clear of c's loop (and its label)
  const c = node(t, 'c'), end = edge(t, 'a', 'c').points.at(-1)!, ccChip = t.labels.find(l => l.text === '督促')!;
  if (Math.abs(end.y - c.y) < 0.5) assert.ok(end.x < ccChip.x - 4 || end.x > ccChip.x + ccChip.w + 4, 'not under the loop label');
});

test('ADR 0123 D3.2: an end with another state between it and the lane leaves from the side; nothing runs through a state', async () => {
  // b and x are on one layer, stacked: the lower one has the upper one between it and the lane above
  const states = [S('a'), S('b'), S('x'), S('c'), S('d')];
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'a', to: 'x'}, {from: 'b', to: 'c'}, {from: 'x', to: 'c'}, {from: 'c', to: 'd'}, {from: 'b', to: 'd', ...O}, {from: 'x', to: 'd', ...O}];
  const {t, verdict} = await laid(stateDiagram(states, ts, {dir: 'right'}));
  assert.deepEqual(verdict.problems, []);
  const upper = node(t, 'b').y < node(t, 'x').y ? 'b' : 'x', lower = upper === 'b' ? 'x' : 'b';
  const fromUpper = edge(t, upper, 'd').points[0]!, fromLower = edge(t, lower, 'd').points[0]!;
  assert.ok(Math.abs(fromUpper.y - node(t, upper).y) < 0.5, 'the upper one leaves its top face');
  assert.ok(Math.abs(fromLower.x - (node(t, lower).x + node(t, lower).w)) < 0.5, 'the lower one leaves its right side');
});

test('ADR 0123 D3.4: two lanes on one side that interleave cross once; nested ones do not', async () => {
  const st = ['a', 'b', 'c', 'd'].map(id => S(id));
  const chain: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'd'}];
  const inter = await laid(stateDiagram(st, [...chain, {from: 'a', to: 'c', ...O}, {from: 'b', to: 'd', ...O}], {dir: 'right'}));
  assert.equal(crossings(inter.t), 1);
  assert.deepEqual(inter.verdict.problems, []);
  const nested = await laid(stateDiagram(st, [...chain, {from: 'a', to: 'd', ...O}, {from: 'b', to: 'c', ...O}], {dir: 'right'}));
  assert.equal(crossings(nested.t), 0);
});

test('ADR 0123 D3.5: two forward arrows into one top face: the outer lane ends right of the inner one, no crossing', async () => {
  const st = ['a', 'b', 'x', 'c'].map(id => S(id, `状態 ${id} の長い名前`));
  const {t} = await laid(stateDiagram(st, [{from: 'a', to: 'b'}, {from: 'b', to: 'x'}, {from: 'x', to: 'c'}, {from: 'a', to: 'c', ...O}, {from: 'b', to: 'c', ...O}], {dir: 'right'}));
  assert.equal(crossings(t), 0);
  assert.ok(edge(t, 'a', 'c').points.at(-1)!.x > edge(t, 'b', 'c').points.at(-1)!.x);
});

test('ADR 0123 D2 / D3.3: with a route in the band, the returns of returns: outer go below and leave their faces; route: inline keeps one inside', async () => {
  const st = ['a', 'b', 'c', 'd'].map(id => S(id));
  const chain: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'd'}];
  const {t} = await laid(stateDiagram(st, [...chain, {from: 'd', to: 'a'}, {from: 'a', to: 'c', ...O}], {dir: 'right', returns: 'outer'}));
  const bottom = Math.max(...t.nodes.map(n => n.y + n.h)), da = edge(t, 'd', 'a').points;
  assert.ok(da.every(p => p.y >= bottom - 0.5), 'the return goes below');
  assert.equal(bendsOf(da), 2, 'from face to face');
  assert.ok(t.edges.find(e => e.from === 'd')?.outer);
  const inline = await laid(stateDiagram(st, [...chain, {from: 'd', to: 'a', route: 'inline'}], {dir: 'right', returns: 'outer'}));
  const none = await laid(stateDiagram(st, [...chain, {from: 'd', to: 'a'}], {dir: 'right'}));
  assert.deepEqual(edge(inline.t, 'd', 'a').points, edge(none.t, 'd', 'a').points, 'route: inline draws the return as with no returns');
});

test('ADR 0123: route on a one-layer return only (dir right, no lane above): no problem; straighten: false draws the outer arrows alike', async () => {
  const one = await laid(stateDiagram(LIB, [{from: 'a', to: 'b', label: '在庫あり'}, {from: 'b', to: 'c', label: '来館'}, {from: 'c', to: 'b', label: '延長申請', ...O}], {dir: 'right'}));
  assert.deepEqual(one.verdict.problems, []);
  const a = await laid(stateDiagram(LIB, libT(), {dir: 'right'})), b = await laid(stateDiagram(LIB, libT(), {dir: 'right', straighten: false}));
  for (const [f, to] of [['a', 'c'], ['c', 'b'], ['c', 'a']] as const) assert.equal(bendsOf(edge(b.t, f, to).points), bendsOf(edge(a.t, f, to).points));
});

test('ADR 0123 D3.2: a one-layer return whose two states both have a labelled loop on the lane side (dir down) stops the build, naming the loop', async () => {
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'a', ...O}, {from: 'a', to: 'a', label: '確認'}, {from: 'b', to: 'b', label: '確認'}];
  await assert.rejects(checkDiagram(diagram({theme: 'blue', title: '例'}).add(stateDiagram([S('a'), S('b')], ts, {dir: 'down'}))), /transition b -> a: route: 'outer' cannot go outside here \(.*self-loop with its label.*remove route, or change dir\)/);
});

test('ADR 0123 D1 / D4: route on a loop, a wrong value and route on a flowchart edge stop with how to fix it; the spec says where', async () => {
  assert.throws(() => stateDiagram([S('a')], [{from: 'a', to: 'a', ...O}]), /transition a -> a: route does not apply to a loop to the same state \(it is always drawn outside; remove route\)/);
  assert.throws(() => stateDiagram([S('a'), S('b')], [{from: 'a', to: 'b', route: 'side' as never}]), /route must be 'inline' or 'outer' \(got side\)/);
  assert.throws(() => flowchart([{id: 'a', label: 'a'}, {id: 'c', label: 'c'}], [{from: 'a', to: 'c', route: 'outer'} as never]), /flowchart\(\): edge a -> c has route: route is for stateDiagram\(\) \(a flowchart already takes its returns outside: returns: 'outer'\)/);
  const spec = (route: string, to = 'b') => ({version: 1, title: '例', parts: [{type: 'stateDiagram', states: [{id: 'a', label: 'A'}, {id: 'b', label: 'B'}], transitions: [{from: 'a', to, route}]}]});
  assert.ok(validateSpec(spec('outer', 'a')).some(i => i.path.endsWith('transitions[0].route') && /loop/.test(i.message)));
  assert.ok(validateSpec(spec('inline')).some(i => i.path.includes('transitions[0].route')));
  assert.deepEqual(validateSpec(spec('outer')), []);
});

test('ADR 0123 D4: the PPTX connector of an outer arrow passes through the points of its route', async () => {
  const {t} = await laid(stateDiagram(LIB, libT(), {dir: 'right'}));
  assert.equal(t.edges.filter(x => x.outer).length, 3);
  for (const e of t.edges.filter(x => x.outer)) {
    const fit = fitConnector(e.points);
    assert.ok(fit.ok, `${e.from} -> ${e.to}`);
    const got = evalConnector(fit.x);
    // a U whose two ends are level gets the 1pt the connector needs across (pptx/geom.ts MIN_EXT)
    assert.ok(e.points.every(p => got.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 1.5)), `${e.from} -> ${e.to}: ${JSON.stringify(got)} vs ${JSON.stringify(e.points)}`);
  }
});

test('ADR 0123 D3.5: a round state takes one outer end, at the middle of its face; the next leaves from its side', async () => {
  const st = [S('a', 'a', {shape: 'circle'}), S('b', '取り置き'), S('c', '貸出中'), S('d', '返却')];
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'd'}, {from: 'a', to: 'c', ...O}, {from: 'a', to: 'd', ...O}];
  const {t, verdict} = await laid(stateDiagram(st, ts, {dir: 'right'}));
  assert.deepEqual(verdict.problems, []);
  const a = node(t, 'a'), ends = [edge(t, 'a', 'c').points[0]!, edge(t, 'a', 'd').points[0]!];
  const onTop = ends.filter(p => Math.abs(p.y - a.y) < 0.5);
  assert.equal(onTop.length, 1, 'one end on the top of the circle');
  assert.ok(Math.abs(onTop[0]!.x - (a.x + a.w / 2)) < 0.5, 'at its middle');
  assert.ok(Math.abs(edge(t, 'a', 'd').points[0]!.y - a.y) < 0.5, 'the outer lane (a -> d) wins the place');
});

test('ADR 0123 D3.6 (dir down): a return in a lane on the right of states with self-loops: the loops, their labels and the lane do not meet', async () => {
  const st = ['a', 'b', 'c'].map(id => S(id, `状態 ${id}`));
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'a', label: 'やり直す', ...O}, {from: 'a', to: 'a', label: '再確認する'}, {from: 'c', to: 'c', label: '保留'}];
  const {t, verdict} = await laid(stateDiagram(st, ts, {dir: 'down'}));
  assert.deepEqual(verdict.problems, []);
  const lane = Math.max(...edge(t, 'c', 'a').points.map(p => p.x));
  for (const id of ['a', 'c']) assert.ok(Math.max(...edge(t, id, id).points.map(p => p.x)) < lane, `the loop of ${id} is inside the lane`);
  for (const l of t.labels.filter(x => x.text !== 'やり直す')) assert.ok(l.x + l.w < lane, `${l.text} is inside the lane`);
});

test('ADR 0123 D3.9: on a canvas the outer labels stay in the band, the next lane clear of the chip', async () => {
  const {t, verdict} = await laid(stateDiagram(LIB, libT(), {dir: 'right'}), {canvas: {width: 1130, height: 600, minText: 26, fit: 'content'}});
  assert.deepEqual(verdict.problems, []);
  for (const l of t.labels) assert.ok(l.y >= t.y - 0.5 && l.y + l.h <= t.y + t.h + 0.5, `${l.text} in the band`);
  const cb = Math.max(...edge(t, 'c', 'b').points.map(p => p.y)), ca = Math.max(...edge(t, 'c', 'a').points.map(p => p.y)), chip = t.labels.find(l => l.text === '延長申請')!;
  assert.ok(ca - cb >= chip.h + 12 - 0.5, `${ca - cb} between the lanes for a ${chip.h}px chip`);
});

// ---- U2: states-outer-hint ----
const hintOf = (v: {findings: {rule: string; severity: string; message: string; data?: unknown}[]}) => v.findings.find(f => f.rule === 'states-outer-hint');

test('ADR 0123 D5: the tangled repro (no route) gets a warn naming a -> c, c -> b, c -> a and what it was tried to', async () => {
  const {verdict} = await laid(stateDiagram(LIB, libT({})));
  const h = hintOf(verdict);
  assert.ok(h);
  assert.equal(h.severity, 'warn');
  assert.equal(h.message, "stateDiagram: 矢印の交差 2 箇所、同じ線上の重なり 1 組。a → c・c → b・c → a に route: 'outer' を書くと、交差 0 箇所・重なり 0 組になる(試した結果)。外側を回る矢印は、前向きが上(dir: 'down' で左)、戻りが下(右)");
  assert.deepEqual((h.data as {edges: unknown}).edges, [{index: 2, from: 'a', to: 'c'}, {index: 3, from: 'c', to: 'b'}, {index: 4, from: 'c', to: 'a'}]);
  const accepted = await laid(stateDiagram(LIB, libT({})), {accept: {'states-outer-hint': '研修の図はこのままでよい'}});
  assert.equal(hintOf(accepted.verdict)?.severity, 'info');
});

test('ADR 0123 D5: no hint without a tangle, without a candidate, when the trial is no better, or on a flowchart / arrowDiagram', async () => {
  // untangled
  assert.equal(hintOf((await laid(stateDiagram(LIB, [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'a'}]))).verdict), undefined);
  // a -> b -> c -> d -> e with a -> d and b -> e: one crossing inside, and one between the interleaved lanes outside
  const five = ['a', 'b', 'c', 'd', 'e'].map(id => S(id));
  const fiveT: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'd'}, {from: 'd', to: 'e'}, {from: 'a', to: 'd'}, {from: 'b', to: 'e'}];
  const plain = await laid(stateDiagram(five, fiveT, {dir: 'right'}));
  const tried = await laid(stateDiagram(five, fiveT.map((t, i) => i >= 4 ? {...t, ...O} : t), {dir: 'right'}));
  assert.ok(crossings(plain.t) + runs(plain.t) > 0 && crossings(tried.t) + runs(tried.t) >= crossings(plain.t) + runs(plain.t), `${crossings(plain.t)} ${runs(plain.t)} -> ${crossings(tried.t)} ${runs(tried.t)}`);
  assert.equal(hintOf(plain.verdict), undefined);
  // the same tangle as a flowchart, and an arrow diagram (its transitions are made for the author)
  assert.equal(hintOf((await laid(flowchart(LIB.map(s => ({id: s.id, label: s.label})), libT({}) as never))).verdict), undefined);
  // an arrow diagram marks its band (its transitions are made from the activities), and a band so marked gets no hint however tangled
  const [ad] = arrowDiagram([{from: 1, to: 2, name: '設計', days: 5}, {from: 2, to: 3, name: '試作', days: 8}]);
  assert.equal((ad as {hint?: boolean}).hint, false);
  assert.equal(hintOf((await laid(Object.assign(stateDiagram(LIB, libT({})), {hint: false as const}))).verdict), undefined);
});

test('faceEnds: ends on the faces toward the lane, a self-loop keeps the middle, a neighbour pair with no face is blocked', () => {
  // a | b | c in a row (layout axes), a -> c in a lane above (y = -20), b -> a in a lane below (y = 80)
  const box = (x: number) => ({x, y: 0, w: 60, h: 40});
  const lay = {nodes: new Map([['a', box(0)], ['b', box(100)], ['c', box(200)]]), layers: new Map([['a', 0], ['b', 1], ['c', 2]]), w: 260, h: 40, edges: [
    {from: 'a', to: 'c', index: 0, points: [{x: 30, y: 20}, {x: 31, y: -20}, {x: 229, y: -20}, {x: 230, y: 20}], reversed: false, self: false, outer: true as const},
    {from: 'b', to: 'a', index: 1, points: [{x: 130, y: 20}, {x: 129, y: 80}, {x: 31, y: 80}, {x: 30, y: 20}], reversed: true, self: false, outer: true as const},
  ]} as LayeredLayout;
  const plain = faceEnds(lay, {loopSide: 'low'});
  assert.deepEqual(plain.ends.get(0), {tail: {x: 30, y: 0}, head: {x: 230, y: 0}});
  assert.deepEqual(plain.ends.get(1), {tail: {x: 130, y: 40}, head: {x: 30, y: 40}});
  assert.deepEqual(plain.blocked, []);
  // loops with a wide label on every top face: a -> c has no room there (each stretch beside the loop is under 12px); b -> a below is not touched
  const loops = faceEnds(lay, {loopSide: 'low', loop: () => ({clear: 26, turn: 18})});
  assert.equal(loops.ends.get(0), undefined);
  assert.ok(loops.ends.get(1)?.tail);
  // the same on the bottom faces: b -> a (neighbouring layers) can meet neither face
  assert.deepEqual(faceEnds(lay, {loopSide: 'high', loop: () => ({clear: 26, turn: 18})}).blocked, [1]);
});

test('statesOuterFindings: a band with outerHint gets the warn; one without gets nothing', () => {
  const band = {type: 'states', x: 0, y: 0, w: 10, h: 10, outerHint: {crossings: 1, runs: 0, after: {crossings: 0, runs: 0}, edges: [{index: 1, from: 'a', to: 'c'}]}} as unknown as LaidOutStates;
  const [f] = statesOuterFindings(band);
  assert.equal(f?.rule, 'states-outer-hint');
  assert.equal(f?.severity, 'warn');
  assert.match(f?.message ?? '', /矢印の交差 1 箇所、同じ線上の重なり 0 組。a → c に route: 'outer' を書くと、交差 0 箇所・重なり 0 組になる/);
  assert.deepEqual(statesOuterFindings({...band, outerHint: undefined}), []);
});

test('statesProblems (ADR 0123 D3.7): an outer arrow\'s label above the band is a problem; an inner arrow\'s is not', async () => {
  const {statesProblems} = await import('../lib/verify-base.ts');
  const band = (outer: boolean) => ({x: 0, y: 20, w: 300, h: 60, anchors: [], edges: [{from: 'a', to: 'c', points: [{x: 10, y: 30}, {x: 200, y: 30}], ...(outer ? {outer: true as const} : {})}], labels: [{text: '即貸出', x: 50, y: 5, w: 60, h: 22, edge: 0}]});
  assert.match(statesProblems(band(true)).join('\n'), /label "即貸出" runs outside the figure above or below/);
  assert.deepEqual(statesProblems(band(false)), []);
});

test('ADR 0123 D3.2 (review M1): side ends of two states of one layer turn in lane order: the outer lane turns nearer the states, no crossing between them', async () => {
  const st = [S('s', '開始'), S('p', '状態P'), S('q', '状態Q'), S('x', '状態X'), S('y', '状態Y'), S('z', '状態Z')];
  const ts: Transition[] = [{from: 's', to: 'p'}, {from: 's', to: 'q'}, {from: 'p', to: 'p', label: 'くり返し処理'}, {from: 'p', to: 'x'}, {from: 'q', to: 'x'}, {from: 'x', to: 'y'}, {from: 'y', to: 'z'}, {from: 'p', to: 'z', label: '飛ぶP', ...O}, {from: 'q', to: 'y', label: '飛ぶQ', ...O}];
  const {t, verdict} = await laid(stateDiagram(st, ts, {dir: 'right'}), {width: 1300});
  assert.deepEqual(verdict.problems, []);
  assert.equal(crossingsOf([edge(t, 'p', 'z').points, edge(t, 'q', 'y').points], {margin: 2, tol: 0.5}), 0);
});

test('ADR 0123 D3.5 (owner 2026-12-22, review round 2): the outer arrow keeps the diamond\'s corner, its answers keep their paths: no crossing', async () => {
  const st = [S('s', '開始'), S('d', '判断', {shape: 'diamond'}), S('y', 'はい側'), S('n', 'いいえ側'), S('e', '終わり')];
  const base: Transition[] = [{from: 's', to: 'd'}, {from: 'd', to: 'y', label: 'はい'}, {from: 'd', to: 'n', label: 'いいえ'}, {from: 'y', to: 'e'}, {from: 'n', to: 'e'}];
  for (const dir of ['right', 'down'] as const) {
    for (const extra of [{from: 'd', to: 'e', label: '直行', ...O}, {from: 'e', to: 'd', label: '戻す', ...O}] as Transition[]) {
      const {t, verdict} = await laid(stateDiagram(st, [...base, extra], {dir}));
      const what = `${extra.from} -> ${extra.to} ${dir}`;
      assert.deepEqual(verdict.problems, [], what);
      assert.equal(crossings(t), 0, what);
      const outer = edge(t, extra.from, extra.to).points, at = extra.from === 'd' ? outer[0]! : outer.at(-1)!;
      const d = node(t, 'd');
      assert.ok(dir === 'right' ? Math.abs(at.x - (d.x + d.w / 2)) < 0.5 : Math.abs(at.y - (d.y + d.h / 2)) < 0.5, `${what}: on the corner of d`);
      for (const e of t.edges.filter(x => x.from === 'd' && !x.outer)) assert.ok(Math.hypot(e.points[0]!.x - at.x, e.points[0]!.y - at.y) > 1, `${what}: shares the corner with d -> ${e.to}`);
    }
  }
});

test('ADR 0123 D3.5 (review round 2 M2-3): a diamond whose answers do not leave from its corners lets its outer arrow take the corner (it builds)', async () => {
  const st = [S('s', '開始'), S('d', '判断', {shape: 'diamond'}), S('y', 'はい側'), S('n', 'いいえ側'), S('m', '保留中'), S('e', '終わり')];
  const base: Transition[] = [{from: 's', to: 'd'}, {from: 'd', to: 'y', label: 'はい'}, {from: 'd', to: 'n', label: 'いいえ'}, {from: 'y', to: 'e'}, {from: 'n', to: 'e'}, {from: 'm', to: 'm', label: '再確認を待つ'}, {from: 'm', to: 'e'}];
  for (const [extra, dir] of [[{from: 'd', to: 'm', label: '保留', ...O}, 'right'], [{from: 'd', to: 'm', label: '保留', ...O}, 'down'], [{from: 'm', to: 'd', label: '戻る', ...O}, 'right']] as const) {
    const {t, verdict} = await laid(stateDiagram(st, [...base, extra], {dir}));
    assert.deepEqual(verdict.problems, [], `${extra.from} -> ${extra.to} ${dir}`);
    const d = node(t, 'd'), end = extra.from === 'd' ? edge(t, 'd', 'm').points[0]! : edge(t, 'm', 'd').points.at(-1)!;
    assert.ok(dir === 'right' ? Math.abs(end.x - (d.x + d.w / 2)) < 0.5 : Math.abs(end.y - (d.y + d.h / 2)) < 0.5, 'on the corner of d');
  }
});

test('ADR 0123 D3.2: a two-layer arrow whose two ends both have a state between them and the lane goes round with 4 bends, its lane above every state', async () => {
  const st = ['a', 'b', 'c', 'd', 'e', 'f'].map(x => S(x, `状態${x.toUpperCase()}`));
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'a', to: 'c'}, {from: 'b', to: 'd'}, {from: 'c', to: 'd'}, {from: 'd', to: 'e'}, {from: 'd', to: 'f'}, {from: 'c', to: 'f', label: '飛ぶ', ...O}];
  const {t, verdict} = await laid(stateDiagram(st, ts, {dir: 'right'}), {width: 1300});
  assert.deepEqual(verdict.problems, []);
  const p = edge(t, 'c', 'f').points, top = Math.min(...t.anchors.map(a => a.y));
  assert.equal(bendsOf(p), 4);
  assert.ok(Math.min(...p.map(q => q.y)) < top, 'the lane is above the states');
});

test('ADR 0123 D2: a return that returns: \'outer\' alone takes above goes below once a route is written; the route takes the side above', async () => {
  const st = ['a', 'b', 'c', 'd'].map(x => S(x, `状態${x.toUpperCase()}`));
  const ts: Transition[] = [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'd'}, {from: 'c', to: 'a', label: '戻る'}, {from: 'b', to: 'd', label: '飛ぶ'}];
  const sides = async (tr: Transition[]) => {
    const {t, verdict} = await laid(stateDiagram(st, tr, {dir: 'right', returns: 'outer'}));
    assert.deepEqual(verdict.problems, []);
    const top = Math.min(...t.anchors.map(a => a.y)), bottom = Math.max(...t.anchors.map(a => a.y + a.h));
    const side = (from: string, to: string) => { const ys = edge(t, from, to).points.map(q => q.y); return Math.min(...ys) < top - 1 ? 'above' : Math.max(...ys) > bottom + 1 ? 'below' : 'inside'; };
    return [side('c', 'a'), side('b', 'd')];
  };
  assert.equal((await sides(ts))[0], 'above', 'returns: outer alone picks the side above for this figure');
  assert.deepEqual(await sides(ts.map(x => x.from === 'b' && x.to === 'd' ? {...x, ...O} : x)), ['below', 'above']);
});

test('ADR 0123 D3.2 (review round 3 M3-1): a side-form turn does not lie along the turn of a long arrow in its gap', async () => {
  const st = [S('s0', '状態0'), S('s1', '状態1'), S('s2', '状態2'), S('s3', '状態3', {shape: 'pill'})];
  const ts: Transition[] = [{from: 's0', to: 's1', label: '進む0'}, {from: 's1', to: 's2', label: '進む1', ...O}, {from: 's2', to: 's3'}, {from: 's0', to: 's2'}, {from: 's1', to: 's1', label: '再'}, {from: 's2', to: 's0', label: '戻る2'}, {from: 's2', to: 's1', ...O}];
  for (const width of [undefined, 1200]) {
    const {t, verdict} = await laid(stateDiagram(st, ts, {dir: 'right'}), width ? {width} : {});
    assert.deepEqual(verdict.problems, []);
    assert.equal(runs(t), 0, `width ${width}`);
  }
});

// #670: returns: 'outer' left the label 延長申請 above the picture; the check passed and svg-lint stopped the build
test('#670 returns: outer: every label stays inside the picture, and the check passes (density compact too)', async () => {
  for (const density of [undefined, 'compact'] as const) {
    const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', ...(density ? {density} : {})}).add(stateDiagram(LIB, libT({}), {returns: 'outer'})));
    const t = laidOut.laidOut.find(b => b.type === 'states') as LaidOutStates;
    for (const l of t.labels) assert.ok(l.y >= 0 && l.y + l.h <= laidOut.canvasHeight, `${density}: label ${l.text} at y ${l.y}..${l.y + l.h} of ${laidOut.canvasHeight}`);
    assert.deepEqual(verdict.problems, [], String(density));
  }
});

test('#670 the check stops a label past the top of the picture, as svg-lint does in the build', async () => {
  // no margin above and three labels between two states: one chip has no clear spot inside, and the first choice is above the band
  const ts: Transition[] = [0, 1, 2].map(i => ({from: 'a', to: 'b', label: `遷移その${i}の名前`}));
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: '例', pad: {x: 20, y: 0}}).add(stateDiagram([S('a', 'A'), S('b', 'B')], ts)));
  assert.deepEqual(verdict.problems, ['states: label "遷移その0の名前" runs outside the picture above or below (raise pad.y, shorten the label, or change dir)']);
});
