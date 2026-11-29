// ADR 0087 U2: an assumption takes `tone` ('plain' | 'muted') and `tags`; the list gets a tag column.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/strict-width.ts';
import {box, checkDiagram, closeMeasurer, cloud, diagram, renderDiagram} from '../lib/dsl.ts';
import {tagRowSvg} from '../lib/emit-tags.ts';
import {PALETTE, toneEnv} from '../lib/tokens.ts';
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
  assert.ok(nth(t1, 0).y + nth(t1, 0).h <= y2 - 10 + 8, 'tag 1 is above the next assumption');
  assert.ok(nth(t3, 0).y >= y2, 'tag 3 starts below assumption 2 baseline');
  assert.equal(nth(t3, 0).baseline, y3, 'the tag baseline is the text baseline');
  const svg = await render(withA([{tags: ['推測']}, {}, {tags: ['要確認']}]));
  assert.match(svg, />推測<\/text>/);
});

test('an assumption tag takes the assumption tone: muted gives a grey pill', async () => {
  const svg = await render(withA([{tone: 'muted', tags: ['推測']}]));
  assert.match(svg, new RegExp(`<rect [^>]*fill="${PALETTE.muted}"/>\\s*<text [^>]*>推測</text>`));
});

test('tagRowSvg: snap false rounds instead of snapping to 4px', () => {
  const tag = {text: '推測', tone: 'muted' as const, x: 10.4, y: 10.4, w: 50.2, h: 24, size: 14, baseline: 27.4};
  assert.match(tagRowSvg([tag], 'plain', false, 'light' as never, toneEnv(undefined), false)[0] as string, /<rect x="10" y="10" width="50"/);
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

test('a bigger tag size still leaves the tagged assumptions apart', async () => {
  const {c, verdict} = await laid(withA([{tags: ['推測']}, {tags: ['推測']}, {tags: ['推測']}]), {theme: 'blue', roles: {tag: 20}} as never);
  assert.equal(verdict.ok, true, verdict.problems?.join('\n'));
  const a = nth(nth(c.listTags, 0).tags, 0), b = nth(nth(c.listTags, 1).tags, 0);
  assert.ok(a.y + a.h <= b.y, 'tags of neighbours do not overlap');
});

test('errors: tone, tags', () => {
  const bad = (o: object) => () => cloud(base, {assumptions: [{...A[0], ...o} as never]});
  assert.throws(bad({tone: 'accent'}), /前提 1 の tone は plain か muted/);
  assert.throws(bad({tags: ['あいうえお']}), /前提 1 の札「あいうえお」は 4 文字まで/);
  assert.throws(bad({tags: ['a', 'b', 'c']}), /前提 1 の札は 2 つまで/);
  assert.throws(bad({tags: 'x'}), /前提 1 の札は/);
  assert.throws(bad({tags: [' ']}), /前提 1 の札は/);
});
