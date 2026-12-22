// routeStrip() (ADR 0125 U1): times, checks, lengths to scale with the thin padding, the shared scale, side by side or stacked,
// the canvas budget, the findings, English, the PowerPoint shapes and the description.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {areas, box, checkDiagram, closeMeasurer, diagram, renderDiagram, routeStrip, row} from '../lib/dsl.ts';
import {formatDuration, parseClock} from '../lib/clock.ts';
import {routeStripIssues} from '../lib/dsl/route-strip.ts';
import {renderRouteStrip} from '../lib/emit-route-strip.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {fitScale, layoutRouteStrip, routeStripTexts} from '../lib/route-strip.ts';
import {ROLES} from '../lib/tokens.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
import type {LaidOutRouteStrip, RouteStripInput} from '../lib/types/route-strip.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

type Opts = Parameters<typeof routeStrip>[1];
const run = async (strips: readonly RouteStripInput[], opts: Opts = {}, d: Omit<DiagramOpts, 'fill'> = {}) => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: '道のり', ...d}).add(routeStrip(strips, opts)));
  return {band: laidOut.laidOut.find(b => b.type === 'routeStrip') as LaidOutRouteStrip, verdict, laidOut};
};
const rules = (v: {findings: {rule: string}[]}, prefix = 'route-strip') => v.findings.filter(f => f.rule.startsWith(prefix)).map(f => f.rule);

// The background example of the ADR (its numbers are checked: k = 480 / 490, the 30-minute travel needs 38px).
const BACKGROUND: RouteStripInput = {title: '行き', leg: '車', stops: [
  {at: '8:30', label: '駅前'},
  {at: '10:50', until: '11:30', label: '展望台', note: '散歩'},
  {at: '12:00', until: '15:30', label: '植物園', note: '昼食'},
  {at: '16:40', label: '宿'},
]};
const BACK: RouteStripInput = {title: '帰り', leg: '車', stops: [
  {at: '9:20', label: '宿'},
  {at: '10:05', until: '11:45', label: '湖畔の公園', note: 'ボート'},
  {at: '13:10', label: '駅前'},
]};
const ROUTE = (n: number, label = (i: number) => `地点${i + 1}`): RouteStripInput => ({title: `巡回${n}`, leg: '車', stops: Array.from({length: n}, (_, i) =>
  i % 2 ? {at: `${9 + i}:05`, until: `${9 + i}:35`, label: label(i), note: '点検'} : {at: `${9 + i}:15`, label: label(i)})});

test('parseClock reads H:MM and HH:MM up to 47:59; formatDuration writes ja and en', () => {
  for (const [t, m] of [['8:30', 510], ['08:30', 510], ['0:00', 0], ['47:59', 2879], ['25:10', 1510]] as const) assert.equal(parseClock(t), m, t);
  for (const t of ['24:60', '8:3', '48:00', '8時30分', ' 8:30', '', '8:30 ', 830]) assert.equal(parseClock(t), undefined, String(t));
  assert.deepEqual([0, 40, 60, 140, 180].map(m => formatDuration(m, 'ja')), ['', '40分', '1時間', '2時間20分', '3時間']);
  assert.deepEqual([0, 40, 60, 140, 180].map(m => formatDuration(m, 'en')), ['', '40 min', '1 h', '2 h 20 min', '3 h']);
});

test('errors are thrown with their place and time; the overnight reversal says to add 24', () => {
  const stops = (...s: RouteStripInput['stops']) => [{stops: s}];
  const cases: [RouteStripInput[], RegExp][] = [
    [stops({at: '9:10', label: 'A'}, {at: '10:4', label: 'B'}), /^routeStrip\(\): strips\[0\]\.stops\[1\]\.at: '10:4' は時刻ではない。'10:40' のように H:MM で書く\(0:00〜47:59\)$/],
    [stops({at: '9:10', label: 'A'}, {at: '10:15', until: '10:45', label: 'B'}, {at: '10:40', label: 'C'}), /^routeStrip\(\): strips\[0\]\.stops\[2\]\.at: '10:40' が前の場所の発った時刻 '10:45' より早い。時刻を見直すか、場所の順を入れ替える$/],
    [stops({at: '23:30', label: 'A'}, {at: '0:40', label: 'B'}), /strips\[0\]\.stops\[1\]\.at: '0:40' が前の場所の発った時刻 '23:30' より早い。.*夜をまたぐなら '24:40' のように 24 を足して書く$/],
    [stops({at: '9:10', label: 'A'}, {at: '10:55', until: '10:25', label: 'B'}), /stops\[1\]\.until: until '10:25' が at '10:55' より早い。2 つを入れ替える$/],
    [stops({at: '9:10', label: 'A'}, {at: '10:55', until: '10:55', label: 'B'}), /stops\[1\]\.until: until が at と同じ。通過なら until を消す$/],
    [stops({at: '9:10', label: 'A'}, {at: '9:10', label: 'B'}), /strips\[0\]\.stops: 出発と到着が同じ時刻\(9:10\)。時刻を見直す$/],
    [stops({at: '9:10', label: 'A'}, {at: '9:40', label: 'B', leg: '車'}), /stops\[1\]\.leg: 最後の場所の後に移動は無い。leg を消す$/],
    [stops({at: '9:10', label: 'A', tone: 'danger'}, {at: '9:40', label: 'B'}), /stops\[0\]\.tone: tone は滞在\(until のある場所\)の帯の色。通過の点には書けない$/],
    [stops({at: '9:10', label: 'A'}), /strips\[0\]\.stops: stops は 2〜12 か所\(1 か所ある\)/],
    [[0, 1, 2, 3].map(() => ({stops: [{at: '9:10', label: 'A'}, {at: '9:40', label: 'B'}]})), /strips: strips は 1〜3 本\(4 本ある\)/],
    [stops({at: '9:10', label: 'あ'.repeat(31)}, {at: '9:40', label: 'B'}), /stops\[0\]\.label: 30 字まで\(31 字ある\)/],
  ];
  for (const [input, message] of cases) assert.throws(() => routeStrip(input), (e: Error) => message.test(e.message));
  for (const height of [0, -1, 3000]) assert.throws(() => routeStrip(stops({at: '9:10', label: 'A'}, {at: '9:40', label: 'B'}), {height}), /routeStrip\(\): height: height は 120〜2000 の数で書く\(比例の部分の長さ、px\)$/);
  // a 0-minute travel (next door, rounded to the minute) and an overnight route written past 24 are fine
  assert.deepEqual(routeStripIssues({strips: stops({at: '9:10', label: 'A'}, {at: '9:10', until: '9:40', label: 'B'}, {at: '9:40', label: 'C'})}), []);
  assert.deepEqual(routeStripIssues({strips: stops({at: '23:30', label: 'A'}, {at: '24:40', label: 'B'}, {at: '25:10', label: 'C'})}), []);
});

test('the background example: every part is drawn to scale (k = 480 / 490); only the 30-minute travel gets a thin line', async () => {
  const {band, verdict} = await run([BACKGROUND]);
  assert.ok(Math.abs(band.k - 480 / 490) < 1e-9, String(band.k));
  const [strip] = band.strips;
  for (const s of strip!.segments) assert.ok(Math.abs(s.prop - Math.max(s.kind === 'stay' ? 2 : 0, band.k * s.minutes)) <= 1, `${s.kind} ${s.minutes}: ${s.prop}`);
  const padded = strip!.segments.filter(s => s.pad > 0);
  assert.deepEqual(padded.map(s => [s.kind, s.minutes]), [['travel', 30]]);
  assert.equal(padded[0]!.len, 38, 'm = 4 + 20 + 4 + 10');
  assert.equal(band.pads.length, 1, 'no thin line where nothing was padded');
  assert.deepEqual(rules(verdict), ['route-strip-padded']);
  assert.match(verdict.findings.find(f => f.rule === 'route-strip-padded')!.message, /「展望台」→「植物園」の移動\(30分\)に 9px の余白を足した/);
  // the travel's words sit between the stay above and the next name, g = 4 from it (read from the layout, not the check rects)
  const travel = padded[0]!, next = strip!.stops[2]!;
  assert.ok(travel.legBox!.y + travel.legBox!.h <= next.labelTop - 4 + 0.01, `${travel.legBox!.y + travel.legBox!.h} > ${next.labelTop - 4}`);
  assert.ok(travel.legBox!.y >= travel.y + 4 - 0.01);
  assert.deepEqual(verdict.problems, []);
  // the durations are worked out from the times
  const words = band.texts.map(t => t.text);
  for (const w of ['車 2時間20分', '40分：散歩', '車 30分', '3時間30分：昼食', '車 1時間10分']) assert.ok(words.includes(w), w);
  assert.ok(!words.includes('11:30') && !words.includes('15:30'), 'the departure times are not drawn');
});

test('a short travel after a passing point with two lines of words, and three 0-minute travels in a row, draw without problems', async () => {
  const strip: RouteStripInput = {leg: '徒歩', stops: [
    {at: '9:10', label: '正門の受付', note: '入館証を受け取る'},
    {at: '9:20', label: '第二工場の組立ラインの見学通路', note: '説明を聞く'},
    {at: '9:30', until: '10:20', label: '検査室'},
    {at: '10:20', label: '倉庫'}, {at: '10:20', label: '出荷場'}, {at: '10:20', until: '11:05', label: '食堂'},
    {at: '11:50', label: '正門'},
  ]};
  for (const width of [440, 940]) {
    const {band, verdict} = await run([strip], {}, {width});
    assert.deepEqual(verdict.problems, [], `${width}: ${verdict.problems.join('\n')}`);
    const segs = band.strips[0]!.segments;
    // after a point, the words start g below the point's own words
    const first = segs[0]!, stop = band.strips[0]!.stops[0]!, words = band.boxes.find(b => b.label === '正門の受付')!;
    assert.equal(stop.labelTop, words.y);
    assert.ok(first.legBox!.y >= words.y + words.h + 4 - 0.01, `${width}: the travel's words clear the point's words`);
    assert.equal(segs.filter(s => s.kind === 'travel' && s.minutes === 0).length, 3);
    for (const s of segs.filter(s => s.minutes === 0)) assert.equal(s.prop, 0);
  }
});

test('one scale for strips of different lengths; side by side at 940, stacked at 440, three stacked at 940; the default and written heights', async () => {
  const side = await run([BACKGROUND, BACK]);
  assert.equal(side.band.side, true);
  assert.equal(side.band.strips[1]!.x - side.band.strips[0]!.x, 438 + 24);
  const prop = (b: LaidOutRouteStrip, i: number) => b.strips[i]!.segments.reduce((a, s) => a + (s.kind === 'stay' ? Math.max(2, b.k * s.minutes) : b.k * s.minutes), 0);
  assert.ok(Math.abs(prop(side.band, 0) - 480) <= 1, String(prop(side.band, 0)));
  for (const s of side.band.strips[1]!.segments) assert.ok(Math.abs(s.prop - Math.max(s.kind === 'stay' ? 2 : 0, side.band.k * s.minutes)) <= 1, 'the second strip on the same scale');
  assert.equal(side.band.strips[0]!.stops[0]!.y, side.band.strips[1]!.stops[0]!.y, 'side by side: the departures are level');
  const stacked = await run([BACKGROUND, BACK], {}, {width: 440});
  assert.equal(stacked.band.side, false);
  assert.ok(stacked.band.strips[1]!.stops[0]!.y > stacked.band.strips[0]!.stops.at(-1)!.y);
  assert.ok(Math.abs(prop(stacked.band, 0) - 360) <= 1, String(prop(stacked.band, 0)));
  assert.ok(Math.abs(stacked.band.k - 360 / 490) < 1e-9, 'stacked: one k too');
  const three = await run([BACKGROUND, BACK, BACK]);
  assert.equal(three.band.side, false, '3 strips at 940: 284px each is under 300');
  const written = await run([BACKGROUND, BACK], {height: 300});
  assert.ok(Math.abs(prop(written.band, 0) - 300) <= 1);
  for (const r of [side, stacked, three, written]) assert.deepEqual(r.verdict.problems, []);
});

const canvasRun = (strips: readonly RouteStripInput[], canvas: {width: number; height: number; minText: number}, opts: Opts = {}) =>
  run(strips, opts, {canvas: {...canvas, fit: 'content'}});
const overflow = (v: {findings: {rule: string}[]}) => v.findings.filter(f => f.rule === 'slide-canvas-overflow').length;

test('canvas: a short strip and a long one side by side both fit, at the k the budget gives', async () => {
  // 90 minutes, seven points: Σm is about 70% of what the canvas leaves the strip
  const times = ['9:05', '9:20', '9:35', '9:50', '10:05', '10:20', '10:35'];
  const short: RouteStripInput = {title: '短い道', leg: '徒歩', stops: ['受付', '講義室', '実験室', '図書室', '中庭', '食堂', '出口'].map((label, i) => ({at: times[i]!, label}))};
  const long: RouteStripInput = {title: '長い道', leg: '車', stops: [{at: '9:00', label: '車庫'}, {at: '10:10', until: '16:10', label: '現場', note: '作業'}, {at: '17:00', label: '車庫'}]};
  const canvas = {width: 1280, height: 560, minText: 14};
  const {band, verdict, laidOut} = await canvasRun([short, long], canvas);
  assert.equal(band.side, true);
  // Σm of the short strip, from the layout: about 70% of what the canvas leaves it
  const sumM = band.strips[0]!.segments.reduce((a, s) => a + s.min, 0);
  // both strips end in a ring with one line of words, so they have the same fixed part: the long strip fills the budget, and its line
  // is what the canvas leaves either strip
  const budget = band.strips[1]!.segments.reduce((a, s) => a + s.len, 0);
  assert.ok(sumM > 0.6 * budget && sumM < 0.8 * budget, `${sumM} of ${budget}`);
  assert.equal(overflow(verdict), 0);
  assert.ok(band.y + band.h + laidOut.padY <= canvas.height + 0.5, 'both fit');
  // the k is the one the side-by-side budget gives (the longer strip limits it): k_fit, between k_floor and H*/T_max
  const kTarget = 480 / 480;
  assert.ok(band.k < kTarget && band.k > kTarget / 4, String(band.k));
  // the longer strip's lengths fill the budget exactly: k solves Σ max(k·t, m) = budget for it
  assert.ok(Math.abs(band.y + band.h + laidOut.padY - canvas.height) < 0.5, String(band.y + band.h + laidOut.padY));
  // and it is the budget that sets k: a canvas 40px shorter gives a smaller k that still fills it
  const lower = await canvasRun([short, long], {...canvas, height: canvas.height - 40});
  assert.ok(lower.band.k < band.k, `${lower.band.k} < ${band.k}`);
  assert.ok(Math.abs(lower.band.y + lower.band.h + lower.laidOut.padY - (canvas.height - 40)) < 0.5);
  assert.deepEqual(verdict.problems, []);
});

test('canvas: k is continuous where the minimum lengths meet the budget; the overflow warning agrees with core', async () => {
  // six points, five travels of 90 minutes each needing 48px: k1 = 48 / 90 lies between k_floor and H*/T_max, and the five segments
  // that leave the minimum together make the change in k over 4px small (4 / 450 px per minute)
  const strip: RouteStripInput = {leg: '車', stops: ['甲', '乙', '丙', '丁', '戊', '己'].map((label, i) => ({at: `${9 + Math.floor(i * 1.5)}:${i % 2 ? '30' : '00'}`, label}))};
  const probe = await canvasRun([strip], {width: 1280, height: 4000, minText: 14});
  const segs = probe.band.strips[0]!.segments, kTarget = 480 / 450;
  const k1 = Math.min(...segs.filter(s => s.minutes > 0).map(s => s.min / s.minutes));
  assert.ok(kTarget / 4 < k1 && k1 < kTarget, `k_floor ${kTarget / 4} < k1 ${k1} < ${kTarget}`);
  // the band's height at k1: its fixed part plus Σm (every segment is at its minimum there)
  const fixed = probe.band.h - segs.reduce((a, s) => a + s.len, 0), sumM = segs.reduce((a, s) => a + s.min, 0);
  const meet = probe.band.y + fixed + sumM + probe.laidOut.padY;
  const below = await canvasRun([strip], {width: 1280, height: Math.round(meet) - 2, minText: 14});
  const above = await canvasRun([strip], {width: 1280, height: Math.round(meet) + 2, minText: 14});
  assert.ok(Math.abs(below.band.k - above.band.k) / above.band.k < 0.01, `${below.band.k} vs ${above.band.k}`);
  assert.equal(overflow(below.verdict), 1);
  assert.equal(overflow(above.verdict), 0);
});

test('canvas: headings of different heights side by side both fit; a slide puts two side by side, a tall canvas stacks; sizes follow the canvas scale', async () => {
  const wrapped = {...BACK, sub: '湖のほとりの公園でボートに乗り、昼前に駅へ戻る道'};
  const two = await canvasRun([BACKGROUND, wrapped], {width: 1280, height: 720, minText: 24});
  assert.equal(two.band.side, true);
  assert.equal(overflow(two.verdict), 0);
  assert.ok(two.band.y + two.band.h + two.laidOut.padY <= 720.5);
  const scale = two.band.scale;
  assert.ok(scale > 1, String(scale));
  assert.ok(Math.abs(two.band.bars[0]!.w - 16 * scale) < 1e-9 && Math.abs(two.band.rings[0]!.r - 7 * scale) < 1e-9);
  const tall = await canvasRun([BACKGROUND, BACK], {width: 720, height: 1280, minText: 24});
  assert.equal(tall.band.side, false);
  assert.equal(overflow(tall.verdict), 0);
  assert.ok(tall.band.y + tall.band.h + tall.laidOut.padY <= 1280.5);
  for (const r of [two, tall]) assert.deepEqual(r.verdict.problems, []);
  // over the budget (12 places x 3 strips, stacked): drawn, with one overflow warning
  const many = await canvasRun([ROUTE(12), ROUTE(12), ROUTE(12)], {width: 1280, height: 720, minText: 24});
  assert.equal(overflow(many.verdict), 1);
  assert.equal(many.verdict.findings.find(f => f.rule === 'slide-canvas-overflow')!.severity, 'warn');
  assert.equal(many.band.strips.length, 3);
});

test('no overlaps: the background, two strips, twelve places and 30-character names, at 440 and 940, light, dark and transparent', async () => {
  const long = ROUTE(5, i => `${'長い名前の場所'.repeat(4)}${i}`.slice(0, 30));
  const inputs = [[BACKGROUND], [BACKGROUND, BACK], [ROUTE(12)], [long]];
  for (const strips of inputs) for (const width of [440, 940]) for (const look of [{}, {appearance: 'dark' as const}, {transparent: true}]) {
    const {verdict} = await run(strips, {}, {width, ...look});
    assert.deepEqual(verdict.problems, [], `${strips.length} strips at ${width} ${JSON.stringify(look)}: ${verdict.problems.join('\n')}`);
  }
});

test('a travel whose words wrap to two lines still fits', async () => {
  const strip: RouteStripInput = {stops: [{at: '6:10', label: '出発地', leg: '徒歩とバスと電車'}, {at: '16:40', until: '17:20', label: '到着地'}, {at: '17:50', label: '宿'}]};
  const {band, verdict} = await run([strip], {}, {width: 240});
  assert.equal(band.strips[0]!.segments[0]!.legBox!.h, 40, 'two lines');
  assert.deepEqual(verdict.problems, []);
});

test('findings: distorted, narrow and unexplained warn, and accept takes them; findings of a strip in areas() and in a row() are reported', async () => {
  const shortStops: RouteStripInput = {title: '巡回', stops: [
    {at: '9:00', label: '倉庫'}, {at: '9:02', label: '一番'}, {at: '9:04', label: '二番'}, {at: '9:06', label: '三番'}, {at: '17:00', label: '倉庫'},
  ]};
  const d = await run([shortStops], {height: 120});
  assert.ok(rules(d.verdict).includes('route-strip-distorted'));
  assert.match(d.verdict.findings.find(f => f.rule === 'route-strip-distorted')!.message, /^routeStrip: 「巡回」の線の \d+% が時間を表さない余白/);
  const narrow = await run([BACKGROUND], {}, {width: 280});
  assert.ok(rules(narrow.verdict).includes('route-strip-narrow'));
  const quiet = await run([BACKGROUND], {legend: false});
  assert.ok(rules(quiet.verdict).includes('route-strip-unexplained'));
  assert.ok(!quiet.band.texts.some(t => t.text.startsWith('縦の長さ')));
  for (const [r, rule] of [[d, 'route-strip-distorted'], [narrow, 'route-strip-narrow'], [quiet, 'route-strip-unexplained']] as const) {
    assert.equal(r.verdict.findings.find(f => f.rule === rule)!.severity, 'warn');
    assert.ok(r.verdict.warnings.some(w => w.includes(rule)));
  }
  const accepted = await run([BACKGROUND], {legend: false}, {accept: {'route-strip-unexplained': '本文で説明している'}});
  assert.equal(accepted.verdict.findings.find(f => f.rule === 'route-strip-unexplained')!.accepted, '本文で説明している');
  assert.ok(!accepted.verdict.warnings.some(w => w.includes('route-strip-unexplained')));
  // nested: the band is placed at the top level, so its findings are read there; a narrow cell's width is env.w
  const inArea = await checkDiagram(diagram({theme: 'blue', title: '道のり', width: 520}).add(areas('a b', {a: box({title: '説明'}), b: routeStrip([BACKGROUND])})));
  assert.ok(rules(inArea.verdict).includes('route-strip-narrow'), rules(inArea.verdict).join());
  assert.ok(rules(inArea.verdict).includes('route-strip-padded'));
  const inRow = await checkDiagram(diagram({theme: 'blue', title: '道のり'}).add(row([box({title: '説明'}), routeStrip([BACKGROUND], {legend: false})])));
  assert.ok(rules(inRow.verdict).includes('route-strip-unexplained'), rules(inRow.verdict).join());
});

test("lang: 'en' writes the durations, the note and the description in English; the times as written", async () => {
  const night: RouteStripInput = {title: 'Night', leg: 'car', stops: [{at: '22:40', label: 'Depot'}, {at: '23:55', until: '24:35', label: 'Port', note: 'unload'}, {at: '25:10', label: 'Depot'}]};
  const {band, verdict} = await run([night], {lang: 'en'});
  const words = band.texts.map(t => t.text);
  for (const w of ['car 1 h 15 min', '40 min: unload', 'car 35 min', '23:55', '25:10']) assert.ok(words.includes(w), w);
  assert.ok(words.some(w => w.startsWith('Length is proportional to time. Thick bar = stay, dotted line = travel.')), words.join('|'));
  assert.deepEqual(verdict.problems, []);
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 'Route'}).add(routeStrip([night], {lang: 'en'})), {name: 'route', budget: 'cacheOnly'});
  assert.match(svg, /<desc[^>]*>[^<]*Night: 22:40 Depot → car 1 h 15 min → 23:55 Port \(40 min\) → car 35 min → 25:10 Depot/);
});

test('describe: the SVG desc has the places and the durations', async () => {
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: '道のり'}).add(routeStrip([BACKGROUND, BACK])), {name: 'route', budget: 'cacheOnly'});
  assert.match(svg, /<desc[^>]*>[^<]*行き: 8:30 駅前 → 車 2時間20分 → 10:50 展望台\(40分\) → 車 30分 → 12:00 植物園\(3時間30分\) → 車 1時間10分 → 16:40 宿。帰り: 9:20 宿 → 車 45分/);
});

test('the note under the figure leaves out the stay and the thin line when there are none', async () => {
  const points: RouteStripInput = {stops: [{at: '9:10', label: 'A'}, {at: '11:40', label: 'B'}]};
  const {band} = await run([points]);
  assert.ok(band.texts.some(t => t.text === '縦の長さは時間に比例。点線=移動'), band.texts.map(t => t.text).join('|'));
  const roles = routeStripTexts(routeStrip([points]), ROLES).map(t => t[0]);
  assert.ok(roles.includes('縦の長さは時間に比例。点線=移動。細い線は文字のための余白で、時間を表さない'), 'the longer note is measured too');
});

test('PowerPoint: shapes, not a picture; dotted lines are sysDot; the line ends glue as D10 lists, light and dark', async () => {
  const slideOf = async (strips: readonly RouteStripInput[], d: Omit<DiagramOpts, 'fill'> = {}) => {
    const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: '道のり', ...d}).add(routeStrip(strips)));
    return unzipEntry(Buffer.from(emitPptx(laidOut, {rasterFonts: []})), 'ppt/slides/slide1.xml').toString();
  };
  // connectors in drawing order (the thin lines first, then the dotted ones), with which ends are glued
  const ends = (xml: string) => [...xml.matchAll(/<p:cxnSp>([\s\S]*?)<\/p:cxnSp>/g)].map(m => `${m[1]!.includes('sysDot') ? 'dot' : 'thin'}:${m[1]!.includes('<a:stCxn') ? 'S' : '-'}${m[1]!.includes('<a:endCxn') ? 'E' : '-'}`);
  for (const look of [{}, {appearance: 'dark' as const}]) {
    const xml = await slideOf([BACKGROUND], look);
    assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0, 'no picture');
    assert.match(xml, /<a:prstDash val="sysDot"\/>/);
    // 8:30 ring → stay: both ends; the padded 30-minute travel: the dots' top end and the thin line's bottom end; stay → ring: both ends
    assert.deepEqual(ends(xml), ['thin:-E', 'dot:SE', 'dot:S-', 'dot:SE']);
    assert.match(xml, /<a:t>展望台<\/a:t>/);
  }
  const dark = await slideOf([BACKGROUND], {appearance: 'dark'});
  assert.match(dark, /<a:prstGeom prst="ellipse"|<a:custGeom/);
  assert.match(dark, /<a:solidFill><a:srgbClr val="1B1A17"\/>/i, 'the ring is filled with the dark page colour');
  // a padded stay, then a padded travel: neither end of the dotted line is glued; a 0-minute travel (thin line only) is glued at both ends
  const tight: RouteStripInput = {leg: '徒歩', stops: [{at: '9:10', label: '受付'}, {at: '9:30', until: '9:32', label: '講義室', note: '説明'}, {at: '9:40', label: '出口'}, {at: '9:40', label: '駐車場'}, {at: '17:10', label: '駅'}]};
  const t = ends(await slideOf([tight], {}));
  // thin lines: the travel after the ring (bottom), the stay (top), the travel after the stay (bottom), the 0-minute travel (both)
  assert.deepEqual(t.filter(x => x.startsWith('thin')), ['thin:-E', 'thin:S-', 'thin:-E', 'thin:SE']);
  assert.ok(t.includes('dot:--'), t.join());
});

test('renderRouteStrip writes only top-level rects, circles, lines and texts', async () => {
  const {band} = await run([BACKGROUND, BACK]);
  const svg = renderRouteStrip(band, 'blue');
  assert.deepEqual([...new Set([...svg.matchAll(/<(\w+)/g)].map(m => m[1]))].sort(), ['circle', 'line', 'rect', 'text']);
  assert.doesNotMatch(svg, /dominant-baseline|transform|opacity|font-family/);
  assert.match(svg, /stroke-dasharray="0 6" stroke-linecap="round"/);
});

test('layoutRouteStrip and fitScale: the budget solve is exact on the broken line', () => {
  // Σ max(k·t, m) with breakpoints 1 (t 10, m 10) and 2 (t 10, m 20): at k = 1.5 the sum is 15 + 20 = 35
  const segs = [{t: 10, m: 10}, {t: 10, m: 20}];
  assert.equal(fitScale(segs, 35), 1.5);
  assert.equal(fitScale(segs, 20), 1, 'below Σm the first breakpoint (no jump to 0)');
  assert.equal(fitScale([...segs, {t: 0, m: 5}], 45), 2, 'a 0-minute segment has no breakpoint');
  const widthOf = (a: string, size: number) => [...a].length * size * 0.6;
  const data = routeStrip([BACKGROUND]);
  const {laid, h} = layoutRouteStrip(data, {x: 20, y: 20, w: 900, widthOf, roles: ROLES, theme: 'blue', tones: undefined as never, wrap: 'phrase'});
  assert.equal(laid.h, h);
  assert.ok(Math.abs(laid.k - 480 / 490) < 1e-9);
});

// #675 review M1, m1, m3: a small k (a long strip) and a stay at the start.
test('a travel that takes time always shows dots, and no thin line starts at a ring or hides inside a mark', async () => {
  // 23 hours on 480px: k = 0.348, so the first 20-minute travel's k·t (7px) is all inside the ring it leaves
  const night: RouteStripInput = {title: '夜の巡回', leg: '徒歩', stops: [{at: '18:00', label: '詰所'}, {at: '18:20', until: '19:00', label: '東門'}, {at: '40:20', label: '西門'}, {at: '41:00', label: '詰所'}]};
  // a 46-minute travel whose thin line would be shorter than the dot it ends on
  const hidden: RouteStripInput = {title: '昼', stops: [{at: '8:00', label: 'A'}, {at: '8:46', label: 'B'}, {at: '16:10', label: 'C'}]};
  for (const strip of [night, hidden]) {
    const {band, verdict} = await run([strip]);
    assert.deepEqual(verdict.problems, []);
    const marks = [...band.rings, ...band.dots];
    for (const seg of band.strips[0]!.segments.filter(s => s.kind === 'travel' && s.minutes > 0)) {
      assert.ok(band.travels.some(t => t.y1 >= seg.y && t.y2 <= seg.y + seg.len && t.y2 - t.y1 >= 3 - 1e-9), `${strip.title}: dots for the travel at ${seg.y}`);
    }
    for (const p of band.pads) {
      assert.ok(p.y2 - p.y1 >= 2, `${strip.title}: a thin line ${p.y1}..${p.y2}`);
      assert.ok(!marks.some(c => Math.abs(p.y1 - (c.cy + c.r)) < 0.01), `${strip.title}: a thin line starts at a mark's outline (${p.y1})`);
    }
    if (band.pads.length === 0) assert.deepEqual(band.notes.filter(n => n.rule === 'route-strip-padded'), []);
  }
  assert.ok((await run([night])).band.k < 0.36);
  // PowerPoint: the thin line under the first travel glues only at its lower end, the dots only to the ring above (D10)
  const xml = unzipEntry(Buffer.from(emitPptx((await run([night])).laidOut, {rasterFonts: []})), 'ppt/slides/slide1.xml').toString();
  const cxn = [...xml.matchAll(/<p:cxnSp>([\s\S]*?)<\/p:cxnSp>/g)].map(m => `${m[1]!.includes('sysDot') ? 'dot' : 'thin'}:${m[1]!.includes('<a:stCxn') ? 'S' : '-'}${m[1]!.includes('<a:endCxn') ? 'E' : '-'}`);
  assert.equal(cxn[0], 'thin:-E', cxn.join(' '));
  assert.ok(cxn.includes('dot:S-'), cxn.join(' '));
  assert.deepEqual((await run([hidden])).band.pads, [], 'the hidden thin line is not drawn and not reported');
});

test('a short stay before a point keeps its bar to scale, with its thin line (#675 review round 2 M1)', async () => {
  // 29 and 31 minutes (33 would leave under 2px of thin line, which D4 5 lets the bar take)
  for (const until of ['8:59', '9:01']) {
    const strip: RouteStripInput = {title: '寄り道', stops: [{at: '8:00', label: 'A'}, {at: '8:30', until, label: 'B'}, {at: '9:30', label: 'C'}, {at: '16:10', label: 'D'}]};
    const {band} = await run([strip]);
    const t = (parseClock(until)! - parseClock('8:30')!);
    assert.ok(Math.abs(band.bars[0]!.h - band.k * t) < 0.01, `${until}: bar ${band.bars[0]!.h} vs ${band.k * t}`);
    assert.ok(band.pads.some(p => Math.abs(p.y1 - (band.bars[0]!.y + band.bars[0]!.h)) < 0.01), `${until}: the thin line under the bar`);
  }
});

test('a strip may start and end with a stay; stay colours follow tone, light and dark', async () => {
  const strip: RouteStripInput = {title: '工房', stops: [{at: '9:05', until: '10:15', label: '受付', tone: 'muted'}, {at: '10:40', until: '12:20', label: '作業場', tone: 'danger', note: '火気'}, {at: '12:35', until: '13:25', label: '食堂'}]};
  const {band, verdict} = await run([strip]);
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(band.rings, [], 'no ring when the ends are stays');
  assert.equal(band.bars.length, 3);
  assert.equal(band.strips[0]!.stops[0]!.y, band.bars[0]!.y, 'the first stay starts where the strip starts');
  assert.deepEqual([...band.tones].sort(), ['accent', 'danger', 'muted']);
  for (const [look, pal] of [[{}, {danger: '#b91c1c', muted: '#6f6659', accent: '#1d5fa8'}], [{appearance: 'dark' as const}, {danger: '#f05252', muted: '#a79e8e', accent: '#7ab2ee'}]] as const) {
    const {svg} = await renderDiagram(diagram({theme: 'blue', title: '工房', ...look}).add(routeStrip([strip])), {name: 'route', budget: 'cacheOnly'});
    const fills = [...svg.matchAll(/<rect class="route-strip"[^>]* fill="([^"]+)"/g)].map(m => m[1]!.toLowerCase());
    assert.equal(fills.length, 3);
    assert.equal(fills[0], pal.muted);
    assert.equal(fills[1], pal.danger);
    assert.equal(fills[2], pal.accent);
  }
});

test('the overnight hint is left out when adding 24 hours would still be early', () => {
  const msgs = (a: string, b: string) => routeStripIssues({strips: [{stops: [{at: '23:10', until: a, label: 'A'}, {at: b, label: 'B'}]}]}).map(i => i.message);
  assert.ok(msgs('25:00', '0:40').every(m => !/24 を足して/.test(m)), String(msgs('25:00', '0:40')));
  assert.equal(msgs('25:00', '0:40').length, 1, 'the reversal itself is still reported');
  assert.ok(msgs('23:50', '0:40').some(m => /'24:40' のように 24 を足して/.test(m)));
});
