// ADR 0130 D12 (U2): the calendar spec part.
import test from 'node:test';
import assert from 'node:assert/strict';
import {calendar, closeMeasurer, diagram, renderDiagram} from '../lib/dsl.ts';
import {calendarDay} from '../lib/calendar-axis.ts';
import {calendarIssues} from '../lib/dsl/calendar.ts';
import {defineCalendarPart} from '../lib/spec-parts/calendar.ts';
import {partCatalog, specToDiagram, validateSpec} from '../lib/spec.ts';
import type {Diagram} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const svgOf = async (d: unknown) => (await renderDiagram(d as Diagram, {name: 'x.svg', budget: 'cacheOnly'})).svg;
const spec = (part: Record<string, unknown>, lang?: string) => ({version: 1, title: '例', ...(lang ? {lang} : {}), parts: [part]});
const OPTS = {from: '2031-04-01', to: '2031-04-21', weekStart: 'mon' as const, maxPerDay: 2,
  events: [{on: '2031-04-03', label: '説明会'}, {on: '2031-04-03', label: '懇親会', tone: 'c2' as const}, {on: '2031-04-03', label: '面談'}],
  off: [{on: '2031-04-09', label: '休館'}, {from: '2031-04-19', to: '2031-04-25'}],
  spans: [{from: '2031-03-28', to: '2031-04-02', label: '準備'}, {from: '2031-04-14', to: '2031-04-18', label: '合宿'}]};

test('a calendar spec draws the same SVG as calendar()', async () => {
  const part = {type: 'calendar', ...OPTS};
  assert.deepEqual(validateSpec(spec(part)), []);
  assert.equal(await svgOf(specToDiagram(spec(part))), await svgOf(diagram({theme: 'blue', title: '例'}).add(calendar(OPTS))));
  const example = partCatalog().find(p => p.type === 'calendar')!.example;
  assert.deepEqual(validateSpec(spec(example as Record<string, unknown>)), []);
});

test('a spec reports the same date and range mistakes as the DSL, at its place in the spec', () => {
  const bad = {from: '2031-04-01', to: '2031-04-21',
    events: [{on: '2031-05-02', label: '説明会'}, {on: '2031-04-31', label: '面談'}],
    spans: [{from: '2031-04-18', to: '2031-04-14', label: '合宿'}, {from: '2031-05-01', to: '2031-05-03', label: '研修'}],
    off: [{on: '2031-04-09', from: '2031-04-09', to: '2031-04-10'}, {from: '2031-04-10'}, {on: '2031-04-11'}, {from: '2031-04-11', to: '2031-04-12'}],
    maxPerDay: 9};
  const dsl = calendarIssues(bad);
  assert.ok(dsl.length >= 8, JSON.stringify(dsl));
  assert.deepEqual(validateSpec(spec({type: 'calendar', ...bad})), dsl.map(i => ({path: `parts[0].${i.path}`, message: i.message})));
  assert.throws(() => calendar(bad as never), (e: Error) => e.message === `calendar(): ${dsl[0]!.path}: ${dsl[0]!.message}`);
  // a blank name: the spec's one-line check refuses it first (the DSL says calendarIssues' words)
  assert.deepEqual(validateSpec(spec({type: 'calendar', from: '2031-04-01', to: '2031-04-21', events: [{on: '2031-04-04', label: '  '}]})).map(i => i.path), ['parts[0].events[0].label']);
  const range = validateSpec(spec({type: 'calendar', from: '2031-04-21', to: '2031-04-01'}));
  assert.deepEqual(range, [{path: 'parts[0].to', message: "to '2031-04-01' が from '2031-04-21' より前。2 つを入れ替える"}]);
  assert.deepEqual(validateSpec(spec({type: 'calendar', from: '2031-01-01', to: '2031-04-30'})).map(i => i.message), ['期間が 120 日ある。93 日(約 3 か月)までにする。カレンダーを分ける']);
});

test('the schema bounds the counts, the lengths and the fixed values', () => {
  const paths = (part: Record<string, unknown>) => validateSpec(spec({type: 'calendar', from: '2031-04-01', to: '2031-04-21', ...part})).map(i => i.path);
  assert.ok(paths({events: Array.from({length: 201}, () => ({on: '2031-04-03', label: 'x'}))}).includes('parts[0].events'));
  assert.ok(paths({spans: Array.from({length: 31}, () => ({from: '2031-04-03', to: '2031-04-04', label: 'x'}))}).includes('parts[0].spans'));
  assert.ok(paths({off: Array.from({length: 101}, () => ({on: '2031-04-03'}))}).includes('parts[0].off'));
  assert.ok(paths({weekStart: 'tue'}).includes('parts[0].weekStart'));
  assert.ok(paths({labels: 'all'}).includes('parts[0].labels'));
  assert.ok(paths({events: [{on: '2031-04-03', label: 'x', tone: 'blue'}]}).includes('parts[0].events[0].tone'));
  assert.ok(paths({events: [{on: '2031-04-03', label: 'あ'.repeat(21)}]}).includes('parts[0].events[0].label'));
  assert.ok(paths({off: [{on: '2031-04-03', label: 'あ'.repeat(11)}]}).includes('parts[0].off[0].label'));
  assert.ok(paths({events: [{on: '2031-04-03', label: ''}]}).includes('parts[0].events[0].label'));
  assert.ok(paths({events: [{on: 20310403, label: 'x'}]}).includes('parts[0].events[0].on'), 'a date as a number');
  assert.ok(paths({from: 20310401}).includes('parts[0].from'));
  assert.ok(paths({maxPerDay: 'many'}).includes('parts[0].maxPerDay'));
  assert.ok(paths({events: [{on: '2031-04-03', label: 'x', extra: 1}]}).some(p => p.startsWith('parts[0].events[0]')));
  assert.ok(partCatalog().some(p => p.type === 'calendar' && /gantt/.test(p.description) && /routeStrip/.test(p.description)), 'the catalog says when to use another part');
});

test('a spec in English writes the weekdays in English', async () => {
  const part = {type: 'calendar', from: '2031-04-01', to: '2031-04-14'};
  const en = await svgOf(specToDiagram(spec(part, 'en')));
  assert.match(en, />Wed</);
  assert.doesNotMatch(await svgOf(specToDiagram(spec(part))), />Wed</);
});

test('the editor schema checks the form of every date (the part check is what refuses a day that does not exist)', async () => {
  const {readFile} = await import('node:fs/promises');
  const schema = JSON.parse(await readFile(new URL('../schema/spec.schema.json', import.meta.url), 'utf8'));
  const p = schema.definitions['part.calendar'].properties;
  const fields = [p.from, p.to, p.events.items.properties.on, p.spans.items.properties.from, p.spans.items.properties.to, p.off.items.properties.on, p.off.items.properties.from, p.off.items.properties.to];
  for (const f of fields) assert.equal(f.pattern, p.from.pattern);
  const re = new RegExp(p.from.pattern);
  for (const t of ['2031-04-03', '2032-02-29']) assert.ok(re.test(t) && calendarDay(t) !== undefined, t);
  for (const t of ['2031-4-3', '2031', '2031-04-03 ', '20310403']) assert.ok(!re.test(t) && calendarDay(t) === undefined, t);
  assert.notEqual(p.events.items.properties.label.pattern, p.from.pattern, 'only the dates');
});

test('defineCalendarPart hands the builder the options, with lang from the spec mark', () => {
  const part = defineCalendarPart((opts: unknown) => opts);
  assert.deepEqual(part.build({type: 'calendar', from: '2031-04-01', to: '2031-04-07', _lang: 'en'}, 'parts[0]'), {from: '2031-04-01', to: '2031-04-07', lang: 'en'});
  assert.deepEqual(part.build({type: 'calendar', from: '2031-04-01', to: '2031-04-07'}, 'parts[0]'), {from: '2031-04-01', to: '2031-04-07'});
});

test('the deck example is a valid deck whose calendar is drawn at width 440', async () => {
  const {readFile} = await import('node:fs/promises');
  const deck = JSON.parse(await readFile(new URL('../examples/calendar-deck.json', import.meta.url), 'utf8'));
  const figures = deck.slides.flatMap((s: {columns?: {figure: Record<string, unknown>}[]}) => (s.columns ?? []).map(c => c.figure));
  for (const f of figures) assert.deepEqual(validateSpec(f), [], String(f['title']));
  assert.equal(figures.find((f: {parts: {type: string}[]}) => f.parts[0]!.type === 'calendar').width, 440);
});
