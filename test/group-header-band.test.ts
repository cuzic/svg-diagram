// ADR 0143 U1: group({header: 'band'}) — the title on a filled strip across the top of the frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, diagram, em, group, renderDiagram, row} from '../lib/dsl.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {withRowBands} from '../lib/layout-group.ts';
import {bandGrayFindings, headerBandSamples} from '../lib/verify-gray-tones.ts';
import {NO_TONES, PALETTE} from '../lib/tokens.ts';
import type {LaidOutGroup} from '../lib/types/containers.ts';
import type {LaidOutCaption} from '../lib/types/text-bands.ts';
import type {DiagramData} from '../lib/types/index.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const C1 = '#817201', ACCENT_BLUE = '#1d5fa8';
type Laid = {band?: {y: number; h: number; fill: string}} & LaidOutGroup;
type Title = LaidOutCaption & {ink?: string; bandFill?: string; inkWritten?: true};
const laidOf = async (d: unknown) => (await checkDiagram(d as DiagramData)).laidOut.laidOut;
const framesOf = (l: Awaited<ReturnType<typeof laidOf>>) => l.filter(b => b.type === 'group') as Laid[];
const titlesOf = (l: Awaited<ReturnType<typeof laidOf>>) => l.filter(b => b.type === 'caption') as Title[];
const banded = (title: unknown, opts: Record<string, unknown> = {}, id?: string) =>
  group([box({...(id ? {id} : {}), title: '計画'})], {title, header: 'band', ...opts} as never);
const doc = (opts: Record<string, unknown> = {}) => diagram({theme: 'blue', legend: false, ...opts} as never);
const render = (d: unknown, html = false) => renderDiagram(d as never, {name: 'd.svg', budget: 'cacheOnly', ...(html ? {html: true} : {})});
const slideOf = async (d: unknown) => unzipEntry(emitPptx((await render(d)).laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
const findings = async (d: unknown, rule: string) => (await checkDiagram(d as DiagramData)).verdict.findings.filter(f => f.rule === rule);

// ---- the shape ------------------------------------------------------------------------------------------------------------
test('the band hangs from the frame top across its width; h is a multiple of 4; the title starts 8px down; the content 16px under the band', async () => {
  const l = await laidOf(doc().add(banded('段 1', {tone: 'c1'})));
  const [f] = framesOf(l), [t] = titlesOf(l);
  assert.ok(f?.band, 'the group carries its band');
  assert.equal(f.band.y, f.y);
  assert.equal(f.band.h % 4, 0);
  assert.equal(f.band.fill, C1);
  assert.equal(t!.y, f.y + 8);
  assert.ok(f.band.h >= t!.h + 16 && f.band.h < t!.h + 20, `${f.band.h} for a ${t!.h}px title`);
  const child = l.find(b => b.type === 'box' || b.type === 'row') as {y: number};
  assert.equal(child.y, f.y + f.band.h + 16);
});

test('a title that wraps to two lines makes the band taller', async () => {
  const one = framesOf(await laidOf(doc({width: 320}).add(banded('段 1', {tone: 'c1'}))))[0]!;
  const two = framesOf(await laidOf(doc({width: 320}).add(banded('段 1 計画をまとめて実行に移すまでの長い道のり', {tone: 'c1'}))))[0]!;
  assert.ok(two.band!.h > one.band!.h, `${two.band!.h} > ${one.band!.h}`);
});

test('SVG: the band is a path in the frame colour out to the stroke\'s outer edge, top corners rounded, no outline (a dashed frame\'s top edge reads solid)', async () => {
  const {svg, laidOut} = await render(doc().add(banded('段 1', {tone: 'c1', dashed: true})));
  const f = framesOf(laidOut.laidOut)[0]!;
  assert.match(svg, /<rect [^>]*stroke="#817201"[^>]*stroke-dasharray/);
  const path = new RegExp(`<path d="M${f.x - 1.25} ${f.y + 8}(?:\\.0+)? A9\\.25 9\\.25 0 0 1 ${f.x + 8} ${f.y - 1.25} [^"]*" fill="${C1}"/>`);
  assert.match(svg, path);
});

// ---- the ink --------------------------------------------------------------------------------------------------------------
test('ink: the page colour on the built-in bands, the body colour on the pale slide muted band', async () => {
  for (const tone of ['c1', 'c2', 'c3', 'c4', 'accent', 'muted']) {
    const [t] = titlesOf(await laidOf(doc().add(banded('段 1', {tone}))));
    assert.equal(t!.ink, PALETTE.bg, tone);
    assert.equal(t!.inkWritten, undefined, tone);
  }
  const [slide] = titlesOf(await laidOf(diagram({theme: 1 as never, legend: false}).add(banded('段 1'))));
  assert.equal(slide!.ink, PALETTE.text);
});

test('ink for a written stroke is chosen on the painted side: light, dark, auto; and a {light, dark} pair', async () => {
  const ink = async (appearance: string, stroke: unknown = '#00a4a6') => titlesOf(await laidOf(doc({appearance}).add(banded('段 1', {stroke}))))[0]!.ink;
  assert.equal(await ink('light'), PALETTE.text); // 5.3:1 against 3.1:1
  assert.equal(await ink('dark'), PALETTE.bg); // the dark page colour 5.7:1, the dark body colour 2.5:1
  assert.equal(await ink('auto'), PALETTE.bg); // the better worse side (3.1 against 2.5)
  assert.equal(await ink('dark', {light: '#00a4a6', dark: '#004f50'}), PALETTE.text);
  assert.equal(await ink('auto', {light: '#00a4a6', dark: '#004f50'}), PALETTE.text);
});

test('an accent group\'s accent default title is not used on the band; a frameStyle\'s titleTone counts as written', async () => {
  const [a] = titlesOf(await laidOf(doc().add(banded('段 1', {tone: 'accent'}))));
  assert.equal(a!.ink, PALETTE.bg);
  const [s] = titlesOf(await laidOf(doc({frameStyles: {s: {titleTone: 'accent'}}}).add(banded('段 1', {tone: 'c1', frameStyle: 's'}))));
  assert.equal(s!.ink, ACCENT_BLUE);
  assert.equal(s!.inkWritten, true);
  assert.equal(s!.bandFill, C1);
});

test('header: \'band\' needs a title and a frame', () => {
  assert.throws(() => group([box({title: 'x'})], {header: 'band'} as never), /header: 'band'.*title/);
  assert.throws(() => group([box({title: 'x'})], {title: '', header: 'band'} as never), /header: 'band'.*title/);
  assert.throws(() => group([box({title: 'x'})], {frame: false, header: 'band'} as never), /frame: false/);
  assert.throws(() => group([box({title: 'x'})], {title: 'x', header: 'tab'} as never), /header/);
  assert.doesNotThrow(() => group([box({title: 'x'})], {title: 'x', header: 'text'} as never));
});

// ---- the checks -----------------------------------------------------------------------------------------------------------
test('a c1 band title builds with no issue; an unreadable written titleTone warns (a11y-text-contrast) and does not stop the build', async () => {
  const ok = await render(doc().add(banded('段 1', {tone: 'c1'})));
  assert.deepEqual(ok.verdict.problems, []);
  assert.deepEqual(await findings(doc().add(banded('段 1', {tone: 'c1'})), 'a11y-text-contrast'), []);
  const bad = doc().add(banded('段 1', {tone: 'accent', titleTone: 'accent'}));
  const {verdict} = await render(bad);
  assert.deepEqual(verdict.problems, []);
  const w = await findings(bad, 'a11y-text-contrast');
  assert.ok(w.some(f => f.message.includes('グループの見出し帯')), JSON.stringify(w));
});

test('a {light, dark} stroke band whose dark side reads builds in dark and auto: the build check paints the band with the stroke\'s dark side', async () => {
  for (const appearance of ['dark', 'auto']) {
    const {verdict} = await render(doc({appearance}).add(banded('段 1', {stroke: {light: '#a0d8ff', dark: '#1e3a5f'}})));
    assert.deepEqual(verdict.problems, [], appearance);
  }
});

test('an auto band unreadable on one side whatever the ink stops the build, saying how to fix it', async () => {
  const {verdict} = await render(doc({appearance: 'auto'}).add(banded('段 1', {stroke: '#ffe08a'})));
  assert.ok(verdict.problems.length > 0);
  for (const p of verdict.problems) assert.match(p, /stroke.*\{light, dark\}.*titleTone/, p);
});

test('a group title icon on a band is drawn in the ink', async () => {
  const {svg} = await render(doc().add(banded('段 1', {tone: 'c1', icon: 'monitor'})));
  assert.match(svg, /<g [^>]*fill="#ffffff"[^>]*data-icon="monitor">/);
});

test('a title with an emphasised span is drawn wholly in the ink (SVG, HTML, PPTX)', async () => {
  const d = doc().add(banded(['段 1 ', em.accent('実行')], {tone: 'c1'}));
  const {svg, html} = await render(d, true);
  assert.doesNotMatch(svg, new RegExp(`fill="${ACCENT_BLUE}"`));
  assert.match(svg, /<text [^>]*fill="#ffffff">段 1 (?:<tspan[^>]*>)?実行/);
  assert.doesNotMatch(html!, new RegExp(`color:${ACCENT_BLUE}`));
  const slide = await slideOf(d);
  assert.doesNotMatch(slide, new RegExp(ACCENT_BLUE.slice(1).toUpperCase()));
  assert.match(slide, /<a:srgbClr val="FFFFFF"\/><\/a:solidFill><a:latin[^>]*\/><a:ea[^>]*\/><\/a:rPr><a:t>実行<\/a:t>/);
  // the piece is not told apart by colour on the band, so no a11y-color-only-emphasis; nor without a band, as a title is bold (ADR 0151 D4);
  // the same words in a box's body (not bold) have one
  assert.deepEqual(await findings(d, 'a11y-color-only-emphasis'), []);
  assert.equal((await findings(doc().add(group([box({title: '計画'})], {title: ['段 1 ', em.accent('実行')], tone: 'c1'})), 'a11y-color-only-emphasis')).length, 0);
  assert.equal((await findings(doc().add(box({body: ['段 1 ', em.accent('実行')]})), 'a11y-color-only-emphasis')).length, 1);
});

test('gray-tone-collision: c1 and c2 bands collide, c1 and c3 do not; a c1 box and a c1 band are not compared; a muted band and a c2 band collide', async () => {
  const pair = (a: Record<string, unknown>, b: Record<string, unknown>) => findings(doc().add(row([banded('段 1', a), banded('段 2', b)])), 'gray-tone-collision');
  const c12 = await pair({tone: 'c1'}, {tone: 'c2'});
  assert.equal(c12.length, 1);
  assert.match(c12[0]!.message, /帯 c1・帯 c2/);
  assert.match(c12[0]!.message, /stroke/);
  assert.deepEqual(await pair({tone: 'c1'}, {tone: 'c3'}), []);
  assert.deepEqual(await findings(doc().add(row([box({title: '計画', tone: 'c1'}), banded('段 1', {tone: 'c1'})])), 'gray-tone-collision'), []);
  // a dimmed group draws no band, so its band is no sample
  const dimmed = doc({spotlight: ['x']}).add(row([banded('段 1', {tone: 'c1'}), banded('段 2', {tone: 'c2'})]), box({id: 'x', title: '実行'}));
  assert.deepEqual(await findings(dimmed, 'gray-tone-collision'), []);
  const mc = await pair({}, {tone: 'c2'});
  assert.equal(mc.length, 1);
  assert.match(mc[0]!.message, /帯 muted・帯 c2/);
});

test('bandGrayFindings / headerBandSamples: bands labelled by tone or written stroke; one label is one sample; only bands closer than L* 10 collide', () => {
  const [a, b, c, d] = [{band: {fill: C1}, tone: 'c1'}, {band: {fill: C1}, tone: 'c1'}, {band: {fill: '#2d772f'}, tone: 'c2'}, {band: {fill: '#00a4a6'}, tone: 'muted', stroke: '#00a4a6'}];
  const samples = headerBandSamples([a, b, c, d, {tone: 'c3'}]);
  assert.deepEqual(samples.map(([, label, fill]) => [label, fill]), [['帯 c1', C1], ['帯 c1', C1], ['帯 c2', '#2d772f'], ['帯 #00a4a6', '#00a4a6']]);
  assert.deepEqual(bandGrayFindings({}, NO_TONES, samples.slice(0, 2)), [], 'two c1 bands are one sample');
  const [f] = bandGrayFindings({}, NO_TONES, samples.slice(0, 3));
  assert.match(f!.message, /帯 c1・帯 c2（L\* 48 と 44）/);
});

test('withRowBands: a banded group whose band is shorter than its row\'s tallest is passed on as a copy carrying it; the rest as they are', () => {
  const ctx = {roles: {title: 20}, placeBoxLike: (t: {text: string}) => ({h: t.text.length * 10})} as never;
  const short = group([box({title: 'x'})], {title: 'ab', header: 'band'} as never), tall = group([box({title: 'x'})], {title: 'abcdef', header: 'band'} as never);
  const plain = group([box({title: 'x'})], {title: 'abcdefgh'}), b = box({title: 'x'});
  const out = withRowBands([short, tall, plain, b], ctx, () => 200);
  assert.notEqual(out[0], short);
  assert.equal((out[0] as {bandH?: number}).bandH, 76); // 60 + 2 x 8
  assert.equal(out[1], tall);
  assert.equal(out[2], plain);
  assert.equal(out[3], b);
  assert.deepEqual(withRowBands([short, tall], ctx, () => 200, i => i), [short, tall], 'in rows of their own nothing changes');
});

// ---- side by side ---------------------------------------------------------------------------------------------------------
const LONG = '段 2 計画をまとめて実行に移すまでの長い道のり';
const sameBands = (l: Awaited<ReturnType<typeof laidOf>>) => {
  const fs = framesOf(l), ts = titlesOf(l);
  assert.notEqual(ts[0]!.h, ts[1]!.h, 'one title wraps');
  assert.ok(fs.length >= 2 && fs.every(f => f.band));
  for (const f of fs) assert.equal(f.band!.h, fs[0]!.band!.h);
};
test('a row of two banded groups, one title wrapping: the bands are as tall as the tallest', async () => {
  const l = await laidOf(doc({width: 480}).add(row([banded('段 1', {tone: 'c1'}, 'a'), banded(LONG, {tone: 'c3'}, 'b')])));
  sameBands(l);
  const [a, b] = ['a', 'b'].map(id => l.flatMap(x => x.type === 'row' ? x.children : [x]).find(x => (x as {id?: string}).id === id) as {y: number});
  assert.equal(a!.y, b!.y, 'the content starts at the same height');
});

test('areas(): bands line up per row; an area spanning rows counts in the row it starts in', async () => {
  const two = framesOf(await laidOf(doc({width: 480}).add(areas(['a b', 'c d'], {a: banded('段 1', {tone: 'c1'}), b: banded(LONG, {tone: 'c3'}), c: banded('段 3', {tone: 'c1'}), d: banded('段 4', {tone: 'c3'})}))));
  const hs = two.map(f => f.band!.h);
  assert.equal(hs[0], hs[1]);
  assert.equal(hs[2], hs[3]);
  assert.ok(hs[2]! < hs[0]!, `the second row keeps its own height: ${hs}`);
  const span = framesOf(await laidOf(doc({width: 480}).add(areas(['a b', 'a c'], {a: banded('段 1', {tone: 'c1'}), b: banded(LONG, {tone: 'c3'}), c: banded('段 3', {tone: 'c1'})}))));
  assert.equal(span[0]!.band!.h, span[1]!.band!.h, 'a starts in the first row');
  assert.ok(span[2]!.band!.h < span[0]!.band!.h);
});

test('areas(): bands of groups starting in the same row are as tall as the tallest', async () => {
  sameBands(await laidOf(doc({width: 480}).add(areas(['a b'], {a: banded('段 1', {tone: 'c1'}), b: banded(LONG, {tone: 'c3'})}))));
});

test('JSON board: group takes header (needs a title), and side by side bands are as tall', async () => {
  const spec = (nodes: unknown[]) => ({version: 1, title: '例', legend: false, parts: [{type: 'board', nodes}]});
  const g = (id: string, title: string | undefined, tone: string) => ({id, kind: 'group', ...(title ? {title} : {}), tone, header: 'band', children: [{title: '計画'}]});
  const s = spec([g('a', '段 1', 'c1'), g('b', LONG, 'c3'), g('c', '段 3', 'c1')]);
  assert.deepEqual(validateSpec(s), []);
  sameBands(await laidOf(specToDiagram(s)));
  assert.ok(validateSpec(spec([g('a', undefined, 'c1')])).some(i => i.path.endsWith('.header') || i.path.endsWith('.title')));
});

// ---- three outputs --------------------------------------------------------------------------------------------------------
test('SVG, HTML and PPTX draw the same band colour and ink; the PPTX band is a round2SameRect without an outline', async () => {
  const d = doc().add(banded('段 1', {tone: 'c1', dashed: true}));
  const {svg, html} = await render(d, true);
  assert.match(svg, new RegExp(`<path [^>]*fill="${C1}"/>`));
  assert.match(svg, /<text [^>]*fill="#ffffff">段 1<\/text>/);
  assert.match(html!, new RegExp(`background:${C1};border-radius:9\\.25px 9\\.25px 0 0`));
  assert.match(html!, /color:#ffffff">段 1</);
  const slide = await slideOf(d);
  assert.match(slide, /<a:prstGeom prst="round2SameRect">[^]*?<\/a:prstGeom><a:solidFill><a:srgbClr val="817201"\/><\/a:solidFill><a:ln><a:noFill\/><\/a:ln>/);
  assert.match(slide, /<a:srgbClr val="FFFFFF"\/><\/a:solidFill><a:latin[^>]*\/><a:ea[^>]*\/><\/a:rPr><a:t>段 1<\/a:t>/);  // the band reaches the outer edge of the (dashed) frame's stroke at the top and the sides, so the top edge reads solid
  const div = (re: RegExp) => { const m = re.exec(html!); assert.ok(m, String(re)); return m!.slice(1, 4).map(Number); };
  const [fl, ft, fw] = div(/<div class="sd-b" style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;[^"]*border:2\.5px dashed/);
  const [bl, bt, bw] = div(/<div class="sd-b" style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;[^"]*background:#817201;border-radius/);
  assert.deepEqual([bl, bt, bw], [fl, ft, fw]);
  const xf = (name: string) => { const m = new RegExp(`name="${name}[^"]*"[^]*?<a:off x="(\\d+)" y="(\\d+)"/><a:ext cx="(\\d+)"`).exec(slide); assert.ok(m, name); return m!.slice(1, 4).map(Number); };
  const [px0, py0, pw] = xf('frame'), [qx, qy, qw] = xf('band');
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 1, `${a} vs ${b}`);
  near(qx!, px0! - 11906); near(qy!, py0! - 11906); near(qw!, pw! + 23813);
});

test('a dimmed banded group: no coloured band, the title muted', async () => {
  const d = doc({spotlight: ['x']}).add(banded('段 1', {tone: 'c1'}), box({id: 'x', title: '実行'}));
  const {svg, html, laidOut} = await render(d, true);
  assert.ok(framesOf(laidOut.laidOut)[0]!.band, 'laid out with its band');
  assert.doesNotMatch(svg, new RegExp(`<path [^>]*fill="${C1}"`));
  assert.match(svg, new RegExp(`<text [^>]*fill="${PALETTE.muted}">段 1</text>`));
  assert.doesNotMatch(html!, new RegExp(`background:${C1}`));
});

test('frameStyles can give header; a group\'s own header wins', async () => {
  const styles = {frameStyles: {s: {header: 'band'}}};
  const [f] = framesOf(await laidOf(doc(styles).add(group([box({title: '計画'})], {title: '段 1', frameStyle: 's'} as never))));
  assert.ok(f!.band);
  const [g] = framesOf(await laidOf(doc(styles).add(group([box({title: '計画'})], {title: '段 1', frameStyle: 's', header: 'text'} as never))));
  assert.equal(g!.band, undefined);
});
