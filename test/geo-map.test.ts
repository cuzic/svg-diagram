// geoMap() (ADR 0126 U1): the projection and its drift, the date line and the poles, the range and the frame, the checks, the names and
// the list, the hidden numbers, the routes and their shared stretches, thinning and clipping, the scale and north, what is under the map,
// the canvas, English, the rendered SVG lint (build()), the PowerPoint shapes.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {build, checkDiagram, closeMeasurer, diagram, geoMap, renderDiagram} from '../lib/dsl.ts';
import {geoMapIssues} from '../lib/dsl/geo-map.ts';
import {geoInk, renderGeoMap} from '../lib/emit-geo-map.ts';
import {clipLine, distortion, KM_PER_DEG, lonFrom, lonSpan, nearLon0, niceLength, requiredRange, simplify, unwrapLine, wrapLon} from '../lib/geo.ts';
import type {XY} from '../lib/geo.ts';
import {geoMapTexts, labelSpots, layoutGeoMap, routeLabel} from '../lib/geo-map.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {NO_TONES, ROLES} from '../lib/tokens.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
import type {GeoMapOpts, GeoPlace, LaidOutGeoMap} from '../lib/types/geo-map.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const run = async (opts: GeoMapOpts, d: Omit<DiagramOpts, 'fill'> = {}) => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: '地図', ...d}).add(geoMap(opts)));
  return {band: laidOut.laidOut.find(b => b.type === 'geoMap') as LaidOutGeoMap, verdict, laidOut};
};
const rules = (v: {findings: {rule: string}[]}) => v.findings.filter(f => f.rule.startsWith('geo-map')).map(f => f.rule);
const cos = (deg: number) => Math.cos(deg * Math.PI / 180);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geo-map-test-'));
test.after(() => fs.rmSync(tmp, {recursive: true, force: true}));
const builds = async (opts: GeoMapOpts, d: Omit<DiagramOpts, 'fill'> = {}, name = 'map') =>
  build(diagram({theme: 'blue', title: '地図', ...d}).add(geoMap(opts)), path.join(tmp, `${name}-${Math.random().toString(36).slice(2)}.svg`));

// the background example of the ADR, with a fourth place and a way back (all fictional)
const BACKGROUND: GeoMapOpts = {
  places: [
    {id: 'a', lat: 35.10, lon: 138.20, label: '駅前'},
    {id: 'b', lat: 35.32, lon: 138.31, label: '展望台'},
    {id: 'p', lat: 35.24, lon: 138.02, label: '湖畔の公園'},
    {id: 'c', lat: 35.45, lon: 138.12, label: '宿', tone: 'accent'},
  ],
  routes: [{through: ['a', 'b', 'c'], label: '行き'}, {through: ['c', 'p', 'a'], label: '帰り'}],
  outlines: [[[137.95, 35.12], [138.08, 35.16], [138.22, 35.11], [138.40, 35.15]]],
  source: '輪郭: 例のための架空の線',
};

test('projection: an east–west tenth of a degree is cos φ₀ of a north–south one; 1 at the equator; a degree is R·π/180 km', async () => {
  assert.ok(Math.abs(KM_PER_DEG - 6371.0088 * Math.PI / 180) < 1e-9);
  for (const lat of [35, 0]) {
    const {band} = await run({places: [{lat, lon: 138, label: 'O'}, {lat, lon: 138.1, label: 'E'}, {lat: lat + 0.1, lon: 138, label: 'N'}]});
    const [o, e, n] = band.markers as [typeof band.markers[0], typeof band.markers[0], typeof band.markers[0]];
    const ratio = (e.cx - o.cx) / (o.cy - n.cy);
    assert.ok(Math.abs(ratio / cos(lat + 0.05) - 1) < 0.001, `${lat}: ${ratio}`);
  }
});

test('the east–west drift reproduces the D2 table, and warns past 5% at the edges of the frame (35°: 9° of latitude warns, 6° does not)', async () => {
  const table: [number, number, number][] = [[0, 1, 0.004], [0, 2, 0.02], [0, 5, 0.1], [35, 1, 0.6], [35, 2, 1.2], [35, 5, 3.1], [60, 1, 1.5], [60, 2, 3.0], [60, 5, 7.7]];
  for (const [lat0, span, pct] of table) assert.ok(Math.abs(distortion(lat0, lat0 - span / 2, lat0 + span / 2) * 100 - pct) <= 0.1, `${lat0} ${span}`);
  const span = async (w: number) => rules((await run({places: [{lat: 35 - w / 2, lon: 138, label: '南'}, {lat: 35 + w / 2, lon: 138, label: '北'}]})).verdict);
  assert.deepEqual(await span(9), ['geo-map-distorted']);
  assert.deepEqual(await span(6), []);
});

test('the date line: 179.5 and −179.8 are 0.7° apart, west to east; bounds may cross; a crossing outline stays one line; 180°+ is an error', async () => {
  const places: GeoPlace[] = [{lat: 5.0, lon: 179.5, label: '西'}, {lat: 4.9, lon: -179.8, label: '東'}];
  const r = requiredRange(places, []);
  assert.ok(Math.abs(r.west - 179.5) < 0.01 && Math.abs(r.east - 180.2) < 0.01, JSON.stringify(r));
  const {band, verdict} = await run({places, outlines: [[[179.2, 4.98], [179.9, 4.92], [-179.6, 4.94]]], source: '架空'});
  const [w, e] = band.markers as [typeof band.markers[0], typeof band.markers[0]];
  assert.ok(w.cx < e.cx);
  for (const m of band.markers) assert.ok(m.cx > band.frame.x && m.cx < band.frame.x + band.frame.w);
  assert.equal(band.outlines.length, 1, 'one line across the date line');
  assert.ok(band.outlines[0]!.some(([x]) => x > w.cx && x < e.cx), 'its 179.9 point lies between the two markers');
  assert.ok(Math.max(...band.outlines[0]!.map(([x]) => x)) > e.cx, 'and it goes on east past −179.8');
  assert.equal(verdict.problems.length, 0);
  // bounds over the date line, and a road that starts outside them
  const withIds = places.map((p, i) => ({...p, id: ['w', 'e'][i]}));
  const road = await run({places: withIds, bounds: {west: 179, south: 4.5, east: -179, north: 5.5}, routes: [{through: ['w', 'e'], path: [[178.8, 5.0], [179.6, 5.0], [-179.7, 4.9]]}], source: '架空'});
  const pts = road.band.routes[0]!.paths.flat();
  assert.ok(pts.length >= 2 && pts.every(([x]) => x >= road.band.frame.x - 0.01), 'the road is drawn inside the frame from its edge');
  assert.throws(() => geoMap({places: [{lat: 0, lon: -100, label: 'A'}, {lat: 0, lon: 0, label: 'B'}, {lat: 0, lon: 100, label: 'C'}]}), /places: 地点が経度 200 度に広がる。簡易地図は狭い範囲向け。地図を分ける/);
  assert.throws(() => geoMap({places: [{lat: 35.2, lon: 138.1, label: 'A'}], bounds: {west: 138.3, south: 35, east: 138.0, north: 35.4}}), /bounds: bounds が経度 360 度に広がる。.*west と east を取り違えていないか確かめる/);
  assert.throws(() => geoMap({places: [{lat: 0, lon: 175, label: 'A'}], bounds: {west: -170, south: -1, east: 170, north: 1}}), /bounds: bounds が経度 340 度に広がる/);
});

test('longitudes: wrapped, made continuous along a line, spanned the short way round, moved next to λ₀', () => {
  assert.deepEqual([180, -180, 190, -190.5, 0].map(wrapLon), [-180, -180, -170, 169.5, 0]);
  assert.deepEqual(unwrapLine([[179.5, 0], [-179.5, 1], [-178, 2]]), [[179.5, 0], [180.5, 1], [182, 2]]);
  assert.deepEqual(lonSpan([10, 12, 11]), {west: 10, east: 12});
  assert.deepEqual(lonSpan([179, -179]), {west: 179, east: 181});
  assert.deepEqual([lonFrom(179, -179.5), lonFrom(179, 179.5)], [180.5, 179.5]);
  assert.deepEqual(nearLon0([[-179.5, 0], [-179, 1]], 180), [[180.5, 0], [181, 1]]);
});

test('the words: every measured text, the routes named by their label or number, the route inks in the theme', () => {
  const data = {type: 'geoMap' as const, places: [{lat: 35, lon: 138, label: '駅前'}], routes: [{through: ['a', 'b'], label: '行き'}, {through: ['b', 'a']}], source: '出典'};
  const texts = geoMapTexts(data, ROLES).map(t => t[0]);
  for (const t of ['駅前', '1', '北 ↑', '10 km', '500 m', '0.2 mi', '行き', '経路 2', '点線は立ち寄る順で、実際の道の形ではない', '出典']) assert.ok(texts.includes(t), t);
  assert.deepEqual([routeLabel(data, 0), routeLabel(data, 1), routeLabel({...data, lang: 'en'}, 1)], ['行き', '経路 2', 'Route 2']);
  assert.deepEqual([geoInk(NO_TONES, 'text', 'blue'), geoInk(NO_TONES, 'accent', 'blue'), geoInk(NO_TONES, 'c4', 'blue')], ['#22201b', '#1d5fa8', '#944a07']);
});

test('the poles: 85° is the limit for places, roads and bounds; a frame that grows past it clips the outlines there', async () => {
  assert.throws(() => geoMap({places: [{lat: 86, lon: 10, label: 'A'}]}), /places\[0\]\.lat: 緯度 86 は極に近すぎて、この地図では描けない\(±85 度まで\)/);
  assert.throws(() => geoMap({places: [{id: 'a', lat: 80, lon: 10, label: 'A'}, {id: 'b', lat: 80, lon: 11, label: 'B'}], routes: [{through: ['a', 'b'], path: [[10, 80], [10.5, 86]]}]}), /routes\[0\]\.path\[1\]: 緯度 86 は極に近すぎて/);
  assert.throws(() => geoMap({places: [{lat: 80, lon: 10, label: 'A'}], bounds: {west: 9, south: 79, east: 11, north: 88}}), /bounds\.north: 緯度 88 は極に近すぎて/);
  const {band, verdict} = await run({places: [0, 30, 60].map(lon => ({lat: 84, lon, label: `${lon}`})), outlines: [[[20, 83], [20, 86], [20, 89]]], height: 2000, source: '架空'});
  const top85 = band.markers[0]!.cy - (85 - 84) * KM_PER_DEG * band.k;
  assert.equal(band.outlines.length, 1);
  for (const [, y] of band.outlines[0]!) assert.ok(y >= top85 - 0.01, `${y} is not above 85°`);
  assert.equal(verdict.problems.length, 0);
});

test('the range: one place gets 2 km each way; bounds fit in the inner rectangle; a tall range stops at Hmax; height sets the frame', async () => {
  const one = requiredRange([{lat: 35, lon: 138}], []);
  assert.ok((one.north - one.south) * KM_PER_DEG >= 2 - 1e-9 && (one.east - one.west) * KM_PER_DEG * cos(35) >= 2 - 1e-9);
  const bounds = {west: 138.0, south: 35.0, east: 138.4, north: 35.3};
  const {band} = await run({places: [{lat: 35.1, lon: 138.1, label: 'A'}], bounds});
  // the four corners: at the scale k, the bounds' size in px is within the inner rectangle (D3 2)
  const wPx = (bounds.east - bounds.west) * KM_PER_DEG * cos(35.15) * band.k, hPx = (bounds.north - bounds.south) * KM_PER_DEG * band.k;
  assert.ok(wPx <= band.frame.w - 2 * 28 + 0.5 && hPx <= band.frame.h + 0.5);
  const tall: GeoMapOpts = {places: [{lat: 35, lon: 138, label: 'A'}, {lat: 35.9, lon: 138.01, label: 'B'}]};
  assert.equal((await run(tall)).band.frame.h, 600);
  assert.equal((await run(tall, {width: 440})).band.frame.h, 560);
  assert.equal((await run({...tall, height: 300})).band.frame.h, 300);
});

test('errors: thrown with their place; a swapped latitude says so; a swapped outline is an error, an outline outside only a note', async () => {
  const cases: [GeoMapOpts, RegExp][] = [
    [{places: [{lat: 35.1, lon: 138.2, label: 'A'}, {lat: 138.31, lon: 35.32, label: 'B'}]}, /geoMap\(\): places\[1\]\.lat: 138\.31 は緯度の範囲\(−90〜90\)の外。lat と lon を取り違えていないか確かめる$/],
    [{places: [{lat: 35.1, lon: 200.5, label: 'A'}]}, /places\[0\]\.lon: 200\.5 は経度の範囲\(−180〜180\)の外$/],
    [{places: [{lat: 35.1, lon: 138.2, label: 'A'}], outlines: [[[138.0, 35.0], [138.1, 35.05], [138.2, 35.0], [35.02, 138.3]]]}, /outlines\[0\]\[3\]: \[35\.02, 138\.3\] の 2 つ目\(緯度\)138\.3 が範囲の外。点は \[経度, 緯度\] の順で書く$/],
    [{places: [{lat: 35.1, lon: 138.2, label: 'A'}], outlines: [[[138.0, 35.0]]]}, /outlines\[0\]: 線には 2 点以上が要る$/],
    [{places: [{id: 'b', lat: 35.1, lon: 138.2, label: 'A'}, {id: 'b', lat: 35.2, lon: 138.2, label: 'B'}]}, /places\[1\]\.id: id 'b' が places\[0\] と places\[1\] にある。別の id にする$/],
    [{places: [{id: 'a', lat: 35.1, lon: 138.2, label: 'A'}], routes: [{through: ['a', 'x']}]}, /routes\[0\]\.through\[1\]: 'x' は places の id に無い$/],
    [{places: [{id: 'a', lat: 35.1, lon: 138.2, label: 'A'}], routes: [{through: ['a']}]}, /routes\[0\]\.through: through には地点を 2 つ以上書く$/],
    [{places: [{id: 'a', lat: 35.1, lon: 138.2, label: 'A'}, {id: 'b', lat: 35.2, lon: 138.2, label: 'B'}], routes: [{through: ['a', 'b', 'b']}]}, /routes\[0\]\.through\[2\]: 'b' が続けて 2 回ある。1 つにする$/],
    [{places: [{lat: 35.2, lon: 138.2, label: 'A'}], bounds: {west: 138, south: 35.4, east: 138.4, north: 35.1}}, /bounds: bounds の south 35\.4 が north 35\.1 以上。2 つを入れ替える$/],
    [{places: [{lat: 35.45, lon: 138.12, label: '宿'}], bounds: {west: 138, south: 35, east: 138.4, north: 35.3}}, /places\[0\]: 「宿」\(35\.45, 138\.12\)が bounds の外。bounds を広げるか、地点を外す$/],
    [{places: [{lat: 35.1, lon: 138.2, label: 'A'}], height: 50}, /height: height は 120〜2000 の数で書く\(地図の枠の高さ、px\)$/],
    [{places: []}, /places: places は 1〜30 か所\(0 か所ある\)/],
    [{places: [{lat: 35.1, lon: 138.2, label: 'A'}], routes: [0, 1, 2, 3].map(() => ({through: ['a', 'b']}))}, /routes: routes は 0〜3 本\(4 本ある\)/],
    [{places: [{lat: 35.1, lon: 138.2, label: 'あ'.repeat(21)}]}, /places\[0\]\.label: 20 字まで\(21 字ある\)/],
  ];
  for (const [opts, re] of cases) assert.throws(() => geoMap(opts), re);
  // the point total
  const big = Array.from({length: 5}, () => Array.from({length: 5000}, (_, i) => [138 + i * 1e-5, 35] as const));
  assert.match(geoMapIssues({places: [{lat: 35, lon: 138, label: 'A'}], outlines: big})[0]!.message, /輪郭と道の点が 25000。20000 までにする/);
  // an outline written [lat, lon]: an error; an outline that is simply elsewhere: drawn nowhere, an info
  const places = [{lat: 35.1, lon: 50.2, label: 'A'}, {lat: 35.3, lon: 50.3, label: 'B'}];
  assert.throws(() => geoMap({places, outlines: [[[35.15, 50.25], [35.2, 50.28]]]}), /outlines\[0\]: この線は地図の範囲に入らないが、2 つの数を入れ替えると入る。点は \[経度, 緯度\] の順で書く/);
  const {verdict} = await run({places, outlines: [[[52, 36], [52.1, 36.1]]], source: '架空'});
  assert.deepEqual(rules(verdict), ['geo-map-outline-outside']);
});

test('the eight places beside a marker are each g clear of its square (D4), in the order right, left, up, down, corners', () => {
  const R0 = 12.2, g = 4, w = 50, h = 20, sq = {x: -R0, y: -R0, w: 2 * R0, h: 2 * R0};
  const spots = labelSpots(0, 0, w, h, R0, g);
  const gapX = (b: {x: number; w: number}) => Math.max(sq.x - (b.x + b.w), b.x - (sq.x + sq.w));
  const gapY = (b: {y: number; h: number}) => Math.max(sq.y - (b.y + b.h), b.y - (sq.y + sq.h));
  const round = (v: number) => Math.round(v * 1e9) / 1e9;
  assert.deepEqual(spots.slice(0, 2).map(b => round(gapX(b))), [g, g]);
  assert.deepEqual(spots.slice(2, 4).map(b => round(gapY(b))), [g, g]);
  for (const b of spots.slice(4)) assert.deepEqual([gapX(b), gapY(b)].map(round), [g, g]);
  assert.deepEqual(spots.map(s => s.anchor), ['start', 'end', 'middle', 'middle', 'start', 'end', 'start', 'end']);
});

const DENSE: GeoPlace[] = ['集合場所', '第一倉庫', '第二倉庫', '南の詰所', '北の詰所', '資材置き場', '管理棟', '東門', '西門', '仮設事務所', '休憩所', '駐車場']
  .map((label, i) => ({id: `p${i}`, lat: 31.5 + ((i * 37) % 11) * 0.0008, lon: 153.2 + ((i * 53) % 12) * 0.0009, label}));

test('names: the background example has every name on the map at 940 and 440; a dense map at 440 sends some to the list, clear of every hard obstacle', async () => {
  for (const width of [940, 440]) {
    const {band, verdict} = await run(BACKGROUND, {width});
    assert.deepEqual(band.listed, [], `${width}`);
    assert.equal(verdict.problems.length, 0);
  }
  assert.equal((await run({places: DENSE, routes: [{through: ['p0', 'p3', 'p7']}]})).verdict.problems.length, 0);
  const {band, verdict} = await run({places: DENSE, routes: [{through: ['p0', 'p3', 'p7']}]}, {width: 440});
  assert.ok(band.listed.length > 0);
  assert.ok(rules(verdict).includes('geo-map-listed'));
  assert.equal(verdict.problems.length, 0);
  const names = band.boxes.filter(b => DENSE.some(p => p.label === b.label) && b.y < band.frame.y + band.frame.h);
  const squares = band.markers.map(m => ({x: m.cx - m.r - 1, y: m.cy - m.r - 1, w: 2 * m.r + 2, h: 2 * m.r + 2}));
  const lines = band.routes.flatMap(r => r.lines);
  const hit = (a: {x: number; y: number; w: number; h: number}, b: typeof a) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
  for (const n of names) {
    assert.ok(!squares.some(s => hit(n, s)), n.label);
    for (const l of lines) for (let t = 0; t <= 1; t += 0.02) assert.ok(!hit(n, {x: l.x1 + (l.x2 - l.x1) * t - 1, y: l.y1 + (l.y2 - l.y1) * t - 1, w: 2, h: 2}), `${n.label} on a route`);
  }
  // a route leaving a marker to the right takes the right-hand place from its name
  const level = await run({places: [{id: 'w', lat: 35.1, lon: 138.1, label: '西'}, {id: 'e', lat: 35.1, lon: 138.3, label: '東'}], routes: [{through: ['w', 'e']}]});
  assert.notEqual(level.band.texts.find(t => t.text === '西')!.anchor, 'start');
  const list = await run({places: DENSE.slice(0, 4), labels: 'list'});
  assert.deepEqual(list.band.listed, [0, 1, 2, 3]);
  assert.deepEqual(rules(list.verdict), []);
});

// a busy map, all made up (open sea): six places (two close), nine outlines of about 500 points, two routes
const BUSY: GeoMapOpts = {
  places: [
    {id: 'a', lat: 31.31, lon: 152.84, label: '北の港'}, {id: 'b', lat: 31.2, lon: 152.95, label: '灯台'}, {id: 'c', lat: 31.205, lon: 152.958, label: '灯台下の茶屋'},
    {id: 'd', lat: 31.12, lon: 152.81, label: '城跡'}, {id: 'e', lat: 31.26, lon: 152.7, label: '温泉'}, {id: 'f', lat: 31.08, lon: 152.99, label: '南の浜'},
  ],
  routes: [{through: ['a', 'b', 'c', 'f'], label: '一日目'}, {through: ['f', 'd', 'e', 'a'], label: '二日目'}],
  outlines: Array.from({length: 9}, (_, k) => Array.from({length: 56}, (_, i) => [152.6 + i * 0.0085, 31.03 + k * 0.035 + 0.01 * Math.sin(i / 3 + k)] as const)),
  source: '輪郭: 架空',
};

test('a busy map: no problems at 940 and 440, light and dark; build() passes the rendered SVG lint', async () => {
  for (const width of [940, 440]) for (const appearance of ['light', 'dark'] as const) {
    const {verdict} = await run(BUSY, {width, appearance});
    assert.equal(verdict.problems.length, 0, `${width} ${appearance}: ${verdict.problems.join()}`);
    await builds(BUSY, {width, appearance}, `busy-${width}-${appearance}`);
  }
  for (const width of [940, 440]) await builds(BACKGROUND, {width}, `background-${width}`);
  await builds({places: DENSE, routes: [{through: ['p0', 'p3', 'p7']}], units: 'both'}, {}, 'dense');
});

// markers at exact pixel distances: a fixed bounds gives a fixed k
const BOUNDS = {west: 138, south: 35, east: 138.2, north: 35.2};
const pair = async (dx: number, dy: number, nums = 2, d: Omit<DiagramOpts, 'fill'> = {}) => {
  const probe = (await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS}, d)).band;
  const r = probe.markers[0]!.r, k = probe.k;
  const places: GeoPlace[] = Array.from({length: nums - 2}, (_, i) => ({lat: 35.01 + i * 0.012, lon: 138.01, label: `p${i}`}));
  places.push({lat: 35.1, lon: 138.1, label: '下'}, {lat: 35.1 - dy * r / (k * KM_PER_DEG), lon: 138.1 + dx * r / (k * KM_PER_DEG * cos(35.1)), label: '上'});
  return run({places, bounds: BOUNDS, labels: 'list'}, d);
};

test('markers: overlap warns below 1.5r side by side, a covered number is not drawn, the same spot passes build()', async () => {
  const overlap = async (dx: number, dy: number, nums = 2) => {
    const {band, verdict} = await pair(dx, dy, nums);
    return {warn: rules(verdict).filter(r => r === 'geo-map-markers-overlap').length, drawn: band.markers.at(-2)!.number, problems: verdict.problems.length};
  };
  assert.deepEqual(await overlap(1.4, 0), {warn: 1, drawn: false, problems: 0});
  assert.deepEqual(await overlap(1.6, 0), {warn: 0, drawn: true, problems: 0});
  assert.deepEqual(await overlap(2, 0), {warn: 0, drawn: true, problems: 0});
  assert.deepEqual(await overlap(0, -2), {warn: 1, drawn: false, problems: 0}, '2 right above 1 at 2r hides 1');
  assert.deepEqual(await overlap(0, 2), {warn: 0, drawn: true, problems: 0}, '2 right below 1 at 2r does not');
  assert.deepEqual(await overlap(1.6, 0, 11), {warn: 1, drawn: false, problems: 0}, '11 covers the wide number 10');
  assert.deepEqual(await overlap(0, 0), {warn: 1, drawn: false, problems: 0});
  await builds({places: [{lat: 35.1, lon: 138.1, label: '窓口 A'}, {lat: 35.1, lon: 138.1, label: '窓口 B'}]}, {}, 'same-spot');
});

test('markers: with 28px text and geometryScale 1, a marker 2.1r up-right at 60° hides the number 10 (the box is the font box, not note + 6)', () => {
  const roles = {...ROLES, note: 28};
  const env = {x: 0, y: 0, w: 940, roles, theme: 'blue' as const, tones: NO_TONES, wrap: 'phrase' as const, widthOf: (t: string, size: number) => [...t].length * size * 0.6};
  const probe = layoutGeoMap({type: 'geoMap', places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS}, env).laid;
  const r = probe.markers[0]!.r, k = probe.k, a = 60 * Math.PI / 180;
  const places: GeoPlace[] = Array.from({length: 9}, (_, i) => ({lat: 35.01 + i * 0.012, lon: 138.01, label: `p${i}`}));
  places.push({lat: 35.1, lon: 138.1, label: '十'}, {lat: 35.1 + 2.1 * r * Math.sin(a) / (k * KM_PER_DEG), lon: 138.1 + 2.1 * r * Math.cos(a) / (k * KM_PER_DEG * cos(35.1)), label: '十一'});
  const {laid} = layoutGeoMap({type: 'geoMap', places, bounds: BOUNDS, labels: 'list'}, env);
  assert.equal(laid.markers[9]!.number, false);
  assert.ok(laid.notes.some(n => n.rule === 'geo-map-markers-overlap'));
});

test('the scale and north: places in the right-hand corners of the range stay g clear of both, at 440 and 940, km and miles', async () => {
  const bounds = {west: 138, south: 35, east: 138.3, north: 35.2};
  const places: GeoPlace[] = [{lat: 35, lon: 138.3, label: '南東'}, {lat: 35.2, lon: 138.3, label: '北東'}, {lat: 35.1, lon: 138.1, label: '中'}];
  for (const width of [440, 940]) {
    const {band, verdict} = await run({places, bounds, units: 'both'}, {width});
    assert.equal(verdict.problems.length, 0);
    for (const m of band.markers.slice(0, 2)) for (const p of band.plates) {
      const R0 = m.r + 1, dy = Math.max(p.y - (m.cy + R0), m.cy - R0 - (p.y + p.h));
      assert.ok(dy >= 4 - 0.01, `${width}: ${dy}`);
    }
  }
});

test('route colours: the three defaults never warn, dotted or roads, light and dark; accent and c4 do', async () => {
  const places: GeoPlace[] = [{id: 'a', lat: 35.1, lon: 138.1, label: 'A'}, {id: 'b', lat: 35.2, lon: 138.2, label: 'B'}, {id: 'c', lat: 35.1, lon: 138.3, label: 'C'}];
  const dotted = [{through: ['a', 'b']}, {through: ['b', 'c']}, {through: ['c', 'a']}];
  const roads = dotted.map(r => ({...r, path: [[138.1, 35.1], [138.2, 35.2]] as const}));
  for (const routes of [dotted, roads]) for (const appearance of ['light', 'dark', 'auto'] as const) {
    assert.ok(!rules((await run({places, routes, source: '架空'}, {appearance})).verdict).includes('geo-map-routes-alike'));
  }
  const alike = await run({places, routes: [{through: ['a', 'b'], tone: 'accent', label: '行き'}, {through: ['b', 'c'], tone: 'c4', label: '帰り'}]});
  assert.match(alike.verdict.findings.find(f => f.rule === 'geo-map-routes-alike')!.message, /経路「行き」と「帰り」の色の明るさが近く、白黒で見分けられない/);
});

test('shared stretches: two routes over the same two places run side by side, 5px apart either way; one route there and back is one line', async () => {
  const places: GeoPlace[] = [{id: 'a', lat: 35.1, lon: 138.1, label: 'A'}, {id: 'b', lat: 35.2, lon: 138.25, label: 'B'}];
  const dist = (l: {x1: number; y1: number; x2: number; y2: number}, m: typeof l) => {
    const ux = l.x2 - l.x1, uy = l.y2 - l.y1, n = Math.hypot(ux, uy);
    return Math.abs((m.x1 - l.x1) * uy - (m.y1 - l.y1) * ux) / n;
  };
  for (const back of [['a', 'b'], ['b', 'a']]) {
    const {band} = await run({places, routes: [{through: ['a', 'b']}, {through: back}]});
    assert.ok(Math.abs(dist(band.routes[0]!.lines[0]!, band.routes[1]!.lines[0]!) - 5) < 0.01);
  }
  const {band} = await run({places, routes: [{through: ['a', 'b', 'a']}]});
  assert.equal(band.routes[0]!.lines.length, 1);
  const probe = (await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS})).band;
  const near = probe.markers[0]!.r * 2.1 / (probe.k * KM_PER_DEG * cos(35.1));
  const short = await run({places: [{id: 'a', lat: 35.1, lon: 138.1, label: 'A'}, {id: 'b', lat: 35.1, lon: 138.1 + near, label: 'B'}], bounds: BOUNDS, routes: [{through: ['a', 'b']}], labels: 'list'});
  assert.equal(short.band.routes[0]!.lines.length, 0, 'markers that nearly touch leave no dotted line');
});

test('thinning and clipping: a straight line keeps its ends, a zigzag needs 2px, a closed square keeps its corners, a line that leaves and comes back splits', async () => {
  assert.equal(simplify(Array.from({length: 1000}, (_, i): XY => [i, i / 2]), 0.5).length, 2);
  const zig = Array.from({length: 15000}, (_, i): XY => [i * 0.05, i % 2 ? 0.75 : -0.75]);
  assert.ok(simplify(zig, 0.5).length > 2000 && simplify(zig, 1).length > 2000 && simplify(zig, 2).length <= 2000);
  const square: XY[] = [[0, 0], [0.5, 0], [10, 0], [10, 5], [10, 10], [0, 10], [0, 5], [0, 0]];
  assert.deepEqual(simplify(square, 0.5), [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]);
  assert.equal(clipLine([[0, 5], [20, 5], [20, 15], [30, 5], [40, 5]], {x0: 0, y0: 0, x1: 40, y1: 10}).length, 2);
  // a circle of 30000 points is too many; the layout's own thinning says how far it went
  const circle = Array.from({length: 30000}, (_, i) => [138 + 0.1 * Math.cos(i / 4775), 35 + 0.1 * Math.sin(i / 4775)] as const);
  assert.match(geoMapIssues({places: [{lat: 35, lon: 138, label: 'A'}], outlines: [circle.slice(0, 5000), circle.slice(5000, 10000), circle.slice(10000, 15000), circle.slice(15000, 20000), circle.slice(20000, 25000)]})
    .map(i => i.message).join(), /輪郭と道の点が 25000/);
  const probe = (await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS})).band;
  const pxLat = 1 / (probe.k * KM_PER_DEG), pxLon = 1 / (probe.k * KM_PER_DEG * cos(35.1));
  const outlines = [0, 1, 2].map(j => Array.from({length: 5000}, (_, i) => [138.005 + (j * 5000 + i) * 0.04 * pxLon, 35.1 + (i % 2 ? 0.75 : -0.75) * pxLat] as const));
  const {verdict} = await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS, outlines, source: '架空'});
  assert.match(verdict.findings.find(f => f.rule === 'geo-map-simplified')!.message, /輪郭の点 \d+ を \d+ に間引いた\(誤差 2px まで\)/);
});

test('the scale: 1, 2 or 5 × 10ⁿ, at most a quarter of the width; miles; under 1 km in metres', async () => {
  assert.deepEqual([7, 0.3, 45, 1].map(niceLength), [5, 0.2, 20, 1]);
  const text = (band: LaidOutGeoMap) => band.texts.filter(t => / (?:k?m|mi)$/.test(t.text)).map(t => t.text);
  const base = await run(BACKGROUND);
  const bar = base.band.bars[0]!;
  assert.ok(bar.x2 - bar.x1 <= 0.25 * base.band.w);
  assert.match(text(base.band)[0]!, /^(1|2|5)0* km$/);
  assert.match(text((await run({...BACKGROUND, units: 'mi'})).band)[0]!, /^(1|2|5)0* mi$/);
  assert.equal(text((await run({...BACKGROUND, units: 'both'})).band).length, 2);
  assert.match(text((await run({places: [{lat: 35.1, lon: 138.1, label: 'A'}, {lat: 35.102, lon: 138.103, label: 'B'}]})).band)[0]!, /^\d+ m$/);
});

test('under the map: the dotted note alone or with the solid one; legend: false keeps the list and the source and warns; no source is an info', async () => {
  const notes = (band: LaidOutGeoMap) => band.texts.filter(t => t.tone === 'muted' && t.y > band.frame.y + band.frame.h).map(t => t.text);
  assert.ok(notes((await run(BACKGROUND)).band).includes('点線は立ち寄る順で、実際の道の形ではない'));
  const withRoad = {...BACKGROUND, routes: [...BACKGROUND.routes!, {through: ['a', 'p'], path: [[138.2, 35.1], [138.1, 35.2], [138.02, 35.24]] as const}]};
  assert.ok(notes((await run(withRoad)).band).includes('点線は立ち寄る順で、実際の道の形ではない。実線は道の形'));
  const off = await run({...BACKGROUND, places: [...BACKGROUND.places], labels: 'list', legend: false});
  assert.deepEqual(notes(off.band), ['輪郭: 例のための架空の線']);
  assert.equal(off.band.samples.length, 0);
  assert.equal(off.band.listMarkers.length, 4);
  assert.deepEqual(rules(off.verdict), ['geo-map-unexplained']);
  const {source: _, ...bare} = BACKGROUND;
  assert.deepEqual(rules((await run(bare)).verdict), ['geo-map-no-source']);
});

const SLIDE = {canvas: {width: 1280, height: 720, minText: 24, fit: 'content' as const}};

test('canvas: the map fits a 16:9 slide, its markers grow with the text, and build() passes; a list shrinks the map once; too much overflows once', async () => {
  const {band, verdict, laidOut} = await run(BACKGROUND, SLIDE);
  assert.ok(band.y + band.h + laidOut.padY <= 720 + 0.5);
  assert.ok(band.markers[0]!.r > 0.8 * 14 + 1);
  assert.equal(verdict.problems.length, 0);
  await builds(BACKGROUND, SLIDE, 'canvas');
  const dense = await run({places: DENSE}, SLIDE);
  assert.ok(dense.band.listed.length > 0);
  assert.ok(dense.band.y + dense.band.h + dense.laidOut.padY <= 720 + 0.5, 'still fits after the list');
  assert.equal(dense.verdict.problems.length, 0);
  await builds({places: DENSE}, SLIDE, 'canvas-dense');
  const long = await run({places: DENSE, labels: 'list', source: '出典の文。'.repeat(14)}, {canvas: {width: 1280, height: 400, minText: 24, fit: 'content'}});
  assert.equal(long.verdict.findings.filter(f => f.rule === 'slide-canvas-overflow').length, 1);
});

test("lang: 'en' writes north, the note and the description in English", async () => {
  const {band} = await run({...BACKGROUND, lang: 'en'});
  const words = band.texts.map(t => t.text);
  assert.ok(words.includes('N ↑'));
  assert.ok(words.includes('Dotted lines show the order of visits, not the actual roads.'));
  const {svg: drawn} = await renderDiagram(diagram({theme: 'blue', title: 'Map'}).add(geoMap({...BACKGROUND, lang: 'en'})), {name: 'map', budget: 'cacheOnly'});
  assert.match(drawn, /<desc[^>]*>[^<]*A north-up map\. 1 駅前, 2 展望台, 3 湖畔の公園, 4 宿\. 行き: 駅前 → 展望台 → 宿 \(order of visits\)/);
  const {svg: ja} = await renderDiagram(diagram({theme: 'blue', title: '地図'}).add(geoMap(BACKGROUND)), {name: 'map', budget: 'cacheOnly'});
  assert.match(ja, /北が上の地図。1 駅前、2 展望台、3 湖畔の公園、4 宿。行き: 駅前 → 展望台 → 宿\(立ち寄る順\)。帰り: 宿 → 湖畔の公園 → 駅前\(立ち寄る順\)。出典: 輪郭: 例のための架空の線/);
});

test('renderGeoMap: only top-level rect, circle, line, polyline and text; class first on every shape; polylines unfilled', async () => {
  const {band} = await run({...BACKGROUND, routes: [...BACKGROUND.routes!, {through: ['a', 'p'], path: [[138.2, 35.1], [138.1, 35.2]] as const}]});
  const svg = renderGeoMap(band, 'blue', NO_TONES);
  assert.deepEqual([...new Set([...svg.matchAll(/<(\w+)/g)].map(m => m[1]))].sort(), ['circle', 'line', 'polyline', 'rect', 'text']);
  assert.doesNotMatch(svg, /<g|transform|opacity|clip-path|<tspan/);
  for (const m of svg.matchAll(/<(rect|circle|line|polyline)\b[^>]*>/g)) assert.match(m[0], /^<\w+ class="geo-map" /);
  for (const m of svg.matchAll(/<polyline\b[^>]*>/g)) assert.match(m[0], /fill="none"/);
  assert.match(svg, /stroke-dasharray="0 6" stroke-linecap="round"/);
});

test('PowerPoint: shapes, not a picture; level and upright legs are glued sysDot connectors, a 45° one is not; numbers in their circles', async () => {
  const places: GeoPlace[] = [{id: 'a', lat: 35.1, lon: 138.1, label: '西'}, {id: 'b', lat: 35.1, lon: 138.3, label: '東'}, {id: 'c', lat: 35.26, lon: 138.3, label: '北'}];
  const opts: GeoMapOpts = {places, routes: [{through: ['a', 'b', 'c']}, {through: ['c', 'a']}], outlines: [[[138.05, 35.12], [138.15, 35.2], [138.25, 35.13], [138.35, 35.21]]], source: '架空'};
  for (const look of [{}, {appearance: 'dark' as const}]) {
    const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: '地図', ...look}).add(geoMap(opts)));
    const xml = unzipEntry(Buffer.from(emitPptx(laidOut, {rasterFonts: []})), 'ppt/slides/slide1.xml').toString();
    assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0, 'no picture');
    const cx = [...xml.matchAll(/<p:cxnSp>([\s\S]*?)<\/p:cxnSp>/g)].map(m => m[1]!);
    const glued = cx.filter(c => c.includes('sysDot') && c.includes('<a:stCxn') && c.includes('<a:endCxn'));
    assert.ok(glued.length >= 2, `${glued.length} glued`);
    assert.ok(cx.some(c => c.includes('sysDot') && !c.includes('<a:stCxn') && !c.includes('<a:endCxn')), 'the diagonal leg is not glued');
    assert.match(xml, /name="box: 1"\/>[\s\S]*?<a:custGeom>[\s\S]*?<a:t>1<\/a:t>/, 'the number is the text of its circle');
    assert.match(xml, /<a:t>西<\/a:t>/);
    assert.ok([...xml.matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)].some(m => m[1]!.includes('<a:custGeom>') && m[1]!.includes('fill="none"') && !m[1]!.includes('<a:t>')), 'the outline is an unfilled freeform');
    assert.match(xml, /<a:prstGeom prst="rect">(?:(?!<\/p:sp>)[\s\S])*?<a:noFill\/><a:ln w="9525">/, 'the frame is not filled');
  }
});

// review round 1 (docs/reviews/pr685-round1.md)
test('canvas: a list on a canvas with room keeps the map; written height stays written (M1)', async () => {
  const tall = {canvas: {width: 1280, height: 2160, minText: 24, fit: 'content' as const}};
  const one = (await run({places: DENSE.slice(0, 1), height: 300}, tall)).band.frame.h;
  const dense = await run({places: DENSE, height: 300}, tall);
  assert.ok(dense.band.listed.length > 0);
  assert.equal(dense.band.frame.h, one);
});

test('shared stretches: a stretch too short for one route is too short for all (m1)', async () => {
  const probe = (await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS})).band;
  const R0 = probe.markers[0]!.r + 1, px = 1 / (probe.k * KM_PER_DEG * cos(35.1));
  for (const d of [2 * R0 + 5.5, 2 * R0 + 7]) {
    const places: GeoPlace[] = [{id: 'a', lat: 35.1, lon: 138.1, label: 'A'}, {id: 'b', lat: 35.1, lon: 138.1 + d * px, label: 'B'}];
    const {band} = await run({places, bounds: BOUNDS, labels: 'list', routes: [{through: ['a', 'b']}, {through: ['a', 'b']}, {through: ['b', 'a']}]});
    assert.deepEqual(band.routes.map(r => r.lines.length), d < 2 * R0 + 6 ? [0, 0, 0] : [1, 1, 1], `${d}`);
  }
});

test('route colours alike only in dark warn under auto, and say so (m2)', async () => {
  const places: GeoPlace[] = [{id: 'a', lat: 35.1, lon: 138.1, label: 'A'}, {id: 'b', lat: 35.2, lon: 138.2, label: 'B'}, {id: 'c', lat: 35.1, lon: 138.3, label: 'C'}];
  const routes = [{through: ['a', 'b'], tone: 'accent' as const, label: '行き'}, {through: ['b', 'c'], tone: 'c5' as const, label: '帰り'}];
  assert.ok(!rules((await run({places, routes}, {appearance: 'light'})).verdict).includes('geo-map-routes-alike'));
  assert.ok(rules((await run({places, routes}, {appearance: 'dark'})).verdict).includes('geo-map-routes-alike'));
  const auto = await run({places, routes}, {appearance: 'auto'});
  assert.match(auto.verdict.findings.find(f => f.rule === 'geo-map-routes-alike')!.message, /\(暗い図で\)/);
});

test('an outline written from the west side of the date line is drawn next to the places; the drift is measured to ±85° (m2)', async () => {
  const places: GeoPlace[] = [{lat: 5.0, lon: 179.5, label: '西'}, {lat: 4.9, lon: -179.8, label: '東'}];
  const {band, verdict} = await run({places, outlines: [[[-179.6, 4.94], [179.9, 4.92], [179.2, 4.98]]], source: '架空'});
  assert.equal(band.outlines.length, 1);
  assert.deepEqual(rules(verdict), []);
  assert.equal(distortion(80, 75, 89), distortion(80, 75, 85));
});

test('a name takes the free place with the fewest outline squares (m2)', async () => {
  const probe = (await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS})).band;
  const px = 1 / (probe.k * KM_PER_DEG * cos(35.1)), py = 1 / (probe.k * KM_PER_DEG);
  // an outline through the right-hand place of the name
  const x = 138.1 + 40 * px, outline = [[x, 35.1 - 30 * py], [x, 35.1 + 30 * py]] as const;
  const {band} = await run({places: [{lat: 35.1, lon: 138.1, label: '名前'}], bounds: BOUNDS, outlines: [outline], source: '架空'});
  assert.equal(band.texts.find(t => t.text === '名前')!.anchor, 'end');
});

test('canvas: a hidden number passes build() at slide size (m3)', async () => {
  const probe = (await run({places: [{lat: 35.1, lon: 138.1, label: 'O'}], bounds: BOUNDS}, SLIDE)).band;
  const r = probe.markers[0]!.r, px = 1 / (probe.k * KM_PER_DEG * cos(35.1));
  const places: GeoPlace[] = Array.from({length: 9}, (_, i) => ({lat: 35.01 + i * 0.012, lon: 138.01, label: `p${i}`}));
  places.push({lat: 35.1, lon: 138.1, label: '下'}, {lat: 35.1, lon: 138.1 + 1.6 * r * px, label: '上'});
  const opts: GeoMapOpts = {places, bounds: BOUNDS, labels: 'list'};
  assert.equal((await run(opts, SLIDE)).band.markers[9]!.number, false);
  await builds(opts, SLIDE, 'canvas-hidden');
});

test('a line that crosses the map with every point outside it is drawn, not a swap error (m4)', async () => {
  // open sea; swapped, the first point would lie inside the range
  const places = [{lat: -36, lon: -20, label: 'A'}, {lat: -34, lon: -18, label: 'B'}];
  const outlines = [[[-35, -19], [-3, -51]] as const];
  assert.deepEqual(geoMapIssues({places, outlines}), []);
  const {band, verdict} = await run({places, outlines, source: '架空'});
  assert.equal(band.outlines.length, 1);
  assert.ok(!rules(verdict).includes('geo-map-outline-outside'));
});

test('bounds that read the long way round hint at the swap; one warning per lower marker (n1, n5)', async () => {
  assert.throws(() => geoMap({places: [{lat: 0, lon: 175, label: 'A'}], bounds: {west: -170, south: -1, east: 170, north: 1}}), /west と east を取り違えていないか/);
  const {verdict} = await run({places: ['A', 'B', 'C'].map(label => ({lat: 35.1, lon: 138.1, label}))});
  assert.equal(rules(verdict).filter(r => r === 'geo-map-markers-overlap').length, 2);
});

// review round 2 (docs/reviews/pr685-round2.md)
test('canvas: the map shrinks by the overflow until the band fits, a written height to the budget exactly', async () => {
  for (const height of [640, 660]) {
    const {band, verdict, laidOut} = await run({places: DENSE}, {canvas: {width: 1280, height, minText: 24, fit: 'content'}});
    assert.ok(band.listed.length > 0);
    assert.ok(!verdict.findings.some(f => f.rule === 'slide-canvas-overflow'), `${height}`);
    assert.ok(band.y + band.h + laidOut.padY <= height + 0.5);
  }
  const {band, laidOut} = await run({places: DENSE, height: 300}, {canvas: {width: 1280, height: 680, minText: 24, fit: 'content'}});
  assert.ok(Math.abs(band.y + band.h + laidOut.padY - 680) <= 0.5, `${band.y + band.h + laidOut.padY}`);
});

test('a correct far outline in a bundle that crosses the map is not a swap error; lon 180 is inside bounds from −180', () => {
  const places = [{lat: 10, lon: -30, label: 'A'}, {lat: 10.5, lon: -29.5, label: 'B'}];
  assert.deepEqual(geoMapIssues({places, outlines: [[[-30.2, 10.2], [-29.3, 10.3]], [[9.8, -29.9], [10.6, -29.6]]]}), []);
  assert.deepEqual(geoMapIssues({places: [{lat: 0, lon: 180, label: 'A'}], bounds: {west: -180, south: -1, east: -170, north: 1}}), []);
});
