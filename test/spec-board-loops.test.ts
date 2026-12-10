import assert from 'node:assert/strict';
import test from 'node:test';
import {headAt, loopSpan, otherSide} from '../lib/board-link.ts';
import {checkBoardLinks} from '../lib/verify-board-links.ts';
import {closeMeasurer, renderDiagram} from '../lib/dsl.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {placedDefinitionOf} from '../lib/placed-definitions.ts';
import {collectRectsWith} from '../lib/verify-rects.ts';
import {renderPptxEdge} from '../lib/pptx-edge.ts';
import {previewSvg} from './helpers/pptx/preview.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {realEngine} from './helpers/text-engine.ts';

test.after(() => closeMeasurer());

type Link = {from: string; to: string} & Record<string, unknown>;
const under = (from: string, to: string, opts = {}): Link => ({from, to, route: 'loop-under', ...opts});
const side = (from: string, to: string, opts = {}): Link => ({from, to, route: 'loop-side', ...opts});
const spec = (areas: string[], links: Link[], opts = {}, width = 720) => ({
  version: 1, title: '例', width, legend: false,
  parts: [{type: 'board', areas, nodes: [...new Set(areas.join(' ').split(' ').filter(id => id !== '.'))].map(id => ({id, title: id.toUpperCase()})), links, ...opts}],
});
const routePath = (i: number) => `parts[0].links[${i}].route`;
const draw = (input: unknown) => renderDiagram(specToDiagram(input), {name: 'board.svg', budget: 'cacheOnly'});
const problemAt = async (input: unknown, path: string, message: RegExp) => {
  const result = await renderSpec(input);
  assert.equal(result.ok, false);
  assert.ok(result.problems.some(p => p.path === path && message.test(p.message)), JSON.stringify([result.issues, result.problems]));
};

test('loop placement only recommends routes and sides that fit the areas', () => {
  const invalid = [
    [spec(['a', 'b'], [under('a', 'b')]), /use loop-side with both ends on right$/],
    [spec(['a b .'], [side('a', 'b')]), /use loop-under and omit fromSide and toSide$/],
    [spec(['a a', 'b .'], [side('a', 'b')]), /: set both ends to left$/],
    [spec(['a a a', '. b .'], [side('a', 'b')]), /omit fromSide, toSide and route$/],
  ] as const;
  for (const [input, hint] of invalid) {
    const [issue] = validateSpec({...input, lang: 'en'});
    assert.equal(issue?.path, routePath(0));
    assert.match(issue.message, hint);
  }
});

test('loop sides default, infer from one written side, and reject incompatible sides and via', async () => {
  const stacked = ['. a .', '. b .'];
  const defaulted = await draw(spec(stacked, [side('a', 'b')]));
  const left = await draw(spec(stacked, [side('a', 'b', {toSide: 'left'})]));
  assert.match(defaulted.laidOut.connects[0]?.fromLabel ?? '', /:right@0.75$/);
  assert.match(left.laidOut.connects[0]?.fromLabel ?? '', /:left@0.75$/);
  assert.match(left.laidOut.connects[0]?.toLabel ?? '', /:left@0.25$/);
  const errors = (link: Link) => validateSpec(spec(stacked, [link]));
  const sideMessage = 'does not fit loop-side: set both ends to the same left or right side';
  assert.deepEqual(errors(side('a', 'b', {fromSide: 'top', toSide: 'right'})), [{path: 'parts[0].links[0].fromSide', message: sideMessage}]);
  assert.deepEqual(errors(side('a', 'b', {fromSide: 'left', toSide: 'right'})), [{path: 'parts[0].links[0].toSide', message: sideMessage}]);
  assert.deepEqual(errors(side('a', 'b', {via: 'from'})), [{path: 'parts[0].links[0].via', message: 'does not go with loop-side: omit via'}]);
});

test('loop ends must be direct siblings and a group without areas counts as one column', () => {
  const opts = {nodes: [{id: 'g', kind: 'group', children: [{id: 'x', title: 'X'}, {id: 'y', title: 'Y'}]}, {id: 'a', title: 'A'}]};
  assert.deepEqual(validateSpec(spec(['g a'], [side('x', 'y')], opts)), []);
  for (const link of [under('x', 'y'), under('x', 'a'), side('g', 'x')]) {
    assert.deepEqual(validateSpec(spec(['g a'], [link], opts)).map(i => i.path), [routePath(0)]);
  }
});

test('nested loops take lanes from shortest to longest and loops with a shared target are allowed', async () => {
  const cases = [
    {areas: ['a b c d'], loop: under},
    {areas: ['a .', 'b .', 'c .', 'd .'], loop: side},
  ];
  for (const {areas, loop} of cases) {
    for (const [links, depths] of [
      [[loop('a', 'd'), loop('b', 'c')], [60, 32]],
      [[loop('a', 'd'), loop('b', 'd')], [60, 32]],
      [[loop('a', 'b'), loop('b', 'c')], [32, 32]],
      [[loop('a', 'd'), loop('a', 'd', {arrow: 'end'})], [32, 60]],
    ] as const) {
      const input = spec(areas, [...links]);
      const r = await draw(input);
      assert.deepEqual(r.verdict.problems, []);
      assert.deepEqual(r.laidOut.connects.map(c => c.dip), depths);
    }
  }
});

test('partial overlap and mismatched arrowheads on a shared end point to the later loop', () => {
  const areas = ['a b c d'];
  for (const [links, message] of [
    [[under('a', 'c'), under('b', 'd')], /partly overlaps the span of links\[0\]/],
    [[under('a', 'c'), under('c', 'b')], /one arrowhead.*reads as one line/],
    [[under('a', 'c', {arrow: 'start'}), under('b', 'c')], /one arrowhead.*reads as one line/],
  ] as const) {
    const [issue] = validateSpec(spec(areas, [...links]));
    assert.equal(issue?.path, routePath(1));
    assert.match(issue.message, message);
  }
  for (const arrow of ['start', 'both']) {
    const input = spec(areas, [under('a', 'c'), under('c', 'b', {arrow})]);
    assert.deepEqual(validateSpec(input), []);
  }
});

test('nested loops with labels pass under a row but can cross the inner label beside a column', async () => {
  const horizontal = await renderSpec(spec(['a b c d'], [under('a', 'd', {label: 'Outer'}), under('b', 'c', {label: 'Inner'})]));
  assert.equal(horizontal.ok, true, JSON.stringify(horizontal.problems));
  await problemAt(spec(['a .', 'b .', 'c .', 'd .'], [
    side('a', 'd', {label: 'Outer'}), side('b', 'c', {label: 'Inner'}),
  ]), 'parts[0].links[1].label', /links\[0\] crosses the loop label: shorten or omit the label/);
});

test('loop-side rejects partially overlapping spans and shared ends that read as one line', () => {
  const areas = ['a .', 'b .', 'c .', 'd .'];
  for (const [other, message] of [
    [side('b', 'd'), /partly overlaps the span of links\[0\]/],
    [side('c', 'b'), /one arrowhead.*reads as one line/],
  ] as const) {
    const [issue] = validateSpec(spec(areas, [side('a', 'c'), other]));
    assert.equal(issue?.path, routePath(1));
    assert.match(issue.message, message);
    assert.match(issue.message, /: set both ends to the opposite side \(left\), remove a link, or rearrange the nodes$/);
  }
});

test('loops in different rows or columns each start at depth 32', async () => {
  for (const input of [
    spec(['a b c d', 'e f h i'], [under('a', 'c'), under('f', 'i')], {rowGap: 48}),
    spec(['. a e .', '. b f .', '. c h .', '. d i .'], [side('a', 'c', {fromSide: 'left'}), side('f', 'i')], {gap: 64, cols: [0.3, 1, 1, 0.3]}),
  ]) {
    const r = await draw(input);
    assert.deepEqual(r.verdict.problems, []);
    assert.deepEqual(r.laidOut.connects.map(c => c.dip), [32, 32]);
  }
});

test('a loop and an ordinary link attach at separate spots on the same bottom edge', async () => {
  const r = await draw(spec(['a b c', 'd . .'], [under('c', 'a'), {from: 'a', to: 'd'}], {gap: 40, rowGap: 60}));
  assert.deepEqual(r.verdict.problems, []);
  const [loop, plain] = r.laidOut.connects, a = collectRectsWith(r.laidOut, placedDefinitionOf).find(rect => rect.id === 'a');
  assert.ok(loop && plain && a);
  assert.equal(loop.to.x, a.x + a.w * 0.75);
  assert.equal(plain.from.x, a.x + a.w * 0.5);
});

for (const {route, input, axis, endpoints, sites} of [
  {
    route: 'loop-under',
    input: spec(['a b c', 'd . .'], [under('c', 'a'), {from: 'a', to: 'd'}], {gap: 40, rowGap: 60}, 440),
    // Both boxes are 104px wide and their left edges are at x=316 and x=20.
    axis: 0, endpoints: [316 + 104 * 0.25, 20 + 104 * 0.75], sites: [2, 0],
  },
  {
    route: 'loop-side',
    input: spec(['. a d', '. b .', '. c .'], [side('c', 'a', {fromSide: 'left'}), {from: 'a', to: 'd'}], {gap: 40, rowGap: 60}, 440),
    // Both boxes are 56px tall and their top edges are at y=252 and y=20.
    axis: 1, endpoints: [252 + 56 * 0.25, 20 + 56 * 0.75], sites: [3, 1],
  },
]) {
  test(`PPTX keeps the offset ends of a ${route} link unglued and glues an ordinary link`, async () => {
    const result = await renderPptxEdge(input, realEngine(), {rasterize: () => assert.fail('board links should remain native')});
    assert.deepEqual(result.issues, []);
    assert.ok(result.pptx);
    const pptx = Buffer.from(result.pptx);
    const xml = unzipEntry(pptx, 'ppt/slides/slide1.xml').toString();
    const [loop, plain] = xml.match(/<p:cxnSp>.*?<\/p:cxnSp>/g) ?? [];
    assert.ok(loop && plain);
    assert.match(loop, /name="arrow \[c → a\]"/);
    const [a, d] = ['A', 'D'].map(id => xml.match(new RegExp(`<p:cNvPr id="(\\d+)" name="box: ${id} \\[${id.toLowerCase()}\\]"`))?.[1]);
    assert.ok(a && d);
    assert.ok(plain.includes(`<a:stCxn id="${a}" idx="${sites[0]}"/><a:endCxn id="${d}" idx="${sites[1]}"/>`));

    // Read the actual PPTX transform back and compare along the box edge.
    const points = previewSvg(pptx).match(/<polyline points="([^"]+)"/)?.[1]?.split(' ');
    const along = (p: string | undefined) => Number(p?.split(',')[axis]);
    assert.ok(points && points.length === 4);
    assert.deepEqual([along(points[0]), along(points.at(-1))], endpoints);
    assert.doesNotMatch(loop, /<a:(?:stCxn|endCxn)\b/);
  });
}

test('a loop label crossed by its own line fails, and its own chip is allowed', async () => {
  const label = '前に覚えた区分をそのまま使う';
  await problemAt(spec(['a b c'], [under('a', 'b', {label})], {gap: 40}, 440), 'parts[0].links[0].label', /links\[0\] crosses the loop label/);
  const result = await renderSpec(spec(['a b c'], [under('a', 'b', {label, chip: true})], {gap: 40}, 440));
  assert.equal(result.ok, true, JSON.stringify(result.problems));
});

test('the three M9 layouts refuse parallel runs and point to the loop route', async () => {
  const elbow = (from: string, to: string, fromSide: string, toSide: string): Link => ({from, to, route: 'elbow', fromSide, toSide});
  for (const input of [
    spec(['a b c', 'd e f'], [under('c', 'a'), elbow('a', 'e', 'bottom', 'top')], {gap: 24, rowGap: 64}, 440),
    spec(['a h', 'b k', 'c m'], [side('c', 'a'), elbow('a', 'k', 'right', 'left')], {gap: 64, rowGap: 24}, 440),
    spec(['a h', 'a k', 'b .'], [side('b', 'a'), {from: 'a', to: 'k'}], {gap: 64, rowGap: 8}, 440),
  ]) await problemAt(input, routePath(0), /runs close and parallel to links\[1\] and reads as one line/);
});

test('loop room errors use board fields and distinguish obstacles inside the span', async () => {
  await problemAt(spec(['a', 'b'], [side('b', 'a')]), routePath(0), /add an empty column \(\.\) at the loop side of areas$/);
  await problemAt(spec(['a b c', 'd e f'], [under('a', 'c')]), routePath(0), /: widen rowGap$/);
  await problemAt(spec(['a x', 'b y', 'c z'], [side('c', 'a')]), routePath(0), /: widen gap$/);
  await problemAt(spec(['a b c', 'd b e'], [under('a', 'c')], {rowGap: 48}), routePath(0), /: rearrange the nodes$/);
  await problemAt(spec(['a x', 'b b', 'c y'], [side('c', 'a')], {gap: 64}), routePath(0), /: set both ends to the opposite side \(left\) or rearrange the nodes$/);
});

test('the parallel check allows the six-pixel boundary and still reports a crossing as a warning', async () => {
  const links = [side('b', 'a'), {from: 'a', to: 'k'}];
  const make = (rowGap: number) => spec(['a h', 'a k', 'b .'], links, {gap: 64, rowGap}, 440);
  await problemAt(make(16), routePath(0), /runs close and parallel to links\[1\] and reads as one line/);
  const allowed = await renderSpec(make(24));
  assert.equal(allowed.ok, true, JSON.stringify(allowed.problems));
  assert.ok(allowed.findings.some(f => f.rule === 'edge-crossings' && f.severity === 'warn'));
});

test('a line through a chip belonging to a different loop points to the label', async () => {
  await problemAt(spec(['a .', 'b .', 'c .', 'd .'], [
    side('a', 'd'), side('b', 'c', {label: '確かめる', chip: true}),
  ]), 'parts[0].links[1].label', /links\[0\] crosses the loop label/);
});

test('two parallel loops in opposing columns report the later link', async () => {
  await problemAt(spec(['a d', 'b e', 'c f'], [side('a', 'c'), side('d', 'f', {toSide: 'left'})], {gap: 64}),
    routePath(1), /runs close and parallel to links\[0\] and reads as one line/);
});

test('loop spans respect the outside track of a spanning box and the written direction', () => {
  const wide = {row: 0, col: 2, rs: 2, cs: 2}, narrow = {row: 1, col: 0, rs: 1, cs: 1};
  assert.deepEqual(loopSpan('bottom', wide, narrow), {side: 'bottom', edge: 1, lo: 0, hi: 2, forward: false});
  assert.equal(loopSpan('bottom', wide, {...narrow, row: 0}), undefined);
  assert.equal(loopSpan('bottom', wide, {...narrow, col: 2}), undefined);
  assert.equal(otherSide('left'), 'right');
  assert.equal(otherSide('right'), 'left');
  for (const [arrow, from, to] of [[undefined, false, true], ['start', true, false], ['both', true, true], ['none', false, false]] as const) {
    assert.deepEqual([headAt(arrow, 'from'), headAt(arrow, 'to')], [from, to]);
  }
});

test('nearly parallel lines need at least eight pixels of shared run', async () => {
  const {laidOut} = await draw(spec(['a b c', 'd . .'], [under('c', 'a'), {from: 'a', to: 'd'}], {gap: 40, rowGap: 60}));
  const [loop, ordinary] = laidOut.connects;
  assert.ok(loop && ordinary);
  const corner = loop.points[2];
  assert.ok(corner);
  // A clipped parallel run below the bottom leg, without any box or label collisions.
  const parallelRun = (length: number) => [{x: corner.x + 16, y: corner.y + 2}, {x: corner.x + 16 + length, y: corner.y + 2}];
  const problems = (length: number) => checkBoardLinks({...laidOut, connects: [loop, {...ordinary, points: parallelRun(length)}]}, []);
  assert.deepEqual(problems(7), []);
  assert.match(problems(8)[0]?.message ?? '', /runs close and parallel to links\[1\] and reads as one line/);
});
