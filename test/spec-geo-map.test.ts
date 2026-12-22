// ADR 0126 D12 (U2): the geoMap spec part.
import test from 'node:test';
import assert from 'node:assert/strict';
import {closeMeasurer, diagram, geoMap, renderDiagram} from '../lib/dsl.ts';
import {geoMapIssues} from '../lib/dsl/geo-map.ts';
import {defineGeoMapPart} from '../lib/spec-parts/geo-map.ts';
import {partCatalog, specToDiagram, validateSpec} from '../lib/spec.ts';
import type {Diagram} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const svgOf = async (d: unknown) => (await renderDiagram(d as Diagram, {name: 'x.svg', budget: 'cacheOnly'})).svg;
const spec = (part: Record<string, unknown>, lang?: string) => ({version: 1, title: '例', ...(lang ? {lang} : {}), parts: [part]});
// fictional places
const PLACES = [
  {id: 'p', lat: 42.31, lon: 141.02, label: '港'},
  {id: 'h', lat: 42.42, lon: 141.15, label: '丘の上', tone: 'accent'},
  {id: 'f', lat: 42.37, lon: 140.93, label: '牧場'},
];

test('a geoMap spec draws the same SVG as geoMap()', async () => {
  const opts = {places: PLACES, routes: [{through: ['p', 'h', 'f'], label: '巡回'}], outlines: [[[140.85, 42.29], [141.05, 42.30], [141.25, 42.28]]], units: 'both', source: '架空の線'};
  const part = {type: 'geoMap', ...opts};
  assert.deepEqual(validateSpec(spec(part)), []);
  assert.equal(await svgOf(specToDiagram(spec(part))), await svgOf(diagram({theme: 'blue', title: '例'}).add(geoMap(opts as never))));
});

test('a spec reports the same mistakes as the DSL, at its place in the spec', () => {
  const bad = {
    places: [{id: 'p', lat: 142.3, lon: 41.0, label: '港'}, {id: 'p', lat: 42.4, lon: 141.1, label: '丘'}],
    routes: [{through: ['p', 'x']}],
    outlines: [[[141.0, 42.3], [42.31, 141.1]]],
  };
  const dsl = geoMapIssues(bad);
  assert.ok(dsl.length >= 3, JSON.stringify(dsl));
  // the schema holds no ranges, so a swapped latitude reaches the check and reads as in the DSL
  assert.deepEqual(validateSpec(spec({type: 'geoMap', ...bad})), dsl.map(i => ({path: `parts[0].${i.path}`, message: i.message})));
  assert.ok(dsl.some(i => /\[経度, 緯度\]/.test(i.message)), 'the swapped-point hint reaches the spec');
});

test('the schema bounds the types and the counts', () => {
  const paths = (part: Record<string, unknown>) => validateSpec(spec({type: 'geoMap', ...part})).map(i => i.path);
  const one = [{lat: 42.3, lon: 141.0, label: '港'}];
  assert.ok(paths({places: []}).includes('parts[0].places'));
  assert.ok(paths({places: Array.from({length: 31}, (_, i) => ({lat: 42 + i / 100, lon: 141, label: `${i}`}))}).includes('parts[0].places'));
  assert.ok(paths({places: [{lat: '42', lon: 141, label: '港'}]}).includes('parts[0].places[0].lat'));
  assert.ok(paths({places: [{...one[0], label: 'あ'.repeat(21)}]}).includes('parts[0].places[0].label'));
  assert.ok(paths({places: one, routes: [1, 2, 3, 4].map(() => ({through: ['a', 'b']}))}).includes('parts[0].routes'));
  assert.ok(paths({places: one, outlines: [[[141, 42, 1, 2]]]}).some(p => p.startsWith('parts[0].outlines[0][0]')), 'a point holds 2 or 3 numbers');
  assert.ok(paths({places: one, units: 'ft'}).includes('parts[0].units'));
  assert.ok(paths({places: one, extra: 1}).length > 0);
  assert.ok(partCatalog().some(p => p.type === 'geoMap' && /routeStrip/.test(p.description) && /\[longitude, latitude\]/.test(p.description)), 'the catalog says the order and when to use another part');
});

test('a spec in English writes the north mark in English', async () => {
  const part = {type: 'geoMap', places: PLACES.slice(0, 2)};
  assert.match(await svgOf(specToDiagram(spec(part, 'en'))), />N ↑</);
  assert.doesNotMatch(await svgOf(specToDiagram(spec(part))), />N ↑</);
});

test('defineGeoMapPart hands the builder the options, with lang from the spec mark', () => {
  const part = defineGeoMapPart((opts: unknown) => opts);
  assert.deepEqual(part.build({type: 'geoMap', places: PLACES, height: 300, _lang: 'en'}, 'parts[0]'), {places: PLACES, height: 300, lang: 'en'});
  assert.deepEqual(part.build({type: 'geoMap', places: PLACES}, 'parts[0]'), {places: PLACES});
});
