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

test('only a straight line a few px off: an elbow, a far diagonal, a fan of connects and an @ end keep their shape (PR #743 round 1)', async () => {
  const six = () => chevron(['A', 'B', 'C', 'D', 'E', 'F'].map((label, i) => ({label, id: `c${i + 1}`})));
  const slanted = (c: {from: {x: number}; to: {x: number}}) => c.from.x !== c.to.x;
  assert.ok(slanted((await render(up(), six(), connect('c3:top', 'u:bottom', {route: 'elbow'}))).connects[0]!), 'an elbow keeps its legs');
  assert.ok(slanted((await render(up(), six(), connect('c3:top@0.4', 'u:bottom'))).connects[0]!), 'an @ end stays');
  const apart = await render(row([box({title: 'a', id: 'a', col: 1})], {cols: 6}), row([box({title: 'b', id: 'b', col: 6})], {cols: 6}), connect('a:bottom', 'b:top'));
  assert.ok(slanted(apart.connects[0]!));
  const fan = await render(box({title: '全体', id: 'p'}), row([box({title: 'a', id: 'a'}), box({title: 'b', id: 'b'}), box({title: 'c', id: 'c'})]),
    connect('p:bottom', 'a:top'), connect('p:bottom', 'b:top'), connect('p:bottom', 'c:top'));
  assert.equal(new Set(fan.connects.map(c => c.from.x)).size, 1, 'the fan keeps one start');
  const lopsided = await render(box({title: '全体', id: 'p'}), row([box({title: 'a', id: 'a', flex: 1.06}), box({title: 'b', id: 'b'}), box({title: 'c', id: 'c'})]),
    connect('p:bottom', 'a:top'), connect('p:bottom', 'b:top'), connect('p:bottom', 'c:top'));
  assert.equal(new Set(lopsided.connects.map(c => c.from.x)).size, 1, 'a lopsided fan keeps one start too');
});
