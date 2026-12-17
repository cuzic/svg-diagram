// ADR 0087 U2: an assumption takes `tone` ('plain' | 'muted') and `tags`; the list gets a tag column.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/strict-width.ts';
import {box, checkDiagram, closeMeasurer, cloud, diagram, renderDiagram} from '../lib/dsl.ts';
import {tagRowSvg} from '../lib/emit-tags.ts';
import {INK_MID} from '../lib/badge.ts';
import {normalizeTags, tagMetrics, tagRowOf} from '../lib/tree.ts';
import {PALETTE, ROLES, toneEnv} from '../lib/tokens.ts';
import type {CloudAssumption, LaidOutCloud} from '../lib/types/diagrams.ts';

test.after(() => closeMeasurer());

const base = {a: '製品を成功させる', b: '品質を確保する', c: '市場機会を逃さない', d: '検証に時間をかける', d2: '早くリリースする'};
const A: CloudAssumption[] = [
  {on: 'bd', text: '品質確保には長い検証期間が必須', injection: '自動テストで検証を短縮する'},
  {on: 'bd', text: '市場の変化は速い'},
  {on: 'cd', text: '競合は待ってくれない'},
];
const render = async (band: object, opts: Parameters<typeof diagram>[0] = {theme: 'blue'}) => (await renderDiagram(diagram(opts).add(band as never), {name: 't.svg', budget: 'cacheOnly'})).svg;
const laid = async (band: object, opts: Parameters<typeof diagram>[0] = {theme: 'blue'}) => {
  const {laidOut, verdict} = await checkDiagram(diagram(opts).add(band as never));
  return {c: laidOut.laidOut.find(b => b.type === 'cloud') as LaidOutCloud, verdict};
};
const withA = (over: Partial<CloudAssumption>[], extra: object = {}) => cloud(base, {assumptions: A.map((a, i) => ({...a, ...over[i]})), ...extra});
const nth = <T,>(a: readonly T[] | undefined, i: number): T => a?.[i] as T;
const textsOf = (c: LaidOutCloud, s: string) => c.texts.filter(t => t.text.startsWith(s));

test('a muted assumption greys its number, text and injection; a plain one is untouched', async () => {
  const {c, verdict} = await laid(withA([{tone: 'muted'}]));
  assert.equal(verdict.ok, true, verdict.problems?.join('\n'));
  assert.equal(c.texts.filter(t => t.tone === 'muted').length, 3, 'number, text, injection');
  assert.equal(nth(textsOf(c, '2.'), 0).tone, undefined);
  const svg = await render(withA([{tone: 'muted'}]));
  const grey = (s: string) => new RegExp(`fill="${PALETTE.muted}">${s}`);
  assert.match(svg, grey('1\\.'));
  assert.match(svg, grey('→ 自動テスト'));
  assert.doesNotMatch(svg, grey('2\\.'));
});

test('numbers on one chip: all muted greys the chip, mixed wraps only the muted numbers in a tspan', async () => {
  const all = await render(withA([{tone: 'muted'}, {tone: 'muted'}]));
  assert.match(all, new RegExp(`fill="${PALETTE.muted}">1,2</text>`));
  assert.doesNotMatch(all, /<tspan fill/);
  const mixed = await render(withA([{}, {tone: 'muted'}]));
  assert.match(mixed, new RegExp(`>1,<tspan fill="${PALETTE.muted}">2</tspan></text>`));
  const first = await render(withA([{tone: 'muted'}, {}]));
  assert.match(first, new RegExp(`><tspan fill="${PALETTE.muted}">1</tspan>,2</text>`));
  const {c} = await laid(withA([{}, {tone: 'muted'}]));
  assert.deepEqual(c.chips.find(x => x.text === '1,2')?.muted, [2]);
});

test('tags: a column between the number and the text, texts start at one x, tags do not collide', async () => {
  const {c, verdict} = await laid(withA([{tags: ['推測']}, {}, {tags: [{text: '要確認', tone: 'muted'}, '仮説']}]));
  assert.equal(verdict.ok, true, verdict.problems?.join('\n'));
  assert.equal(c.listTags?.length, 2);
  const xs = new Set(c.texts.filter(t => t.anchor === 'start' && !/^\d\.$/.test(t.text)).map(t => t.x));
  assert.equal(xs.size, 1, 'one left edge for every text');
  const tagRight = Math.max(...(c.listTags ?? []).flatMap(l => l.tags.map(t => t.x + t.w)));
  assert.ok(tagRight < nth([...xs], 0), 'the column is left of the text');
  const t1 = nth(c.listTags, 0).tags, t3 = nth(c.listTags, 1).tags;
  const y2 = nth(textsOf(c, '2.'), 0).y, y3 = nth(textsOf(c, '3.'), 0).y;
  assert.ok(nth(t1, 0).y + nth(t1, 0).h <= y2 - ROLES.note, 'tag 1 ends above the top of the next row');
  assert.ok(nth(t1, 0).y + nth(t1, 0).h <= nth(t3, 0).y, 'tag 1 ends above the next tag');
  assert.ok(nth(t3, 0).y >= y2, 'tag 3 starts below assumption 2 baseline');
  // the tag's word is centred on the tag (ADR 0118 D4): the tag sits on the text line, so its ink middle is within a quarter pixel of the line's
  assert.ok(Math.abs(nth(t3, 0).y + nth(t3, 0).h / 2 - (y3 - nth(t3, 0).size * INK_MID)) <= 0.5, 'the tag is centred on the ink of its text line');
  const svg = await render(withA([{tags: ['推測']}, {}, {tags: ['要確認']}]));
  assert.match(svg, />推測<\/text>/);
});

test('an assumption tag takes the assumption tone: muted gives a grey pill', async () => {
  const svg = await render(withA([{tone: 'muted', tags: ['推測']}]));
  assert.match(svg, new RegExp(`<rect [^>]*fill="${PALETTE.muted}"/>\\s*<text [^>]*>推測</text>`));
});

test('tagRowSvg: snap false rounds instead of snapping to 4px', () => {
  const tag = {text: '推測', tone: 'muted' as const, x: 10.4, y: 10.4, w: 50.2, h: 24, size: 14, baseline: 27.4};
  assert.match(tagRowSvg([tag], 'plain', false, 'light' as never, toneEnv(undefined), Math.round)[0] as string, /<rect x="10" y="10" width="50"/);
  assert.match(tagRowSvg([tag], 'plain', false, 'light' as never, toneEnv(undefined))[0] as string, /<rect x="12" y="12"/);
});

test('dim: muted assumptions need no tspan, everything is already grey', async () => {
  const svg = (await renderDiagram(diagram({theme: 'blue', spotlight: 'lit'}).add(box({id: 'lit', title: '強調'}), withA([{}, {tone: 'muted'}, {tags: ['推測']}])), {name: 'dim.svg', budget: 'cacheOnly'})).svg;
  assert.doesNotMatch(svg, /<tspan fill/);
  assert.match(svg, /fill="#[0-9a-f]{6}">1,2<\/text>/);
});

test('leaving tone and tags out, or writing the defaults, gives the same output', async () => {
  const plain = await render(cloud(base, {assumptions: A}));
  assert.equal(await render(cloud(base, {assumptions: A.map(a => ({...a, tone: 'plain' as const}))})), plain);
  assert.equal(await render(cloud(base, {assumptions: A.map(a => ({...a, tags: []}))})), plain);
});

const big = {theme: 'blue', canvas: {width: 1920, height: 1080, minText: 30}} as Parameters<typeof diagram>[0];

test('a big canvas (minText 30): tags grow, neighbours do not overlap, the last one stays inside the figure', async () => {
  const {c, verdict} = await laid(withA([{tags: ['推測']}, {tags: ['推測']}, {tags: ['推測']}]), big);
  assert.equal(verdict.ok, true, verdict.problems?.join('\n'));
  const tags = (c.listTags ?? []).map(l => nth(l.tags, 0));
  assert.equal(tags.length, 3);
  assert.ok(nth(tags, 0).size > 14, 'the tag text follows the canvas');
  for (const [i, t] of tags.entries()) if (i) assert.ok(nth(tags, i - 1).y + nth(tags, i - 1).h <= t.y, 'neighbouring tags do not overlap');
  const last = nth(tags, 2);
  assert.ok(last.y + last.h <= c.y + c.h, 'the last tag is inside the band');
});

test('a long assumption with a tag column wraps inside the figure and starts at the column', async () => {
  const long = '品質確保には長い検証期間が必須であり、市場の変化の速さとは両立しないと考えられている'.repeat(2);
  const {c} = await laid(withA([{text: long, tags: ['推測', '仮説']}]));
  const right = Math.max(...c.nodes.map(n => n.x + n.w)), texts = c.texts.filter(t => t.anchor === 'start' && !/^\d\.$/.test(t.text));
  assert.ok(texts.length > 2, 'it wrapped');
  assert.equal(new Set(texts.map(t => t.x)).size, 1, 'every line starts at the same x');
  assert.ok(nth(texts, 0).x > Math.max(...(c.listTags ?? []).flatMap(l => l.tags.map(t => t.x + t.w))), 'right of the tags');
  for (const t of texts) assert.ok(t.x + t.text.length * 14 <= right + 14, 'a line stays within the figure');
});

test('a muted number on the dd chip is grey, not the conflict colour', async () => {
  const svg = await render(cloud(base, {assumptions: [{on: 'dd', text: '前提', tone: 'muted'}, {on: 'dd', text: '別の前提'}]}));
  assert.match(svg, new RegExp(`<tspan fill="${PALETTE.muted}">1</tspan>,2</text>`));
  const only = await render(cloud(base, {assumptions: [{on: 'dd', text: '前提', tone: 'muted'}]}));
  assert.match(only, new RegExp(`fill="${PALETTE.muted}">1</text>`));
});

test('list tags never invert: a tones override that makes the plain fill and the tag one colour keeps a coloured pill', async () => {
  const same = '#8844aa';
  const svg = await render(withA([{tags: ['推測']}]), {theme: 'blue', tones: {accent: {ink: same}, plain: {fill: same}}} as never);
  assert.match(svg, new RegExp(`rx="12" fill="${same}"/>\\s*<text [^>]*fill="#ffffff"[^>]*>推測</text>`));
});

test('error: a tag column that leaves the text under 120px', async () => {
  await assert.rejects(renderDiagram(diagram({theme: 'blue', canvas: {width: 900, height: 1080, minText: 60}} as never).add(withA([{tags: ['あいうえ', 'かきくけ']}]) as never), {name: 't.svg', budget: 'cacheOnly'}), /前提の札で本文の幅が足りません/);
});

test('errors: tone, tags', () => {
  const bad = (o: object) => () => cloud(base, {assumptions: [{...A[0], ...o} as never]});
  assert.throws(bad({tone: 'accent'}), /前提 1 の tone は plain か muted/);
  assert.throws(bad({tags: ['あいうえお']}), /前提 1 の札「あいうえお」は 4 文字まで/);
  assert.throws(bad({tags: ['a', 'b', 'c']}), /前提 1 の札は 2 つまで/);
  assert.throws(bad({tags: 'x'}), /前提 1 の札は/);
  assert.throws(bad({tags: [' ']}), /前提 1 の札は/);
});

test('tagRowOf: pill widths and the width of the row', () => {
  const m = tagMetrics(ROLES), {row, rowW} = tagRowOf(normalizeTags(['AB', {text: 'CD', tone: 'muted'}]), (t: string) => t.length * 10, ROLES);
  assert.deepEqual(row.map(t => t.w), [20 + 2 * m.padX, 20 + 2 * m.padX]);
  assert.equal(rowW, 40 + 4 * m.padX + m.gap);
  assert.equal(tagRowOf([], () => 0, ROLES).rowW, -m.gap);
});
