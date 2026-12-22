// ADR 0125 D11 (U2): the routeStrip spec part.
import test from 'node:test';
import assert from 'node:assert/strict';
import {closeMeasurer, diagram, renderDiagram, routeStrip} from '../lib/dsl.ts';
import {parseClock} from '../lib/clock.ts';
import {routeStripIssues} from '../lib/dsl/route-strip.ts';
import {defineRouteStripPart} from '../lib/spec-parts/route-strip.ts';
import {partCatalog, specToDiagram, validateSpec} from '../lib/spec.ts';
import type {Diagram} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const svgOf = async (d: unknown) => (await renderDiagram(d as Diagram, {name: 'x.svg', budget: 'cacheOnly'})).svg;
const spec = (part: Record<string, unknown>, lang?: string) => ({version: 1, title: '例', ...(lang ? {lang} : {}), parts: [part]});
const STRIPS = [
  {title: '朝の巡回', leg: '徒歩', stops: [{at: '7:15', label: '詰所'}, {at: '7:40', until: '8:05', label: '東の倉庫', note: '点検'}, {at: '8:20', label: '詰所'}]},
  {title: '昼の巡回', leg: '台車', stops: [{at: '13:05', label: '詰所'}, {at: '13:35', until: '14:25', label: '西の倉庫', tone: 'muted', leg: '徒歩'}, {at: '14:45', label: '詰所'}]},
];

test('a routeStrip spec draws the same SVG as routeStrip()', async () => {
  const part = {type: 'routeStrip', strips: STRIPS, height: 300, legend: false};
  assert.deepEqual(validateSpec(spec(part)), []);
  assert.equal(await svgOf(specToDiagram(spec(part))), await svgOf(diagram({theme: 'blue', title: '例'}).add(routeStrip(STRIPS as never, {height: 300, legend: false}))));
});

test('a spec reports the same time and order mistakes as the DSL, at its place in the spec', () => {
  const bad = [
    {title: '夜', stops: [{at: '21:50', label: '駅'}, {at: '0:20', label: '宿'}]},
    {stops: [{at: '6:4', label: '港'}, {at: '7:05', until: '7:00', label: '島'}, {at: '7:10', label: '岬', tone: 'danger'}, {at: '7:30', label: '港', leg: '船'}]},
    {stops: [{at: '08:30:00', label: '門'}, {at: '9:40', label: '庭'}]},
  ];
  const dsl = routeStripIssues({strips: bad});
  assert.ok(dsl.length >= 6, JSON.stringify(dsl));
  // the same issues both ways: nothing only the spec reports (a long wrong time reaches the check, not a length limit)
  assert.deepEqual(validateSpec(spec({type: 'routeStrip', strips: bad})), dsl.map(i => ({path: `parts[0].${i.path}`, message: i.message})));
  assert.ok(dsl.some(i => /24 を足して/.test(i.message)), 'the overnight hint reaches the spec');
  assert.throws(() => routeStrip(bad as never), (e: Error) => e.message.startsWith(`routeStrip(): ${dsl[0]!.path}: ${dsl[0]!.message}`));
});

test('the schema bounds the counts, the lengths and the numbers', () => {
  const stop = (at: string) => ({at, label: '所'});
  const paths = (part: Record<string, unknown>) => validateSpec(spec({type: 'routeStrip', ...part})).map(i => i.path);
  const one = [stop('9:05'), stop('9:45')];
  assert.ok(paths({strips: []}).includes('parts[0].strips'));
  assert.ok(paths({strips: [1, 2, 3, 4].map(() => ({stops: one}))}).includes('parts[0].strips'));
  assert.ok(paths({strips: [{stops: [stop('9:05')]}]}).includes('parts[0].strips[0].stops'));
  assert.ok(paths({strips: [{stops: Array.from({length: 13}, (_, i) => stop(`9:${String(10 + i).padStart(2, '0')}`))}]}).includes('parts[0].strips[0].stops'));
  for (const [field, limit] of [['title', 20], ['sub', 30], ['leg', 10]] as const) {
    assert.deepEqual(paths({strips: [{stops: one, [field]: 'あ'.repeat(limit)}]}), [], `${field} ${limit}`);
    assert.ok(paths({strips: [{stops: one, [field]: 'あ'.repeat(limit + 1)}]}).includes(`parts[0].strips[0].${field}`), `${field} ${limit + 1}`);
  }
  for (const [field, limit] of [['label', 30], ['note', 30], ['leg', 10]] as const) {
    assert.ok(paths({strips: [{stops: [{...stop('9:05'), [field]: 'あ'.repeat(limit + 1)}, stop('9:45')]}]}).includes(`parts[0].strips[0].stops[0].${field}`), `stop ${field}`);
  }
  assert.ok(paths({strips: [{stops: [{at: 830, label: '所'}, stop('9:45')]}]}).includes('parts[0].strips[0].stops[0].at'), 'a time as a number');
  assert.ok(paths({strips: [{stops: [{label: '所'}, stop('9:45')]}]}).some(p => p.startsWith('parts[0].strips[0].stops[0]')));
  assert.ok(paths({strips: [{stops: one}], height: 100}).includes('parts[0].height'));
  assert.ok(paths({strips: [{stops: one}], legend: 'no'}).includes('parts[0].legend'));
  assert.ok(paths({strips: [{stops: one, extra: 1}]}).some(p => p.startsWith('parts[0].strips[0]')));
  assert.ok(partCatalog().some(p => p.type === 'routeStrip' && /gantt/.test(p.description)), 'the catalog says when to use another part');
});

test('a spec in English writes the durations in English', async () => {
  const part = {type: 'routeStrip', strips: [{leg: 'Bus', stops: [{at: '9:05', label: 'Gate'}, {at: '11:25', label: 'Lake'}]}]};
  const en = await svgOf(specToDiagram(spec(part, 'en')));
  assert.match(en, /2 h 20 min/);
  assert.doesNotMatch(await svgOf(specToDiagram(spec(part))), /2 h 20 min/);
});

test('the editor schema checks the form of a time (the part check is what refuses one)', async () => {
  const {readFile} = await import('node:fs/promises');
  const schema = JSON.parse(await readFile(new URL('../schema/spec.schema.json', import.meta.url), 'utf8'));
  const stop = schema.definitions['part.routeStrip'].properties.strips.items.properties.stops.items.properties;
  const re = new RegExp(stop.at.pattern);
  // the pattern accepts exactly what parseClock reads
  const forms = [];
  for (let h = 0; h < 100; h++) for (let m = 0; m < 100; m++) forms.push(`${h}:${String(m).padStart(2, '0')}`, `${String(h).padStart(2, '0')}:${m}`, `${h}:${m}`);
  for (const t of [...forms, '', '9:05 ', '09:05:00']) assert.equal(re.test(t), parseClock(t) !== undefined, t);
  assert.equal(stop.until.pattern, stop.at.pattern);
  assert.equal(stop.until.type, 'string');
});

test('defineRouteStripPart hands the builder the strips and the options, with lang from the spec mark', () => {
  const part = defineRouteStripPart((strips: unknown, opts: unknown) => ({strips, opts}));
  const strips = [{stops: [{at: '9:05', label: 'A'}, {at: '9:45', label: 'B'}]}];
  assert.deepEqual(part.build({type: 'routeStrip', strips, height: 200, _lang: 'en'}, 'parts[0]'), {strips, opts: {height: 200, lang: 'en'}});
  assert.deepEqual(part.build({type: 'routeStrip', strips}, 'parts[0]'), {strips, opts: {}});
});
