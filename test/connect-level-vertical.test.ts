// node --test test/   — levelSides across x (ADR 0146 U2): a bottom → top line between boxes whose widths overlap is vertical.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, chevron, closeMeasurer, connect, diagram, renderDiagram, row} from '../lib/dsl.ts';
import type {Band} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const render = async (...bands: Band[]) => (await renderDiagram(diagram({theme: 'blue', title: 't', gap: 48}).add(...bands), {name: 'x.svg', budget: 'cacheOnly'})).laidOut;
const up = () => row([box({title: '上', id: 'u', col: 3})], {cols: 6});

test('a chevron step to a box of a column above: the line is vertical and its plain label sits beside it (G3)', async () => {
  const l = await render(up(), chevron(['A', 'B', 'C', 'D', 'E', 'F'].map((label, i) => ({label, id: `c${i + 1}`}))), connect('c3:top', 'u:bottom', {label: '却下'}));
  const c = l.connects[0]!;
  assert.equal(c.from.x, c.to.x);
  assert.ok(c.labelX! > c.from.x, 'beside the line, not on it');
});

test('the end on the wider box moves under the narrower one; boxes side by side with no overlap keep their slant; an @ end stays', async () => {
  const wide = row([box({title: '広い', id: 'w', col: 1, span: 4})], {cols: 6});
  const narrow = row([box({title: '狭', id: 'n', col: 4})], {cols: 6});
  const l = await render(wide, narrow, connect('w:bottom', 'n:top'));
  const c = l.connects[0]!;
  assert.equal(c.from.x, c.to.x);
  const nb = l.laidOut.flatMap(b => b.type === 'row' ? b.children : []).find(b => b.id === 'n')!;
  assert.equal(c.to.x, nb.x + nb.w / 2, 'the narrow end keeps its middle');
  const apart = await render(row([box({title: 'a', id: 'a', col: 1})], {cols: 6}), row([box({title: 'b', id: 'b', col: 6})], {cols: 6}), connect('a:bottom', 'b:top'));
  assert.notEqual(apart.connects[0]!.from.x, apart.connects[0]!.to.x);
  const pinned = await render(wide, narrow, connect('w:bottom@0.1', 'n:top'));
  assert.notEqual(pinned.connects[0]!.from.x, pinned.connects[0]!.to.x);
});
