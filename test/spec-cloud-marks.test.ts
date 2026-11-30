// ADR 0087 U3 (D7): a cloud's boxes take {text, tone?, dashed?, tags?} in a spec and its assumptions take `tone` and `tags`. It draws what the
// DSL draws, an old string-only spec draws as before, the errors the schema cannot say come back with the place in the spec, and the schema files agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Ajv} from 'ajv';
import {closeMeasurer, cloud, diagram, renderDiagram} from '../lib/dsl.ts';
import {EDITOR_KEYWORDS, schemaFiles} from '../lib/schema-files.ts';
import {partCatalog, specToDiagram, validateSpec} from '../lib/spec.ts';
import {partCatalog as selectiveCatalog, validateSpec as validateSelective} from '../lib/spec-selective.ts';
import {cloudPart} from '../lib/spec-parts/selective/cloud.ts';
import type {Diagram} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const svgOf = async (d: Diagram) => (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).svg;
const spec = (part: Record<string, unknown>) => ({version: 1, title: '例', parts: [{type: 'cloud', ...part}]});
const issues = (part: Record<string, unknown>) => validateSpec(spec(part)).map(i => `${i.path}: ${i.message}`);
const plain = {a: '製品を成功させる', b: '品質を確保する', c: '市場機会を逃さない', d: '検証に時間をかける', d2: '早くリリースする'};
const marked = {
  ...plain,
  a: {text: plain.a, tone: 'accent'},
  b: {text: plain.b, tone: 'muted', dashed: true, tags: ['推測']},
  c: {text: plain.c, dashed: false, tags: [{text: '確認', tone: 'danger'}, '要']},
  d: {text: plain.d, tone: 'danger', dashed: false},
  d2: plain.d2,
  assumptions: [
    {on: 'bd', text: '品質確保には長い検証が必須だ', injection: '自動テストで短くする', tone: 'muted', tags: ['推測']},
    {on: 'dd', text: '両方は同時に取れない', tags: [{text: '要確認', tone: 'accent'}]},
    {on: 'ab', text: '会議で出た前提', tone: 'plain'},
  ],
};

test('a spec with object boxes using every field, and assumptions with tone and tags, draws the same SVG as the DSL', async () => {
  assert.deepEqual(validateSpec(spec(marked)), []);
  const {a, b, c, d, d2, assumptions} = marked;
  const dsl = diagram({theme: 'blue', title: '例'}).add(cloud({a, b, c, d, d2} as never, {assumptions} as never));
  const svg = await svgOf(specToDiagram(spec(marked)));
  assert.equal(svg, await svgOf(dsl as unknown as Diagram));
  assert.match(svg, /stroke-dasharray="6,4"/);
  assert.match(svg, /推測/);
  assert.match(svg, /要確認/);
});

test('a spec of strings only still draws as it did, and a box object with only a text is the same as the string', async () => {
  const before = await svgOf(specToDiagram(spec(plain)));
  const dsl = diagram({theme: 'blue', title: '例'}).add(cloud(plain as never, {}));
  assert.equal(before, await svgOf(dsl as unknown as Diagram));
  const objects = Object.fromEntries(Object.entries(plain).map(([k, v]) => [k, {text: v}]));
  assert.equal(await svgOf(specToDiagram(spec(objects))), before);
});

test('the selective cloud entry takes the same fields and is the same catalog entry', () => {
  assert.deepEqual(validateSelective(spec(marked), {parts: [cloudPart]}), []);
  assert.deepEqual(selectiveCatalog({parts: [cloudPart]}), partCatalog().filter(p => p.type === 'cloud'));
  assert.deepEqual(validateSelective(spec({...plain, b: {text: 'x', tags: ['あいうえお']}}), {parts: [cloudPart]}).map(i => i.path), ['parts[0].b.tags[0]']);
});

test('the catalog example is unchanged and valid', () => {
  const ex = partCatalog().find(p => p.type === 'cloud')!.example;
  assert.deepEqual(validateSpec({version: 1, title: '例', parts: [ex]}), []);
  assert.equal(typeof ex['a'], 'string');
});

test('every error of the marks says where it is', () => {
  const at = (part: Record<string, unknown>) => issues(part).map(s => s.split(':')[0]);
  // check(): a tag over 4 code points (an emoji is one), in a box and in an assumption, with the message of the mind map's kind
  assert.deepEqual(issues({...plain, c: {text: 'x', tags: ['あいうえお']}}), ['parts[0].c.tags[0]: 札「あいうえお」は 5 文字です(4 文字まで)。短くするか、本文に書いてください']);
  assert.deepEqual(at({...plain, d2: {text: 'x', tags: ['ok', {text: '12345', tone: 'muted'}]}}), ['parts[0].d2.tags[1]']);
  assert.deepEqual(at({...plain, assumptions: [{on: 'ab', text: 'x'}, {on: 'bd', text: 'y', tags: ['abcde']}]}), ['parts[0].assumptions[1].tags[0]']);
  assert.deepEqual(issues({...plain, b: {text: 'x', tags: ['😀😀😀😀']}}), []);
  // past 8 UTF-16 units the schema answers first, at the tag
  assert.deepEqual(at({...plain, b: {text: 'x', tags: ['abcdefghi']}}), ['parts[0].b.tags[0]']);
  assert.deepEqual(at({...plain, b: {text: 'x', tags: ['😀😀😀😀😀']}}), ['parts[0].b.tags[0]']);
  // a blank tag, spaces too, is the schema's
  assert.deepEqual(at({...plain, a: {text: 'x', tags: ['  ']}}), ['parts[0].a.tags[0]']);
  assert.deepEqual(at({...plain, assumptions: [{on: 'ab', text: 'x', tags: [{text: ' '}]}]}), ['parts[0].assumptions[0].tags[0].text']);
  // the schema: the rest, each with its own path
  assert.deepEqual(at({...plain, b: {text: 'x', tags: ['a', 'b', 'c']}}), ['parts[0].b.tags']);
  assert.deepEqual(at({...plain, b: {text: 'x', tone: 'loud'}}), ['parts[0].b.tone']);
  assert.deepEqual(at({...plain, b: {text: 'x', dashed: 'yes'}}), ['parts[0].b.dashed']);
  assert.deepEqual(at({...plain, b: {text: 'x', id: 'k'}}), ['parts[0].b.id']);
  assert.deepEqual(at({...plain, b: {tone: 'muted'}}), ['parts[0].b.text']);
  assert.deepEqual(at({...plain, assumptions: [{on: 'ab', text: 'x', tone: 'danger'}]}), ['parts[0].assumptions[0].tone']);
  assert.deepEqual(at({...plain, assumptions: [{on: 'ab', text: 'x', tags: ['a', 'b', 'c']}]}), ['parts[0].assumptions[0].tags']);
  assert.deepEqual(at({...plain, assumptions: [{on: 'ab', text: 'x', tags: [{text: 'a', tone: 'plain'}]}]}), ['parts[0].assumptions[0].tags[0].tone']);
  assert.deepEqual(at({...plain, assumptions: [{on: 'ab', text: 'x', tags: ['']}]}), ['parts[0].assumptions[0].tags[0]']);
});

const ajv = new Ajv({strict: true, allErrors: true, strictTypes: false});
ajv.addVocabulary([...EDITOR_KEYWORDS]);
for (const [name, s] of Object.entries(schemaFiles())) ajv.addSchema(s as object, name);
const valid = (v: unknown): boolean => (ajv.getSchema('spec.schema.json') as (v: unknown) => boolean)(v);

test('spec.schema.json accepts good marks and rejects bad ones', () => {
  assert.ok(valid(spec(marked)));
  assert.ok(valid(spec(plain)));
  for (const bad of [
    {...plain, b: {text: 'x', tone: 'loud'}}, {...plain, b: {text: 'x', dashed: 'yes'}}, {...plain, b: {text: 'x', tags: ['a', 'b', 'c']}},
    {...plain, b: {text: 'x', id: 'k'}}, {...plain, b: {tone: 'muted'}}, {...plain, b: {text: 'x', tags: [{text: 'a', tone: 'plain'}]}},
    {...plain, assumptions: [{on: 'ab', text: 'x', tone: 'danger'}]}, {...plain, assumptions: [{on: 'ab', text: 'x', tags: ['']}]},
  ]) assert.equal(valid(spec(bad)), false, JSON.stringify(bad));
});
