import test from 'node:test';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, connect, diagram} from '../lib/dsl.ts';
import {labelOffCanvas, labelRects, straightLabelPoint} from '../lib/connect-geometry.ts';
import {besideOnCanvas} from '../lib/connect-retouch.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';
import type {CheckRect} from '../lib/types/verdicts.ts';
import type {Roles} from '../lib/types/core.ts';

test.after(() => closeMeasurer());

// a vertical connect between the right-hand column's boxes: its plain label sits beside the line, to the right by default
const figure = (label: string, cols: number[] = [4, 3, 4]) => diagram({theme: 'blue', title: 't', canvas: {width: 1664, height: 600, minText: 32, fit: 'content'}}).add(
  areas(`
a . b
c . d
`, {a: box({title: 'A'}), b: box({title: 'B'}), c: box({title: 'C'}), d: box({title: 'D'})}, {cols, gap: 16, rowGap: 90}),
  connect('d:top', 'b:bottom', {label}));

test('a label beside a vertical line that would run past the right edge goes to the left of the line', async () => {
  const {laidOut, verdict} = await checkDiagram(figure('承認したものだけ反映'));
  assert.deepEqual(verdict.problems, []);
  const c = laidOut.connects[0]!;
  const box = c.labelBox!;
  assert.ok(box.x + box.w <= laidOut.width - 4, `label right ${box.x + box.w} inside ${laidOut.width}`);
  assert.ok(box.x + box.w < c.from.x, 'the label sits left of the line');
});

test('a connect label that runs off the canvas on both sides is an error, not a silent clip', async () => {
  // wide right column, no room on either side of the line for this label
  const {verdict} = await checkDiagram(figure('承認したものだけ反映する承認したものだけ反映する承認したものだけ反映する承認したものだけ反映する', [2, 1, 10]));
  assert.match(verdict.problems.join('\n'), /label "承認したもの.*" runs outside the 1664x\d+ canvas/);
});

test('a label flush with a side of the canvas counts as off it (the estimated width draws 2px wider each end); top and bottom go by the edge', () => {
  assert.equal(labelOffCanvas({x: 1348, y: 100, w: 316, h: 36}, 1664, 346), true);
  assert.equal(labelOffCanvas({x: 0, y: 100, w: 316, h: 36}, 1664, 346), true);
  assert.equal(labelOffCanvas({x: 1346, y: 100, w: 316, h: 36}, 1664, 346), false);
  assert.equal(labelOffCanvas({x: 2, y: 100, w: 316, h: 36}, 1664, 346), false);
  assert.equal(labelOffCanvas({x: 100, y: 0, w: 316, h: 36}, 1664, 346), false);
  assert.equal(labelOffCanvas({x: 100, y: 310, w: 316, h: 36}, 1664, 346), false);
  assert.equal(labelOffCanvas({x: 100, y: -1, w: 316, h: 36}, 1664, 346), true);
  assert.equal(labelOffCanvas({x: 100, y: 311, w: 316, h: 36}, 1664, 346), true);
});

test('two labels that both go left would overlap: the second stays put and is reported', async () => {
  const label = '承認したものだけ反映';
  const d = diagram({theme: 'blue', title: 't', canvas: {width: 1664, height: 600, minText: 32, fit: 'content'}}).add(
    areas(`
a e b
c f d
`, {a: box({title: 'A'}), b: box({title: 'B'}), c: box({title: 'C'}), d: box({title: 'D'}), e: box({title: 'E'}), f: box({title: 'F'})}, {cols: [4, 4, 4], gap: 16, rowGap: 90}),
    connect('d:top', 'b:bottom', {label}), connect('f:top', 'e:bottom', {label}));
  const {laidOut, verdict} = await checkDiagram(d);
  const [right, middle] = laidOut.connects;
  assert.ok(right!.labelBox!.x > right!.from.x, 'the right-hand label is not moved onto the middle one');
  assert.match(verdict.problems.join('\n'), /connect\(d:top -> b:bottom\) label "承認したものだけ反映" runs outside/);
  assert.ok(middle!.labelBox!.x > middle!.from.x);
});

test('a figure without canvas (the default width) moves the label left of a line near the right edge too', async () => {
  const label = '承認したものだけ反映する承認'; // 14px at the default 940px width: 196px, past the edge on the right
  const d = diagram({theme: 'blue'}).add(
    areas(`
a . b
c . d
`, {a: box({title: 'A'}), b: box({title: 'B'}), c: box({title: 'C'}), d: box({title: 'D'})}, {cols: [4, 3, 4], gap: 16, rowGap: 90}),
    connect('d:top', 'b:bottom', {label}));
  const {laidOut, verdict} = await checkDiagram(d);
  assert.deepEqual(verdict.problems, []);
  const c = laidOut.connects[0]!;
  assert.ok(c.labelBox!.x + c.labelBox!.w < c.from.x, 'left of the line');
  assert.equal(labelOffCanvas(c.labelBox!, laidOut.width, laidOut.canvasHeight), false);
});

test('besideOnCanvas leaves the label where it is when the other side hits a box, another line or its label', () => {
  const lw = 300, roles = {} as Roles;
  const from = {x: 900, y: 300}, to = {x: 900, y: 100};
  const at = straightLabelPoint(from, to, 0.5, false, lw, roles);
  const {labelBox} = labelRects(lw, roles, false, at.labelX, at.labelY);
  const c = {type: 'connect', from, to, fromId: 'd', toId: 'b', fromLabel: 'd:top', toLabel: 'b:bottom', route: 'straight', chip: false, labelAt: 0.5,
    label: 'x', labelX: at.labelX, labelY: at.labelY, labelBox, points: [from, to], pathSegments: [{x: 897, y: 97, w: 6, h: 206}]} as unknown as LaidOutConnect;
  const canvas = {width: 1000, height: 400};
  const moved = besideOnCanvas(c, [], roles, canvas)!;
  assert.ok(moved.labelBox!.x + moved.labelBox!.w < 900, 'clear: moved left');
  const box = {id: 'm', label: 'M', x: 600, y: 150, w: 200, h: 100} as CheckRect;
  assert.equal(besideOnCanvas(c, [box], roles, canvas), null, 'a box on the left');
  const line = {...c, from: {x: 700, y: 300}, to: {x: 700, y: 100}, labelBox: undefined, pathSegments: [{x: 697, y: 97, w: 6, h: 206}]} as LaidOutConnect;
  assert.equal(besideOnCanvas(c, [], roles, canvas, [line]), null, 'another line on the left');
  const other = {...line, pathSegments: [], labelBox: {x: 650, y: 180, w: 100, h: 30}} as LaidOutConnect;
  assert.equal(besideOnCanvas(c, [], roles, canvas, [other]), null, "another line's label on the left");
});
