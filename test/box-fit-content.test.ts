// ADR 0144 D3 (U3): box({fit: 'content'}) is as wide as its widest unwrapped line plus the padding. The text metrics differ between
// machines, so the tests compare relations (one line at the width, a wrap at one grid step less, centred, the rest shared) and not px lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, connect, diagram, grid, group, renderDiagram, row} from '../lib/dsl.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {fitContentWidth, withFitWidths} from '../lib/layout-box-like.ts';
import {ICON_INDENT, evenSplit, stampChipW, stepIndent} from '../lib/layout-util.ts';
import {ROLES, TAG_SIZE} from '../lib/tokens.ts';
import type {DiagramData} from '../lib/types/index.ts';
import type {LaidOutBox} from '../lib/types/text-bands.ts';
import type {SwimlaneStep} from '../lib/types/sequence-table-swimlane.ts';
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
  // M1: the indent is taken off every line of a run, so the second line of a \n text counts it too
  assert.equal(fitContentWidth(box({title: 'A', icon: 'user', body: '短い\nとても長い二行目', fit: 'content'}), square, ROLES), Math.ceil((ICON_INDENT + 8 * ROLES.body + 40) / 4) * 4, 'the left icon on a second line');
  assert.equal(fitContentWidth(box({title: '短\nとても長い題名', step: 1, fit: 'content'}), square, ROLES), Math.ceil((stepIndent(ROLES) + 7 * ROLES.title + 40) / 4) * 4, 'the step badge on a second line');
  assert.equal(fitContentWidth(box({title: 'A', icon: 'user', iconAt: 'top', iconSize: 64, fit: 'content'}), square, ROLES), 104, 'the icon on top and the padding');
  // the tag (owner's decision): at 0 < tagAt < 1 the tag keeps 12px to the nearer end; 0, 0.5 and 1 keep its width + 24
  const tw = 4 * TAG_SIZE + 16, tagged = (tagAt?: number) => fitContentWidth(box({title: 'A', tag: 'abcd', ...(tagAt === undefined ? {} : {tagAt}), fit: 'content'}), square, ROLES);
  const ceil4 = (v: number) => Math.ceil(v / 4) * 4;
  assert.equal(tagged(), ceil4(tw + 24));
  for (const at of [0, 0.5, 1]) assert.equal(tagged(at), ceil4(tw + 24), `tagAt ${at}`);
  assert.equal(tagged(0.2), ceil4((tw / 2 + 12) / 0.2), 'tagAt 0.2');
  assert.equal(tagged(0.9), ceil4((tw / 2 + 12) / 0.1 - 1e-9), 'tagAt 0.9');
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

test('a \\n text with a left icon or a step badge keeps one drawn line per written line', async () => {
  for (const b of [box({title: 'A', icon: 'user', body: '短い\nとても長い二行目の本文がここに入る', fit: 'content'}), box({title: '短\nとても長い二行目の題名', step: 1, fit: 'content'})]) {
    const [laid] = await boxesOf(doc().add(b));
    assert.deepEqual(lines(laid!), laid!.wrappedRuns.map(r => r.text.split('\n').length));
  }
});

test('a row with groups: the fit box keeps its width at the left, the groups share the rest', async () => {
  const w = (await boxesOf(doc().add(fitted())))[0]!.w;
  const {laidOut} = await check(doc().add(row([fitted(), group([box({title: '甲'})], {title: 'G1'}), group([box({title: '乙'})], {title: 'G2'})])));
  const b = laidOut.laidOut.flatMap(l => l.type === 'row' ? l.children : []).find(c => c.title === '受付')!;
  const groups = laidOut.laidOut.filter(l => l.type === 'group') as {x: number; w: number}[];
  assert.equal(b.x, LEFT);
  assert.equal(b.w, w);
  assert.equal(groups.at(-1)!.x + groups.at(-1)!.w, RIGHT);
  near(groups[0]!.w, groups[1]!.w, 4, 'the groups are equal');
});

test('in a group the fit box is centred inside the frame', async () => {
  const {laidOut} = await check(doc().add(group([fitted()], {title: 'G'})));
  const g = laidOut.laidOut.find(l => l.type === 'group') as {x: number; w: number}, b = laidOut.laidOut.find(l => l.type === 'box') as LaidOutBox;
  assert.ok(b.w < g.w - 40);
  near(b.x + b.w / 2, g.x + g.w / 2, 2, 'centred');
});

test('justify center / start: the fit box is capped at what the gaps and the fixed boxes leave, and wraps there (owner\'s decision)', async () => {
  const long = box({title: '受付', body: 'とても長い説明が続く。申し込みを受け付けて、内容を確かめ、担当者に回して、結果を知らせる。そのあと記録を残して、月末にまとめて報告する', fit: 'content'});
  for (const justify of ['center', 'start'] as const) {
    const [a, b] = await boxesOf(doc().add(row([long, box({title: '甲', width: 300})], {justify})));
    assert.equal(a!.w, 900 - 16 - 300, justify);
    assert.ok(a!.x >= LEFT && b!.x + b!.w <= RIGHT, justify);
    assert.ok(lines(a!)[1]! > 1, `${justify}: wraps`);
  }
});

test('justify center: the cap is shared by the fit boxes, counts an unsized child at the row\'s width, and is not applied when nothing is left (owner\'s decision)', async () => {
  const long = () => box({title: '受付', body: 'とても長い説明が続く。申し込みを受け付けて、内容を確かめ、担当者に回して、結果を知らせる。そのあと記録を残して、月末にまとめて報告する', fit: 'content'});
  // two fit boxes: each takes half of 900 − 2 gaps − 200, on the grid
  const [a, b, c] = await boxesOf(doc().add(row([long(), long(), box({title: '甲', width: 200})], {justify: 'center'})));
  assert.deepEqual([a!.w, b!.w], [332, 332]);
  assert.ok(a!.x >= LEFT && c!.x + c!.w <= RIGHT);
  // a child without width is row({width}) wide (itemWidth), and the cap leaves it its room
  const [d, e] = await boxesOf(doc().add(row([long(), box({title: '甲'})], {justify: 'center', width: 300})));
  assert.equal(d!.w, 900 - 16 - 300);
  assert.ok(d!.x >= LEFT && e!.x + e!.w <= RIGHT);
  // no row width either: the unsized child counts as 160
  const [g, h] = await boxesOf(doc().add(row([long(), box({title: '甲'})], {justify: 'center'})));
  assert.equal(g!.w, 900 - 16 - 160);
  assert.equal(h!.w, 160);
  // the fixed child alone is wider than the row: no cap (verify reports the overflow); the fit box keeps its own width
  const own = (await boxesOf(doc().add(fitted())))[0]!.w;
  const [f] = (await check(doc().add(row([fitted(), box({title: '甲', width: 950})], {justify: 'center'})))).laidOut.laidOut.flatMap(l => l.type === 'row' ? l.children as LaidOutBox[] : []);
  assert.equal(f!.w, own);
});

test('fit boxes one grid step apart are not reported by layout-sibling-size (owner\'s decision)', async () => {
  // padX 20 and 22: the same text is exactly one grid step wider, whatever the font
  const fig = diagram({theme: 'blue', title: 't', legend: false, layoutCheck: 'strict'} as never).add(row([box({title: 'Web', fit: 'content'}), box({title: 'Web', padX: 22, fit: 'content'})]));
  const [a, b] = await boxesOf(fig);
  assert.equal(b!.w - a!.w, 4);
  assert.deepEqual((await check(fig)).verdict.findings.filter(f => f.rule === 'layout-sibling-size'), []);
});

test('a swimlane step takes no fit (box() only)', () => {
  // @ts-expect-error fit is box()'s alone (ADR 0144 D3)
  const step: SwimlaneStep = {lane: 'a', title: '受付', fit: 'content'};
  assert.ok(step);
});

test('evenSplit: a stretch row with a fit box is not an even split', () => {
  assert.equal(evenSplit({justify: 'stretch', children: [box({title: 'a', fit: 'content'}), box({title: 'b'})]}), false);
  assert.equal(evenSplit({justify: 'stretch', children: [box({title: 'a'}), box({title: 'b'})]}), true);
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
  // the shape that holds the fit box's title
  const sp = [...slide.matchAll(/<p:sp>[^]*?<\/p:sp>/g)].map(m => m[0]).find(x => x.includes('<a:t>受付</a:t>'));
  const cx = Number(/<a:ext cx="(\d+)"/.exec(sp ?? '')?.[1]);
  const emu = 12700 * 0.75; // 1px
  assert.ok(Math.abs(cx - a.w * emu) <= emu, `the box is ${a.w}px; its shape ${cx / emu}px`);
});
