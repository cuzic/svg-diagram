// ADR 0088 U5 (D3): only a connect label that check would flag is shifted along the line to a free spot;
// a written labelAt also works on elbows now.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, connect, diagram, group, node, row, spacer} from '../lib/dsl.ts';
import {elbowLabelAt} from '../lib/connect-geometry.ts';
import {hidesArrow, labelCover} from '../lib/connect-rules.ts';
import {collectRects} from '../lib/placed-definitions.ts';
import {rectOverlap} from '../lib/verify-base.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';
import type {Rect} from '../lib/types/core.ts';
import type {LaidOutDiagram} from '../lib/types/index.ts';
import type {CheckRect} from '../lib/types/verdicts.ts';

test.after(() => closeMeasurer());

// The C4 repro (ADR 背景, invented wording): the midpoint label lands on the target cell.
const c4bands = (gap: number) => row([
  node({id: 'p', icon: 'monitor', label: 'P'}),
  group([node({id: 'q', icon: 'monitor', label: 'Q'})], {title: 'Relay field office'}),
  node({id: 'r', icon: 'monitor', label: 'R'}),
  node({id: 's', icon: 'monitor', label: 'S'}),
], {cols: [2, 4, 3, 3], gap});
const c4 = (gap: number, label: string, opts = {}) => {
  const d = diagram({theme: 'blue'}).add(c4bands(gap));
  d.add(connect('p:right', 'q:left', {label, ...opts}));
  return d;
};
const SHIFT_TS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9];

/** The label's anchor point back on the line (a plain label rides 6px above it, a chip 5px below its top). */
const anchorOf = (c: LaidOutConnect): {x: number; y: number} =>
  ({x: c.labelX ?? 0, y: (c.labelY ?? 0) + (c.chip ? -5 : 6)});

/** The anchor sits on one of the route's segments (within rounding). */
const onLine = (c: LaidOutConnect): boolean => {
  const a = anchorOf(c);
  return c.points.slice(0, -1).some((p, i) => {
    const q = c.points[i + 1]!;
    const horiz = p.y === q.y, vert = p.x === q.x;
    if (horiz) return Math.abs(a.y - p.y) <= 1 && a.x >= Math.min(p.x, q.x) - 1 && a.x <= Math.max(p.x, q.x) + 1;
    if (vert) return Math.abs(a.x - p.x) <= 1 && a.y >= Math.min(p.y, q.y) - 1 && a.y <= Math.max(p.y, q.y) + 1;
    const dx = q.x - p.x, dy = q.y - p.y, len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : ((a.x - p.x) * dx + (a.y - p.y) * dy) / len2;
    if (t < 0 || t > 1) return false;
    return Math.hypot(a.x - (p.x + dx * t), a.y - (p.y + dy * t)) <= 1;
  });
};

/** The point at share f of a polyline's length, with whether its segment runs vertically. */
const pathPointAt = (points: {x: number; y: number}[], f: number): {x: number; y: number; vertical: boolean} => {
  const segs = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i]!, q = points[i + 1]!;
    segs.push({len: Math.hypot(q.x - p.x, q.y - p.y), p, q});
  }
  const total = segs.reduce((n, s) => n + s.len, 0);
  let rest = total * f;
  for (const s of segs) {
    if (rest <= s.len) {
      const t = s.len === 0 ? 0 : rest / s.len;
      return {x: s.p.x + (s.q.x - s.p.x) * t, y: s.p.y + (s.q.y - s.p.y) * t, vertical: s.p.x === s.q.x && s.p.y !== s.q.y};
    }
    rest -= s.len;
  }
  const last = points[points.length - 1]!;
  return {x: last.x, y: last.y, vertical: false};
};

const solidRects = (laidOut: LaidOutDiagram): Rect[] =>
  collectRects(laidOut).filter(r => !r.backdrop);
const labelClear = (c: LaidOutConnect, laidOut: LaidOutDiagram): boolean =>
  !!c.labelBox && !solidRects(laidOut).some(r => rectOverlap(c.labelBox as Rect, r) !== null);

for (const [gap, label] of [[48, 'UDP'], [56, 'HTTPS'], [64, 'HTTPS']] as const) {
  test(`C4 gap ${gap} ${label}: the label shifts along the line and passes`, async () => {
    const {laidOut, verdict} = await checkDiagram(c4(gap, label));
    const c = laidOut.connects[0]!;
    assert.equal(c.route, 'straight');
    assert.ok(SHIFT_TS.includes(c.labelAt) && c.labelAt !== 0.5, `shifted to a tried t (got ${c.labelAt})`);
    assert.ok(onLine(c), 'the shifted label rides the line');
    assert.ok(labelClear(c, laidOut), 'the shifted label clears every rect');
    const cover = c.label ? labelCover(c) : undefined;
    assert.ok(!cover || !hidesArrow(cover), 'the shifted label leaves the arrow readable');
    assert.deepEqual(verdict.problems, []);
  });
}

// The C2 repro with a label (U4 switches the line; U5 moves the label clear of the title).
const c2bands = () => row([
  group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
  group([row([
    node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
    group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster'})], {title: 'Private subnet', dashed: true})], {title: 'VPC'}),
  ], {cols: [3, 8], gap: 56})], {title: 'Cloud'}),
], {cols: [3, 12], gap: 64});

test('C2 with a label passes: U4 switches the line, U5 slides the label clear', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('a:right', 'b:left'));
  d.add(connect('b:right', 'c:left', {label: 'UDP'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects.find(x => x.fromLabel === 'b:right')!;
  assert.equal(c.route, 'elbow');
  assert.equal(c.autoRoute, 'elbow');
  assert.ok(onLine(c), 'the shifted label rides a leg');
  assert.ok(labelClear(c, laidOut), 'the shifted label clears every rect');
  assert.deepEqual(verdict.problems, []);
});

test('a written labelAt never shifts, even on an overlap (still the error)', async () => {
  const {laidOut, verdict} = await checkDiagram(c4(48, 'UDP', {labelAt: 0.5}));
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'straight');
  assert.equal(c.labelAt, 0.5);
  assert.ok(verdict.problems.some(p => p.includes('overlaps its own end')), verdict.problems.join(' / '));
  const w = diagram({theme: 'blue'}).add(c2bands());
  w.add(connect('b:right', 'c:left', {label: 'UDP', route: 'elbow', bend: 0.6, labelAt: 0.5}));
  const {laidOut: wl, verdict: wv} = await checkDiagram(w);
  assert.equal(wl.connects[0]!.labelAt, 0.5);
  assert.ok(wv.problems.some(p => p.includes('overlaps')), wv.problems.join(' / '));
});

test('with no free spot the label stays and keeps the U1 message', async () => {
  const d = diagram({theme: 'blue'}).add(c4bands(48));
  d.add(connect('p:right', 'q:left', {label: 'UDP payload checksum offload engine statistics'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'straight');
  assert.equal(c.labelAt, 0.5);
  assert.ok(verdict.problems.some(p => p.includes('overlaps') && /no free spot|widen/.test(p)), verdict.problems.join(' / '));
});

test('a wide-enough gap with every spot blocked says "no free spot", without labelAt advice', async () => {
  // a block between the ends: the gap (152px) clears the label's room, yet the label hits the block, or an end, at all 9 spots
  const build = (label: string, written?: number) => {
    const d = diagram({theme: 'blue'}).add(row([
      node({id: 'p', icon: 'monitor', label: 'P'}),
      box({title: 'Middle obstacle block', id: 'm'}),
      group([node({id: 'q', icon: 'monitor', label: 'Q'})], {title: 'Group'}),
    ], {cols: [2, 1, 4], gap: 8}));
    d.add(connect('p:right', 'q:left', written === undefined ? {label} : {label, labelAt: written}));
    return d;
  };
  const {laidOut, verdict} = await checkDiagram(build('HTTPS request body'));
  assert.equal(laidOut.connects[0]!.labelAt, 0.5, 'nothing fit, so the label stays');
  const hit = verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes('already tried along the whole line, with no free spot'), hit);
  assert.ok(!hit.includes('labelAt') && !hit.includes('widen'), hit);
  // the same figure with a written labelAt still gets the labelAt advice
  const w = (await checkDiagram(build('HTTPS request body', 0.5))).verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(w?.includes('labelAt'), String(w));
});

test('a label that already passes does not move', async () => {
  const d = diagram({theme: 'blue'}).add(c4bands(64));
  d.add(connect('r:right', 's:left', {label: 'OK'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.labelAt, 0.5);
  assert.deepEqual(verdict.problems, []);
});

test('a written labelAt works on elbows: the label sits at that share of the path', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([box({id: 's', title: 'Source depot'}), group([], {frame: false})], {cols: [2, 10]}),
    row([group([], {frame: false}), box({id: 't', title: 'Target depot'})], {cols: [9, 3]}),
  );
  d.add(connect('s:right', 't:left', {label: 'UDP', route: 'elbow', bend: 0.5, labelAt: 0.25}));
  const {laidOut} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.points.length, 4);
  const spot = pathPointAt(c.points, 0.25);
  assert.ok(!spot.vertical, 'the 0.25 point sits on a horizontal leg in this figure');
  assert.ok(Math.abs(c.labelX! - spot.x) <= 1 && Math.abs((c.labelY! + 6) - spot.y) <= 1, `label at the 0.25 point (${c.labelX}, ${c.labelY})`);
});

test('a written labelAt landing on a vertical leg sits beside it', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([box({id: 's', title: 'Source depot'}), group([], {frame: false})], {cols: [6, 6]}),
    row([group([], {frame: false}), box({id: 't', title: 'Target depot'})], {cols: [6, 6]}),
  );
  d.add(connect('s:right', 't:left', {label: 'UDP', route: 'elbow', bend: 0.5, labelAt: 0.25}));
  const {laidOut} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.points.length, 4);
  const spot = pathPointAt(c.points, 0.25);
  assert.ok(spot.vertical, 'the 0.25 point sits on the vertical leg in this figure');
  const w = c.labelBox!.w, size = c.labelBox!.h - 4;
  assert.ok(Math.abs(c.labelX! - (spot.x + w / 2 + 8)) <= 1, `beside the leg (${c.labelX})`);
  assert.ok(Math.abs(c.labelY! - (spot.y + size / 2 - 2)) <= 1, `tracking the point (${c.labelY})`);
});

test('an original elbow whose label fails shifts along its longest horizontal leg', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('b:right', 'c:left', {label: 'UDP', route: 'elbow', bend: 0.3}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'elbow');
  assert.equal(c.autoRoute, undefined);
  assert.notEqual(c.labelAt, 0.5);
  assert.ok(onLine(c), 'the shifted label rides a leg');
  assert.ok(labelClear(c, laidOut), 'the shifted label clears every rect');
  assert.deepEqual(verdict.problems, []);
});

test('a chip on an elbow keeps the current search (excluded)', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('b:right', 'c:left', {label: 'UDP', route: 'elbow', bend: 0.3, chip: true}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'elbow');
  assert.equal(c.labelAt, 0.5);
  assert.ok(verdict.problems.length > 0, 'still the error: chips on elbows do not shift');
});

test('a chip on a straight line shifts with the same order', async () => {
  const {laidOut, verdict} = await checkDiagram(c4(48, 'UDP', {chip: true}));
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'straight');
  assert.ok(SHIFT_TS.includes(c.labelAt) && c.labelAt !== 0.5, `shifted to a tried t (got ${c.labelAt})`);
  assert.ok(onLine(c), 'the shifted chip rides the line');
  assert.ok(labelClear(c, laidOut), 'the shifted chip clears every rect');
  assert.deepEqual(verdict.problems, []);
});

test('loop routes never shift', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([box({id: 's', title: 'Source depot'}), box({id: 't', title: 'Target depot'})]),
  );
  d.add(connect('s:bottom', 't:bottom', {label: 'UDP payload checksum offload engine', route: 'loop-under', dip: 8}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.labelAt, 0.5);
  assert.ok(verdict.problems.some(p => p.includes('overlaps')), verdict.problems.join(' / '));
  const w = diagram({theme: 'blue'}).add(
    row([box({id: 's', title: 'Source depot'}), box({id: 't', title: 'Target depot'})], {justify: 'start', gap: 200}),
  );
  w.add(connect('s:bottom', 't:bottom', {label: 'HTTPS', route: 'loop-under', dip: 8}));
  const {laidOut: wl, verdict: wv} = await checkDiagram(w);
  const wc = wl.connects[0]!;
  assert.ok(wc.labelY! > Math.max(wc.from.y, wc.to.y), 'the loop label stays below the line');
  assert.deepEqual(wv.problems, []);
});

test('a vertical straight label slides along its line, beside it', async () => {
  const d = diagram({theme: 'blue'}).add(
    box({id: 'a', title: 'Upper tank'}),
    spacer(40),
    box({id: 'm', title: 'Middle tank'}),
    spacer(40),
    box({id: 'b', title: 'Lower tank'}),
  );
  d.add(connect('a:bottom', 'b:top', {label: 'HTTPS flow rate'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!;
  assert.equal(c.route, 'straight');
  assert.ok(SHIFT_TS.includes(c.labelAt) && c.labelAt !== 0.5, `shifted to a tried t (got ${c.labelAt})`);
  assert.ok(Math.abs(c.labelX! - c.from.x) > 1, 'beside the line, not centered on it');
  assert.ok(labelClear(c, laidOut), 'the shifted label clears every rect');
  assert.ok(!verdict.problems.some(p => p.includes('label "')), 'no label problem is left (the path still crosses the middle box)');
});

test('shift direct: t order, the failing-label gate, and the exclusions', async () => {
  const {shiftLabel, labelFails} = await import('../lib/connect-retouch.ts');
  const lc = (o: object): LaidOutConnect => ({
    type: 'connect', from: {x: 100, y: 25}, to: {x: 300, y: 25}, fromId: 'a', toId: 'b',
    fromLabel: 'a:right', toLabel: 'b:left', route: 'straight', bend: 0.5, dip: 32, arrow: 'end', line: 'solid',
    chip: false, label: 'UDP', labelAt: 0.5, labelX: 200, labelY: 19, labelBox: {x: 186, y: 5, w: 28, h: 18},
    points: [{x: 100, y: 25}, {x: 300, y: 25}], pathSegments: [{x: 97, y: 22, w: 206, h: 6}], ...o,
  } as LaidOutConnect);
  const cell = (id: string | null, x: number, y: number, w: number, h: number, extra = {}): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h, ...extra} as CheckRect);
  const cells = [cell('a', 0, 0, 100, 50), cell('b', 300, 0, 100, 50)];
  // 0.5 sits on the blocker; 0.4 and 0.6 both clear: the from side first
  const blocked = [...cells, cell(null, 196, 0, 8, 30)];
  const moved = shiftLabel(lc({}), blocked, {} as never);
  assert.ok(moved);
  assert.equal(moved.labelAt, 0.4);
  assert.deepEqual(moved.labelBox, {x: 166, y: 5, w: 28, h: 18});
  // a passing label stays, even off the default spot
  assert.equal(shiftLabel(lc({}), cells, {} as never), null);
  assert.equal(shiftLabel(lc({labelAt: 0.4, labelX: 180, labelBox: {x: 166, y: 5, w: 28, h: 18}}), cells, {} as never), null);
  // written, annots, loops and chips on elbows never move, however squarely they sit on a blocker
  for (const [name, o] of [
    ['written', {written: {labelAt: true}}],
    ['annot', {annot: {kind: 'bracket', side: 'below'}}],
    ['loop', {route: 'loop-under'}],
  ] as const) assert.equal(shiftLabel(lc(o), blocked, {} as never), null, name);
  const elbowChip = lc({route: 'elbow', chip: true, points: [{x: 100, y: 25}, {x: 200, y: 25}, {x: 200, y: 90}, {x: 300, y: 90}], labelBox: {x: 178, y: 8, w: 44, h: 24}, chipBox: {x: 178, y: 8, w: 44, h: 24}});
  assert.equal(labelFails(elbowChip, [...cells, cell(null, 196, 0, 8, 30)]), true);
  assert.equal(shiftLabel(elbowChip, [...cells, cell(null, 196, 0, 8, 30)], {} as never), null, 'chip elbow');
  // a label wider than the line has no free spot
  const wide = lc({to: {x: 200, y: 25}, points: [{x: 100, y: 25}, {x: 200, y: 25}], labelBox: {x: 90, y: 5, w: 120, h: 18}, labelX: 150});
  assert.equal(labelFails(wide, [cell('a', 0, 0, 100, 50), cell('b', 200, 0, 100, 50)]), true);
  assert.equal(shiftLabel(wide, [cell('a', 0, 0, 100, 50), cell('b', 200, 0, 100, 50)], {} as never), null);
  assert.equal(labelFails(lc({label: undefined, labelBox: undefined}), blocked), false);
});

test('shift direct: a spot that only hides the arrow is skipped', async () => {
  const {shiftLabel} = await import('../lib/connect-retouch.ts');
  const lc = (o: object): LaidOutConnect => ({
    type: 'connect', from: {x: 100, y: 25}, to: {x: 200, y: 25}, fromId: 'a', toId: 'b',
    fromLabel: 'a:right', toLabel: 'b:left', route: 'straight', bend: 0.5, dip: 32, arrow: 'end', line: 'solid',
    chip: true, label: 'UDP payload checksum tag', labelAt: 0.5, labelX: 150, labelY: 30, labelBox: {x: 108, y: 13, w: 84, h: 24}, chipBox: {x: 108, y: 13, w: 84, h: 24},
    points: [{x: 100, y: 25}, {x: 200, y: 25}], pathSegments: [{x: 97, y: 22, w: 106, h: 6}], ...o,
  } as LaidOutConnect);
  const cell = (id: string | null, x: number, y: number, w: number, h: number): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h} as CheckRect);
  // 0.4 is the only rect-clear spot and the pill there covers 82 of the 100px line: it hides the arrow, so nothing moves
  const rects = [cell('a', 0, 0, 40, 50), cell('b', 260, 0, 40, 50), cell(null, 184, 10, 4, 30), cell(null, 90, 10, 4, 30), cell(null, 210, 10, 4, 30)];
  assert.equal(shiftLabel(lc({}), rects, {} as never), null);
});

test('shift direct: elbow legs run longest horizontal first', async () => {
  const {shiftLabel} = await import('../lib/connect-retouch.ts');
  const pts = [{x: 100, y: 100}, {x: 300, y: 100}, {x: 300, y: 150}, {x: 340, y: 150}];
  const c = {
    type: 'connect', from: {x: 100, y: 100}, to: {x: 340, y: 150}, fromId: 'a', toId: 'b',
    fromLabel: 'a:right', toLabel: 'b:left', route: 'elbow', bend: 0.5, dip: 32, arrow: 'end', line: 'solid',
    chip: false, label: 'UDP', labelAt: 0.5, labelX: 200, labelY: 94, labelBox: {x: 186, y: 80, w: 28, h: 18},
    points: pts, pathSegments: [{x: 97, y: 97, w: 206, h: 6}, {x: 297, y: 100, w: 6, h: 50}, {x: 300, y: 147, w: 43, h: 6}],
  } as LaidOutConnect;
  const cell = (id: string | null, x: number, y: number, w: number, h: number): CheckRect =>
    ({id, label: id ?? 'gap', x, y, w, h} as CheckRect);
  // the long leg's middle is blocked but its 0.4 is clear; the short leg's middle also clears and must lose
  const rects = [cell('a', 0, 50, 100, 100), cell('b', 340, 100, 100, 100), cell(null, 196, 60, 8, 60)];
  const moved = shiftLabel(c, rects, {} as never);
  assert.ok(moved);
  assert.deepEqual(moved.labelBox, {x: 166, y: 80, w: 28, h: 18});
  assert.ok(Math.abs(moved.labelAt - 80 / 290) < 1e-9, `path share of the winning spot (got ${moved.labelAt})`);
  // vertical legs are never tried: with both horizontal legs covered, nothing moves even though the middle leg is free
  const covered = [cell('a', 0, 50, 100, 100), cell('b', 340, 100, 100, 100), cell(null, 106, 80, 188, 24), cell(null, 300, 130, 40, 40)];
  assert.equal(shiftLabel(c, covered, {} as never), null);
});

test('shift direct: the shared label-point helpers', async () => {
  const {straightLabelPoint, elbowLabelAt, pathPointAt} = await import('../lib/connect-geometry.ts');
  const roles = {} as never;
  assert.deepEqual(straightLabelPoint({x: 100, y: 25}, {x: 300, y: 25}, 0.4, false, 28, roles), {labelX: 180, labelY: 19});
  assert.deepEqual(straightLabelPoint({x: 100, y: 0}, {x: 100, y: 100}, 0.3, false, 28, roles), {labelX: 122, labelY: 35});
  assert.deepEqual(straightLabelPoint({x: 100, y: 25}, {x: 300, y: 25}, 0.6, true, 28, roles), {labelX: 220, labelY: 30});
  assert.deepEqual(pathPointAt([{x: 0, y: 0}, {x: 100, y: 0}, {x: 100, y: 50}], 0.25), {x: 37.5, y: 0, vertical: false});
  assert.deepEqual(pathPointAt([{x: 0, y: 0}, {x: 100, y: 0}, {x: 100, y: 50}], 0.8), {x: 100, y: 20, vertical: true});
  assert.deepEqual(pathPointAt([{x: 0, y: 0}, {x: 100, y: 0}, {x: 100, y: 50}], 2), {x: 100, y: 50, vertical: false});
  assert.deepEqual(elbowLabelAt([{x: 0, y: 0}, {x: 100, y: 0}, {x: 100, y: 50}], 0.25, false, 28, roles), {labelX: 38, labelY: -6});
  assert.deepEqual(elbowLabelAt([{x: 0, y: 0}, {x: 100, y: 0}, {x: 100, y: 50}], 0.8, false, 28, roles), {labelX: 122, labelY: 25});
});

test('a switched line keeps its written labelAt on the elbow', async () => {
  const d = diagram({theme: 'blue'}).add(c2bands());
  d.add(connect('b:right', 'c:left', {label: 'UDP', labelAt: 0.25}));
  const {laidOut} = await checkDiagram(d);
  const c = laidOut.connects.find(x => x.fromLabel === 'b:right')!;
  assert.equal(c.route, 'elbow');
  assert.equal(c.autoRoute, 'elbow');
  assert.equal(c.labelAt, 0.25);
  const spot = pathPointAt(c.points, 0.25);
  assert.ok(!spot.vertical, 'the 0.25 point sits on a horizontal leg in this figure');
  assert.ok(Math.abs(c.labelX! - spot.x) <= 1 && Math.abs((c.labelY! + 6) - spot.y) <= 1, `label at the written 0.25 point (${c.labelX}, ${c.labelY})`);
});

test('a written labelAt on a 3-point L keeps ADR 0089 D4-6 (not a path share)', async () => {
  // A above B on two rows: a:bottom -> b:left is a vertical-first L
  const build = (labelAt?: number) => diagram({theme: 'blue'})
    .add(row([box({title: 'A', id: 'a', col: 1, span: 3})], {cols: 12}))
    .add(spacer(80))
    .add(row([box({title: 'B', id: 'b', col: 8, span: 3})], {cols: 12}))
    .add(connect('a:bottom', 'b:left', {route: 'elbow', bend: 1, label: 'Yes', ...(labelAt === undefined ? {} : {labelAt})}));
  const plain = await checkDiagram(build());
  const written = await checkDiagram(build(0.9));
  const c = written.laidOut.connects[0]!;
  assert.equal(c.points.length, 3);
  assert.deepEqual(written.verdict.problems, []);
  assert.deepEqual(plain.verdict.problems, []);
  const share = elbowLabelAt(c.points, 0.9, false, c.labelBox!.w, {} as never);
  assert.ok(Math.abs(c.labelX! - share.labelX) > 2 || Math.abs(c.labelY! - share.labelY) > 2, 'not the path-share spot');
});
