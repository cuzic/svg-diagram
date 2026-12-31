// node --test test/   — levelSides across x (ADR 0146 U2): a bottom → top line between boxes whose widths overlap is vertical.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, chevron, closeMeasurer, connect, diagram, group, renderDiagram, row} from '../lib/dsl.ts';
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

type Step = {id: string; x: number; w: number; y: number; h: number};
/** A chevron step's anchor, wherever the chevron sits in the laid-out tree (the first placed band that names it). */
const chevronStep = (l: unknown, id: string): Step => {
  const find = (o: unknown): Step | undefined => !o || typeof o !== 'object' ? undefined
    : (o as {anchors?: Step[]}).anchors?.find(a => a.id === id) ?? Object.values(o).reduce<Step | undefined>((hit, v) => hit ?? find(v), undefined);
  return find(l)!;
};

// #760: the ends levelSides moves stay glued in PowerPoint, and an end on a chevron's point or notch is never slid off its middle
test('PowerPoint: a levelled vertical line is a straight connector of no width, glued at both ends to the sides it names', async () => {
  const {fontsOf, planSlide} = await import('../lib/pptx/slide.ts');
  const glued = (l: Awaited<ReturnType<typeof render>>) => {
    const xml = planSlide(l, fontsOf()).xml, names = new Map([...xml.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*)"/g)].map(m => [m[1], m[2]]));
    return [...xml.matchAll(/<p:cxnSp>[\s\S]*?<\/p:cxnSp>/g)].map(([x]) => {
      const st = /<a:stCxn id="(\d+)" idx="(\d+)"/.exec(x), end = /<a:endCxn id="(\d+)" idx="(\d+)"/.exec(x);
      return {st: st && `${names.get(st[1]!)}#${st[2]}`, end: end && `${names.get(end[1]!)}#${end[2]}`, cx: /<a:ext cx="(\d+)"/.exec(x)?.[1]};
    });
  };
  const chev = await render(up(), chevron(['A', 'B', 'C', 'D', 'E', 'F'].map((label, i) => ({label, id: `c${i + 1}`}))), connect('c3:top', 'u:bottom', {label: '却下'}));
  assert.deepEqual(glued(chev), [{st: 'anchor-c3#0', end: 'box: 上 [u]#2', cx: '0'}]);
  const boxes = await render(row([box({title: '上', id: 'a', col: 1})], {cols: 6}), row([box({title: '下', id: 'b', col: 1})], {cols: 7}), connect('a:bottom', 'b:top'));
  const c = boxes.connects[0]!;
  assert.equal(c.from.x, c.to.x, 'levelled: b\'s middle is 11px off a\'s');
  assert.deepEqual(glued(boxes), [{st: 'box: 上 [a]#2', end: 'box: 下 [b]#0', cx: '0'}]);
});

test('an end on the point of a vertical chevron step (its bottom) stays on the point: the line is left slanted, not stopped short of the V', async () => {
  const fill = ['z1', 'z2', 'z3', 'z4', 'z5', 'z6'].map(title => box({title}));
  const l = await render(row([chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}], {direction: 'vertical'}), ...fill]), row([box({title: '下', id: 'b', col: 1})], {cols: 6}), connect('b:top', 'c2:bottom'));
  const c = l.connects[0]!, v = chevronStep(l, 'c2');
  assert.deepEqual(c.to, {x: v.x + v.w / 2, y: v.y + v.h}, 'the point of the V');
  assert.notEqual(c.from.x, c.to.x);
});

test('an end on the point of a horizontal chevron step stays at its middle; the box at the other end moves instead', async () => {
  const l = await render(row([chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}]), group([box({title: '短', id: 'b'}), box({title: '下'})], {frame: false})], {gap: 48}), connect('c2:right', 'b:left'));
  const c = l.connects[0]!, v = chevronStep(l, 'c2');
  assert.equal(c.from.y, v.y + v.h / 2, 'the point');
  assert.equal(c.to.y, c.from.y, 'still level: the box end moved');
});

test('the ends that cannot move: a point keeps its middle whichever end it is, a notch too, and a valueChain step like a chevron\'s (PR #766 round 1)', async () => {
  const short = () => group([box({title: '短', id: 'b'}), box({title: 'x'})], {frame: false});
  const tall = () => chevron([{label: '受付', id: 'c1'}, {label: '審査', sub: '一次\n二次\n三次\n四次', id: 'c2'}]);
  const mid = (l: Awaited<ReturnType<typeof render>>, id: string) => { const v = chevronStep(l, id); return v.y + v.h / 2; };
  const point = await render(row([tall(), short()], {gap: 48}), connect('c2:right', 'b:left'));
  assert.equal(point.connects[0]!.from.y, mid(point, 'c2'), 'the point, as the start');
  const notch = await render(row([short(), tall()], {gap: 48}), connect('b:right', 'c2:left'));
  assert.equal(notch.connects[0]!.to.y, mid(notch, 'c2'), 'the notch, as the end');
  const low = await render(row([short(), chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}])], {gap: 48}), connect('b:right', 'c2:left'));
  assert.equal(low.connects[0]!.to.y, mid(low, 'c2'), 'a low chevron\'s notch');
  const vside = await render(row([chevron([{label: '受付', id: 'c1'}, {label: '審査', id: 'c2'}], {direction: 'vertical'}), group([box({title: '上上'}), box({title: 'a', id: 'b'})], {frame: false})], {gap: 48}), connect('c2:right', 'b:left'));
  const vs = vside.connects[0]!, v2 = chevronStep(vside, 'c2');
  assert.ok(vs.from.y <= v2.y + v2.h - 16, 'a vertical step\'s side: the end stays off its foot, the V');
  const tallV = await render(row([chevron([{label: '受付', sub: '一\n二\n三\n四\n五', id: 'c1'}, {label: '審査', id: 'c2'}], {direction: 'vertical'}), short()], {gap: 48}), connect('c1:right', 'b:left'));
  const tv = tallV.connects[0]!;
  assert.equal(tv.from.y, tv.to.y, 'a tall vertical step: levelled on the straight part of its side (PR #766 round 2)');
  assert.notEqual(tv.from.y, mid(tallV, 'c1'));
  const {valueChain} = await import('../lib/dsl.ts');
  const vc = await render(row([valueChain({primary: [{label: '購買', id: 'p1'}, {label: '製造', sub: '一次\n二次\n三次', id: 'p2'}]}), short()], {gap: 48}), connect('p2:right', 'b:left'));
  assert.equal(vc.connects[0]!.from.y, mid(vc, 'p2'), 'a valueChain step\'s point');
});

test('a vertical step\'s side: an end moved onto the box\'s middle stops above the foot (within reads the straight part, PR #766 round 3)', async () => {
  const d = diagram({theme: 'blue', title: 't', gap: 48, canvas: 'slide'}).add(
    row([chevron([{label: '受付', id: 'c1', sub: '一\n二\n三\n四\n五'}, {label: '審査', id: 'c2'}], {direction: 'vertical'}), group([box({title: 'a\nb'}), box({title: '短', id: 'b'})], {frame: false})], {gap: 48}),
    connect('c1:right', 'b:left'));
  const l = (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).laidOut, c = l.connects[0]!, v = chevronStep(l, 'c1');
  assert.ok(c.from.y <= v.y + v.h - 16, `the start ${c.from.y} is on the straight part (above ${v.y + v.h - 16})`);
  assert.equal(c.from.y, c.to.y);
});

test('a round node keeps a left / right end at the middle of its side: a circle meets its box only there (PR #769)', async () => {
  const {cycle, venn, concentric, emblem} = await import('../lib/dsl.ts');
  const short = (pad = 0) => group([...Array.from({length: pad}, (_, i) => box({title: `x${i}`})), box({title: '短', id: 'b'})], {frame: false});
  const steps4 = [{label: '計画', id: 'p'}, {label: '実行', id: 'd'}, {label: '評価', id: 'c'}, {label: '改善', id: 'a'}];
  // each was moved off the middle before (the px off the drawn outline): cycle 5.6, linked cycle, venn 27, concentric 62, emblem 4.6
  const cases: [string, Band, string][] = [
    ['cycle', cycle(steps4), 'p'],
    ['linked cycle', cycle(steps4, {links: 'all'}), 'p'],
    ['venn', venn([{name: 'A', id: 'va'}, {name: 'B', id: 'vb'}]), 'vb'],
    ['concentric', concentric([{label: '境界', id: 'r0'}, {label: 'アプリ', id: 'r1'}, {label: 'データ', id: 'r2'}]), 'r0'],
    ['emblem circle', emblem([{label: '丸', id: 'e'}], {shape: 'circle'}), 'e'],
    ['emblem diamond', emblem([{label: '形', id: 'e'}], {shape: 'diamond'}), 'e'],
    ['emblem hexagon', emblem([{label: '形', id: 'e'}], {shape: 'hexagon'}), 'e'],
    ['emblem pill', emblem([{label: '形', id: 'e', sub: '一\n二\n三'}], {shape: 'pill'}), 'e'], // taller than the box beside it, so its end is the one to hold
    ...(['triangle', 'trapezoid', 'inverted-trapezoid', 'parallelogram'] as const).map((s): [string, Band, string] => [`emblem ${s}`, emblem([{label: '形', id: 'e'}], {shape: s}), 'e']),
  ];
  for (const [what, shape, id] of cases) {
    const l = await render(row([shape, short()] as never, {gap: 48}), connect(`${id}:right`, 'b:left'));
    const v = chevronStep(l, id);
    assert.equal(l.connects[0]!.from.y, v.y + v.h / 2, what);
  }
});

test('a round node\'s top and bottom are not held: an up-down line a few px off is still made vertical (PR #769 round 1 M2)', async () => {
  const {cycle} = await import('../lib/dsl.ts');
  const l = await render(row([box({title: '上', id: 'b', col: 3})], {cols: 8}), cycle([{label: '計画', id: 'p'}, {label: '実行', id: 'd'}, {label: '評価', id: 'c'}, {label: '改善', id: 'a'}]), connect('b:bottom', 'a:top'));
  const c = l.connects[0]!;
  assert.equal(c.from.x, c.to.x);
});

test('an emblem\'s point or wave keeps an up-down end at its middle: a triangle\'s top, a pentagon-down\'s and a document\'s bottom', async () => {
  const {emblem} = await import('../lib/dsl.ts');
  const other = () => row([box({title: '他', id: 'b', col: 4})], {cols: 7}); // 2px off the emblem's middle: the line is levelled
  for (const [shape, top] of [['triangle', true], ['pentagon-down', false], ['document', false]] as const) {
    const e = emblem([{label: '形', id: 'e'}], {shape});
    // the emblem is the `to` end: an up-down line keeps its start and moves its end
    const l = await render(...(top ? [other(), e, connect('b:bottom', 'e:top')] : [e, other(), connect('b:top', 'e:bottom')]) as [Band, Band, Band]);
    const c = l.connects[0]!, v = chevronStep(l, 'e'), mid = v.x + v.w / 2;
    assert.ok(c.from.x !== mid && Math.abs(c.from.x - mid) <= 12, `${shape}: the start is a few px off, so the line would be levelled (round 1 n3)`);
    assert.equal(c.to.x, mid, shape);
  }
});

test('a sideways end stays on the straight part of an emblem\'s side: above a pentagon-down\'s point, between a cylinder\'s rims (head, foot)', async () => {
  const {emblem} = await import('../lib/dsl.ts');
  const g4 = (v: number) => Math.round(v / 4) * 4;
  for (const shape of ['pentagon-down', 'cylinder'] as const) for (const size of [200, 300]) for (const pad of ['', 'a', 'a\nb', 'a\nb\nc', 'a\nb\nc\nd']) {
    const b = box({title: '短', id: 'b'}), others = pad ? [box({title: pad}), b] : [b, box({title: 'a\nb\nc\nd\ne\nf'})]; // '' puts b's middle near the top
    const l = await render(row([emblem([{label: '形', id: 'e', sub: '行0\n行1\n行2\n行3'}], {shape, minSize: size}), group(others, {frame: false})], {gap: 48}), connect('e:right', 'b:left'));
    const c = l.connects[0]!, v = chevronStep(l, 'e'), d = v.w;
    // the straight part, from the outline (emblem-shapes.ts): a pentagon-down's sides end at g4(.5d), a cylinder's rims are ry = g4(.1d) deep
    const [lo, hi] = shape === 'cylinder' ? [v.y + g4(.1 * d), v.y + v.h - g4(.1 * d)] : [v.y, v.y + g4(.5 * d)];
    assert.ok(c.from.y >= lo && c.from.y <= hi, `${shape} ${size} ${JSON.stringify(pad)}: ${c.from.y} on the straight part (${lo}–${hi})`);
  }
});

test('the sides left unmarked are still levelled: a triangle\'s bottom, a trapezoid\'s top, a pentagon-down\'s and a document\'s top (round 1 m2)', async () => {
  const {emblem} = await import('../lib/dsl.ts');
  const other = () => row([box({title: '他', id: 'b', col: 4})], {cols: 7});
  for (const [shape, top] of [['triangle', false], ['trapezoid', true], ['trapezoid', false], ['pentagon-down', true], ['document', true]] as const) {
    const e = emblem([{label: '形', id: 'e'}], {shape});
    const l = await render(...(top ? [other(), e, connect('b:bottom', 'e:top')] : [e, other(), connect('b:top', 'e:bottom')]) as [Band, Band, Band]);
    const c = l.connects[0]!, v = chevronStep(l, 'e');
    assert.notEqual(c.from.x, v.x + v.w / 2, `${shape}: the start is off the middle, so there is a line to level`);
    assert.equal(c.to.x, c.from.x, `${shape} ${top ? 'top' : 'bottom'}`);
  }
});
