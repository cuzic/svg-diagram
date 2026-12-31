// ADR 0149 U1: box({quotes}) — small speech balloons under a box's text. Geometry is checked with a made-up font (every character
// `size` px wide), so the numbers below are exact on any machine; the rendered paths are compared with each other, not with px lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, diagram, node, renderDiagram, row} from '../lib/dsl.ts';
import {boxDefinition} from '../lib/bands/box.ts';
import {frameGeometry, stampGeometry} from '../lib/emit-box-frame.ts';
import {quoteGeometry, quoteOutline} from '../lib/quote-geometry.ts';
import {inkBaseline} from '../lib/badge.ts';
import {resolveBoxStyle} from '../lib/box-style.ts';
import {renderBox} from '../lib/emit-box.ts';
import {boxHtml} from '../lib/html-box-band.ts';
import {framedTextFindings} from '../lib/framed-text.ts';
import {boxItems} from '../lib/inventory-boxes.ts';
import {fitContentWidth, layoutBoxLike} from '../lib/layout-box-like.ts';
import {fitQuotes, quoteBalloonW, quoteFoot, quoteLeft, quoteTooWideMessage} from '../lib/layout-util.ts';
import {layoutMetrics} from '../lib/layout-metrics.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {svgPathSteps} from '../lib/pptx/svg-path.ts';
import {termFindings} from '../lib/term-rules.ts';
import {DARK_PALETTE, PALETTE, ROLES, toneEnv} from '../lib/tokens.ts';
import type {Rect} from '../lib/types/core.ts';
import type {DiagramData, LaidOutBand} from '../lib/types/index.ts';
import type {InventoryItem} from '../lib/types/inventory.ts';
import type {BoxOpts, LaidOutBox} from '../lib/types/text-bands.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

process.env['SVG_DIAGRAM_STRICT_WIDTH'] = '1'; // an atom never measured throws instead of measuring 0 wide

test.after(() => closeMeasurer());

const square = (text: string, size: number): number => [...text].length * size;
const lay = (opts: BoxOpts, w = 900, roles = ROLES): LaidOutBox => layoutBoxLike(box(opts as never) as never, 20, 20, w, true, square, roles, 'phrase') as unknown as LaidOutBox;
const ceil4 = (v: number) => Math.ceil(v / 4) * 4;
const hex = (c: string) => c.replace('#', '').toUpperCase();
const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** A balloon with its tail: the body and the 6px above it. */
const withTail = (r: Rect): Rect => ({x: r.x, y: r.y - 6, w: r.w, h: r.h + 6});
const ELEVEN = ['一二三四五六七八九十一', '壱弐参四五六七八九十壱', 'あいうえおかきくけこさ'];
const bodyH = ceil4(Math.round(ROLES.note * 1.4) + 12); // one line: 20 + 6 above and below

test('the strip: 12px over each row (6px for the tail, 6px clear) plus its tallest balloon, all on the grid', () => {
  const plain = lay({title: '段 1', body: '本文'});
  const one = lay({title: '段 1', body: '本文', quotes: ['声の例 1']});
  assert.equal(one.quotesH, 12 + bodyH);
  assert.equal(one.h % 4, 0, 'a box with quotes is on the grid');
  for (const extra of [{stamp: '架空の例'}, {tag: '注'}, {padY: 10}, {padY: 10.5}]) assert.equal(lay({title: '段 1', body: '本文', quotes: ['声'], ...extra}).h % 4, 0, `on the grid with ${JSON.stringify(extra)}`);
  assert.ok(one.h - plain.h - one.quotesH! >= 0 && one.h - plain.h - one.quotesH! < 4, 'the box grows by the strip, up to the grid');
  const three = lay({title: '段 1', body: '本文', quotes: ELEVEN});
  assert.equal(three.quoteBoxes?.length, 3);
  assert.equal(three.quotesH, 12 + bodyH, 'eleven characters three times: one row in a full-width box');
  const narrow = lay({title: '段 1', body: '本文', quotes: ELEVEN}, 288);
  assert.equal(narrow.quotesH, 3 * (12 + bodyH), 'one per row in a third of the width');
  for (const b of [...(three.quoteBoxes ?? []), ...(narrow.quoteBoxes ?? [])]) for (const v of [b.x, b.y, b.w, b.h]) assert.equal(v % 4, 0, `${JSON.stringify(b)} on the grid`);
  assert.equal(three.quoteBoxes?.[0]?.w, ceil4(11 * ROLES.note + 20), 'the unwrapped text plus 10px each side');
  assert.equal(three.quoteBoxes?.[1]?.x, three.quoteBoxes![0]!.w + 8, '8px between balloons');
});

test('fitQuotes, quoteBalloonW and quoteTooWideMessage on their own', () => {
  assert.equal(quoteBalloonW(square, 'ab\nabcd', ROLES), ceil4(4 * ROLES.note + 20), 'the widest \\n line');
  const fit = fitQuotes(square, ['ab', 'cd', 'ef'], ROLES, 130, 'left'); // 48 + 8 + 48 = 104 fits 128, the third goes down
  assert.deepEqual(fit.boxes.map(b => [b.x, b.y]), [[0, 12], [56, 12], [0, 12 + bodyH + 12]]);
  assert.equal(fit.h, 2 * (12 + bodyH));
  assert.equal(fit.over, undefined);
  // 48 + 48 = 96 fits 100, but not with the 8px between them: two rows
  assert.deepEqual(fitQuotes(square, ['ab', 'cd'], ROLES, 100, 'left').boxes.map(b => b.y), [12, 12 + bodyH + 12]);
  const tight = fitQuotes(square, ['声'], ROLES, 20, 'left');
  assert.deepEqual(tight.over, [{text: '声', width: ROLES.note, inner: 20}]);
  assert.equal(tight.boxes[0]!.over, true);
  const message = quoteTooWideMessage(tight.over![0]!);
  assert.match(message, /quotes「声」の 1 文字\(14px\)が、箱の内側\(20px\)/);
  assert.doesNotMatch(message, /\(0px\)/);
  // a trailing \n adds no empty line; the ends of each line are trimmed (SVG would collapse them)
  assert.deepEqual(fitQuotes(square, ['声の例\n', ' a \n b ', '\n声'], ROLES, 860, 'left').boxes.map(b => b.lines), [['声の例'], ['a', 'b'], ['声']]);
  assert.match(quoteTooWideMessage({text: '声', width: 14, inner: -20}), /箱の内側\(0px\)/, 'never a negative width');
  assert.equal(quoteBalloonW(square, '声の例\n', ROLES), ceil4(3 * ROLES.note + 20));
});

test('text, the strip and the stamp do not meet, in that order', () => {
  const b = lay({title: '段 1', body: '本文の一行目\n二行目', quotes: ELEVEN, stamp: '架空の例'}, 288);
  const texts = boxItems(b, {owner: 'b', widthOf: square}).filter((i): i is Extract<InventoryItem, {kind: 'text'}> => i.kind === 'text').map(i => i.rect);
  const q = quoteGeometry(b).boxes.map(withTail), stamp = stampGeometry(b, b.stampW!, b.stampH);
  assert.ok(texts.length >= 3 && q.length === 3);
  for (let i = 0; i < q.length; i++) {
    for (const t of texts) assert.ok(!meets(q[i]!, t), `balloon ${i} and a text line`);
    for (let j = i + 1; j < q.length; j++) assert.ok(!meets(q[i]!, q[j]!), `balloons ${i} and ${j}`);
    assert.ok(!meets(q[i]!, stamp), `balloon ${i} and the stamp`);
  }
  assert.ok(Math.max(...texts.map(t => t.y + t.h)) <= Math.min(...q.map(r => r.y)), 'text above the balloons');
  assert.ok(Math.max(...q.map(r => r.y + r.h)) <= stamp.y, 'the balloons above the stamp');
});

test('rows: top-aligned, flowed left to right; align centre / right moves each row; the 2nd row\'s tip is 6px under the row above', () => {
  // two short, then one tall (wrapped) on the same row: the tops agree
  const mixed = lay({title: 't', quotes: ['短い声', '長い声の例です。'.repeat(2) + '\n二行目']}, 900);
  const [a, c] = mixed.quoteBoxes!;
  assert.equal(a!.y, c!.y, 'top-aligned');
  assert.ok(c!.h > a!.h);
  const inner = 860;
  const rowsOf = (b: LaidOutBox) => [...new Set(b.quoteBoxes!.map(q => q.y))].map(y => b.quoteBoxes!.filter(q => q.y === y)).map(r => ({left: Math.min(...r.map(q => q.x)), right: Math.max(...r.map(q => q.x + q.w))}));
  for (const r of rowsOf(lay({title: 't', quotes: ELEVEN, align: 'center'}))) assert.ok(Math.abs(r.left - (inner - r.right)) <= 4, `centred ${JSON.stringify(r)}`);
  for (const r of rowsOf(lay({title: 't', quotes: ELEVEN, align: 'right'}))) assert.ok(inner - r.right < 4, `right ${JSON.stringify(r)}`);
  for (const r of rowsOf(lay({title: 't', quotes: ELEVEN}))) assert.equal(r.left, 0, 'left');
  // padX off the grid: right-aligned rows still end inside the strip
  const odd = lay({title: 't', quotes: ELEVEN, padX: 22, align: 'right'}), strip = quoteGeometry(odd).strip;
  for (const q of quoteGeometry(odd).boxes) assert.ok(q.x + q.w <= strip.x + strip.w, `${q.x + q.w} <= ${strip.x + strip.w}`);
  const two = quoteGeometry(lay({title: 't', quotes: ELEVEN}, 288)).boxes;
  const tip = (r: Rect) => r.y - 6;
  assert.equal(tip(two[1]!) - (two[0]!.y + two[0]!.h), 6, 'the second row\'s tip clears the balloon above by 6px');
});

test('a quote wider than the inside wraps at it; a character that does not fit is quote-too-wide', async () => {
  const b = lay({title: 't', quotes: ['あ'.repeat(30)]}, 288);
  const q = b.quoteBoxes![0]!;
  assert.equal(q.w, 248, 'as wide as the inside');
  assert.ok(q.lines.length > 1);
  assert.ok(q.lines.every(l => square(l, ROLES.note) <= 248 - 20));
  assert.equal(lay({title: 't', quotes: ['a\nb']}).quoteBoxes![0]!.lines.length, 2, '\\n breaks the line');
  assert.equal(b.quoteOver, undefined);
  // one word wider than the balloon: broken per character, every line inside
  const word = lay({title: 't', quotes: ['abcdefghijklmnopqrstuvwxyz']}, 288).quoteBoxes![0]!;
  assert.ok(word.lines.length > 1 && word.lines.every(l => square(l, ROLES.note) <= 248 - 20), JSON.stringify(word.lines));
  const tight = lay({title: 't', quotes: ['声'], padX: 60}, 140);
  assert.ok(tight.quoteOver?.length);
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', legend: false}).add(box({title: 't', quotes: ['声'], padX: 440}) as never) as unknown as DiagramData);
  assert.ok(verdict.problems.some(p => /quotes「声」の 1 文字/.test(String(p))), JSON.stringify(verdict.problems));
  assert.ok(!verdict.problems.some(p => /text-crosses-rule/.test(String(p))), 'reported once, not again as text crossing the line');
  // the same per-character break with the real fonts: measured, inside, nothing reported
  const long = 'abcdefghijklmnopqrstuvwxyz'.repeat(3);
  const real = await checkDiagram(diagram({theme: 'blue', title: 't', legend: false}).add(box({title: 't', quotes: [long], padX: 300}) as never) as unknown as DiagramData);
  const rb = real.laidOut.laidOut.find(l => l.type === 'box') as LaidOutBox;
  assert.ok(rb.quoteBoxes![0]!.lines.length > 1);
  assert.equal(rb.quoteOver, undefined);
  assert.deepEqual(real.verdict.problems, []);
});

test('the tail: one closed path, its tip 6px above the balloon, 16px in from its left', () => {
  for (const body of [{x: 40, y: 100, w: 36, h: 32}, {x: 40, y: 100, w: 248, h: 72}]) {
    const o = quoteOutline(body);
    assert.deepEqual(o.tip, [body.x + 16, body.y - 6]);
    assert.equal((o.d.match(/M/g) ?? []).length, 1);
    assert.match(o.d.trim(), /Z$/);
    assert.ok(svgPathSteps(o.d).closed);
  }
});

const tones = toneEnv(undefined);
const quoteFill = (svg: string, text: string): string | undefined => new RegExp(`<text [^>]*fill="([^"]+)"[^>]*>${text}</text>`).exec(svg)?.[1];

test('the quote text is PALETTE.text whatever the tone (muted when dimmed), in light and dark', async () => {
  for (const tone of ['plain', 'solid', 'c5', 'c6'] as const) {
    const b = lay({title: 't', tone, quotes: ['声の例']});
    assert.equal(quoteFill(renderBox(b, 'blue', tones, ROLES), '声の例'), PALETTE.text, tone);
    assert.equal(quoteFill(renderBox({...b, dim: true}, 'blue', tones, ROLES), '声の例'), PALETTE.muted, `${tone} dimmed`);
    const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't', legend: false, appearance: 'dark'}).add(box({title: 't', tone, quotes: ['声の例']}) as never) as never, {name: 'd.svg', budget: 'cacheOnly'});
    assert.equal(quoteFill(svg, '声の例'), DARK_PALETTE.text, `${tone} dark`);
  }
  const stroke = (svg: string) => /<path d="M[^"]+" fill="([^"]+)" stroke="([^"]+)" stroke-width="1.5" stroke-linejoin="round"\/>/.exec(svg)?.slice(1);
  for (const tone of ['solid', 'c1'] as const) {
    const b = lay({title: 't', tone, quotes: ['声の例']});
    assert.deepEqual(stroke(renderBox(b, 'blue', tones, ROLES)), [PALETTE.bg, resolveBoxStyle(tones, tone, 'blue').stroke], `${tone}: white, outlined in the frame colour`);
    assert.deepEqual(stroke(renderBox({...b, dim: true}, 'blue', tones, ROLES)), [PALETTE.bg, PALETTE.muted], `${tone} dimmed`);
  }
  // each line is centred in its balloon
  const q = quoteGeometry(lay({title: 't', quotes: ['声の例']})).boxes[0]!;
  assert.deepEqual(q.baselines, [inkBaseline(q.y + q.h / 2, ROLES.note)]);
});

const unused = (b: LaidOutBox) => layoutMetrics([b as unknown as LaidOutBand], {width: 940}).filter(m => m.rule === 'layout-unused-space').length;
const doc = () => diagram({theme: 'blue', title: 't', legend: false});
const rowBoxes = async (...children: unknown[]): Promise<LaidOutBox[]> => {
  const {laidOut} = await checkDiagram(doc().add(row(children as never)) as unknown as DiagramData);
  return (laidOut.laidOut.find(l => l.type === 'row') as unknown as {children: LaidOutBox[]}).children;
};
const TALL = {title: '段 1', body: Array.from({length: 10}, (_, i) => `本文の行 ${i + 1}`).join('\n')};
const onGrid = (r: Rect, what: string) => { for (const v of [r.x, r.y, r.w, r.h]) assert.equal(v % 4, 0, `${what}: ${JSON.stringify(r)}`); };

test('layout-unused-space: the strip is content; stretched in a real row, the strip sits at the bottom and the room over it is not free', async () => {
  assert.equal(unused(lay({title: '段 1', body: '本文', quotes: ['声の例 1']})), 0, 'a title, a line and a quote');
  for (const extra of [{}, {stamp: '架空'}]) {
    const [, b] = await rowBoxes(box(TALL), box({title: '段 2', body: '本文', quotes: ['声の例 1'], ...extra}));
    assert.ok(b!.h > 150, `stretched by the row (${b!.h})`);
    assert.equal(unused(b!), 0, `stretched ${JSON.stringify(extra)}`);
    const f = frameGeometry(b!), g = quoteGeometry(b!);
    assert.equal(f.y + f.h - (g.strip.y + g.strip.h), extra.stamp ? 48 : 16, 'hung from the drawn bottom edge');
    for (const q of g.boxes) onGrid(q, 'stretched');
  }
  const [, plain] = await rowBoxes(box(TALL), box({title: '段 2', body: '本文'}));
  assert.equal(unused(plain!), 1, 'the same box without quotes');
  // two stretched boxes with quotes: their strips end at the same height
  const [x, y] = await rowBoxes(box({...TALL, quotes: ['声 A']}), box({title: '段 2', quotes: ['声 B', '声 C']}));
  const bottom = (b: LaidOutBox) => { const s = quoteGeometry(b).strip; return s.y + s.h; };
  assert.equal(bottom(x!), bottom(y!));
});

test('quoteLeft and quoteFoot: padX up to the grid; padY (at least 4) and the stamp strip up to the grid', () => {
  assert.deepEqual([quoteLeft(20), quoteLeft(22)], [20, 24]);
  assert.deepEqual([quoteFoot(16, 0), quoteFoot(0, 0), quoteFoot(16, 30), quoteFoot(10, 0)], [16, 4, 48, 12]);
});

test('the balloons are on the drawn frame\'s grid, the same distance from its bottom in every box, and clear of it with padY: 0', () => {
  const ink = (b: LaidOutBox) => { const f = frameGeometry(b), last = quoteGeometry(b).boxes.at(-1)!; return f.y + f.h - (last.y + last.h); };
  const one = lay({title: '段 1', body: '本文', quotes: ['声の例 1']}), two = lay({title: '段 1', body: '本文\n二行目', quotes: ['声の例 1']});
  assert.equal(ink(one), 16);
  assert.equal(ink(two), 16, 'the same gap whatever the text height');
  for (const b of [one, two, lay({title: 't', body: '本文', quotes: ELEVEN, stamp: '架空の例'}, 288), lay({title: 't', quotes: ['声'], padX: 30, padY: 10})]) {
    for (const q of quoteGeometry(b).boxes) onGrid(q, 'absolute');
  }
  const flat = lay({title: 't', body: '本文\n二行目', padY: 0, quotes: ['声の例 1']});
  const f = frameGeometry(flat), last = quoteGeometry(flat).boxes.at(-1)!;
  assert.ok(last.y + last.h + 0.75 <= f.y + f.h - 1.25, `padY: 0 stays inside the frame's line (${last.y + last.h} vs ${f.y + f.h})`);
});

test('three columns of a real row: eleven characters three times are one balloon per row', async () => {
  const kids = await rowBoxes(...[1, 2, 3].map(i => box({title: `段 ${i}`, quotes: ELEVEN})));
  for (const b of kids) assert.equal(new Set(b.quoteBoxes!.map(q => q.y)).size, 3, `${b.w}px`);
});

test('inventory: a quote badge and a framed-text per balloon, inside the body by half the 1.5px line', () => {
  const b = lay({title: 't', quotes: ['声の例 1', '声の例 2']});
  const items = boxItems(b, {owner: 'b', widthOf: square});
  const badges = items.filter((i): i is Extract<InventoryItem, {kind: 'badge'}> => i.kind === 'badge' && i.what === 'quote');
  assert.deepEqual(badges.map(i => i.rect), quoteGeometry(b).boxes.map(q => withTail({x: q.x, y: q.y, w: q.w, h: q.h})), 'the badge holds the tail');
  const framed = items.filter((i): i is Extract<InventoryItem, {kind: 'framed-text'}> => i.kind === 'framed-text');
  const bodies = quoteGeometry(b).boxes;
  for (const r of bodies) {
    const it = framed.find(i => Math.abs(i.frame.x - (r.x + 0.75)) < 1e-9 && Math.abs(i.frame.y - (r.y + 0.75)) < 1e-9);
    assert.ok(it, `a frame for ${JSON.stringify(r)}`);
    assert.deepEqual(it!.frame, {x: r.x + 0.75, y: r.y + 0.75, w: r.w - 1.5, h: r.h - 1.5});
    assert.deepEqual(it!.ruled, {left: true, right: true, top: true, bottom: true});
  }
  const measure = (text: string, size: number) => ({w: square(text, size), h: size, ascent: size, descent: 0}) as never;
  const quoteFrames = framed.filter(i => i.lines.some(l => l.runs.some(r => r.text.startsWith('声'))));
  assert.deepEqual(framedTextFindings(quoteFrames, measure).problems, []);
  const moved = quoteFrames.map(i => ({...i, lines: i.lines.map(l => ({...l, x: l.x - 12}))}));
  assert.match(framedTextFindings(moved, measure).problems[0]?.message ?? '', /text-crosses-rule/);
});

test('textSizes has the quote size; textScale 1.25 draws it at 18px', async () => {
  assert.ok([...boxDefinition.textSizes!(lay({title: 't', quotes: ['声']}) as never)].includes(ROLES.note));
  const {svg, laidOut} = await renderDiagram(diagram({theme: 'blue', title: 't', legend: false, textScale: 1.25}).add(box({title: 't', quotes: ['声の例']}) as never) as never, {name: 'd.svg', budget: 'cacheOnly'});
  const b = laidOut.laidOut.find(l => l.type === 'box') as LaidOutBox;
  assert.equal(b.quoteSize, 18);
  assert.match(svg, /font-size="18"[^>]*>声の例<\/text>/);
});

test('fit: content counts the widest balloon', () => {
  const long = '声'.repeat(40);
  assert.equal(fitContentWidth(box({title: 't', quotes: ['短い', long], fit: 'content'}), square, ROLES), ceil4(ceil4(40 * ROLES.note + 20) + 40));
  // a padX off the grid: the strip starts on the grid, and the fit width still holds the balloon on one line
  const odd = {title: 't', quotes: [long], padX: 22, fit: 'content' as const};
  assert.deepEqual(lay(odd, fitContentWidth(box(odd), square, ROLES)).quoteBoxes![0]!.lines, [long]);
});

test('quotes: [] , a blank quote and node() throw', () => {
  assert.throws(() => box({title: 't', quotes: []}), /quotes/);
  assert.throws(() => box({title: 't', quotes: ['声', '  ']}), /quotes/);
  assert.throws(() => node({icon: 'user', label: 'a', quotes: ['声']} as never), /quotes/);
});

test('term-variant reads the quotes', () => {
  assert.equal(termFindings([box({title: 'AcmeCloud を入れる', quotes: ['acmecloud が遅い']})], undefined).filter(x => x.rule === 'term-variant').length, 1);
});

test('SVG, HTML and PPTX draw the same balloons: count, place, text and size; a box with nothing else still draws them in PPTX', async () => {
  const fig = diagram({theme: 'blue', title: 't', legend: false}).add(row([box({title: '段 1', body: '本文', tone: 'solid', quotes: ['声の例 1', '声の例 2']}), box({title: '段 2'})]) as never);
  const {svg, html, laidOut} = await renderDiagram(fig as never, {name: 'd.svg', budget: 'cacheOnly', html: true});
  const b = (laidOut.laidOut.find(l => l.type === 'row') as unknown as {children: LaidOutBox[]}).children[0]!;
  const g = quoteGeometry(b);
  assert.equal((svg.match(/stroke-linejoin="round"\/>/g) ?? []).length, 2, 'two outlines in the SVG');
  for (const [i, q] of g.boxes.entries()) {
    const m = new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)" font-size="(\\d+)"[^>]*>声の例 ${i + 1}</text>`).exec(svg);
    assert.ok(m, `quote ${i + 1} in the SVG`);
    assert.equal(Number(m[1]), q.x + 10);
    assert.ok(Number(m[2]) > q.y && Number(m[2]) < q.y + q.h);
    assert.equal(Number(m[3]), ROLES.note);
  }
  assert.equal(boxHtml.accepts(b), false, 'the HTML box is drawn from its SVG');
  assert.ok(html!.includes('>声の例 1<') && html!.includes('>声の例 2<'));
  const slide = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  const emu = 12700 * 0.75;
  for (const [i, q] of g.boxes.entries()) {
    const sp = [...slide.matchAll(/<p:sp>[^]*?<\/p:sp>/g)].map(m => m[0]).find(x => x.includes(`<a:t>声の例 ${i + 1}</a:t>`));
    assert.ok(sp, `quote ${i + 1} in the PPTX`);
    assert.match(sp, /<a:custGeom>/);
    assert.match(sp, /wrap="none"/);
    assert.match(sp, new RegExp(`sz="${ROLES.note * 75}"`));
    // the text is the text colour on the solid box too, the line the frame colour
    assert.match(sp, new RegExp(`<a:rPr [^>]*><a:solidFill><a:srgbClr val="${hex(PALETTE.text)}"/>`));
    assert.match(sp, new RegExp(`<a:ln w="\\d+"><a:solidFill><a:srgbClr val="${hex(resolveBoxStyle(tones, 'solid', 'blue').stroke)}"/>`));
    const off = /<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(sp)!.slice(1).map(Number);
    const want = withTail(q);
    [want.x, want.y, want.w, want.h].forEach((v, k) => assert.ok(Math.abs(off[k]! - v * emu) <= emu, `quote ${i + 1} [${k}] ${off[k]! / emu} vs ${v}`));
  }
  // dimmed: line and text muted
  const dimmed = {...laidOut, laidOut: laidOut.laidOut.map(l => l.type === 'row' ? {...l, children: (l as unknown as {children: LaidOutBox[]}).children.map((c, i) => i ? c : {...c, dim: true})} : l)};
  const dimSlide = unzipEntry(emitPptx(dimmed as never, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  const dimSp = [...dimSlide.matchAll(/<p:sp>[^]*?<\/p:sp>/g)].map(m => m[0]).find(x => x.includes('<a:t>声の例 1</a:t>'))!;
  assert.match(dimSp, new RegExp(`<a:rPr [^>]*><a:solidFill><a:srgbClr val="${hex(PALETTE.muted)}"/>`));
  assert.match(dimSp, new RegExp(`<a:ln w="\\d+"><a:solidFill><a:srgbClr val="${hex(PALETTE.muted)}"/>`));
});
