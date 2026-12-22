// ADR 0088 U4 (D2): a straight left/right connect() that crosses a group title becomes an elbow automatically.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {box, branch, bracket, callout, checkDiagram, closeMeasurer, connect, diagram, group, image, node, renderDiagram, row, spacer} from '../lib/dsl.ts';
import {makePng} from './helpers/png.ts';
import {endCells} from '../lib/connect-geometry.ts';
import {collectRects} from '../lib/placed-definitions.ts';
import type {ConnectBand, LaidOutConnect} from '../lib/types/containers.ts';
import type {DiagramOpts, Rect} from '../lib/types/core.ts';
import type {CheckRect} from '../lib/types/verdicts.ts';

test.after(() => closeMeasurer());

// The C2 repro (ADR 背景, invented wording): b is a bare node, c sits in three nested groups.
const c2bands = () => row([
  group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
  group([row([
    node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
    group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster'})], {title: 'Private subnet', dashed: true})], {title: 'VPC'}),
  ], {cols: [3, 8], gap: 56})], {title: 'Cloud'}),
], {cols: [3, 12], gap: 64});
const c2 = (label?: string, diagramOpts: Pick<DiagramOpts, 'connectDefaults'> = {}) => {
  const d = diagram({theme: 'blue', ...diagramOpts}).add(c2bands());
  d.add(connect('a:right', 'b:left'));
  d.add(connect('b:right', 'c:left', label === undefined ? {} : {label}));
  return d;
};
const conn = (laidOut: Awaited<ReturnType<typeof checkDiagram>>['laidOut'], from: string) =>
  laidOut.connects.find((c): c is LaidOutConnect => c.fromLabel === from)!;

test('C2 without a label: the straight connect becomes an elbow and passes', async () => {
  const {laidOut, verdict} = await checkDiagram(c2());
  assert.deepEqual(verdict.problems, []);
  const c = conn(laidOut, 'b:right');
  assert.equal(c.autoRoute, 'elbow');
  assert.equal(c.route, 'elbow');
  assert.equal(c.bend, 'end', 'first clearing candidate in M3 order wins');
  assert.equal(c.points.length, 4);
  const s = diagram({theme: 'blue'}).add(c2bands());
  s.add(connect('a:right', 'b:left'));
  s.add(connect('b:right', 'c:left', {route: 'straight'}));
  const sc = conn((await checkDiagram(s)).laidOut, 'b:right');
  assert.deepEqual([c.from, c.to], [sc.from, sc.to], 'endpoints do not move');
  const {svg, verdict: v2} = await renderDiagram(c2(), {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(v2.problems, []);
  assert.match(svg, /d="M[\d.]+,[\d.]+( L[\d.]+,[\d.]+){3}"/, 'one 4-point elbow path is drawn');
});

test('C2 with a label: the line switches and U5 slides the label clear', async () => {
  const {laidOut, verdict} = await checkDiagram(c2('UDP'));
  const c = conn(laidOut, 'b:right');
  assert.equal(c.autoRoute, 'elbow');
  assert.equal(c.route, 'elbow');
  assert.deepEqual(verdict.problems, []);
});

test('a switched line whose label lands on its own end keeps the auto note (m1, n2)', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('b:right', 'c:left', {label: 'UDP payload checksum offload engine'}));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.equal(conn(laidOut, 'b:right').autoRoute, 'elbow');
  assert.ok(verdict.problems.some(p => /label "UDP payload checksum offload engine" overlaps its own end/.test(p) && p.includes(' （見出しを避けるため自動で折れ線にした）')), verdict.problems.join(' / '));
});

test('a switched chip slides along its leg clear of the end boxes (m1: endsOf)', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('b:right', 'c:left', {label: 'UDP payload checksum offload engine/des', chip: true}));
  const {laidOut} = await checkDiagram(d);
  const c = conn(laidOut, 'b:right');
  assert.equal(c.autoRoute, 'elbow');
  assert.equal(c.route, 'elbow');
  const pill = c.chipBox;
  assert.ok(pill, 'a chip draws its pill');
  // the pill rides the longest leg: its center is the leg point the layout picked (labelY sits 5px above it)
  const legs = c.points.slice(0, -1).map((p, i) => ({p, q: c.points[i + 1]!}));
  const longest = legs.reduce((a, b) => Math.abs(b.q.x - b.p.x) + Math.abs(b.q.y - b.p.y) > Math.abs(a.q.x - a.p.x) + Math.abs(a.q.y - a.p.y) ? b : a);
  assert.ok(c.labelX !== undefined && c.labelY !== undefined);
  const cx = c.labelX, cy = c.labelY - 5;
  const onLeg = (longest.p.x === longest.q.x && Math.abs(cx - longest.p.x) <= 1 && cy >= Math.min(longest.p.y, longest.q.y) - 1 && cy <= Math.max(longest.p.y, longest.q.y) + 1)
    || (longest.p.y === longest.q.y && Math.abs(cy - longest.p.y) <= 1 && cx >= Math.min(longest.p.x, longest.q.x) - 1 && cx <= Math.max(longest.p.x, longest.q.x) + 1);
  assert.ok(onLeg, `chip center (${cx}, ${cy}) rides the longest leg`);
  // ... and the pill touches neither end box (the endsOf mutant parks it on the from box)
  const cells = endCells(c, collectRects(laidOut));
  assert.ok(cells);
  const overlaps = (r: Rect, b: Rect): boolean => !(b.x + b.w <= r.x || r.x + r.w <= b.x || b.y + b.h <= r.y || r.y + r.h <= b.y);
  assert.ok(!overlaps(cells[0], pill) && !overlaps(cells[1], pill), 'pill clear of both end boxes');
});

test('a switched line is drawn with its new path in the inventory (m4)', async () => {
  const {laidOut} = await checkDiagram(c2());
  const c = conn(laidOut, 'b:right');
  assert.equal(c.autoRoute, 'elbow');
  const items = laidOut.inventory.items.filter(item => item.kind === 'connector');
  assert.equal(items.length, 2);
  assert.deepEqual(items.map(item => item.owner).sort(), ['a>b', 'b>c']);
  assert.deepEqual(items.find(item => item.owner === 'b>c'), {kind: 'connector', owner: 'b>c', points: c.points});
  assert.equal(c.points.length, 4, 'the inventory carries the elbow, not the straight line');
});

test("a 'straight' written stays straight and keeps the U1 error", async () => {
  const d = c2();
  d.add(connect('b:right', 'c:left', {route: 'straight'}));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.ok(verdict.problems.some(p => /group title "Cluster"/.test(p) && /bend: 'auto'/.test(p)), verdict.problems.join(' / '));
  const bc = laidOut.connects.filter(c => c.fromLabel === 'b:right');
  assert.equal(bc.length, 2);
  assert.equal(bc.filter(c => c.autoRoute === 'elbow').length, 1, 'only the unwritten line switches');
});

test("connectDefaults route 'straight' counts as written: no switch", async () => {
  const {laidOut, verdict} = await checkDiagram(c2(undefined, {connectDefaults: {route: 'straight'}}));
  assert.ok(verdict.problems.some(p => /group title/.test(p)), verdict.problems.join(' / '));
  assert.ok(laidOut.connects.every(c => c.autoRoute === undefined));
});

test('branch() keeps its shape across a title (and keeps the loop guidance: a fan cannot take bend auto)', async () => {
  const f = diagram({theme: 'blue'}).add(
    box({id: 's', title: 'Source'}),
    group([box({id: 't', title: 'Target'})], {title: 'A fairly long centered title for the fan', titleAlign: 'center'}),
  );
  f.add(...branch('s:right', [{to: 't:left'}]));
  const {laidOut, verdict} = await checkDiagram(f);
  const c = laidOut.connects[0]!;
  assert.equal(c.fan, true);
  assert.equal(c.autoRoute, undefined);
  assert.ok(verdict.problems.some(p => /group title/.test(p) && /loop-under/.test(p) && !/routes it around the title/.test(p)), verdict.problems.join(' / '));
  // a forward fan elbow across a title also keeps the loop guidance (a fan cannot take bend auto)
  const g = diagram({theme: 'blue'}).add(
    row([group([], {frame: false}), box({id: 's', title: 'Source'})], {cols: [5, 7]}),
    row([
      group([row([box({id: 't', title: 'Target'}), group([], {frame: false})], {cols: [2, 10]})], {title: 'A fairly long centered title for the fan'}),
      group([], {frame: false}),
    ], {cols: [9, 3]}),
  );
  g.add(...branch('s:left', [{to: 't:right'}]));
  const {laidOut: gl, verdict: gv} = await checkDiagram(g);
  const fc = gl.connects[0]!;
  assert.equal(fc.fan, true);
  assert.equal(fc.route, 'elbow');
  assert.equal(fc.bend, 0.5);
  assert.equal(fc.autoRoute, undefined);
  assert.ok(gv.problems.some(p => /group title/.test(p) && /loop-under/.test(p) && !/routes it around the title/.test(p)), gv.problems.join(' / '));
});

test('via, up/down lines and annotations never switch', async () => {
  const v = diagram({theme: 'blue'}).add(
    row([box({id: 's', title: 'Source'}), group([box({id: 't', title: 'Target'})], {title: 'Frame'})], {cols: [6, 6]}),
  );
  v.add(connect('s:right', 't:left', {via: {to: 'group'}}));
  assert.equal((await checkDiagram(v)).laidOut.connects[0]!.autoRoute, undefined);
  const u = diagram({theme: 'blue'}).add(
    box({id: 'top', title: 'Top'}),
    group([box({id: 'low', title: 'Low'})], {title: 'Frame'}),
  );
  u.add(connect('top:bottom', 'low:top'));
  const up = (await checkDiagram(u)).laidOut.connects[0]!;
  assert.equal(up.route, 'straight');
  assert.equal(up.autoRoute, undefined);
  const a = diagram({theme: 'blue'}).add(
    row([box({id: 'x', title: 'X'}), box({id: 'y', title: 'Y'})]),
    group([box({title: 'Z'})], {title: 'Frame'}),
  );
  a.add(bracket('x:left', 'y:right', {side: 'below'}));
  a.add(callout('x', {text: 'Note', side: 'above'}));
  for (const c of (await checkDiagram(a)).laidOut.connects) assert.equal(c.autoRoute, undefined);
});

// C2 with two boxes in the way: every elbow leg runs into M1 or M2, so no candidate clears. The narrow columns and
// gap keep the slanted line steep enough to run through the left end of the Cluster title.
const blockedBands = () => row([
  group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
  group([row([
    node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
    box({id: 'm1', title: 'M1'}),
    box({id: 'm2', title: 'M2'}),
    group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster alpha test environment'})], {title: 'Private subnet area for staging', dashed: true})], {title: 'VPC'}),
  ], {cols: [1, 1, 1, 6], gap: 24})], {title: 'Cloud'}),
], {cols: [3, 12], gap: 64});

test('when no bend clears, the line stays straight with the loop-under advice (m3)', async () => {
  const d = diagram({theme: 'blue'}).add(blockedBands());
  d.add(connect('b:right', 'c:left'));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'straight');
  assert.equal(c.autoRoute, undefined);
  assert.ok(verdict.problems.some(p => /group title/.test(p) && /no elbow bend clears it/.test(p) && /loop-under/.test(p) && !/bend: 'auto' routes/.test(p)), verdict.problems.join(' / '));
});

test('a written straight across a title keeps the U1 elbow+auto advice (m3)', async () => {
  const d = diagram({theme: 'blue'}).add(blockedBands());
  d.add(connect('b:right', 'c:left', {route: 'straight'}));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.equal(laidOut.connects[0]!.route, 'straight');
  assert.ok(verdict.problems.some(p => /group title/.test(p) && /route: 'elbow' with bend: 'auto' routes it around the title/.test(p)), verdict.problems.join(' / '));
});

test('a written bend:auto keeps its path (M3)', async () => {
  const d = c2();
  d.add(connect('a:right', 'b:left', {route: 'elbow', bend: 'auto'}));
  const auto = (await checkDiagram(d)).laidOut.connects[2]!;
  assert.equal(auto.route, 'elbow');
  assert.equal(auto.bend, 'auto', 'no re-pick: a re-pick would set a concrete bend');
  assert.equal(auto.autoRoute, undefined);
  assert.equal(auto.points.length, 4);
});

test('a written elbow across a title advises bend:auto (U1 8b revisit); written auto keeps the loop fallback', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('b:right', 'c:left', {route: 'elbow', bend: 0.6}));
  const {laidOut, verdict} = await checkDiagram(d);
  const elbow = laidOut.connects[0]!;
  assert.equal(elbow.route, 'elbow');
  assert.equal(elbow.bend, 0.6);
  assert.equal(elbow.autoRoute, undefined);
  assert.ok(verdict.problems.some(p => /group title "Private subnet"/.test(p) && /bend: 'auto' routes it around the title/.test(p)), verdict.problems.join(' / '));
  const auto = diagram({theme: 'blue'}).add(blockedBands());
  auto.add(connect('b:right', 'c:left', {route: 'elbow', bend: 'auto'}));
  const {laidOut: la, verdict: va} = await checkDiagram(auto);
  assert.equal(la.connects[0]!.autoRoute, undefined);
  assert.ok(va.problems.some(p => /group title/.test(p) && /loop-under/.test(p) && !/bend: 'auto' routes/.test(p)), va.problems.join(' / '));
});

test('written marks what the author (or the defaults) set, and nothing else', () => {
  assert.deepEqual(connect('a', 'b', {route: 'straight'}).written, {route: true});
  assert.deepEqual(connect('a', 'b', {}).written, undefined);
  assert.deepEqual(connect('a', 'b', {labelAt: 0.3, label: 'x'}).written, {labelAt: true});
  const d = diagram({theme: 'blue', connectDefaults: {route: 'elbow'}});
  d.add(connect('a', 'b'));
  assert.deepEqual((d.bands[0] as ConnectBand).written, {route: true});
});

test('shared geometry: routePoints, placeElbowLabel, pathSegments', async () => {
  const {routePoints, elbowPoints, placeElbowLabel, pathSegments} = await import('../lib/connect-geometry.ts');
  const band = {route: 'elbow', bend: 0.5, bendOffset: undefined, dip: 32} as const;
  assert.deepEqual(routePoints(band, {x: 0, y: 0}, {x: 100, y: 50}, 'right'),
    [{x: 0, y: 0}, {x: 50, y: 0}, {x: 50, y: 50}, {x: 100, y: 50}]);
  assert.deepEqual(elbowPoints(0.5, undefined, {x: 0, y: 0}, {x: 100, y: 50}, 'right'),
    [{x: 0, y: 0}, {x: 50, y: 0}, {x: 50, y: 50}, {x: 100, y: 50}]);
  assert.deepEqual(routePoints({...band, bend: 'start'}, {x: 0, y: 0}, {x: 100, y: 50}, 'right')[1], {x: 14, y: 0});
  assert.deepEqual(routePoints({...band, bend: 'end'}, {x: 0, y: 0}, {x: 100, y: 50}, 'right')[1], {x: 86, y: 0});
  assert.deepEqual(routePoints({route: 'straight', bend: 0.5, bendOffset: undefined, dip: 32}, {x: 0, y: 0}, {x: 100, y: 50}, 'right'),
    [{x: 0, y: 0}, {x: 100, y: 50}]);
  const far = {from: {x: -1000, y: -1000, w: 10, h: 10}, to: {x: 1000, y: 1000, w: 10, h: 10}};
  assert.deepEqual(placeElbowLabel(false, [{x: 0, y: 0}, {x: 50, y: 0}, {x: 50, y: 50}, {x: 100, y: 50}], 20, far), {labelX: 25, labelY: -6});
  assert.deepEqual(placeElbowLabel(true, [{x: 0, y: 0}, {x: 50, y: 0}, {x: 50, y: 50}, {x: 100, y: 50}], 20, far), {labelX: 25, labelY: 5});
  assert.deepEqual(pathSegments([{x: 0, y: 0}, {x: 10, y: 0}]), [{x: -3, y: -3, w: 16, h: 6}]);
  assert.deepEqual(pathSegments([{x: 5, y: 5}]), []);
});

test('shared judgement: connectSegmentHits, across, endCells', async () => {
  const {connectSegmentHits, across, endCells, isOwnConnectEnd} = await import('../lib/connect-geometry.ts');
  const lc = (o: object) => ({fromId: 'a', toId: 'b', fromLabel: 'a:right', toLabel: 'b:left', ...o} as LaidOutConnect);
  const cell = (id: string | null, x: number, y: number, w: number, h: number, extra = {}): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h, ...extra} as CheckRect);
  const seg = {x: 100, y: 22, w: 100, h: 6};
  const c = lc({points: [{x: 103, y: 25}, {x: 197, y: 25}], pathSegments: [seg]});
  const on = (o: object) => lc({points: [{x: 103, y: 25}, {x: 197, y: 25}], pathSegments: [seg], ...o});
  assert.equal(isOwnConnectEnd(c, cell('a', 0, 0, 100, 50)), true);
  assert.equal(isOwnConnectEnd(c, cell('t', 500, 15, 60, 20)), false);
  assert.equal(connectSegmentHits(c, 0, cell('a', 0, 0, 100, 50)), null, 'own end by id');
  assert.equal(connectSegmentHits(c, 0, cell('x', 0, 0, 100, 50, {holds: ['a']})), null, 'own end by holds');
  assert.equal(connectSegmentHits(on({fromArea: {x: 90, y: 0, w: 120, h: 50}}), 0, cell(null, 100, 10, 50, 20)), null, 'own end by area');
  assert.equal(connectSegmentHits(on({toVia: {x: 90, y: 0, w: 120, h: 50}}), 0, cell(null, 100, 10, 50, 20)), null, 'own end by via frame');
  assert.deepEqual(connectSegmentHits(c, 0, cell('t', 120, 15, 60, 20)), {dx: 60, dy: 6});
  assert.equal(connectSegmentHits(c, 0, cell('t', 500, 15, 60, 20)), null, 'clear');
  assert.equal(connectSegmentHits(on({points: [{x: 3, y: 3}, {x: 7, y: 3}], pathSegments: [{x: 0, y: 0, w: 10, h: 6}]}), 0, cell('t', 9.5, 0, 10, 6)), null, '0.5px is tolerance, not overlap');
  assert.deepEqual(connectSegmentHits(on({points: [{x: 3, y: 3}, {x: 7, y: 3}], pathSegments: [{x: 0, y: 0, w: 10, h: 6}]}), 0, cell('t', 9.4, 0, 10, 6))?.dx.toFixed(1), '0.6');
  const apart: CheckRect[] = [cell('a', 0, 0, 100, 50), cell('b', 200, 0, 100, 50)];
  assert.deepEqual(endCells(c, apart), [apart[0], apart[1]]);
  assert.deepEqual(endCells(lc({fromArea: {x: 1, y: 2, w: 3, h: 4}, fromId: 'zz'}), apart), [{x: 1, y: 2, w: 3, h: 4}, apart[1]]);
  assert.equal(endCells(lc({fromId: 'zz'}), apart), undefined);
  assert.equal(across(c, apart[0]!, apart[1]!), true);
  assert.equal(across(lc({fromLabel: 'a:bottom', toLabel: 'b:top'}), apart[0]!, apart[1]!), false);
  assert.equal(across(lc({fromId: 'b', toId: 'a'}), apart[0]!, apart[1]!), true, 'across reads sides and cell order, not ids');
});

test('retouch eligibility: every D2 exclusion, and only it, disqualifies', async () => {
  const {canAutoElbow, gapBend, retouchConnects} = await import('../lib/connect-retouch.ts');
  const seg = {x: 100, y: 22, w: 100, h: 6};
  const lc = (o: object): LaidOutConnect => ({
    type: 'connect', from: {x: 100, y: 25}, to: {x: 200, y: 25}, fromId: 'a', toId: 'b',
    fromLabel: 'a:right', toLabel: 'b:left', route: 'straight', bend: 0.5, dip: 32, arrow: 'end', line: 'solid',
    chip: false, labelAt: 0.5, points: [{x: 100, y: 25}, {x: 200, y: 25}], pathSegments: [seg], ...o,
  } as LaidOutConnect);
  const cell = (id: string | null, x: number, y: number, w: number, h: number, extra = {}): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h, ...extra} as CheckRect);
  const rects = [cell('a', 0, 0, 100, 50), cell('b', 200, 0, 100, 50), cell(null, 120, 15, 60, 20, {title: true})];
  assert.equal(canAutoElbow(lc({}), rects), true);
  for (const [name, o] of [
    ['non-straight route', {route: 'elbow'}],
    ['written.route mark', {written: {route: true}}],
    ['annot', {annot: {kind: 'bracket', side: 'below'}}],
    ['under', {under: 1}],
    ['fan', {fan: true}],
    ['plumb', {plumb: true}],
    ['via', {via: {to: 'group'}}],
    ['top/bottom sides', {fromLabel: 'a:bottom', toLabel: 'b:top'}],
    ['backward', {fromLabel: 'a:left', toLabel: 'b:right'}],
  ] as const) assert.equal(canAutoElbow(lc(o), rects), false, name);
  assert.equal(canAutoElbow(lc({fromId: 'zz'}), rects), false, 'no end cell');
  assert.equal(canAutoElbow(lc({}), rects.filter(r => r.title !== true)), false, 'no title hit');
  // gap bend: midpoint of the from box edge and the frame edge, as a fraction
  const wide = (o: object) => lc({to: {x: 300, y: 25}, ...o});
  assert.equal(gapBend(wide({}), [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)], [{x: -20, y: -20, w: 200, h: 100}]), 0.2);
  assert.equal(gapBend(wide({}), [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)], [{x: 250, y: -20, w: 200, h: 100}]), 0.375);
  assert.equal(gapBend(wide({}), [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)], []), undefined, 'no frame');
  assert.equal(gapBend(wide({}), [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)], [{x: -20, y: -20, w: 130, h: 100}]), undefined, 'gap under 16px');
  assert.equal(gapBend(wide({}), [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)], [{x: -10, y: -10, w: 130, h: 80}, {x: -20, y: -20, w: 200, h: 100}]), 0.2, 'nested frames: the outermost wins whatever order they come in');
  // direct pass: an eligible line switches to the first clearing bend, the rest pass through untouched
  const slanted = lc({to: {x: 200, y: 90}, points: [{x: 100, y: 25}, {x: 200, y: 90}], pathSegments: [{x: 100, y: 22, w: 100, h: 71}]});
  const written = lc({route: 'elbow', bend: 0.5});
  const out = retouchConnects([slanted, written], [], rects, {} as never, () => undefined);
  assert.equal(out[0]!.route, 'elbow');
  assert.equal(out[0]!.bend, 'start');
  assert.equal(out[0]!.autoRoute, 'elbow');
  assert.notEqual(out[0], slanted);
  assert.equal(out[1], written);
});

test('R2 direct: order, the title-crossing gate, and the fan/via/plumb exclusions (m1)', async () => {
  const {retouchConnects} = await import('../lib/connect-retouch.ts');
  const lc = (o: object): LaidOutConnect => ({
    type: 'connect', from: {x: 100, y: 25}, to: {x: 300, y: 90}, fromId: 'a', toId: 'b',
    fromLabel: 'a:right', toLabel: 'b:left', route: 'elbow', bend: 'auto', dip: 32, arrow: 'end', line: 'solid',
    chip: false, labelAt: 0.5, points: [{x: 100, y: 25}, {x: 200, y: 57}, {x: 200, y: 57}, {x: 300, y: 90}],
    pathSegments: [{x: 97, y: 22, w: 206, h: 71}], ...o,
  } as LaidOutConnect);
  const cell = (id: string | null, x: number, y: number, w: number, h: number, extra = {}): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h, ...extra} as CheckRect);
  const cells = [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)];
  // the title sits on the diagonal the layout picked, clear of every standard bend's legs
  const titled = [...cells, cell(null, 150, 40, 100, 30, {title: true})];
  const auto = lc({});
  const repicked = retouchConnects([auto], [], titled, {} as never, () => undefined)[0]!;
  assert.equal(repicked.bend, 'end', 'both end and start clear: the first in R2 order wins');
  assert.equal(repicked.autoRoute, undefined, 'a re-pick is not marked: auto means any bend');
  assert.notEqual(repicked, auto);
  // no title crossed: the line passes through untouched even though a re-pick would find a clear bend
  const quiet = lc({});
  assert.equal(retouchConnects([quiet], [], cells, {} as never, () => undefined)[0], quiet);
  // a fan, a via and a plumb line are never re-picked, however squarely they sit on a title
  for (const [name, o] of [['fan', {fan: true}], ['via', {via: {to: 'group'}}], ['plumb', {plumb: true}]] as const) {
    const held = lc(o);
    assert.equal(retouchConnects([held], [], titled, {} as never, () => undefined)[0], held, name);
  }
});

test('a winning bend may run over a backdrop picture, like check allows (m2)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elbow-backdrop-'));
  const pic = path.join(dir, 'pic.png');
  fs.writeFileSync(pic, makePng(240, 160));
  const d = diagram({theme: 'blue'}).add(image(pic, {alt: 'a workroom wall', width: 940, over: c2bands()}));
  d.add(connect('a:right', 'b:left'));
  d.add(connect('b:right', 'c:left'));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = conn(laidOut, 'b:right');
  assert.equal(c.route, 'elbow');
  assert.equal(c.autoRoute, 'elbow', 'the pass ignores the backdrop, as the check does');
  assert.deepEqual(verdict.problems, []);
});

test('the frame-gap bend wins end to end when every standard bend fails (m1)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elbow-gap-'));
  const pic = path.join(dir, 'pin.png');
  fs.writeFileSync(pic, makePng(30, 40));
  const pin = () => image(pic, {alt: 'a pin', width: 30});
  const d = diagram({theme: 'blue'}).add(
    row([group([row([box({id: 'b', title: 'Intake'}), group([], {frame: false})], {cols: [3, 9]})], {title: 'Staging area gateway for inbound parcels'}), box({id: 'lot', title: 'Overflow lot B'})], {cols: [5, 7]}),
    row([group([], {frame: false}), pin(), group([box({id: 'wide', title: 'Middle principals ledger of the region'})], {title: 'Regional oversight committee for the middle span'})], {cols: [3, 1, 8]}),
    row([box({id: 'pad', title: 'Pad'}), group([], {frame: false}), box({id: 'c', title: 'Target'})], {cols: [2, 8, 2]}),
  );
  d.add(connect('b:right', 'c:left'));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'elbow');
  assert.equal(c.autoRoute, 'elbow');
  assert.equal(typeof c.bend, 'number', 'a gap fraction, not end/start');
  assert.ok(typeof c.bend === 'number' && ![0.5, 0.25, 0.75].includes(c.bend), `a gap fraction, not a standard one (got ${String(c.bend)})`);
  assert.deepEqual(verdict.problems, []);
});

test('R2: a written bend:auto that layout parks on a title is re-picked clear', async () => {
  const bands = () => [
    row([box({id: 's', title: 'S'}), group([node({id: 't', icon: 'monitor', label: 'T'})], {title: 'An extremely long group title that wraps across the entire frame width twice over'})], {cols: [6, 6]}),
  ] as const;
  // phase 1: aim the from end at the title's middle (a valid @t inside the stretched box)
  const probe = await checkDiagram(diagram({theme: 'blue'}).add(...bands()));
  const all: {id?: string; type: string; x: number; y: number; w: number; h: number; inkBox?: {x: number; y: number; w: number; h: number}}[] = [];
  const walk = (bs: readonly {children?: typeof all}[]): void => bs.forEach(b => {
    all.push(b as never);
    if (b.children) walk(b.children as never);
  });
  walk(probe.laidOut.laidOut as never);
  const s = all.find(b => b.id === 's')!;
  const ink = all.find(b => b.type === 'caption')!.inkBox!;
  const t1 = (ink.y + ink.h / 2 - s.y) / s.h;
  assert.ok(t1 > 0 && t1 < 1, `aim inside the box, got t=${t1}`);
  const d = diagram({theme: 'blue'}).add(...bands());
  d.add(connect('s:right@' + t1, 't:left', {route: 'elbow', bend: 'auto'}));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.deepEqual(verdict.problems, []);
  assert.equal(laidOut.connects[0]!.bend, 'start', 'layout parks end on the title; the retouch re-picks start');
  assert.equal(laidOut.connects[0]!.autoRoute, undefined, 'a re-pick is not marked: auto means any bend');
});

test('the frame-gap bend wins when every standard bend fails', async () => {
  const {retouchConnects} = await import('../lib/connect-retouch.ts');
  const lc = (o: object): LaidOutConnect => ({
    type: 'connect', from: {x: 100, y: 25}, to: {x: 300, y: 90}, fromId: 'a', toId: 'b',
    fromLabel: 'a:right', toLabel: 'b:left', route: 'straight', bend: 0.5, dip: 32, arrow: 'end', line: 'solid',
    chip: false, labelAt: 0.5, points: [{x: 100, y: 25}, {x: 300, y: 90}], pathSegments: [{x: 97, y: 22, w: 206, h: 71}], ...o,
  } as LaidOutConnect);
  const cell = (id: string | null, x: number, y: number, w: number, h: number, extra = {}): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h, ...extra} as CheckRect);
  const rects = [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50), cell(null, 115, 20, 4, 10, {title: true})];
  const frame = {x: -50, y: -20, w: 170, h: 120};
  const out = retouchConnects([lc({})], [{}] as never, rects, {} as never, () => ({connectFrame: () => frame}) as never);
  assert.equal(out[0]!.route, 'elbow');
  assert.equal(out[0]!.bend, 0.05);
  assert.equal(out[0]!.autoRoute, 'elbow');
});

// ADR 0089 D4-6: a 3-point (L-shaped) elbow's label / chip sits on its line, not on the from-to diagonal. A is above B on two rows:
// a:bottom -> b:left is a vertical-first L, a:right -> b:top a horizontal-first one.
const lShape = (from: string, to: string, bcol: number, opts: {label: string; chip?: boolean; labelAt?: number}) => diagram({theme: 'blue'})
  .add(row([box({title: 'A', id: 'a', col: 1, span: 3})], {cols: 12}))
  .add(spacer(80))
  .add(row([box({title: 'B', id: 'b', col: bcol, span: 3})], {cols: 12}))
  .add(connect(from, to, {route: 'elbow', bend: 1, ...opts}));
const inside = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

test('connect(): a chip on an L-shaped elbow sits on one of its legs (both orientations)', async () => {
  for (const [from, to] of [['a:bottom', 'b:left'], ['a:right', 'b:top']] as const) {
    for (const labelAt of [undefined, 0.4, 0.9]) {
      const {laidOut, verdict} = await checkDiagram(lShape(from, to, 8, {label: 'Yes', chip: true, labelAt}));
      const c = conn(laidOut, from);
      assert.equal(c.points.length, 3, `${from}: an L`);
      assert.deepEqual(verdict.problems, [], `${from} labelAt ${labelAt}`);
      assert.ok(c.pathSegments.some(seg => inside(c.chipBox!, seg.x + seg.w / 2, seg.y + seg.h / 2) && inside(c.chipBox!, c.labelX!, c.labelY! - 5)), `${from} labelAt ${labelAt}: the chip is centred on a leg`);
    }
  }
});

test('connect(): a plain label on an L-shaped elbow clears its end boxes, long label too (both orientations)', async () => {
  for (const [from, to] of [['a:bottom', 'b:left'], ['a:right', 'b:top']] as const) {
    for (const [label, bcol] of [['Yes', 8], ['A long label here', 5]] as const) {
      const {laidOut, verdict} = await checkDiagram(lShape(from, to, bcol, {label}));
      assert.equal(conn(laidOut, from).points.length, 3, `${from}: an L`);
      assert.deepEqual(verdict.problems, [], `${from} "${label}"`);
    }
  }
});

test('connect(): a long plain label too wide for the horizontal leg goes beside the vertical leg, clear of both boxes', async () => {
  const d = diagram({theme: 'blue'})
    .add(row([box({title: 'A', id: 'a', col: 1, span: 4})], {cols: 12}))
    .add(spacer(80))
    .add(row([box({title: 'B', id: 'b', col: 4, span: 3})], {cols: 12}))
    .add(connect('a:bottom', 'b:left', {route: 'elbow', bend: 1, label: 'A long label here'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = conn(laidOut, 'a:bottom');
  assert.equal(c.points.length, 3, 'an L');
  assert.deepEqual(verdict.problems, []);
  const v = c.points[0]!, lb = c.labelBox!;
  assert.ok(lb.x + lb.w <= v.x - 1 || lb.x >= v.x + 1, 'the label is beside the vertical leg, not on it');
  assert.ok(Math.abs(lb.y + lb.h / 2 - (c.points[0]!.y + c.points[1]!.y) / 2) < 14, 'beside the middle of the vertical leg');
});

test('connect(): the outer side of an L is not used when it would leave the figure (U1 review M4)', async () => {
  const d = diagram({theme: 'blue'})
    .add(row([box({title: 'A', id: 'a', col: 1, span: 2})], {cols: 12}))
    .add(spacer(80))
    .add(row([box({title: 'B', id: 'b', col: 3, span: 3})], {cols: 12}))
    .add(connect('a:bottom', 'b:left', {route: 'elbow', bend: 1, label: 'A long label here'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = conn(laidOut, 'a:bottom');
  assert.ok(c.labelBox!.x >= 0 && c.labelBox!.x > c.points[0]!.x, 'on the inner side, inside the figure');
  assert.deepEqual(verdict.problems, []);
});

test('placeElbowLabel: a 3-point elbow rides the longer leg', async () => {
  const {placeElbowLabel} = await import('../lib/connect-geometry.ts');
  const far = {from: {x: -1000, y: -1000, w: 10, h: 10}, to: {x: 1000, y: 1000, w: 10, h: 10}};
  const horizLonger = [{x: 0, y: 0}, {x: 0, y: 40}, {x: 100, y: 40}];
  assert.deepEqual(placeElbowLabel(true, horizLonger, 20, far), {labelX: 50, labelY: 45});
  assert.deepEqual(placeElbowLabel(false, horizLonger, 20, far), {labelX: 50, labelY: 34});
  const vertLonger = [{x: 0, y: 0}, {x: 0, y: 100}, {x: 40, y: 100}];
  assert.deepEqual(placeElbowLabel(true, vertLonger, 20, far), {labelX: 0, labelY: 55});
  assert.deepEqual(placeElbowLabel(false, vertLonger, 20, far), {labelX: 20, labelY: 94});
  // a plain label too wide for the horizontal leg goes beside the vertical one; with no room anywhere, back to the diagonal
  const near = {from: {x: -50, y: 80, w: 60, h: 30}, to: {x: 10, y: 90, w: 200, h: 30}};
  assert.deepEqual(placeElbowLabel(false, vertLonger, 20, near), {labelX: -18, labelY: 55}); // the outer side of the L: left, away from the horizontal leg
  assert.deepEqual(placeElbowLabel(false, vertLonger, 20, {from: {x: -50, y: 30, w: 300, h: 100}, to: near.to}), {labelX: 20, labelY: 44});
  // a horizontal-first L whose horizontal leg lies left of the vertical one: the outer side is the right; and the font size sets the box and the offset
  assert.deepEqual(placeElbowLabel(false, [{x: -40, y: 100}, {x: 0, y: 100}, {x: 0, y: 0}], 20, {from: {x: -50, y: 80, w: 60, h: 30}, to: {x: 10, y: -10, w: 200, h: 10}}), {labelX: 18, labelY: 55});
  // the outer side leaves the span of the two end boxes (the figure's edge): the inner side instead
  assert.deepEqual(placeElbowLabel(false, [{x: -40, y: 100}, {x: 0, y: 100}, {x: 0, y: 0}], 20, {from: {x: -50, y: 80, w: 60, h: 30}, to: {x: 10, y: -10, w: 10, h: 10}}), {labelX: -18, labelY: 55});
  assert.deepEqual(placeElbowLabel(false, vertLonger, 20, near, 0.5, 24), {labelX: -18, labelY: 60});
  // a nearly straight L keeps the labelAt spot on the diagonal (it lies on the line)
  assert.deepEqual(placeElbowLabel(true, [{x: 0, y: 0}, {x: 0, y: 98}, {x: 4, y: 98}], 20, far, 0.4), {labelX: 2, labelY: 44});
});

test('placeElbowLabel: a chip of a large text is tested at the height labelRects draws it', async () => {
  const {placeElbowLabel} = await import('../lib/connect-geometry.ts');
  const L = [{x: 100, y: 140}, {x: 100, y: 160}, {x: 200, y: 160}], ends = {from: {x: 50, y: 80, w: 100, h: 60}, to: {x: 1000, y: 1000, w: 10, h: 10}};
  assert.deepEqual(placeElbowLabel(true, L, 20, ends, 0.5, 14), {labelX: 150, labelY: 165}); // a 24px pill clears the from box (bottom 140)
  assert.deepEqual(placeElbowLabel(true, L, 20, ends, 0.5, 32), {labelX: 168, labelY: 165}); // a 46px pill (137..183) would cut it: moved right past it
});
