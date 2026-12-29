// ADR 0144 D3 (U3): box({fit: 'content'}) is as wide as its widest unwrapped line plus the padding. The text metrics differ between
// machines, so the tests compare relations (one line at the width, a wrap at one grid step less, centred, the rest shared) and not px lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, connect, diagram, grid, renderDiagram, row} from '../lib/dsl.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {fitContentWidth, withFitWidths} from '../lib/layout-box-like.ts';
import {stampChipW, stepIndent} from '../lib/layout-util.ts';
import {ROLES} from '../lib/tokens.ts';
import type {DiagramData} from '../lib/types/index.ts';
import type {LaidOutBox} from '../lib/types/text-bands.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const doc = () => diagram({theme: 'blue', title: 't', legend: false});
const check = (d: unknown) => checkDiagram(d as DiagramData);
const boxesOf = async (d: unknown): Promise<LaidOutBox[]> => {
  const {laidOut} = await check(d);
  return laidOut.laidOut.flatMap(b => b.type === 'box' ? [b as LaidOutBox] : b.type === 'row' || b.type === 'grid' ? b.children as LaidOutBox[] : []);
};
const lines = (b: LaidOutBox): number[] => b.wrappedRuns.map(r => r.lines.length);
const near = (a: number, b: number, by = 2, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} vs ${b}`);
// the content of the default figure: x 20 .. 920
const LEFT = 20, RIGHT = 920;

// a made-up font: every character is `size` px wide, so the widths below are exact on any machine
const square = (text: string, size: number): number => [...text].length * size;

test('fitContentWidth: the widest run plus the padding, up to the grid; withFitWidths marks only fit children', () => {
  const b = box({title: '受付', body: '申し込みを受け付ける', fit: 'content'});
  assert.equal(fitContentWidth(b, square, ROLES), Math.ceil((10 * ROLES.body + 40) / 4) * 4, 'the body is the widest line');
  assert.equal(fitContentWidth(box({title: '受付', padX: 8, fit: 'content'}), square, ROLES), Math.ceil((2 * ROLES.title + 16) / 4) * 4, 'padX');
  assert.equal(fitContentWidth(box({title: '受付', step: 1, fit: 'content'}), square, ROLES), Math.ceil((stepIndent(ROLES) + 2 * ROLES.title + 40) / 4) * 4, 'the step badge indent');
  assert.equal(stampChipW(square, '架空の例', ROLES), 4 * ROLES.note + 12);
  assert.equal(fitContentWidth(box({title: '受付', stamp: '架空の例です', fit: 'content'}), square, ROLES), Math.ceil((6 * ROLES.note + 12 + 16) / 4) * 4, 'the stamp chip and its 8px margins');
  const plain = {gap: 16, children: [box({title: 'a'}), box({title: 'b'})]};
  assert.equal(withFitWidths(plain, square, ROLES), plain, 'a row without fit children is returned as it is');
  const mixed = withFitWidths({gap: 16, children: [b, box({title: 'c'})]}, square, ROLES);
  assert.deepEqual(mixed.children.map(c => (c as {fitWidth?: number}).fitWidth), [fitContentWidth(b, square, ROLES), undefined]);
});

const fitted = (extra: Record<string, unknown> = {}) => box({title: '受付', body: '申し込みを受け付ける', fit: 'content', ...extra});

test('a fit box is as wide as its widest line: one line each, and one grid step narrower wraps', async () => {
  const [b] = await boxesOf(doc().add(fitted()));
  assert.ok(b!.w < 400, `narrower than the content (${b!.w})`);
  assert.deepEqual(lines(b!), [1, 1]);
  assert.equal(b!.w % 4, 0, 'on the 4px grid');
  // the same text at a written width one step less wraps the widest line (the body)
  const [narrow] = (await boxesOf(doc().add(row([box({title: '受付', body: '申し込みを受け付ける', width: b!.w - 4})], {justify: 'center'}))));
  assert.deepEqual(lines(narrow!), [1, 2]);
});

test('the widest line can be the note, a line, the tag or the stamp', async () => {
  const base = (await boxesOf(doc().add(box({title: '受付', fit: 'content'} as never))))[0]!.w;
  for (const extra of [{note: '補足の説明がここに入る'}, {lines: ['一行目の長い長い説明']}, {tag: '長いタグの文字列です'}, {stamp: '架空の例・イメージです'}]) {
    const [b] = await boxesOf(doc().add(box({title: '受付', fit: 'content', ...extra} as never)));
    assert.ok(b!.w > base, `${JSON.stringify(extra)}: ${b!.w} > ${base}`);
    assert.ok(lines(b!).every(n => n === 1), JSON.stringify(extra));
    if (b!.tagBox) assert.ok(b!.tagBox.x >= b!.x, 'the tag stays on the frame');
    assert.equal((b as {stampLines?: string[]}).stampLines, undefined, 'the stamp keeps one line');
  }
});

test('outside a row the fit box is centred in the width it is placed in', async () => {
  const [b] = await boxesOf(doc().add(fitted()));
  near(b!.x - LEFT, RIGHT - (b!.x + b!.w), 4, 'margins');
});

test('an arrow ends on the fit box as drawn, not on the room it was placed in', async () => {
  const fig = doc().add(box({id: 'a', title: '受付', fit: 'content'}), box({id: 'b', title: '審査'}), connect('a:bottom@0.1', 'b:top@0.1'));
  const {laidOut} = await check(fig);
  const a = laidOut.laidOut.find(l => l.type === 'box') as LaidOutBox, [c] = laidOut.connects;
  near(c!.from.x, a.x + 0.1 * a.w, 1, 'the start');
});

test('a stretch row: the fit box keeps its width, the other boxes share the rest', async () => {
  const w = (await boxesOf(doc().add(fitted())))[0]!.w;
  const [a, b, c] = await boxesOf(doc().add(row([fitted(), box({title: '甲'}), box({title: '乙'})])));
  assert.equal(a!.w, w);
  assert.equal(a!.x, LEFT);
  near(b!.w, c!.w, 4, 'the two plain boxes are equal (within the grid step the rounding leaves)');
  assert.equal(c!.x + c!.w, RIGHT, 'the row reaches the right edge');
  assert.equal(b!.x - (a!.x + a!.w), c!.x - (b!.x + b!.w), 'the gaps are equal');
  // flex still splits the rest
  const [, f1, f2] = await boxesOf(doc().add(row([fitted(), box({title: '甲'}), box({title: '乙', flex: 2})])));
  near(f2!.w, 2 * f1!.w + 16 / 3, 8, 'flex 2');
});

test('a fit box is capped at the equal share and wraps there', async () => {
  const long = box({title: '受付', body: 'とても長い説明が続く。申し込みを受け付けて、内容を確かめ、担当者に回して、結果を知らせる', fit: 'content'} as never);
  const [a, b, c] = await boxesOf(doc().add(row([long, box({title: '甲'}), box({title: '乙'})])));
  // the equal share of 900 in three: 288 (an equal row is 288 / 292 / 288 on the 4px grid)
  assert.ok(a!.w <= Math.min(b!.w, c!.w), 'capped at the equal share');
  near(a!.w, Math.max(b!.w, c!.w), 4, 'capped at the equal share');
  assert.ok(lines(a!)[1]! > 1, 'the body wraps at the cap');
});

test('a row of fit boxes only is centred as a block', async () => {
  const [a, b] = await boxesOf(doc().add(row([fitted(), box({title: '出口', fit: 'content'} as never)])));
  near(a!.x - LEFT, RIGHT - (b!.x + b!.w), 4, 'margins');
  assert.equal(b!.x - (a!.x + a!.w), 16, 'the gap');
});

test('row({justify}): the fit width is the fixed width', async () => {
  const w = (await boxesOf(doc().add(fitted())))[0]!.w;
  for (const justify of ['center', 'start'] as const) {
    const [a, b] = await boxesOf(doc().add(row([fitted(), box({title: '甲', width: 200})], {justify})));
    assert.equal(a!.w, w, justify);
    assert.equal(b!.w, 200, justify);
  }
});

test('cols, grid and areas: the fit box sits in the middle of its cell', async () => {
  const w = (await boxesOf(doc().add(fitted())))[0]!.w;
  const check2 = ([a, b]: LaidOutBox[], what: string) => {
    assert.equal(a!.w, w, what);
    // the plain box fills its cell and the two cells are equal: the first cell's middle is LEFT + b.w / 2
    near(a!.x + a!.w / 2, LEFT + b!.w / 2, 2, `${what}: centred`);
    assert.ok(b!.w > a!.w, what);
  };
  check2(await boxesOf(doc().add(row([fitted(), box({title: '甲'})], {cols: 2}))), 'cols');
  check2(await boxesOf(doc().add(grid([fitted(), box({title: '甲'})], {cols: 2}))), 'grid');
  check2(await boxesOf(doc().add(areas(['a b'], {a: fitted(), b: box({title: '甲'})}))), 'areas');
});

test('fit with width or flex throws; fit takes only content', () => {
  assert.throws(() => box({title: 'a', fit: 'content', width: 200} as never), /fit/);
  assert.throws(() => box({title: 'a', fit: 'content', flex: 2} as never), /fit/);
  assert.throws(() => box({title: 'a', fit: 'wide'} as never), /fit/);
});

test('a default row still ignores a written width (unchanged)', async () => {
  const [a, b] = await boxesOf(doc().add(row([box({title: '甲', width: 200}), box({title: '乙'})])));
  assert.equal(a!.w, b!.w);
  assert.equal(b!.x + b!.w, RIGHT);
});

test('a labelled arrow between a fit box and its neighbour: the gap grows and the label fits', async () => {
  const fig = doc().add(row([box({id: 'a', title: '受付', body: '申し込みを受け付ける', fit: 'content'}), box({id: 'b', title: '審査'})]), connect('a:right', 'b:left', {label: '申し込みを渡す'}));
  const {laidOut, verdict} = await check(fig);
  const [a, b] = (laidOut.laidOut.find(l => l.type === 'row') as {children: LaidOutBox[]}).children;
  const w = (await boxesOf(doc().add(fitted())))[0]!.w;
  assert.equal(a!.w, w, 'the fit width');
  assert.ok(b!.x - (a!.x + a!.w) > 16, 'the gap grew');
  assert.equal(b!.x + b!.w, RIGHT);
  assert.deepEqual(verdict.problems, []);
});

test('SVG, HTML and PPTX draw the fit box at the same width', async () => {
  const fig = doc().add(row([fitted(), box({title: '甲'})]));
  const {svg, html, laidOut} = await renderDiagram(fig as never, {name: 'd.svg', budget: 'cacheOnly', html: true});
  const a = (laidOut.laidOut.find(l => l.type === 'row') as {children: LaidOutBox[]}).children[0]!;
  assert.match(svg, new RegExp(`<rect x="${a.x}" y="[\\d.]+" width="${a.w}"`));
  assert.match(html!, new RegExp(`left:${a.x - 1.25}px;top:[\\d.]+px;width:${a.w + 2.5}px`));
  const slide = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  const cx = [...slide.matchAll(/<a:ext cx="(\d+)"/g)].map(m => Number(m[1]));
  const emu = 12700 * 0.75; // 1px
  assert.ok(cx.some(v => Math.abs(v - a.w * emu) <= emu), `a shape ${a.w}px wide in ${cx.join(', ')}`);
});
