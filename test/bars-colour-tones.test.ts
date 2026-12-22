// ADR 0113: bars take the colour tones c1..c6 (drawn as a box of the tone) and groups ({id, label, tone}) that legend: 'auto' lists.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {bars, checkDiagram, closeMeasurer, diagram, rangeBars, renderDiagram} from '../lib/dsl.ts';
import {barGroups} from '../lib/bar-groups.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {COLOUR_TONES, COLOUR_TONE_COLORS, TONES, toneEnv} from '../lib/tokens.ts';
import {barTonePaint} from '../lib/emit-bars.ts';
import type {Diagram} from '../lib/types/index.ts';
import type {LaidOutBars} from '../lib/types/bars.ts';
import type {LaidOutLegend} from '../lib/types/containers.ts';

test.after(() => closeMeasurer());

const laid = async (d: Diagram) => (await checkDiagram(d)).laidOut.laidOut;
const barsOf = async (band: unknown) => (await laid(diagram({theme: 'blue', title: 't'}).add(band as never))).find(b => b.type === 'bars') as unknown as LaidOutBars;
const svgOf = async (d: unknown) => (await renderDiagram(d as Diagram, {name: 'x.svg', budget: 'cacheOnly'})).svg;
const GROUPS = [{id: 'cloud', label: 'クラウド型', tone: 'c3'}, {id: 'box', label: 'パッケージ型', tone: 'c4'}] as const;
const DATA = [
  {label: '製品 A', value: 42, group: 'cloud'}, {label: '製品 B', value: 35, group: 'cloud'}, {label: '製品 C', value: 28, group: 'cloud'},
  {label: '製品 D', value: 21, group: 'cloud'}, {label: '製品 E', value: 12, group: 'box'}, {label: '製品 F', value: 6},
];

test('a c3 bar is accepted and drawn as a box of the tone: its fill, its outline, the tone\'s text colour on it', async () => {
  const b = await barsOf(bars([{label: 'A', value: 10, tone: 'c3'}, {label: 'B', value: 4}], {dir: 'v'}));
  assert.equal(b.bars[0]?.fill, TONES.c3.fill);
  assert.equal(b.bars[0]?.stroke, TONES.c3.stroke);
  assert.equal(b.bars[1]?.stroke, undefined);
  const inside = b.texts.find(t => t.text === '10' && t.bar === 0);
  assert.equal(inside?.fill, TONES.c3.text);
  const svg = await svgOf(diagram({theme: 'blue', title: 't'}).add(bars([{label: 'A', value: 10, tone: 'c3'}])));
  assert.match(svg, new RegExp(`fill="${TONES.c3.fill}" stroke="${TONES.c3.stroke}" stroke-width="2"`));
});

test('a value beside a pale c1 bar is written in the tone\'s ink, not its fill', async () => {
  const b = await barsOf(bars([{label: 'A', value: 100, tone: 'c1'}, {label: 'B', value: 1, tone: 'c1'}]));
  const beside = b.texts.find(t => t.bar === 1 && t.text === '1');
  assert.equal(beside?.fill, TONES.c1.ink);
});

test('every c tone bar passes the contrast checks in light and dark', async () => {
  for (const appearance of ['light', 'dark'] as const) {
    const d = diagram({theme: 'blue', title: 't', appearance, legend: false}).add(
      bars(COLOUR_TONES.map((c, i) => ({label: c, value: 20 + i * 10, tone: c})), {unit: '件'}),
      bars(COLOUR_TONES.map((c, i) => ({label: c, value: 20 + i * 10, tone: c})), {dir: 'v'}),
    );
    const {verdict} = await checkDiagram(d);
    assert.deepEqual(verdict.problems, [], appearance);
  }
  const svg = await svgOf(diagram({theme: 'blue', title: 't', appearance: 'dark', legend: false}).add(bars(COLOUR_TONES.map((c, i) => ({label: c, value: 20 + i, tone: c})))));
  COLOUR_TONE_COLORS.forEach((c, j) => { if (j % 4 < 2) assert.ok(!svg.includes(c), `light colour ${c} left in the dark SVG`); });
});

test('accent, danger and muted bars are drawn as before (no outline, white value inside)', async () => {
  const b = await barsOf(bars([{label: 'A', value: 10, tone: 'accent'}, {label: 'B', value: 9, tone: 'danger'}], {dir: 'v'}));
  for (const r of b.bars) assert.equal(r.stroke, undefined);
  assert.equal(b.texts.find(t => t.bar === 0 && t.text === '10')?.fill, 'bg');
  assert.ok(b.labelBoxes.every(l => l.foreground === undefined));
});

test('groups colour their bars and legend: auto lists the groups a bar uses, under their labels', async () => {
  const lo = await laid(diagram({theme: 'blue', title: 't', legend: 'auto'}).add(bars(DATA, {dir: 'v', groups: [...GROUPS, {id: 'none', label: '未使用', tone: 'c6'}]})));
  const b = lo.find(x => x.type === 'bars') as unknown as LaidOutBars;
  assert.deepEqual(b.bars.map(r => r.fill), [...Array(4).fill(TONES.c3.fill), TONES.c4.fill, 'accent']);
  const legend = lo.find(x => x.type === 'legend') as LaidOutLegend;
  assert.deepEqual(legend.items.map(i => [i.label, i.tone]), [['クラウド型', 'c3'], ['パッケージ型', 'c4']]);
});

test('a figure with groups and no legend is told so (legend-missing names the group)', async () => {
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(bars(DATA, {dir: 'v', groups: GROUPS})));
  const f = verdict.findings.find(x => x.rule === 'legend-missing');
  assert.ok(f, verdict.findings.map(x => x.rule).join(', '));
  assert.match(f.message, /クラウド型/);
});

test('bars() rejects a bad tone, an unknown group, group with tone or series, and bad groups', () => {
  assert.throws(() => bars([{label: 'A', value: 1, tone: 'c7' as never}]), /must be accent, danger, muted, or c1 to c6/);
  assert.throws(() => bars([{label: 'A', value: 1, group: 'x'}]), /has group "x", but bars\(\) lists no groups/);
  assert.throws(() => bars([{label: 'A', value: 1, group: 'x'}], {groups: GROUPS}), /which is not a group \(groups: cloud, box\)/);
  assert.throws(() => bars([{label: 'A', value: 1, group: 'cloud', tone: 'c1'}], {groups: GROUPS}), /has group and tone/);
  assert.throws(() => bars([{label: 'A', value: 1, group: 'cloud', series: 'b'}], {groups: GROUPS}), /has group and series/);
  assert.throws(() => bars([{label: 'A', value: 1}], {groups: [{id: 'a', label: 'A', tone: 'accent' as never}]}), /use c1, c2/);
  assert.throws(() => bars([{label: 'A', value: 1}], {groups: [{id: 'a', label: 'A', tone: 'c1'}, {id: 'b', label: 'B', tone: 'c1'}]}), /both have tone c1/);
  assert.throws(() => bars([{label: 'A', value: 1}], {groups: [{id: 'a', label: 'A', tone: 'c1'}, {id: 'a', label: 'B', tone: 'c2'}]}), /listed twice/);
  assert.throws(() => bars([{label: 'A', value: 1}], {groups: [{id: 'a:b', label: 'A', tone: 'c1'}]}), /must not contain ':'/);
  assert.throws(() => bars([{label: 'A', value: 1}], {groups: [{id: 'a', label: ' ', tone: 'c1'}]}), /needs a label/);
  assert.throws(() => bars([{label: 'A', value: 1}], {groups: []}), /1 to 6 groups/);
});

test('barGroups gives each grouped bar its group\'s tone and returns the used groups in the order listed', () => {
  const {data, used} = barGroups([{label: 'a', value: 1, group: 'box'}, {label: 'b', value: 2}], GROUPS);
  assert.equal(data[0]?.tone, 'c4');
  assert.equal(data[1]?.tone, undefined);
  assert.deepEqual(used.map(g => g.id), ['box']);
  const plain = [{label: 'a', value: 1}];
  assert.deepEqual(barGroups(plain, undefined), {data: plain, used: []});
});

test('rangeBars takes the c tones too', async () => {
  const b = await barsOf(rangeBars([{label: '設計', range: [80, 120], tone: 'c2'}, {label: '開発', range: [200, 340]}], {unit: '万円'}));
  assert.equal(b.bars[0]?.fill, TONES.c2.fill);
});

test('JSON spec: bars with c tones and groups draw as the DSL does; the checks find bad groups', async () => {
  const spec = (...parts: unknown[]) => ({version: 1, title: '例', legend: 'auto', parts});
  const part = {type: 'bars', dir: 'v', data: DATA, groups: GROUPS};
  assert.deepEqual(validateSpec(spec(part)), []);
  assert.equal(await svgOf(specToDiagram(spec(part))), await svgOf(diagram({theme: 'blue', title: '例', legend: 'auto'}).add(bars(DATA, {dir: 'v', groups: GROUPS}))));
  assert.deepEqual(validateSpec(spec({type: 'bars', data: [{label: 'a', value: 1, tone: 'c5'}]})), []);
  assert.deepEqual(validateSpec(spec({type: 'rangeBars', items: [{label: 'a', low: 1, high: 2, tone: 'c5'}]})), []);
  const bad = validateSpec(spec({type: 'bars', data: [{label: 'a', value: 1, group: 'x'}, {label: 'b', value: 2, group: 'g', tone: 'c1'}],
    groups: [{id: 'g', label: 'G', tone: 'c1'}, {id: 'g', label: 'H', tone: 'c1'}]}));
  assert.deepEqual(bad.map(i => i.path).sort(), ['parts[0].data[0].group', 'parts[0].data[1]', 'parts[0].groups[1].id', 'parts[0].groups[1].tone']);
  assert.ok(validateSpec(spec({type: 'bars', data: [{label: 'a', value: 1}], groups: [{id: 'g', label: 'G', tone: 'accent'}]})).length > 0);
});

test('a tones override of c3 paints the c3 bars as it paints the legend swatch', async () => {
  const d = diagram({theme: 'blue', title: 't', legend: 'auto', tones: {c3: {fill: '#88ccee', stroke: '#114466'}}}).add(bars(DATA, {dir: 'v', groups: GROUPS}));
  const svg = await svgOf(d);
  assert.match(svg, /fill="#88ccee" stroke="#114466" stroke-width="2"/);
  assert.ok(!svg.includes(TONES.c3.fill), 'the c3 fill is replaced everywhere');
  assert.deepEqual((await checkDiagram(d)).verdict.problems, []);
});

test('a bar thinner than 4px is filled in its outline colour (no outline)', async () => {
  const svg = await svgOf(diagram({theme: 'blue', title: 't', legend: false}).add(bars([{label: 'A', value: 1000, tone: 'c1'}, {label: 'B', value: 1, tone: 'c1'}], {dir: 'v'})));
  assert.ok(svg.includes(`fill="${TONES.c1.stroke}"/>`));
});

test('JSON spec: a group id that another part uses for a different owner is found across parts', () => {
  const issues = validateSpec({version: 1, title: '例', parts: [
    {type: 'steps', owners: [{id: 'g', label: '甲', tone: 'c1'}, {id: 'h', label: '乙', tone: 'c2'}], items: [{title: 'a', by: 'g'}, {title: 'b', by: 'h'}]},
    {type: 'bars', data: [{label: 'a', value: 1, group: 'g'}], groups: [{id: 'g', label: '丙', tone: 'c3'}]},
  ]});
  assert.deepEqual(issues.map(i => i.path), ['parts[1].groups[0]']);
});

test('the c tones of bars take part in the grayscale comparison; accent bars do not', async () => {
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', legend: false, tones: {c2: {fill: '#f0dc80'}}}).add(
    bars([{label: 'A', value: 3, tone: 'c1'}, {label: 'B', value: 2, tone: 'c2'}]),
  ));
  assert.ok(verdict.findings.some(f => f.rule === 'gray-tone-collision'), verdict.findings.map(f => f.rule).join(', '));
  const plain = await checkDiagram(diagram({theme: 'blue', title: 't', legend: false}).add(bars([{label: 'A', value: 3, tone: 'accent'}, {label: 'B', value: 2, tone: 'muted'}])));
  assert.ok(!plain.verdict.findings.some(f => f.rule === 'gray-tone-collision'));
});

test('barTonePaint maps a c tone\'s own fill and outline to the overriding colours, and leaves the rest', () => {
  const paint = barTonePaint(toneEnv({c2: {fill: '#aabbcc', ink: '#334455'}}));
  assert.equal(paint.shape(TONES.c2.fill), '#aabbcc');
  assert.equal(paint.shape(TONES.c2.stroke!), TONES.c2.stroke);
  assert.equal(paint.text(TONES.c2.ink), '#334455', 'a value beside the bar follows the ink override');
  assert.equal(paint.shape('accent'), 'accent');
  assert.equal(barTonePaint(undefined).shape(TONES.c2.fill), TONES.c2.fill);
});

test('a bar outside the groups may not take a group\'s tone (the legend would put it in the group)', () => {
  assert.throws(() => bars([{label: 'A', value: 10, group: 'cloud'}, {label: 'B', value: 9, tone: 'c3'}], {groups: GROUPS}), /the tone of group "cloud", but is not in it/);
  const issues = validateSpec({version: 1, title: '例', parts: [{type: 'bars', data: [{label: 'A', value: 10, group: 'cloud'}, {label: 'B', value: 9, tone: 'c3'}], groups: GROUPS}]});
  assert.deepEqual(issues.map(i => i.path), ['parts[0].data[1].tone']);
});

test('an override that makes the value beside a c1 bar unreadable is a contrast problem', async () => {
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', legend: false, tones: {c1: {ink: '#f4f4f0'}}}).add(bars([{label: 'A', value: 100, tone: 'c1'}, {label: 'B', value: 1, tone: 'c1'}])));
  assert.ok(verdict.problems.some(p => String(p).includes('value label "1"')), JSON.stringify(verdict.problems));
});
