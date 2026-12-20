import test from 'node:test';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, connect, diagram} from '../lib/dsl.ts';
import {labelOffCanvas} from '../lib/connect-geometry.ts';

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

test('a label flush with the canvas edge counts as off it (measured text runs a few px wider in a browser)', () => {
  assert.equal(labelOffCanvas({x: 1348, y: 100, w: 316, h: 36}, 1664, 346), true);
  assert.equal(labelOffCanvas({x: 0, y: 100, w: 316, h: 36}, 1664, 346), true);
  assert.equal(labelOffCanvas({x: 1340, y: 100, w: 316, h: 36}, 1664, 346), false);
});
