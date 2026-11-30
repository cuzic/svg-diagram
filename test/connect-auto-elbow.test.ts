// ADR 0088 U4 (D2): a straight left/right connect() that crosses a group title becomes an elbow automatically.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, branch, bracket, callout, checkDiagram, closeMeasurer, connect, diagram, group, node, renderDiagram, row} from '../lib/dsl.ts';
import type {ConnectBand, LaidOutConnect} from '../lib/types/containers.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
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
  assert.deepEqual([c.from, c.to], [{x: 328.8, y: 104}, {x: 636.8, y: 240}], 'endpoints do not move');
  const {svg, verdict: v2} = await renderDiagram(c2(), {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(v2.problems, []);
  assert.match(svg, /d="M[\d.]+,[\d.]+( L[\d.]+,[\d.]+){3}"/, 'one 4-point elbow path is drawn');
});

test('C2 with a label: the line switches but the label still errors, with the auto note (U5 moves it)', async () => {
  const {laidOut, verdict} = await checkDiagram(c2('UDP'));
  const c = conn(laidOut, 'b:right');
  assert.equal(c.autoRoute, 'elbow');
  assert.equal(c.route, 'elbow');
  assert.ok(verdict.problems.some(p => /label "UDP" overlaps "group title/.test(p) && p.includes('（見出しを避けるため自動で折れ線にした）')), verdict.problems.join(' / '));
});

test("a 'straight' written stays straight and keeps the U1 error", async () => {
  const d = c2();
  d.add(connect('b:right', 'c:left', {route: 'straight'}));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.ok(verdict.problems.some(p => /group title "Private subnet"/.test(p) && /bend: 'auto'/.test(p)), verdict.problems.join(' / '));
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
  assert.ok(verdict.problems.some(p => /group title/.test(p) && /loop-under/.test(p)), verdict.problems.join(' / '));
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

// C2 with two boxes in the way: every elbow leg runs into M1 or M2, so no candidate clears.
const blockedBands = () => row([
  group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
  group([row([
    node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
    box({id: 'm1', title: 'M1'}),
    box({id: 'm2', title: 'M2'}),
    group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster alpha test environment'})], {title: 'Private subnet area for staging', dashed: true})], {title: 'VPC'}),
  ], {cols: [2, 2, 2, 6], gap: 56})], {title: 'Cloud'}),
], {cols: [3, 12], gap: 64});

test('when no bend clears, the line stays straight with the U1 error', async () => {
  const d = diagram({theme: 'blue'}).add(blockedBands());
  d.add(connect('b:right', 'c:left'));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'straight');
  assert.equal(c.autoRoute, undefined);
  assert.ok(verdict.problems.some(p => /group title/.test(p) && /bend: 'auto'/.test(p)), verdict.problems.join(' / '));
});

test('a written bend:auto keeps its path (M3)', async () => {
  const d = c2();
  d.add(connect('a:right', 'b:left', {route: 'elbow', bend: 'auto'}));
  const pts = (await checkDiagram(d)).laidOut.connects.map(c => c.points);
  assert.deepEqual(pts[2], [{x: 112.4, y: 180}, {x: 258.8, y: 180}, {x: 258.8, y: 104}, {x: 272.8, y: 104}]);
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
  const c = lc({});
  assert.equal(isOwnConnectEnd(c, cell('a', 0, 0, 100, 50)), true);
  assert.equal(isOwnConnectEnd(c, cell('t', 500, 15, 60, 20)), false);
  assert.equal(connectSegmentHits(c, seg, cell('a', 0, 0, 100, 50)), null, 'own end by id');
  assert.equal(connectSegmentHits(c, seg, cell('x', 0, 0, 100, 50, {holds: ['a']})), null, 'own end by holds');
  assert.equal(connectSegmentHits(lc({fromArea: {x: 90, y: 0, w: 120, h: 50}}), seg, cell(null, 100, 10, 50, 20)), null, 'own end by area');
  assert.equal(connectSegmentHits(lc({toVia: {x: 90, y: 0, w: 120, h: 50}}), seg, cell(null, 100, 10, 50, 20)), null, 'own end by via frame');
  assert.deepEqual(connectSegmentHits(c, seg, cell('t', 120, 15, 60, 20)), {dx: 60, dy: 6});
  assert.equal(connectSegmentHits(c, seg, cell('t', 500, 15, 60, 20)), null, 'clear');
  assert.equal(connectSegmentHits(c, {x: 0, y: 0, w: 10, h: 6}, cell('t', 9.5, 0, 10, 6)), null, '0.5px is tolerance, not overlap');
  assert.deepEqual(connectSegmentHits(c, {x: 0, y: 0, w: 10, h: 6}, cell('t', 9.4, 0, 10, 6))?.dx.toFixed(1), '0.6');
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
