// blockArrow() (ADR 0150 U1): a notched chevron between stacked tiers, in the tone's frame colour. Its shape and size, the gaps on both
// sides, the canvas scale, the colour (and the spotlight's dim), what refuses it, `block-arrow-alone`, and SVG / HTML / PowerPoint.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {areas, blockArrow, box, caption, checkDiagram, closeMeasurer, connect, diagram, grid, group, raw, renderDiagram, row, spacer} from '../lib/dsl.ts';
import {blockArrowDefinition} from '../lib/bands/block-arrow.ts';
import {resolveBoxStyle} from '../lib/box-style.ts';
import {emitSvg} from '../lib/emit.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {PALETTE, ROLES, SLIDE_CANVAS, geometryScaleOf, toneEnv, wcagRatio} from '../lib/tokens.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
import type {Band, LaidOutBand} from '../lib/types/index.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

type Placed = LaidOutBand & {x: number; y: number; w: number; h: number; points: readonly (readonly [number, number])[]};
const check = (bands: Band[], d: Omit<DiagramOpts, 'fill'> = {}) => checkDiagram(diagram({theme: 'blue', ...d}).add(...bands as never[]));
const arrowsOf = (laidOut: {laidOut: LaidOutBand[]}) => laidOut.laidOut.filter(b => b.type === 'blockArrow') as Placed[];
const env = (w: number, extra = {}) => ({x: 20, y: 30, w, widthOf: () => 0, roles: ROLES, theme: 'blue' as const, tones: toneEnv(undefined), wrap: 'phrase' as const, ...extra});
const lay = (w: number, opts: Parameters<typeof blockArrow>[0] = {}, extra = {}) => blockArrowDefinition.layout(blockArrow(opts) as never, env(w, extra) as never) as {h: number; laid: Placed};
const fillOf = (svg: string) => [...svg.matchAll(/<polygon [^>]*points="[^"]*"[^>]*fill="(#[0-9a-f]{6})"/gi)].map(m => m[1]);
const pointsOf = (svg: string) => [...svg.matchAll(/<polygon [^>]*points="([^"]*)"/g)].map(m => m[1]);
const rules = <F extends {rule: string}>(v: {findings: F[]}) => v.findings.filter(f => f.rule === 'block-arrow-alone');

test('shape: 32 tall, a 16px tip and a 16px notch, centred on the stack; the corners on the 4px grid, the tip at the centre', () => {
  const {h, laid} = lay(900);
  assert.equal(h, 32);
  const {x, y, w} = laid;
  assert.deepEqual({y, h: laid.h, w}, {y: 32, h: 32, w: 224}, 'y is snapped to the 4px grid');
  assert.equal(x, Math.round((20 + (900 - 224) / 2) / 4) * 4, 'centred, on the 4px grid');
  assert.deepEqual((laid).points, [[x, y], [x + w / 2, y + 16], [x + w, y], [x + w, y + 16], [x + w / 2, y + 32], [x, y + 16]]);
  for (const [px, py] of (laid).points) assert.ok(px % 4 === 0 && py % 4 === 0, `${px},${py}`);
  // content 600: width 148, no multiple of 8, so the centred tip is 2px off the grid (the owner's decision: kept centred)
  const narrow = lay(600).laid;
  assert.equal(narrow.w, 148);
  assert.deepEqual(narrow.points.map(p => p[0]), [narrow.x, narrow.x + 74, narrow.x + 148, narrow.x + 148, narrow.x + 74, narrow.x]);
  assert.equal((narrow.x + 74) % 4, 2);
  for (const [px, py] of narrow.points) assert.ok(py % 4 === 0 && (px === narrow.x + 74 || px % 4 === 0), `${px},${py}`);
});

test('default width: 1/4 of the content width cut to 4px, held to 96..240; a written width wins', () => {
  assert.deepEqual([900, 600, 288, 2000].map(w => (lay(w).laid).w), [224, 148, 96, 240]);
  assert.equal((lay(900, {width: 160}).laid).w, 160);
  assert.equal((lay(288, {width: 288}).laid).w, 288);
  // a column narrower than the lower bound: the default is the column's width, not a throw (the owner's decision)
  assert.deepEqual([80, 52, 48, 50].map(w => lay(w).laid.w), [80, 52, 48, 48], 'cut to 4px');
  // under the 48px minimum the default cannot fit: say the column is too narrow (the owner's decision 10)
  assert.throws(() => lay(44), /blockArrow\(\): 並びの中身の幅 44 が矢羽根の最小の幅 48 より狭い。矢羽根を group の外に出すか、列を広げる/);
});

test('a width that is no multiple of 4, under 48, or wider than the stack throws', () => {
  assert.throws(() => blockArrow({width: 50}), /blockArrow\(\).*width/);
  assert.throws(() => blockArrow({width: 44}), /blockArrow\(\).*width/);
  assert.throws(() => lay(288, {width: 292}), /blockArrow\(\).*292.*288/);
});

test('canvas: the height, the tip, the notch and the default width range scale with geometryScale, on the 4px grid', async () => {
  const g = geometryScaleOf(SLIDE_CANVAS);
  assert.ok(g > 1);
  const s4 = (n: number) => Math.round(n / 4) * 4, f4 = (n: number) => Math.floor(n / 4) * 4;
  const {laidOut} = await check([box({title: '段 1'}), blockArrow(), box({title: '段 2'})], {canvas: 'slide'});
  const [a] = arrowsOf(laidOut);
  assert.ok(a);
  assert.equal(a.h, s4(32 * g));
  assert.equal(a.points[1]![1] - a.y, s4(16 * g), 'the notch');
  assert.equal(a.y + a.h - a.points[3]![1], s4(16 * g), 'the tip');
  for (const [px, py] of a.points) assert.ok(py % 4 === 0 && (px === a.x + a.w / 2 || px % 4 === 0), `${px},${py}`);
  // a wide stack: the upper bound, scaled
  assert.equal((lay(4000, {}, {canvas: SLIDE_CANVAS, geometryScale: g}).laid).w, f4(240 * g));
  assert.equal((lay(400, {}, {canvas: SLIDE_CANVAS, geometryScale: g}).laid).w, f4(96 * g));
});

test('the gaps: 16 ± 4px from the tier above and to the tier below, after a box of any height, at the top level and in a group', async () => {
  const tiers = (n: number) => [box({id: 'a', title: '段 1', body: Array.from({length: n}, () => '本文').join('\n')}), blockArrow(), box({id: 'b', title: '段 2'})];
  for (const n of [1, 2, 3]) {
    for (const nested of [false, true]) {
      const {laidOut} = await check(nested ? [group(tiers(n), {title: '組'})] : tiers(n));
      const [arrow] = arrowsOf(laidOut);
      const a = laidOut.laidOut.find(b => 'id' in b && b.id === 'a') as Placed, b = laidOut.laidOut.find(x => 'id' in x && x.id === 'b') as Placed;
      assert.ok(arrow && a && b);
      const above = arrow.y - (a.y + a.h), below = b.y - (arrow.y + arrow.h);
      assert.ok(above >= 12 && above <= 20, `above ${above} (n ${n}, nested ${nested})`);
      assert.ok(below >= 12 && below <= 20, `below ${below} (n ${n}, nested ${nested})`);
    }
  }
});

test('colour: the tone\'s frame colour (the same as a c1 box\'s frame and a c1 band header); muted by default; dimmed to the border colour', async () => {
  const c1 = resolveBoxStyle(toneEnv(undefined), 'c1', 'blue').stroke;
  const muted = resolveBoxStyle(toneEnv(undefined), 'muted', 'blue').stroke;
  const {laidOut} = await check([group([box({title: '中'})], {title: '段 1', tone: 'c1', header: 'band'}), blockArrow({tone: 'c1'}), box({title: '段 2', tone: 'c1'}), blockArrow(), box({title: '段 3'})]);
  const svg = emitSvg(laidOut);
  assert.deepEqual(fillOf(svg), [c1, muted]);
  const band = laidOut.laidOut.find(b => b.type === 'group') as {band?: {fill: string}};
  assert.equal(band.band?.fill, c1);
  assert.match(svg, new RegExp(`<rect [^>]*stroke="${c1}"`), 'the c1 box frame');
  // the spotlight: an arrow outside the focus is drawn in the border colour, paler than a lit c1 arrow; naming it lights it
  const lit = (spotlight: string) => check([box({id: 'a', title: '段 1', tone: 'c1'}), blockArrow({id: 'x', tone: 'c1'}), box({id: 'b', title: '段 2'})], {spotlight});
  assert.deepEqual(fillOf(emitSvg((await lit('a')).laidOut)), [PALETTE.border]);
  assert.ok(wcagRatio(PALETTE.border, PALETTE.bg) < wcagRatio(c1, PALETTE.bg));
  assert.deepEqual(fillOf(emitSvg((await lit(['a', 'x'] as never)).laidOut)), [c1]);
});

test('row(), grid() and areas() refuse it, by type and at run time', () => {
  // @ts-expect-error a blockArrow is not a row's child
  assert.throws(() => row([box({title: 'a'}), blockArrow()]), /^Error: row\(\): child 1 is a blockArrow\(\)/);
  // @ts-expect-error nor a mixed row's
  assert.throws(() => row([group([box({title: 'a'})]), blockArrow()]), /^Error: row\(\): child 1 is a blockArrow\(\)/);
  // @ts-expect-error nor a grid's
  assert.throws(() => grid([box({title: 'a'}), blockArrow()], {cols: 2}), /^Error: grid\(\): child 1 is a blockArrow\(\)/);
  // @ts-expect-error nor an area's
  assert.throws(() => areas('a b', {a: box({title: 'a'}), b: blockArrow()}), /blockArrow.*joins tiers stacked/);
});

test('block-arrow-alone: first or last in a stack, two in a row, the end of a group (also one in a row); a connect between is skipped', async () => {
  const count = async (bands: Band[]) => rules((await check(bands)).verdict).length;
  const t = (title: string, id?: string) => box({title, ...id ? {id} : {}});
  assert.equal(await count([t('段 1'), blockArrow(), t('段 2')]), 0);
  assert.equal(await count([blockArrow(), t('段 1'), t('段 2')]), 1);
  assert.equal(await count([t('段 1'), t('段 2'), blockArrow()]), 1);
  assert.equal(await count([t('段 1'), blockArrow(), blockArrow(), t('段 2')]), 2);
  assert.equal(await count([t('段 1', 'a'), connect('a', 'b'), blockArrow(), t('段 2', 'b')]), 0);
  // the zero-height bands are skipped: counting them as tiers would change each of these
  // (each zero-height band stands alone on one side of the arrow, so counting it as a tier would hide the missing one)
  assert.equal(await count([connect('a', 'b'), blockArrow(), t('段 1', 'a'), t('段 2', 'b')]), 1, 'a connect is no tier');
  assert.equal(await count([t('段 1', 'a'), t('段 2', 'b'), blockArrow(), connect('a', 'b')]), 1, 'nor after the arrow');
  assert.equal(await count([spacer(0), blockArrow(), t('段 1')]), 1, 'a spacer of height 0 is no tier');
  assert.equal(await count([spacer(8), blockArrow(), t('段 1')]), 0, 'a spacer with a height is a tier (D4)');
  assert.equal(await count([t('段 1'), raw({h: 0, draw: () => ''}), blockArrow(), raw({h: 0, draw: () => ''}), t('段 2')]), 0, 'nor a raw of height 0');
  assert.equal(await count([raw({h: 0, draw: () => ''}), blockArrow(), t('段 1')]), 1, 'a raw of height 0 before the first arrow is no tier');
  assert.equal(await count([group([t('段 1'), blockArrow()], {title: '組'}), t('段 2')]), 1);
  assert.equal(await count([row([group([t('段 1'), blockArrow()], {title: '組'}), t('横')]), t('段 2')]), 1);
  assert.equal(await count([caption('見出し'), blockArrow(), t('段 1')]), 0, 'a caption is a tier too');
  const titled = await checkDiagram(diagram({theme: 'blue', title: '図', showTitle: true, sourceLine: '出典'}).add(blockArrow(), t('段 1'), blockArrow()));
  assert.equal(rules(titled.verdict).length, 2, 'the title and source lines diagram() adds are no tiers');
  const drafted = await checkDiagram(diagram({theme: 'blue', status: 'draft'}).add(blockArrow(), t('段 1')));
  assert.equal(rules(drafted.verdict).length, 1, 'nor is the status strip (only what the author wrote counts)');
});

test('block-arrow-alone says which side has no tier', async () => {
  const t = (title: string) => box({title});
  const [first] = rules((await check([blockArrow(), t('段 1')])).verdict);
  const [last] = rules((await check([t('段 1'), blockArrow()])).verdict);
  assert.match(first?.message ?? '', /前に段が無い/);
  assert.match(last?.message ?? '', /後ろに段が無い/);
});

test('SVG, HTML and PowerPoint draw the same points; PowerPoint as a freeform, not a picture; it shows with its tier', async () => {
  const d = () => diagram({theme: 'blue'}).add(box({title: '段 1'}), box({title: '段 2', reveal: 1}), blockArrow({tone: 'c2', reveal: 1}), box({title: '段 3', reveal: 1}));
  const {svg, html} = await renderDiagram(d(), {name: 'x.svg', budget: 'cacheOnly', html: true});
  const [pts] = pointsOf(svg);
  assert.ok(pts);
  assert.match(svg, /<polygon [^>]*aria-hidden="true"/);
  const svgPts = pts.split(' ').map(p => p.split(',').map(Number) as [number, number]);
  const minX = Math.min(...svgPts.map(p => p[0])), minY = Math.min(...svgPts.map(p => p[1]));
  const clip = svgPts.map(([x, y]) => `${x - minX}px ${y - minY}px`).join(',');
  assert.ok(html?.includes(`left:${minX}px;top:${minY}px;`) && html.includes(`clip-path:polygon(nonzero,${clip})`), 'the HTML draws the same shape');
  const {laidOut} = await checkDiagram(d());
  assert.equal(pointsOf(emitSvg(laidOut, {reveal: 0})).length, 0, 'hidden before its tier');
  assert.deepEqual(pointsOf(emitSvg(laidOut, {reveal: 1})), [pts]);
  const xml = unzipEntry(Buffer.from(emitPptx(laidOut, {rasterFonts: []})), 'ppt/slides/slide1.xml').toString();
  assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0, 'no picture');
  const geom = [...xml.matchAll(/<a:custGeom>([\s\S]*?)<\/a:custGeom>/g)].map(m => m[1]!).find(g => (g.match(/<a:lnTo>/g) ?? []).length === 5);
  assert.ok(geom, 'a six-point freeform');
  // the freeform's points, relative to its box, are the polygon's
  const width = Math.max(...svgPts.map(p => p[0])) - minX, height = Math.max(...svgPts.map(p => p[1])) - minY;
  const pathW = Number(/<a:path w="(\d+)" h="(\d+)"/.exec(geom)![1]), pathH = Number(/<a:path w="(\d+)" h="(\d+)"/.exec(geom)![2]);
  const ppt = [...geom.matchAll(/<a:pt x="(\d+)" y="(\d+)"\/>/g)].map(m => [Number(m[1]) / pathW * width, Number(m[2]) / pathH * height].map(Math.round));
  assert.deepEqual(ppt, svgPts.map(([x, y]) => [x - minX, y - minY]));
});
