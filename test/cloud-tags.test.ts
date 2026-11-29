// ADR 0087 U1: a cloud box takes `dashed` and `tags`; the helpers moved out of ADR 0081 (emit-tags, dsl/tags, normalizeTags, placeTags).
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/strict-width.ts';
import {box, checkDiagram, closeMeasurer, cloud, diagram, renderDiagram} from '../lib/dsl.ts';
import {layoutCloudBand} from '../lib/cloud.ts';
import {checkTags} from '../lib/dsl/tags.ts';
import {tagRowSvg, treeTagColors} from '../lib/emit-tags.ts';
import {addTagRow, boxOf, nodeRuns, normalizeTags, placeTags, tagMetrics} from '../lib/tree.ts';
import {ROLES, PALETTE, toneEnv} from '../lib/tokens.ts';
import type {LaidOutCloud} from '../lib/types/diagrams.ts';

test.after(() => closeMeasurer());

const base = {a: '製品を成功させる', b: '品質を確保する', c: '市場機会を逃さない', d: '検証に時間をかける', d2: '早くリリースする'};
const render = (band: object, opts: Parameters<typeof diagram>[0] = {theme: 'blue'}) => renderDiagram(diagram(opts).add(band as never), {name: 't.svg', budget: 'cacheOnly'});
const laid = async (band: object, opts: Parameters<typeof diagram>[0] = {theme: 'blue'}) => {
  const {laidOut, verdict} = await checkDiagram(diagram(opts).add(band as never));
  return {c: laidOut.laidOut.find(b => b.type === 'cloud') as LaidOutCloud, verdict};
};
const node = (c: LaidOutCloud, k: string) => c.nodes.find(n => n.key === k) as LaidOutCloud['nodes'][number];

test('a muted + dashed box with a tag: grey frame, dashed, one pill above the text', async () => {
  const band = cloud({...base, c: {text: base.c, tone: 'muted', dashed: true, tags: [{text: '推測', tone: 'muted'}]}});
  const {c, verdict} = await laid(band);
  assert.equal(verdict.ok, true, verdict.problems?.join('\n'));
  assert.equal(node(c, 'c').dashed, true);
  assert.equal(node(c, 'c').tags?.length, 1);
  const {svg} = await render(band);
  assert.match(svg, new RegExp(`<rect [^>]*stroke="${PALETTE.muted}"[^>]*stroke-dasharray="6,4"`));
  assert.match(svg, /rx="12" fill="#[0-9a-f]{6}"\/>\s*<text [^>]*font-weight="700"[^>]*>推測<\/text>/);
});

test('tags on some of B to D’: all four leave the same room, texts start on one line, boxes stay one size', async () => {
  const plainBox = await laid(cloud(base));
  const {c, verdict} = await laid(cloud({...base, d: {text: base.d, tags: ['要確認', '仮説']}}));
  assert.equal(verdict.ok, true, verdict.problems?.join('\n'));
  const row = 24 + 4;
  for (const k of ['b', 'c', 'd', 'd2']) assert.equal(node(c, k).h, node(plainBox.c, k).h + row, `box ${k} is a tag row taller`);
  assert.equal(node(c, 'a').h, node(plainBox.c, 'a').h, 'A has no tags and keeps its height');
  const firstY = (k: string) => Math.min(...c.texts.filter(t => t.x >= node(c, k).x && t.x <= node(c, k).x + node(c, k).w && t.y > node(c, k).y && t.y <= node(c, k).y + node(c, k).h).map(t => t.y - node(c, k).y));
  for (const k of ['b', 'c', 'd', 'd2']) assert.equal(firstY(k), firstY('d'), `box ${k}: the first text line sits at the same offset in every box`);
  assert.equal(firstY('b'), firstY('a') + row, 'B to D\u2019 start a tag row lower than A, which has no tags');
  assert.equal(node(c, 'b').tags, undefined);
  assert.equal(new Set(c.nodes.map(n => n.w)).size, 1, 'the five boxes keep one width');
  assert.equal(node(c, 'd').tags?.length, 2);
});

test('a tag on A makes only A taller', async () => {
  const plainBox = await laid(cloud(base));
  const {c} = await laid(cloud({...base, a: {text: base.a, tags: ['仮']}}));
  assert.equal(node(c, 'a').h, node(plainBox.c, 'a').h + 28);
  assert.equal(node(c, 'b').h, node(plainBox.c, 'b').h);
});

test('dashed: false solidifies a danger box', async () => {
  const solid = await render(cloud({...base, d: {text: base.d, tone: 'danger', dashed: false}}));
  assert.equal([...solid.svg.matchAll(/stroke-dasharray="6,4"/g)].length, 0);
  const kept = await render(cloud({...base, d: {text: base.d, dashed: true}}));
  assert.equal([...kept.svg.matchAll(/stroke-dasharray="6,4"/g)].length, 1);
});

test('a dimmed cloud: dashed: true stays 6,4, dashed: false is dotted 2,5, and the tags are muted', async () => {
  const band = cloud({...base, c: {text: base.c, dashed: true, tags: [{text: '推測', tone: 'danger'}]}, d: {text: base.d, tone: 'danger', dashed: false}});
  const {svg} = await renderDiagram(diagram({theme: 'blue', spotlight: 'lit'}).add(box({id: 'lit', title: '強調'}), band), {name: 'dim.svg', budget: 'cacheOnly'});
  assert.equal([...svg.matchAll(/stroke-dasharray="6,4"/g)].length, 1, 'only the dashed: true box keeps 6,4');
  assert.ok([...svg.matchAll(/stroke-dasharray="2,5"/g)].length >= 4, 'the other four boxes (the danger one too) are dotted');
  assert.match(svg, new RegExp(`rx="12" fill="${PALETTE.muted}"/>\\s*<text [^>]*fill="${PALETTE.bg}"[^>]*>推測</text>`));
});

test('leaving dashed and tags out gives the same output', async () => {
  const a = await render(cloud(base, {assumptions: [{on: 'bd', text: '前提', injection: '変更'}]}));
  const b = await render(cloud({a: {text: base.a}, b: {text: base.b, tone: 'plain'}, c: base.c, d: base.d, d2: base.d2}, {assumptions: [{on: 'bd', text: '前提', injection: '変更'}]}));
  assert.equal(b.svg, a.svg);
  const empty = await render(cloud({...base, c: {text: base.c, tags: []}}));
  assert.equal(empty.svg, (await render(cloud(base))).svg);
});

test('errors: dashed, tag count, length, empty, tone, not a list', () => {
  const tryBox = (c: unknown) => () => cloud({...base, c} as never);
  assert.throws(tryBox({text: 'x', dashed: 'yes'}), /cloud\(\): 箱 C の dashed は true か false だけ（yes）/);
  assert.throws(tryBox({text: 'x', tags: ['a', 'b', 'c']}), /箱 C の札は 2 つまで/);
  assert.throws(tryBox({text: 'x', tags: ['あいうえお']}), /箱 C の札「あいうえお」は 4 文字まで/);
  assert.throws(tryBox({text: 'x', tags: [' ']}), /箱 C の札は \['推測'\] か/);
  assert.throws(tryBox({text: 'x', tags: [{text: '推測', tone: 'plain'}]}), /箱 C の札は \['推測'\] か/);
  assert.throws(tryBox({text: 'x', tags: '推測'}), /箱 C の札は \['推測'\] か/);
  assert.throws(() => cloud({...base, d2: {text: 'x', dashed: 1}} as never), /箱 D' の dashed/);
  cloud({...base, c: {text: 'x', tags: ['あいうえ', {text: '1234', tone: 'danger'}]}}); // the limits themselves pass
});

test('error: tags may not squeeze the gap below the minimum, nor a gap that was already narrow any further', () => {
  const widthOf = (t: string, size: number): number => [...t].length * size;
  const env = {wrap: 'phrase', keepWords: false, space: 'normal'} as never;
  const band = (tags?: string[], d = base.d) => cloud({...base, d, c: {text: base.c, ...(tags ? {tags} : {})}});
  const wide = ['ＷＷＷＷ', 'ＷＷＷＷ'];
  // branch 1: the gap was 110px or more without tags
  assert.doesNotThrow(() => layoutCloudBand(band(), 0, 0, 600, widthOf, ROLES, env));
  assert.throws(() => layoutCloudBand(band(wide), 0, 0, 600, widthOf, ROLES, env), /箱 C の札で箱が \d+px になり、幅 600px に入りません。札を減らしてください/);
  // the narrowest figure (580px: columns of 120px, gaps of exactly 110px): a tag that fits inside the box changes nothing, one that does not is an error
  // (a gap already under 110px without tags cannot happen here: colW is cut so that three columns leave 220px; the Math.min in the check only guards that)
  assert.doesNotThrow(() => layoutCloudBand(band(['仮']), 0, 0, 580, widthOf, ROLES, env));
  assert.throws(() => layoutCloudBand(band(wide), 0, 0, 580, widthOf, ROLES, env), /箱 C の札で箱が/);
});

// ---- the shared helpers --------------------------------------------------------------------------------------------------
test('normalizeTags settles the tone of each tag', () => {
  assert.deepEqual(normalizeTags(['決定', {text: '反対', tone: 'danger'}, {text: '仮'}]), [{text: '決定', tone: 'accent'}, {text: '反対', tone: 'danger'}, {text: '仮', tone: 'accent'}]);
  assert.deepEqual(normalizeTags(undefined), []);
});

test('addTagRow: no tags leaves the box as it was; tags add a row and only widen', () => {
  const widthOf = (t: string, size: number) => [...t].length * size;
  const b = boxOf(['本文'], [], 30, ROLES);
  assert.equal(addTagRow(b, [], widthOf, ROLES), b);
  const tags = normalizeTags(['推測', '仮説']), t = addTagRow(b, tags, widthOf, ROLES);
  assert.equal(t.tagRowH, 28);
  assert.equal(t.tagRow?.[0]?.w, 2 * 14 + 16);
  assert.equal(t.h, b.h + 28);
  assert.equal(t.w, Math.max(b.w, 2 * 44 + 6 + 28));
  assert.equal(nodeRuns({x: 0, y: 0, w: t.w}, t, ROLES)[0]?.y, (nodeRuns({x: 0, y: 0, w: b.w}, b, ROLES)[0]?.y as number) + 28, 'the text starts under the tag row');
});

test('placeTags centres the row inside the padding', () => {
  const row = addTagRow(boxOf(['x'], [], 10, ROLES), normalizeTags(['AB', 'CD']), () => 10, ROLES).tagRow ?? [];
  const rowW = 2 * (10 + 16) + 6, placed = placeTags({x: 100, y: 50, w: 200}, row, ROLES);
  assert.equal(placed.length, 2);
  assert.equal((placed[0] as {x: number}).x, 100 + (200 - rowW) / 2);
  assert.equal((placed[1] as {y: number}).y, (placed[0] as {y: number}).y);
});

test('checkTags: the limits are the caller\u2019s, the message starts with who', () => {
  checkTags(['ab', {text: 'cd', tone: 'danger'}], 2, 2, 'w の');
  assert.throws(() => checkTags('ab', 2, 2, 'w の'), /^Error: w の札は \['推測'\] か/);
  assert.throws(() => checkTags(['a', 'b', 'c'], 2, 2, 'w の'), /w の札は 2 つまで/);
  assert.throws(() => checkTags([{text: ' '}], 2, 2, 'w の'), /札は \['推測'\] か/);
  assert.throws(() => checkTags(['abc'], 2, 2, 'w の'), /w の札「abc」は 2 文字まで/);
  assert.throws(() => checkTags([{text: 'a', tone: 'plain'}], 2, 2, 'w の'), /札は \['推測'\] か/);
  assert.throws(() => checkTags([null], 2, 2, 'w の'), /札は \['推測'\] か/);
});

test('tagRowSvg: the row sits on the grid and takes the tree\u2019s colours', () => {
  const tones = toneEnv(undefined);
  const tag = (x: number) => ({text: '推測', tone: 'muted' as const, x, y: 13.4, w: 44.4, h: 24, size: 14, baseline: 30.4});
  const row = tagRowSvg([tag(101.3), tag(151.3)], 'plain', false, 'light' as never, tones);
  assert.match(row[0] as string, /<rect x="100" y="12" width="44" height="24" rx="12" fill="#[0-9a-f]{6}"\/>/);
  assert.match(row[1] as string, /<rect x="150" /, 'the second tag keeps its offset from the first');
  assert.deepEqual(tagRowSvg([], 'plain', false, 'light' as never, tones), []);
  assert.deepEqual(treeTagColors('muted', 'accent', false, 'light' as never, tones), {fill: PALETTE.muted, text: PALETTE.bg});
});

test('tagMetrics: the tag sizes scale with roles.tag (default 14)', () => {
  assert.deepEqual(tagMetrics(ROLES), {f: 14, h: 24, base: 17, padX: 8, gap: 6, below: 4});
  assert.equal(tagMetrics({...ROLES, tag: 28}).h, 48);
});
