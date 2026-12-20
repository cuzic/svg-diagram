// A slanted straight connect() is checked against the boxes by the line itself, not by its bounding rect.
import test from 'node:test';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, connect, diagram} from '../lib/dsl.ts';
import {connectSegmentHits, pathSegments} from '../lib/connect-geometry.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';
import type {Point} from '../lib/types/core.ts';
import type {CheckRect} from '../lib/types/verdicts.ts';

test.after(() => closeMeasurer());

// A over B on the left, C beside B: a:right -> c:left runs down-right. Its bounding rect takes in B's
// top-right corner, but the line itself stays ~44px clear of B.
const stair = (from: string, to: string) => diagram({theme: 'blue', title: 't'}).add(
  areas(`
a .
b c
`, {a: box({title: 'A'}), b: box({title: 'B'}), c: box({title: 'C'})}, {gap: 130, rowGap: 24}),
  connect(from, to));

test('a slanted line whose bounding rect only takes in a box corner passes', async () => {
  const {laidOut, verdict} = await checkDiagram(stair('a:right', 'c:left'));
  const [p, q] = laidOut.connects[0]!.points;
  assert.ok(p!.x !== q!.x && p!.y !== q!.y, 'the line is slanted');
  assert.deepEqual(verdict.problems, []);
});

test('a slanted line that runs through a box is still reported', async () => {
  const {verdict} = await checkDiagram(stair('a:bottom@0.2', 'c:bottom'));
  assert.ok(verdict.problems.some(p => /path overlaps "B"/.test(p)), verdict.problems.join('\n'));
});

const lc = (points: Point[]) => ({fromId: 'a', toId: 'c', points, pathSegments: pathSegments(points)}) as unknown as LaidOutConnect;
const b = {id: 'b', label: 'B', x: 0, y: 100, w: 100, h: 50} as CheckRect;
const hits = (p: Point, q: Point) => connectSegmentHits(lc([p, q]), 0, b) !== null;

test('connectSegmentHits: a slanted leg has the same 2.5px reach as a level one, measured from the line', () => {
  // passes the corner (100, 100) 2px off in x at y = 100 (1.4px from the corner)
  assert.equal(hits({x: 92, y: 90}, {x: 112, y: 110}), true, 'within the stroke reach');
  assert.equal(hits({x: 110, y: 90}, {x: 130, y: 110}), false, 'clear of the corner');
  // at 45 degrees the grown corner (102.5, 97.5) lies on x - y = 5
  assert.equal(hits({x: 94.5, y: 90}, {x: 114.5, y: 110}), true, 'x - y = 4.5: just inside the grown corner');
  assert.equal(hits({x: 96, y: 90}, {x: 116, y: 110}), false, 'x - y = 6: just outside the grown corner');
  assert.equal(hits({x: -50, y: 80}, {x: 50, y: 130}), true, 'through the box');
  assert.equal(hits({x: 140, y: 60}, {x: 104, y: 96}), false, 'ends before the corner its bounding rect reaches');
  assert.equal(hits({x: 100, y: 50}, {x: 200, y: 150}), false, 'only the bounding rect takes in the corner');
  // a level / upright leg keeps its rect: 3px stroke allowance, 0.5px tolerance
  assert.equal(hits({x: 102, y: 50}, {x: 102, y: 150}), true, 'upright, 2px off');
  assert.equal(hits({x: 102.5, y: 50}, {x: 102.5, y: 150}), false, 'upright, 2.5px off');
  assert.equal(hits({x: -50, y: 97.6}, {x: 50, y: 97.6}), true, 'level, 2.4px above');
});

test('connectSegmentHits reports the bounding-rect overlap for a slanted leg that does reach the box', () => {
  assert.deepEqual(connectSegmentHits(lc([{x: 50, y: 50}, {x: 150, y: 200}]), 0, b), {dx: 53, dy: 50});
  assert.deepEqual(connectSegmentHits(lc([{x: 101, y: 50}, {x: 101, y: 150}]), 0, b), {dx: 2, dy: 50});
});
