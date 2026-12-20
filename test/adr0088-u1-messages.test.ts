// ADR 0088 U1: the check messages that U4/U5 automate away — a straight left/right line across
// a group title guides to route 'elbow' + bend 'auto' (not loop-under); a label whose boxes are
// already further apart than the room guides to labelAt (not widening). Wording is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, bracket, checkDiagram, closeMeasurer, connect, diagram, group, node, row} from '../lib/dsl.ts';
import {sideOf} from '../lib/connect-geometry.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';
import type {CheckRect} from '../lib/types/verdicts.ts';
import {collectRects} from '../lib/placed-definitions.ts';
import {endGap} from '../lib/verify-connect-geometry.ts';

test.after(() => closeMeasurer());

// The C2 repro from the ADR (icons: the local 'monitor'): b is a bare node, c sits in three
// nested groups, so the straight b -> c line crosses the "Private subnet" and "Cluster" titles.
const arch = () => diagram({theme: 'blue'}).add(
  row([
    group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
    group([row([
      node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
      group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster'})], {title: 'Private subnet', dashed: true})], {title: 'VPC'}),
    ], {cols: [3, 8], gap: 56})], {title: 'Cloud'}),
  ], {cols: [3, 12], gap: 64}),
  connect('a:right', 'b:left', {label: 'UDP'}),
  connect('b:right', 'c:left', {label: 'UDP'}),
);

test("a written straight line across group titles still guides to elbow + bend auto, with a loop-under fallback (unwritten ones switch: ADR 0088 U4)", async () => {
  const d = arch();
  d.add(connect('b:right', 'c:left', {label: 'UDP', route: 'straight'}));
  const {verdict} = await checkDiagram(d);
  const hits = verdict.problems.filter(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hits.length > 0, `a line crosses a title:\n${verdict.problems.join('\n')}`);
  for (const h of hits) {
    assert.ok(h.includes("route: 'elbow'") && h.includes("bend: 'auto'"), h);
    assert.ok(h.includes("route: 'loop-under'"), h);
  }
});

test('cells at the same x keep the loop guidance (no room for the elbow leg between them)', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([group([box({id: 'a'})], {title: 'Upper group title'})]),
    // long enough that the slanted line itself (not only its bounding rect) runs through it
    row([group([box({id: 'c'})], {title: 'Lower group title, long enough to reach the line'})]),
    connect('a:right', 'c:left'),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'loop-under'"), hit);
  assert.ok(!hit.includes('routes it around the title'), hit);
});

test('a written straight line into nested groups still guides to elbow + bend auto, with a loop-under fallback', async () => {
  const d = diagram({theme: 'blue'}).add(
    // c is a node (it joins at its icon), so the line runs through the inner title on its way in
    row([box({id: 'a'}), group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Inner title'})], {title: 'Outer title'})], {gap: 48}),
    connect('a:right@0.1', 'c:left', {route: 'straight'}),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'elbow'") && hit.includes("bend: 'auto'"), hit);
  assert.ok(hit.includes("route: 'loop-under'"), hit);
});

test('a vertical line across a group title keeps the loop guidance (an elbow cannot avoid it)', async () => {
  const d = diagram({theme: 'blue'}).add(
    group([row([box({id: 'a', title: 'A'})])], {title: '上のグループ'}),
    group([row([box({id: 'c', title: 'C'})])], {title: '下のグループ', titleAlign: 'center'}),
    connect('a:bottom@0.5', 'c:top@0.5'),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'loop-under'"), hit);
  assert.ok(!hit.includes('routes it around the title'), hit);
});

test('a written elbow across group titles advises bend:auto (U1 8b revisit: ADR 0088 U4)', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([
      group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
      group([row([
        node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
        group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster'})], {title: 'Private subnet', dashed: true})], {title: 'VPC'}),
      ], {cols: [3, 8], gap: 56})], {title: 'Cloud'}),
    ], {cols: [3, 12], gap: 64}),
    connect('b:right', 'c:left', {route: 'elbow'}),
  );
  const {verdict} = await checkDiagram(d);
  const hits = verdict.problems.filter(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hits.length > 0, `an elbow crosses a title:\n${verdict.problems.join('\n')}`);
  for (const h of hits) {
    assert.ok(h.includes("bend: 'auto' routes it around the title"), h);
    assert.ok(h.includes("route: 'loop-under'"), h);
  }
});

test('a bracket across a group title keeps the loop guidance', async () => {
  // Left/right refs (the span this draws is the same line): only the annot check keeps the old wording.
  const d = diagram({theme: 'blue', gap: 0}).add(
    row([box({id: 'a', title: 'A'}), box({id: 'b', title: 'B'})]),
    group([box({title: 'X'})], {title: 'A group title long enough to reach across'}),
    bracket('a:left', 'b:right', {side: 'below'}),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'loop-under'"), hit);
  assert.ok(!hit.includes('routes it around the title'), hit);
});

test('a backward line across a group title keeps the loop guidance', async () => {
  const d = diagram({theme: 'blue'}).add(
    // a level line through the middle group's title (the slanted one this used had only its bounding rect on a title)
    row([box({id: 'c'}), group([box({id: 'b'})], {title: 'Middle group title'}), box({id: 'a'})], {gap: 48}),
    connect('a:right@0.3', 'c:left@0.3'),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'loop-under'"), hit);
  assert.ok(!hit.includes('routes it around the title'), hit);
});

test('a backward line across a group title keeps the loop guidance, mirrored', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([box({id: 'a'}), group([box({id: 'b'})], {title: 'Middle group title', titleAlign: 'right'}), box({id: 'c'})], {gap: 48}),
    connect('a:left@0.3', 'c:right@0.3'),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'loop-under'"), hit);
  assert.ok(!hit.includes('routes it around the title'), hit);
});

test('a slanted line whose bounding rect alone reaches a group title is not reported against the title', async () => {
  // The figure the two tests above used before: the line runs from (920, 29) to (36, 93) and passes ~28px below the
  // "Left group title" (y 36-57 at x 36-146); only its bounding rect took the title in. It does run through b.
  const d = diagram({theme: 'blue'}).add(
    row([group([row([box({id: 'c'})])], {title: 'Left group title'}), box({id: 'b'}), box({id: 'a'})], {gap: 48}),
    connect('a:right@0.1', 'c:left@0.9'),
  );
  const {verdict} = await checkDiagram(d);
  assert.ok(!verdict.problems.some(p => p.includes('group title')), verdict.problems.join('\n'));
  assert.ok(verdict.problems.some(p => p.includes('path overlaps "b"')), verdict.problems.join('\n'));
});

test('a line from a group id across a group title keeps the loop guidance (no end cell to face with)', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([group([box({id: 'c', title: 'C'})], {id: 'g', title: 'Left group title'}), box({id: 'b', title: 'B'}), box({id: 'a', title: 'A'})], {gap: 48}),
    connect('a:right@0.25', 'g:left@0.25'),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('path overlaps') && p.includes('group title'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes("route: 'loop-under'"), hit);
  assert.ok(!hit.includes('routes it around the title'), hit);
});

// The C4 repro from the ADR: the label sits at the line's midpoint, which falls on q's cell
// (a node joins at its icon, but the check sees the whole cell), though the gap already
// leaves more than the room the message names.
const labelRow = (gap: number, label: string, labelAt?: number) => diagram({theme: 'blue'}).add(
  row([
    node({id: 'p', icon: 'monitor', label: 'P'}),
    group([node({id: 'q', icon: 'monitor', label: 'Q'})], {title: 'Group'}),
    node({id: 'r', icon: 'monitor', label: 'R'}),
    node({id: 's', icon: 'monitor', label: 'S'}),
  ], {cols: [2, 4, 3, 3], gap}),
  connect('p:right', 'q:left', labelAt === undefined ? {label} : {label, labelAt}),
);

test('a written label whose gap already leaves room guides to labelAt, not widening (U5 shifts unwritten ones)', async () => {
  const {verdict} = await checkDiagram(labelRow(64, 'HTTPS', 0.5));
  const hit = verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes('labelAt'), hit);
  assert.ok(!hit.includes('widen') && !hit.includes('広げる'), hit);
});

test('a label with a genuinely short gap still guides to widening', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([box({id: 'a', title: '左'}), box({id: 'b', title: '右'})], {justify: 'start', gap: 8}),
    connect('a:right', 'b:left', {label: '長めのラベルです', chip: true}),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes('widen the gap'), hit);
});

test('placed ends (id:side@t) read their sides for the label advice (written; U5 shifts unwritten ones)', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([
      node({id: 'p', icon: 'monitor', label: 'P'}),
      group([node({id: 'q', icon: 'monitor', label: 'Q'})], {title: 'Group'}),
      node({id: 'r', icon: 'monitor', label: 'R'}),
      node({id: 's', icon: 'monitor', label: 'S'}),
    ], {cols: [2, 4, 3, 3], gap: 64}),
    connect('p:right@0.5', 'q:left@0.5', {label: 'HTTPS', labelAt: 0.5}),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes('labelAt'), hit);
  assert.ok(!hit.includes('widen'), hit);
});

test('an end stopped on a frame (via) keeps the widen advice, however far the cells are (written; U5 shifts unwritten ones)', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([node({id: 'p', icon: 'monitor', label: 'P'}), group([node({id: 'q', icon: 'monitor', label: 'Q'})], {title: 'Group'})], {gap: 120}),
    connect('p:right', 'q:left', {label: '0123456789', via: {to: 'group'}, labelAt: 0.5}),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes('widen the gap'), hit);
  assert.ok(!hit.includes('labelAt'), hit);
});

test('overlapping end cells keep the widen advice', async () => {
  const d = diagram({theme: 'blue'}).add(
    row([node({id: 'a', icon: 'monitor', label: 'A', span: 6, col: 1}), node({id: 'b', icon: 'monitor', label: 'B', span: 6, col: 4})], {cols: 12}),
    connect('a:right', 'b:left', {label: '0123456789ABCD'}),
  );
  const {verdict} = await checkDiagram(d);
  const hit = verdict.problems.find(p => p.includes('overlaps its own end'));
  assert.ok(hit, verdict.problems.join('\n'));
  assert.ok(hit.includes('widen the gap'), hit);
  assert.ok(!hit.includes('labelAt'), hit);
});

test('endGap measures the horizontal cell gap, and only for left/right ends without via', () => {
  assert.equal(sideOf('p:right@0.5'), 'right');
  assert.equal(sideOf('q'), 'center');
  const conn = (o: Partial<LaidOutConnect>): LaidOutConnect => ({fromId: 'a', toId: 'b', fromLabel: 'a:right', toLabel: 'b:left', ...o} as LaidOutConnect);
  const cell = (id: string, x: number, w: number): CheckRect => ({id, label: id, x, y: 0, w, h: 10});
  const apart = [cell('a', 0, 100), cell('b', 150, 100)];
  assert.equal(endGap(conn({}), apart), 50);
  assert.equal(endGap(conn({fromId: 'b', toId: 'a', fromLabel: 'b:left', toLabel: 'a:right'}), apart), 50);
  assert.equal(endGap(conn({fromLabel: 'a:bottom', toLabel: 'b:top'}), apart), undefined);
  assert.equal(endGap(conn({}), [cell('a', 0, 100), cell('b', 50, 100)]), undefined, 'overlap is not facing');
  assert.equal(endGap(conn({toVia: {x: 0, y: 0, w: 1, h: 1}}), apart), undefined);
  assert.equal(endGap(conn({fromId: 'zz'}), apart), undefined);
  assert.equal(endGap(conn({fromId: 'b', toId: 'a'}), apart), undefined, 'backward right->left');
  assert.equal(endGap(conn({fromLabel: 'a:left', toLabel: 'b:right'}), apart), undefined, 'backward left->right');
  const aligned = [cell('a', 100, 100), cell('b', 100, 100)];
  assert.equal(endGap(conn({}), aligned), undefined, 'same x is not facing');
  assert.equal(endGap(conn({fromLabel: 'a:left', toLabel: 'b:right'}), aligned), undefined, 'same x is not facing, mirrored');
  const touching = [cell('a', 0, 100), cell('b', 100, 100)];
  assert.equal(endGap(conn({}), touching), 0);
  assert.equal(endGap(conn({fromId: 'b', toId: 'a', fromLabel: 'b:left', toLabel: 'a:right'}), touching), 0);
});

test('group title rects carry the title mark', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue'}).add(group([box({title: 'B'})], {title: 'G'})));
  const titles = collectRects(laidOut).filter(r => r.label.includes('group title'));
  assert.ok(titles.length > 0);
  assert.ok(titles.every(r => r.title === true));
});
