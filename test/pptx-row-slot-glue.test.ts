// A connect to a row's slot (`row#2`, `row#2-3`) and the row's own arrows are glued to the box in that slot in PowerPoint (#760 follow-up):
// the step boxes of steps() have no id of their own, so before this nothing was glued and the lines stayed put when a box moved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, closeMeasurer, connect, diagram, renderDiagram, row, steps} from '../lib/dsl.ts';
import {fontsOf, planSlide} from '../lib/pptx/slide.ts';
import type {Band} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

/** Each connector's glued ends, as `shape name#site`. */
async function glue(...bands: Band[]): Promise<{st: string | null; end: string | null}[]> {
  const {laidOut} = await renderDiagram(diagram({theme: 'blue', title: 't', width: 900}).add(...bands), {name: 'x.svg', budget: 'cacheOnly'});
  const xml = planSlide(laidOut, fontsOf()).xml, names = new Map([...xml.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*)"/g)].map(m => [m[1], m[2]]));
  const end = (x: string, tag: string) => { const m = new RegExp(`<a:${tag} id="(\\d+)" idx="(\\d+)"`).exec(x); return m ? `${names.get(m[1]!)}#${m[2]}` : null; };
  return [...xml.matchAll(/<p:cxnSp>[\s\S]*?<\/p:cxnSp>/g)].map(([x]) => ({st: end(x, 'stCxn'), end: end(x, 'endCxn')}));
}

test('steps: its own arrows and a connect to `s#2` are glued to the step boxes', async () => {
  assert.deepEqual(await glue(
    steps([{title: '受付'}, {title: '審査'}, {title: '承認'}], {id: 's'}),
    row([box({title: '前回の契約', id: 'b1', col: 2})], {cols: 3}),
    connect('s#2:bottom', 'b1:top'),
  ), [
    {st: 'box: 受付#3', end: 'box: 審査#1'},
    {st: 'box: 審査#3', end: 'box: 承認#1'},
    {st: 'box: 審査#2', end: 'box: 前回の契約 [b1]#0'},
  ]);
});

test('a cols row: `r#2` and `r#4-5` are glued to the boxes there; an empty column (`r#3`) is not glued to anything', async () => {
  assert.deepEqual(await glue(
    row([box({title: 'A', col: 2}), box({title: 'BC', col: 4, span: 2})], {cols: 6, id: 'r'}),
    row([box({title: '下', id: 'b', col: 2}), box({title: '下2', id: 'b2', col: 4})], {cols: 6}),
    connect('r#2:bottom', 'b:top'), connect('r#4-5:bottom', 'b2:top'), connect('r#3:bottom', 'b2:top', {route: 'elbow'}),
  ), [
    {st: 'box: A#2', end: 'box: 下 [b]#0'},
    {st: 'box: BC#2', end: 'box: 下2 [b2]#0'},
    {st: null, end: 'box: 下2 [b2]#0'},
  ]);
});

test('boxPptxIn: the box is registered under its own id and under the slot name, as the same shape', async () => {
  const {boxPptxIn} = await import('../lib/pptx/box-band.ts');
  const {toneEnv} = await import('../lib/tokens.ts');
  const {laidOut: ld} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(box({title: 'A', id: 'a'})), {name: 'x.svg', budget: 'cacheOnly'});
  const b = ld.laidOut.find(x => x.type === 'box') as Parameters<typeof boxPptxIn>[0];
  let last = 0;
  const ctx = {ld, tones: toneEnv(undefined), fonts: fontsOf(), next: () => ++last, glue: new Map(), pictures: [], count: new Map()} as unknown as Parameters<typeof boxPptxIn>[1];
  assert.match(boxPptxIn(b, ctx, 'r#2')!, /<p:sp>/);
  const glued = (ctx as unknown as {glue: Map<string, {id: number}>}).glue;
  assert.deepEqual([...glued.keys()], ['a', 'r#2']);
  assert.equal(glued.get('a')!.id, glued.get('r#2')!.id);
});

test('a row with no id: its own arrows are glued all the same (PR #768 round 1 M1)', async () => {
  assert.deepEqual(await glue(steps([{title: '受付'}, {title: '審査'}])), [{st: 'box: 受付#3', end: 'box: 審査#1'}]);
});

test('a slot wider than its box (fit: content): a line from the slot\'s side is not glued to the box\'s side; up and down it is (PR #768 round 1 m1)', async () => {
  const r = () => row([box({title: 'A', col: 1, span: 3, fit: 'content'}), box({title: 'Z', id: 'z', col: 5})], {cols: 6, id: 'r'});
  assert.deepEqual(await glue(r(), connect('r#1-3:right', 'z:left')), [{st: null, end: 'box: Z [z]#1'}]);
  assert.equal((await glue(r(), connect('r#1-3', 'z')))[0]!.st, null, 'no side: the end is the slot\'s centre');
  assert.deepEqual(await glue(r(), box({title: '下', id: 'b'}), connect('r#1-3:bottom', 'b:top')), [{st: 'box: A#2', end: 'box: 下 [b]#0'}]);
});

test('a child hidden at a stage: the shown ones keep their own slots (PR #768 round 1 n1)', async () => {
  const {laidOut} = await renderDiagram(diagram({theme: 'blue', title: 't', width: 900}).add(
    row([box({title: 'A', reveal: 2}), box({title: 'B'}), box({title: 'C'})], {cols: 3, id: 'r'}), box({title: '下', id: 'b'}), connect('r#3:bottom', 'b:top')), {name: 'x.svg', budget: 'cacheOnly'});
  const {planSlideWith} = await import('../lib/pptx/slide-core.ts');
  const {bandXml} = await import('../lib/pptx/bands.ts');
  const xml = planSlideWith(laidOut, fontsOf(), bandXml, {stage: 2}).xml;
  assert.match(xml, />A<\/a:t>/, 'stage 2 shows A');
  const early = planSlideWith(laidOut, fontsOf(), bandXml, {stage: 1}).xml;
  assert.doesNotMatch(early, />A<\/a:t>/);
  const earlyName = new Map([...early.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*)"/g)].map(m => [m[1], m[2]])).get(/<a:stCxn id="(\d+)"/.exec(early)?.[1] ?? '');
  assert.equal(earlyName, 'box: C', 'A hidden: r#3 is still C');
  const name = new Map([...xml.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*)"/g)].map(m => [m[1], m[2]])).get(/<a:stCxn id="(\d+)"/.exec(xml)?.[1] ?? '');
  assert.equal(name, 'box: C');
});

test('a box id with # in it is an id, not a slot: glued as before; a slot end on the line of the box\'s edge but past it is not (PR #768 round 2)', async () => {
  assert.equal((await glue(box({title: 'H', id: 'h#1'}), box({title: '下', id: 'b'}), connect('h#1', 'b')))[0]!.st?.startsWith('box: H [h#1]#'), true);
  const r = row([box({title: 'A', col: 1, span: 3, fit: 'content'}), box({title: 'Z', col: 5})], {cols: 6, id: 'r'});
  assert.equal((await glue(r, box({title: '下', id: 'b'}), connect('r#1-3:top@0.05', 'b:top', {route: 'elbow'})))[0]!.st, null);
});
