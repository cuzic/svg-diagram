// ADR 0109 U1: the colour tones c1..c6. Colours with no meaning: a hue each and a fixed lightness step, so they stay apart in grey;
// the text on the fill is the tone's own (body colour on c1..c4, white on c5 / c6), the sub line and em.* colours too; legend: 'auto'
// leaves them out.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {banner, box, bpmn, checkDiagram, chevron, closeMeasurer, cycle, diagram, em, group, legend, quadrant, renderDiagram, row, sequence, steps, swimlane, table} from '../lib/dsl.ts';
import {
  ALLOWED_COLORS, BOX_TONES, COLOUR_TONES, COLOUR_TONE_COLORS, DARK_COLORS, DARK_PALETTE, EMPHASIS_TONES, GROUP_TONES, LIGHT_COLORS, NO_TONES, PALETTE, TONES,
  colorOf, darkOf, isColourTone, toneEnv, isSolidTone, ownsFillText, relativeLuminance, runColorOf, toneStyle, wcagRatio,
} from '../lib/tokens.ts';
import {OWNER_TONES} from '../lib/owners.ts';
import {assertFrameTone} from '../lib/dsl/shared.ts';
import {fillTextContrastProblems} from '../lib/verify-box-like.ts';
import {DEFAULT_LEGEND_LABELS} from '../lib/legend-notation.ts';
import {onItem} from '../lib/flow-layout-core.ts';
import {generatePalette} from '../lib/brand-palette.ts';
import type {LaidOutLegend} from '../lib/types/containers.ts';

test.after(() => closeMeasurer());

// the four colours of each tone (tokens.ts COLOUR_TONE_COLORS: light fill, light outline, dark fill, dark outline)
const COLOUR_TONE_HEX = Object.fromEntries(COLOUR_TONES.map((c, i) => {
  const [fill, stroke, darkFill, darkStroke] = COLOUR_TONE_COLORS.slice(4 * i, 4 * i + 4) as [string, string, string, string];
  return [c, {fill, stroke, darkFill, darkStroke}];
})) as Record<typeof COLOUR_TONES[number], {fill: string; stroke: string; darkFill: string; darkStroke: string}>;

const lstar = (hex: string): number => { const y = relativeLuminance(hex); return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; };
const near = (a: number, b: number, d: number, what: string) => assert.ok(Math.abs(a - b) <= d, `${what}: ${a.toFixed(1)} is not within ${d} of ${b}`);
const LIGHT_L = {c1: 89.5, c2: 80, c3: 70, c4: 60, c5: 46, c6: 34} as const;
const DARK_L = {c1: 12, c2: 22, c3: 32, c4: 43, c5: 58, c6: 70} as const;

test('light: fill lightness steps, text 4.5:1 on the fill, outline darker in the same tone and 3:1 on the page', () => {
  for (const c of COLOUR_TONES) {
    const t = TONES[c], fill = colorOf(t.fill, 'blue'), stroke = colorOf(t.stroke ?? 'text', 'blue'), text = colorOf(t.text, 'blue');
    near(lstar(fill), LIGHT_L[c], 1.2, `${c} fill L*`); // a step under the ADR's round numbers, so that every two stay 10 apart
    assert.equal(t.text, c === 'c5' || c === 'c6' ? 'bg' : 'text', `${c}: text key`);
    assert.ok(wcagRatio(text, fill) >= 4.5, `${c}: text ${text} on ${fill} = ${wcagRatio(text, fill).toFixed(2)}`);
    assert.ok(lstar(stroke) <= 61 && wcagRatio(stroke, PALETTE.bg) >= 3, `${c}: outline ${stroke} on the page`);
    assert.ok(lstar(stroke) < lstar(fill), `${c}: outline darker than the fill`);
    assert.equal(t.ink, t.stroke, `${c}: ink is the outline colour`);
    assert.ok(!t.dashed && !t.asText && ownsFillText(c));
  }
  // c6's outline keeps some colour (not the near-black body text)
  const c6 = COLOUR_TONE_HEX.c6.stroke;
  near(lstar(c6), 22, 2, 'c6 outline L*');
  const [r, g, b] = [1, 3, 5].map(i => parseInt(c6.slice(i, i + 2), 16)) as [number, number, number];
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) >= 60, 'c6 outline is saturated');
});

test('dark: fill lightness steps, readable text, outline lighter than the fill and 3:1 on the dark page', () => {
  for (const c of COLOUR_TONES) {
    const h = COLOUR_TONE_HEX[c], fill = darkOf(h.fill), stroke = darkOf(h.stroke), text = darkOf(colorOf(TONES[c].text, 'blue'));
    assert.equal(fill, h.darkFill);
    assert.equal(stroke, h.darkStroke);
    near(lstar(fill), DARK_L[c], 1, `${c} dark fill L*`);
    assert.equal(text, c === 'c5' || c === 'c6' ? DARK_PALETTE.bg : DARK_PALETTE.text);
    assert.ok(wcagRatio(text, fill) >= 4.5, `${c}: dark text ${text} on ${fill} = ${wcagRatio(text, fill).toFixed(2)}`);
    assert.ok(lstar(stroke) >= 43 && wcagRatio(stroke, DARK_PALETTE.bg) >= 3, `${c}: dark outline ${stroke} on the page`);
    assert.ok(lstar(stroke) > lstar(fill), `${c}: dark outline lighter than the fill`);
    // the outline stands off its fill, or the fill off the page (the a11y-nontext-contrast reading)
    assert.ok(Math.max(wcagRatio(fill, DARK_PALETTE.bg), Math.min(wcagRatio(stroke, fill), wcagRatio(stroke, DARK_PALETTE.bg))) >= 3, `${c}: dark edge`);
  }
});

test('every two c fills (and c1 and the white page) are 10 L* apart in each appearance', () => {
  const light = [PALETTE.bg, ...COLOUR_TONES.map(c => COLOUR_TONE_HEX[c].fill)], dark = COLOUR_TONES.map(c => COLOUR_TONE_HEX[c].darkFill);
  for (const set of [light, dark]) for (const [i, a] of set.entries()) for (const b of set.slice(i + 1)) assert.ok(Math.abs(lstar(a) - lstar(b)) >= 10, `${a} / ${b}`);
  for (const c of COLOUR_TONES) {
    const h = COLOUR_TONE_HEX[c];
    assert.ok(Math.max(wcagRatio(h.fill, PALETTE.bg), Math.min(wcagRatio(h.stroke, h.fill), wcagRatio(h.stroke, PALETTE.bg))) >= 3, `${c}: light edge`);
  }
});

test('the colours are tokens: allowed by the lint, with a dark pair no light colour equals', () => {
  assert.equal(COLOUR_TONE_COLORS.length, 24);
  for (const c of COLOUR_TONES) {
    const h = COLOUR_TONE_HEX[c];
    for (const x of [h.fill, h.stroke]) assert.ok(ALLOWED_COLORS.has(x) && LIGHT_COLORS.has(x), x);
    for (const x of [h.darkFill, h.darkStroke]) assert.ok(DARK_COLORS.has(x) && !LIGHT_COLORS.has(x), x);
  }
});

test('the tone lists come from the table: box, emphasis and group tones, owners, the JSON schemas', () => {
  assert.deepEqual([...COLOUR_TONES], ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
  assert.deepEqual([...EMPHASIS_TONES], Object.keys(TONES));
  assert.deepEqual([...BOX_TONES], EMPHASIS_TONES.filter(t => !isSolidTone(t)));
  assert.deepEqual([...GROUP_TONES], [...BOX_TONES]);
  for (const c of COLOUR_TONES) assert.ok(BOX_TONES.includes(c) && OWNER_TONES.includes(c) && isColourTone(c));
  assert.ok(!isColourTone('accent') && !isColourTone(undefined) && !isColourTone('toString'));
  // every tone enum of the spec / config schemas is one of the two lists
  const enums: string[][] = [];
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (typeof x !== 'object' || x === null) return;
    const e = (x as {enum?: unknown}).enum;
    if (Array.isArray(e) && e.includes('removed')) enums.push(e as string[]);
    Object.values(x).forEach(walk);
  };
  for (const f of ['spec.schema.json', 'config.schema.json']) walk(JSON.parse(readFileSync(new URL(`../schema/${f}`, import.meta.url), 'utf8')));
  assert.ok(enums.length > 0);
  // a box takes all six; a frame (group) not the dark c5 / c6; a lane or a quadrant cell none (ADR 0109)
  const has = (e: string[]) => COLOUR_TONES.filter(c => e.includes(c)).join();
  for (const e of enums) assert.ok(['c1,c2,c3,c4,c5,c6', 'c1,c2,c3,c4', ''].includes(has(e)), `schema enum ${JSON.stringify(e)}`);
  assert.ok(enums.some(e => has(e) === 'c1,c2,c3,c4') && enums.some(e => has(e) === ''));
});

test('ownsFillText / runColorOf: c tones write every run in the fill\'s text colour; solid keeps its run tones; others unchanged', () => {
  for (const t of ['solid', 'solid-danger', ...COLOUR_TONES]) assert.ok(ownsFillText(t), t);
  for (const t of ['plain', 'accent', 'new', 'changed', 'removed', 'muted', 'danger', undefined, 'nope']) assert.ok(!ownsFillText(t), String(t));
  assert.equal(runColorOf(NO_TONES, 'accent', 'c5', 'blue'), PALETTE.bg);
  assert.equal(runColorOf(NO_TONES, 'muted', 'c2', 'blue'), PALETTE.text);
  assert.equal(runColorOf(NO_TONES, undefined, 'c6', 'blue'), PALETTE.bg);
  assert.equal(runColorOf(NO_TONES, 'muted', 'solid', 'blue'), PALETTE.muted, 'solid: a run with its own tone keeps it (as before)');
  assert.equal(runColorOf(NO_TONES, undefined, 'solid', 'blue'), PALETTE.bg);
  assert.equal(runColorOf(NO_TONES, 'muted', 'accent', 'blue'), PALETTE.muted);
  // an override of a c tone's text colour is what is drawn
  const env = {...NO_TONES, styles: {c2: {...TONES.c2, text: '#000000' as const}}, merged: new Map()};
  assert.equal(runColorOf(env, 'accent', 'c2', 'blue'), '#000000');
  assert.equal(toneStyle(NO_TONES, 'c3'), TONES.c3);
  assert.equal(onItem('c5', 'muted'), 'c5', 'resolved with the diagram\'s tones at emit');
  assert.equal(onItem('c2', 'muted'), 'c2');
  assert.equal(onItem('solid', 'text'), 'bg');
  assert.equal(onItem('accent', 'muted'), 'muted');
});

const textFills = (svg: string): string[] => [...svg.matchAll(/<text[^>]*fill="(#[0-9a-f]{6})"/g)].map(m => m[1] as string);

test('a c5 box: title, body, the sub line and an em colour are white; a c2 box writes in the body colour', async () => {
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(row([
    box({title: '五', body: ['本文 ', em.accent('色')], note: '補足', tone: 'c5'}),
  ])), {name: 'c.svg', budget: 'cacheOnly'});
  assert.match(svg, new RegExp(`fill="${COLOUR_TONE_HEX.c5.fill}"`));
  assert.deepEqual([...new Set(textFills(svg))], [PALETTE.bg]);
  assert.ok(!svg.includes(`fill="${PALETTE.blue.accent}"`), 'no accent tspan on the c5 fill');
  const two = (await renderDiagram(diagram({theme: 'blue', title: 't'}).add(banner({headline: '二', sub: '補足', tone: 'c2'})), {name: 'c.svg', budget: 'cacheOnly'})).svg;
  assert.deepEqual([...new Set(textFills(two))], [PALETTE.text]);
});

test('legend: auto leaves c tones out, an author\'s c item is drawn, and no legend-missing for c tones', async () => {
  assert.ok(!Object.keys(DEFAULT_LEGEND_LABELS).some(k => /^tone:c\d$/.test(k)));
  const figure = (...extra: never[]) => diagram({theme: 'blue', title: 't', legend: 'auto'}).add(row([box({title: 'a', tone: 'c1'}), box({title: 'b', tone: 'c4'}), box({title: 'c', tone: 'accent'})]), ...extra);
  const items = async (d: ReturnType<typeof figure>) => ((await checkDiagram(d)).laidOut.laidOut.find(b => b.type === 'legend') as LaidOutLegend | undefined)?.items.map(i => i.tone) ?? [];
  assert.deepEqual(await items(figure()), ['accent']);
  assert.deepEqual(await items(figure(legend([{tone: 'c4', label: '外部'}]) as never)), ['c4', 'accent']);
  const plain = diagram({theme: 'blue', title: 't'}).add(row([box({title: 'a', tone: 'c1'}), box({title: 'b', tone: 'c2'})]));
  const {verdict} = await checkDiagram(plain);
  assert.ok(!verdict.findings.some(f => f.rule.startsWith('legend-')), JSON.stringify(verdict.findings.map(f => f.rule)));
  // an owner in a c tone is listed under its own name
  const owned = diagram({theme: 'blue', title: 't', legend: 'auto'}).add(steps([{title: 'a', by: 'x'}, {title: 'b', by: 'y'}], {owners: [{id: 'x', label: '甲', tone: 'c2'}, {id: 'y', label: '乙', tone: 'c5'}]}));
  const rows = ((await checkDiagram(owned)).laidOut.laidOut.find(b => b.type === 'legend') as LaidOutLegend).items.map(i => [i.label, i.tone]);
  assert.deepEqual(rows, [['甲', 'c2'], ['乙', 'c5']]);
});

test('a figure in c1..c6 is clean in light and dark (contrast, gray tones, nontext), and dark leaves no light colour', async () => {
  const make = (appearance: 'light' | 'dark') => diagram({theme: 'blue', title: 't', appearance}).add(
    steps(COLOUR_TONES.slice(0, 3).map(c => ({title: c, body: '本文', tone: c}))),
    row(COLOUR_TONES.slice(3).map(c => box({title: c, body: '本文', tone: c}))),
    table([{label: '項目'}, {label: '値'}], [{cells: ['a', 'b'], tone: 'c5'}, {cells: ['c', 'd'], tone: 'c2'}]),
  );
  for (const appearance of ['light', 'dark'] as const) {
    const {verdict} = await checkDiagram(make(appearance));
    assert.deepEqual(verdict.problems, [], appearance);
    // c1 sits on the dark page (L* 12 against 10): ADR 0109 accepts that gray-tone-collision
    assert.deepEqual(verdict.findings.filter(f => f.severity !== 'info').map(f => f.rule), [], appearance);
  }
  const {svg} = await renderDiagram(make('dark'), {name: 'c.svg', budget: 'cacheOnly'});
  for (const c of LIGHT_COLORS) assert.ok(!svg.includes(c), `light colour ${c} left in the dark SVG`);
});

test('a table row in c5 writes its cells white; the row-heading cell keeps its soft fill and dark text', async () => {
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(table([{label: '項目'}, {label: '値'}], [{cells: ['見出し', '値'], tone: 'c5'}], {rowHeader: true})), {name: 'c.svg', budget: 'cacheOnly'});
  assert.match(svg, /<text[^>]*fill="#ffffff"[^>]*>値</);
  assert.match(svg, /<text[^>]*fill="#22201b"[^>]*>見出し</);
});

test('cycle: a c step is a ring in the tone\'s own outline colour, with body-colour text', async () => {
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(cycle([{label: '一', tone: 'c2'}, {label: '二', tone: 'c5'}, {label: '三'}])), {name: 'c.svg', budget: 'cacheOnly'});
  for (const c of ['c2', 'c5'] as const) assert.match(svg, new RegExp(`<circle[^>]*fill="${COLOUR_TONE_HEX[c].stroke}" fill-opacity="0.16" stroke="${COLOUR_TONE_HEX[c].stroke}"`));
  assert.match(svg, /<text[^>]*fill="#22201b">二</);
});

test('a brand palette keeps the c colours, lists those drawn in data-tone-colors, and the lint passes', async () => {
  const palette = {main: '#f97316', base: '#faf6ee'};
  const dir = mkdtempSync(path.join(tmpdir(), 'ctones-lint-'));
  try {
    for (const appearance of ['light', 'dark'] as const) {
      const {svg} = await renderDiagram(diagram({palette, title: 't', appearance}).add(row([box({title: 'a', tone: 'c2'}), box({title: 'b', tone: 'c6'})])), {name: 'c.svg', budget: 'cacheOnly'});
      const h = COLOUR_TONE_HEX.c2, fill = appearance === 'light' ? h.fill : h.darkFill;
      assert.match(svg, new RegExp(`fill="${fill}"`), appearance);
      const listed = /data-tone-colors="([^"]*)"/.exec(svg)?.[1]?.split(' ') ?? [];
      assert.ok(listed.includes(fill), `${appearance}: ${listed.join(' ')}`);
      assert.ok(!listed.includes(COLOUR_TONE_HEX.c4.fill), 'only the colours drawn');
      const file = path.join(dir, `${appearance}.svg`);
      writeFileSync(file, svg);
      const r = spawnSync(process.execPath, ['lint-svg.ts', file], {encoding: 'utf8'});
      assert.doesNotMatch(r.stdout + r.stderr, /off-token-color/, appearance);
    }
    // without a palette nothing new is written on the root
    const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(box({title: 'a', tone: 'c2'})), {name: 'c.svg', budget: 'cacheOnly'});
    assert.doesNotMatch(svg, /data-tone-colors/);
    assert.ok(generatePalette(palette).dark.bg);
  } finally {
    rmSync(dir, {recursive: true});
  }
});

test('sequence: a participant head and a note on c5 / c6 write white; a low-contrast override is reported', async () => {
  const seq = () => sequence([{id: 'a', label: '甲', tone: 'c6'}, {id: 'b', label: '乙', tone: 'c2'}], [{from: 'a', to: 'b', label: '頼む'}, {note: '覚え', over: ['a'], tone: 'c5'}]);
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(seq()), {name: 'c.svg', budget: 'cacheOnly'});
  assert.match(svg, /<text[^>]*fill="#ffffff"[^>]*>甲</);
  assert.match(svg, /<text[^>]*fill="#22201b"[^>]*>乙</);
  assert.match(svg, /<text[^>]*fill="#ffffff"[^>]*>覚え</);
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(seq()));
  assert.deepEqual(verdict.problems, []);
  const weak = await checkDiagram(diagram({theme: 'blue', title: 't', tones: {c6: {text: '#2a4f90'}}}).add(seq()));
  assert.ok(weak.verdict.problems.some(p => /甲/.test(JSON.stringify(p))), JSON.stringify(weak.verdict.problems));
});

test('a frame refuses the dark c5 / c6, a lane and a quadrant cell refuse every c tone; c1..c4 frames draw', async () => {
  assert.throws(() => group([box({title: 'x'})], {title: '見出し', tone: 'c6'}), /group\(\): tone 'c6' is not for a frame/);
  assert.throws(() => group([box({title: 'x'})], {tone: 'c5'}), /use c1\.\.c4/);
  assert.doesNotThrow(() => { assertFrameTone('c4', 'f'); assertFrameTone('accent', 'l', true); });
  assert.throws(() => assertFrameTone('c1', 'l', true), /not for a lane/);
  assert.deepEqual(fillTextContrastProblems([{lines: ['甲'], tone: 'c6'}], 'blue', NO_TONES), []);
  assert.equal(fillTextContrastProblems([{lines: ['甲'], tone: 'c6'}], 'blue', toneEnv({c6: {text: '#2a4f90'}})).length, 1);
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(group([box({title: 'x'})], {title: '見出し', tone: 'c3'})));
  assert.deepEqual(verdict.problems, []);
  assert.throws(() => swimlane([{id: 'l', label: 'レーン', tone: 'c2'}], [{id: 's', lane: 'l', title: '手順'}]), /lane "l": tone 'c2' is not for a lane/);
  assert.throws(() => bpmn([{id: 'l', label: 'レーン', tone: 'c3'}], [{id: 'x', lane: 'l', label: '作業'}], []), /bpmn\(\) lane "l": tone 'c3' is not for a lane/);
  const axis = {title: 'X', low: '低', high: '高'};
  assert.throws(() => quadrant({x: axis, y: {...axis, title: 'Y'}, cells: [[{title: 'a', tone: 'c2'}, {title: 'b'}], [{title: 'c'}, {title: 'd'}]]} as never), /has tone "c2"/);
});

test('flow shapes: a c item\'s text follows a tone override of that tone\'s text colour', async () => {
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't', tones: {c2: {fill: '#2d772f', text: '#ffffff'}}}).add(chevron([{label: 'あ', tone: 'c2'}, {label: 'い'}, {label: 'う'}])), {name: 'c.svg', budget: 'cacheOnly'});
  assert.match(svg, /<text[^>]*fill="#ffffff">あ</);
  const plain = (await renderDiagram(diagram({theme: 'blue', title: 't'}).add(chevron([{label: 'あ', tone: 'c5'}, {label: 'い', tone: 'c2'}])), {name: 'c.svg', budget: 'cacheOnly'})).svg;
  assert.match(plain, /<text[^>]*fill="#ffffff">あ</);
  assert.match(plain, /<text[^>]*fill="#22201b">い</);
});

test('an em colour on a c box: no a11y-text-contrast and no a11y-color-only-emphasis (it is drawn in the fill\'s text colour)', async () => {
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(row([box({title: '五', body: ['本文 ', em.accent('色'), em.danger('注意')], tone: 'c5'})])));
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(verdict.findings.map(f => f.rule), []);
});
