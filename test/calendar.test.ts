// calendar() (ADR 0130 U1): dates and words, checks, the table's shape, the 4px grid at widths and canvases, bands over weeks and their
// tiers, what does not fit (numbers, 'ほか N 件', the list), days off, the rendered-SVG lint, findings, English, PowerPoint, description.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {areas, box, build, calendar, checkDiagram, closeMeasurer, diagram, renderDiagram} from '../lib/dsl.ts';
import {calendarDay, calendarHeading, calendarPeriod, cellLabel, isFirstOfMonth, isoDay, listDate, listRange, weekdayName, weekdayOf} from '../lib/calendar-axis.ts';
import {calendarTexts, layoutCalendar} from '../lib/calendar.ts';
import {splitAtoms} from '../lib/atoms.ts';
import {stampLineH} from '../lib/layout-util.ts';
import {NO_TONES, PALETTE, ROLES} from '../lib/tokens.ts';
import {calendarIssues} from '../lib/dsl/calendar.ts';
import {renderCalendar} from '../lib/emit-calendar.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
import type {CalendarOpts, LaidOutCalendar} from '../lib/types/calendar.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

type D = Omit<DiagramOpts, 'fill'>;
const run = async (opts: CalendarOpts, d: D = {}, before?: unknown) => {
  const fig = diagram({theme: 'blue', title: '日程', ...d});
  if (before) fig.add(before as never);
  const {laidOut, verdict} = await checkDiagram(fig.add(calendar(opts)));
  return {band: laidOut.laidOut.find(b => b.type === 'calendar') as LaidOutCalendar, verdict, laidOut};
};
const rules = (v: {findings: {rule: string}[]}) => v.findings.filter(f => f.rule.startsWith('calendar')).map(f => f.rule);
const words = (b: LaidOutCalendar) => b.texts.map(t => t.text);
const day = (s: string) => calendarDay(s)!;

// The background example of the ADR (D1).
const BACKGROUND: CalendarOpts = {from: '2031-04-01', to: '2031-04-21', weekStart: 'sun',
  events: [{on: '2031-04-03', label: '説明会'}, {on: '2031-04-03', label: '懇親会', tone: 'c2'}],
  off: [{on: '2031-04-09', label: '休館'}],
  spans: [{from: '2031-04-14', to: '2031-04-18', label: '合宿'}]};
// Three bands over one week and five events on a day.
const BUSY: CalendarOpts = {from: '2031-04-06', to: '2031-04-26',
  events: ['説明会', '懇親会', '見学会', '面談', '締め切り'].map(label => ({on: '2031-04-09', label})),
  spans: [{from: '2031-04-07', to: '2031-04-11', label: '合宿'}, {from: '2031-04-08', to: '2031-04-10', label: '研修', tone: 'c3'}, {from: '2031-04-09', to: '2031-04-15', label: '当番', tone: 'c5'}]};
// A band that starts on a day off and runs five cells, one chip tier: its name's centre and left end sit in the filled cell (D11, m1).
const OFF_START: CalendarOpts = {from: '2031-04-06', to: '2031-04-19', events: [{on: '2031-04-15', label: '面談'}],
  off: [{on: '2031-04-07', label: '休館'}], spans: [{from: '2031-04-07', to: '2031-04-11', label: '長い名前の集中講義の週'}]};

test('dates and words: weekdays, headings, cell numbers and list dates in ja and en, without Intl', () => {
  assert.equal(weekdayOf(0), 4, '1970-01-01 is a Thursday');
  assert.equal(weekdayOf(day('2031-04-01')), 2, '2031-04-01 is a Tuesday');
  assert.equal(weekdayOf(day('2032-02-29')), 0, '2032-02-29 is a Sunday');
  assert.equal(calendarDay('2031-04-31'), undefined);
  assert.equal(calendarDay('2031-4-3'), undefined);
  assert.equal(calendarDay('2031'), undefined);
  const [a, b, c, d] = ['2031-04-01', '2031-04-21', '2031-05-10', '2032-01-10'].map(day) as [number, number, number, number];
  assert.deepEqual([calendarHeading(a, b, 'ja'), calendarHeading(a, c, 'ja'), calendarHeading(day('2031-12-20'), d, 'ja')], ['2031年4月', '2031年4月〜5月', '2031年12月〜2032年1月']);
  assert.deepEqual([calendarHeading(a, b, 'en'), calendarHeading(a, c, 'en'), calendarHeading(day('2031-12-20'), d, 'en')], ['April 2031', 'April–May 2031', 'December 2031 – January 2032']);
  assert.deepEqual([cellLabel(day('2031-04-03'), false, 'ja'), cellLabel(day('2031-05-01'), true, 'ja'), cellLabel(day('2031-05-01'), true, 'en')], ['3', '5/1', 'May 1']);
  assert.deepEqual([listDate(day('2031-04-03'), 'ja'), listDate(day('2031-04-03'), 'en')], ['4/3(木)', 'Thu Apr 3']);
  assert.deepEqual([listRange(day('2031-04-14'), day('2031-04-18'), 'ja'), listRange(day('2031-04-14'), day('2031-04-18'), 'en')], ['4/14(月)〜4/18(金)', 'Mon Apr 14 – Fri Apr 18']);
  assert.equal(isoDay(day('2032-02-29')), '2032-02-29');
  assert.deepEqual([weekdayName(0, 'ja'), weekdayName(6, 'en')], ['日', 'Sat']);
  assert.deepEqual([isFirstOfMonth(day('2031-05-01')), isFirstOfMonth(day('2031-05-02'))], [true, false]);
  assert.deepEqual([calendarPeriod(a, b, 'ja'), calendarPeriod(day('2031-12-20'), d, 'ja'), calendarPeriod(a, b, 'en')], ['2031年4月1日〜4月21日', '2031年12月20日〜2032年1月10日', 'April 1, 2031 – April 21, 2031']);
  for (const f of ['lib/calendar.ts', 'lib/calendar-axis.ts', 'lib/bands/calendar.ts']) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /\bIntl\b|toLocale/, f);
});

test('errors are thrown with their place; the spec gets the same {path, message}', () => {
  const base = {from: '2031-04-01', to: '2031-04-21'};
  const cases: [CalendarOpts, RegExp][] = [
    [{...base, to: '2031-04-31'}, /^calendar\(\): to: '2031-04-31' は日付ではない。'2031-04-30' のように YYYY-MM-DD で書く$/],
    [{...base, from: '2031-4-3'}, /^calendar\(\): from: '2031-4-3' は日付ではない/],
    [{...base, from: '2031'}, /^calendar\(\): from: '2031' は日付ではない/],
    [{from: '2031-04-21', to: '2031-04-01'}, /^calendar\(\): to: to '2031-04-01' が from '2031-04-21' より前。2 つを入れ替える$/],
    [{from: '2031-01-01', to: '2031-04-30'}, /^calendar\(\): to: 期間が 120 日ある。93 日\(約 3 か月\)までにする。カレンダーを分ける$/],
    [{...base, events: [{on: '2031-05-02', label: 'x'}]}, /^calendar\(\): events\[0\]\.on: '2031-05-02' が期間\(2031-04-01〜2031-04-21\)の外。from \/ to を広げるか、この予定を外す$/],
    [{...base, spans: [{from: '2031-04-18', to: '2031-04-14', label: 'x'}]}, /^calendar\(\): spans\[0\]\.to: to '2031-04-14' が from '2031-04-18' より前/],
    [{...base, spans: [{from: '2031-05-01', to: '2031-05-03', label: 'x'}]}, /^calendar\(\): spans\[0\]: この帯\(2031-05-01〜2031-05-03\)は期間の外にある。from \/ to を広げるか、帯を外す$/],
    [{...base, off: [{on: '2031-04-09', from: '2031-04-09', to: '2031-04-10'} as never]}, /^calendar\(\): off\[0\]: 休みは on か、from と to の組で書く$/],
    [{...base, off: [{from: '2031-04-09'} as never]}, /off\[0\]: 休みは on か、from と to の組で書く/],
    [{...base, off: [{} as never]}, /off\[0\]: 休みは on か、from と to の組で書く/],
    [{...base, off: [{on: '2031-04-09'}, {on: '2031-04-10'}, {from: '2031-04-08', to: '2031-04-09'}]}, /^calendar\(\): off\[2\]: 2031-04-09 が off\[0\] と off\[2\] で休みになる。1 つにする$/],
    [{...base, off: [{on: '2031-04-30'}]}, /^calendar\(\): off\[0\]\.on: '2031-04-30' が期間\(2031-04-01〜2031-04-21\)の外。from \/ to を広げるか、この休みを外す$/],
    [{...base, off: [{from: '2031-05-01', to: '2031-05-03'}]}, /^calendar\(\): off\[0\]: この休み\(2031-05-01〜2031-05-03\)は期間の外にある。from \/ to を広げるか、休みを外す$/],
    [{...base, spans: [{from: '2031-04-03', to: '2031-04-04', label: ' '}]}, /^calendar\(\): spans\[0\]\.label: spans\[0\]\.label が空。帯の名前を書く$/],
    [{...base, off: [{on: '2031-04-03', label: ''}]}, /^calendar\(\): off\[0\]\.label: off\[0\]\.label が空。休みの名前を書く$/],
    [{...base, weekStart: 'tue' as never}, /weekStart: weekStart は 'sun' か 'mon'/],
    [{...base, labels: 'all' as never}, /labels: labels は 'auto' か 'list'/],
    [{...base, events: [{on: '2031-04-03', label: 'x', tone: 'blue' as never}]}, /events\[0\]\.tone: tone は plain・accent/],
    [{...base, events: [{on: '2031-04-03', label: 'a'}, {on: '2031-04-03', label: 'b'}, {on: '2031-04-03', label: '  '}]}, /^calendar\(\): events\[2\]\.label: events\[2\]\.label が空。予定の名前を書く$/],
    [{...base, maxPerDay: 7}, /maxPerDay: maxPerDay は 1〜6 の整数で書く/],
    [{...base, maxPerDay: 2.5}, /maxPerDay は 1〜6 の整数で書く/],
    [{...base, events: Array.from({length: 201}, () => ({on: '2031-04-03', label: 'x'}))}, /events: 予定は 200 件まで\(201 件ある\)/],
    [{...base, spans: [{from: '2031-04-03', to: '2031-04-04', label: 'x'.repeat(21)}]}, /spans\[0\]\.label: 20 字まで\(21 字ある\)/],
  ];
  for (const [opts, re] of cases) assert.throws(() => calendar(opts), {message: re}, JSON.stringify(opts).slice(0, 120));
  // a band and a day-off range that run past an end are cut there, not refused (D8)
  assert.doesNotThrow(() => calendar({...base, spans: [{from: '2031-03-28', to: '2031-04-02', label: '合宿'}], off: [{from: '2031-04-20', to: '2031-04-25'}]}));
  // a range off that runs far past the period is checked only inside it (the check stays quick for any input from JSON)
  const t0 = performance.now();
  assert.doesNotThrow(() => calendar({...base, off: [{from: '1000-01-01', to: '9999-12-31'}]}));
  assert.ok(performance.now() - t0 < 1000, 'no loop over the days outside the period (it took seconds)');
  // the checks read any shape and return their place, for the spec part
  assert.deepEqual(calendarIssues({from: '2031-04-01', to: '2031-04-21', events: [{on: 3, label: 'x'}]}), [{path: 'events[0].on', message: '3 は日付ではない。\'2031-04-30\' のように YYYY-MM-DD で書く'}]);
});

test('the table: weeks as rows from the week of from; cells outside the period are not drawn; 93 days stay within 15 rows', async () => {
  const {band, verdict} = await run(BACKGROUND);
  assert.equal(band.rowTops.length, 4, 'Apr 1 (Tue) to Apr 21 (Mon), weeks from Sunday: Mar 30, Apr 6, 13, 20');
  assert.equal(band.cw, 128);
  // row 0 has no numbers in the Sunday and Monday columns: the first number is '4/1' in the Tuesday column
  const nums = band.texts.filter(t => Math.abs(t.y - (band.rowTops[0]! + 4 + 10 + 0.375 * 14)) < 2);
  assert.deepEqual(nums.map(t => [t.text, (t.x - 4 - band.x) / band.cw]), [['4/1', 2], ['2', 3], ['3', 4], ['4', 5], ['5', 6]]);
  // no border runs left of the Tuesday column on the top edge
  assert.ok(!band.lines.some(l => l.y1 === band.rowTops[0] && l.y2 === l.y1 && l.x1 < band.x + 2 * band.cw));
  assert.deepEqual(verdict.problems, []);
  const mon = await run({...BACKGROUND, weekStart: 'mon'});
  assert.equal(mon.band.texts.find(t => t.text === '4/1')!.x, mon.band.x + mon.band.cw + 4, 'Tuesday is the second column from Monday');
  assert.equal(words(mon.band)[1], '月');
  const long = await run({from: '2031-04-05', to: '2031-07-06'});
  assert.equal(long.band.rowTops.length, 15, '93 days, both ends mid-week');
});

test('the month boundary is a step: the top edge right of the 1st, the bottom edge left of it, and the 1st\'s left edge; "5/1" / "May 1"', async () => {
  const {band} = await run({from: '2031-04-20', to: '2031-05-10'});
  // 2031-05-01 is a Thursday: row 1, column 4
  const x4 = band.x + 4 * band.cw, [t1, t2] = [band.rowTops[1]!, band.rowTops[2]!];
  assert.deepEqual(band.months, [
    {x1: x4, y1: t1, x2: band.x + 7 * band.cw, y2: t1},
    {x1: band.x, y1: t2, x2: x4, y2: t2},
    {x1: x4, y1: t1, x2: x4, y2: t2},
  ]);
  assert.ok(words(band).includes('5/1'));
  assert.ok(words((await run({from: '2031-04-20', to: '2031-05-10', lang: 'en'})).band).includes('May 1'));
  // the step only runs along drawn cells: from mid-week before the 1st, no thick line under the empty cells of the first row
  const mid = await run({from: '2031-04-29', to: '2031-05-08'});
  assert.ok(mid.band.months.every(l => l.y1 !== l.y2 || l.x1 >= mid.band.x + 2 * mid.band.cw), JSON.stringify(mid.band.months));
  // a 1st at the start of a week: one horizontal line, no vertical one
  const flat = await run({from: '2031-05-25', to: '2031-06-14'});
  assert.equal(flat.band.months.length, 1);
});

test('the 4px grid: cw 128 at 940 and 56 at 440; every rect and line on it, under a box, on canvases and at note 18', async () => {
  const grid = (svg: string) => {
    const off: string[] = [];
    for (const m of svg.matchAll(/<(rect|line)\b([^>]*)>/g)) for (const a of m[2]!.matchAll(/(?<![\w-])(x|y|x1|y1|x2|y2|width|height)="(-?[\d.]+)"/g)) if (+a[2]! % 4) off.push(`${m[1]} ${a[1]}=${a[2]}`);
    return off;
  };
  const above = box({title: '日程の説明', body: '春の日程。休館日と合宿の週がある'});
  const cases: [string, D, number | undefined, unknown][] = [
    ['940', {}, 128, undefined], ['440', {width: 440}, 56, undefined], ['box above', {}, 128, above],
    ['1280x720', {canvas: 'slide'}, undefined, undefined], ['1920x1080 minText 20', {canvas: {width: 1920, height: 1080, minText: 20}}, undefined, above],
    ['note 18', {canvas: {width: 1280, height: 1400, minText: 18}}, undefined, above],
  ];
  for (const [name, d, cw, before] of cases) {
    const {band, verdict, laidOut} = await run(BACKGROUND, d, before);
    if (cw) assert.equal(band.cw, cw, name);
    assert.equal(band.y % 4, 0, name);
    const svg = renderCalendar(band);
    assert.deepEqual(grid(svg), [], name);
    assert.deepEqual(verdict.problems, [], name);
    assert.ok(laidOut.laidOut.indexOf(band as never) >= 0);
  }
  // the returned height counts the step up to the grid: a box under the calendar starts below its list
  const fig = diagram({theme: 'blue', title: '日程'}).add(above).add(calendar({...BACKGROUND, labels: 'list'})).add(box({title: '下の箱'}));
  const {verdict} = await checkDiagram(fig);
  assert.deepEqual(verdict.problems, []);
});

test('bands: one piece in a week; across weeks a piece per week with marks and the name on each; tiers per week, at most 3', async () => {
  const one = await run(BACKGROUND);
  assert.equal(one.band.marks.length, 0);
  assert.equal(words(one.band).filter(w => w === '合宿').length, 1);
  const across = await run({...BACKGROUND, spans: [{from: '2031-04-17', to: '2031-04-23', label: '合宿'}], to: '2031-04-30'});
  assert.deepEqual(across.band.marks.map(m => m.dir), [1, -1]);
  assert.equal(words(across.band).filter(w => w === '合宿').length, 2);
  const three = await run({from: '2031-04-01', to: '2031-04-30', spans: [{from: '2031-04-10', to: '2031-04-24', label: '合宿'}]});
  assert.deepEqual(three.band.marks.map(m => m.dir).sort(), [-1, -1, 1, 1], 'the middle piece has both marks');
  const before = await run({from: '2031-04-01', to: '2031-04-21', spans: [{from: '2031-03-28', to: '2031-04-02', label: '合宿'}]});
  assert.deepEqual(before.band.marks.map(m => m.dir), [-1], 'a band from before the period starts with ◀');
  // three overlapping bands in one week: three tiers; the next week holds only one of them, so its own tier is the first
  const busy = await run(BUSY);
  const tierOf = (b: LaidOutCalendar, label: string) => b.texts.filter(t => t.text === label).map(t => Math.round((t.y - b.rowTops[0]!) % b.rowH));
  const [a, s, c] = ['合宿', '研修', '当番'].map(l => tierOf(busy.band, l)) as [number[], number[], number[]];
  assert.equal(new Set([a[0], s[0], c[0]]).size, 3, 'three tiers in the first week');
  assert.equal(c[1], a[0], 'the second week puts 当番 on its first tier');
  // five bands over one week: the tiers stop at three, the two left say 'ほか' on their days and are listed with their range
  const five = await run({from: '2031-04-06', to: '2031-04-19', spans: ['合宿', '研修', '当番', '面談', '準備'].map((label, i) => ({from: '2031-04-07', to: `2031-04-${String(9 + i).padStart(2, '0')}`, label}))});
  const rowH3 = 4 + 20 + 4 + (3 + 1) * 24;
  assert.equal(five.band.rowH, rowH3, 'three band tiers and one chip tier');
  assert.ok(words(five.band).some(w => /^ほか 2 件$/.test(w)));
  assert.ok(words(five.band).includes('4/7(月)〜4/9(水) 合宿') && words(five.band).includes('4/7(月)〜4/10(木) 研修'), words(five.band).join('|'));
  assert.ok(rules(five.verdict).includes('calendar-listed'));
  assert.deepEqual(five.verdict.problems, []);
});

test('what does not fit: over maxPerDay two chips and ほか 3 件; at 440 numbers and the list; labels: list; +N at 440', async () => {
  const day5: CalendarOpts = {from: '2031-04-06', to: '2031-04-19', events: ['説明会', '懇親会', '見学会', '面談', '締め切り'].map(label => ({on: '2031-04-09', label}))};
  const capped = await run(day5);
  assert.ok(words(capped.band).includes('ほか 3 件'));
  assert.ok(words(capped.band).includes('説明会') && words(capped.band).includes('懇親会') && !words(capped.band).includes('見学会'));
  assert.ok(words(capped.band).includes('4/9(水) 見学会'), 'the unwritten ones are listed with their date');
  assert.equal(capped.band.rowH, 4 + 20 + 4 + 3 * 24, 'three chip tiers, not five');
  const six = await run({...day5, maxPerDay: 6});
  assert.ok(!words(six.band).some(w => w.startsWith('ほか')));
  assert.ok(words(six.band).includes('締め切り'));
  const narrow = await run(BACKGROUND, {width: 440});
  assert.equal(narrow.band.cw, 56);
  assert.ok(words(narrow.band).includes('4/3(木) 説明会') && words(narrow.band).includes('4/3(木) 懇親会'));
  assert.ok(words(narrow.band).includes('休館'), 'the day off\'s name fits');
  assert.ok(words(narrow.band).includes('合宿'), 'the five-day band keeps its name');
  assert.ok(rules(narrow.verdict).includes('calendar-listed'));
  assert.equal(narrow.verdict.findings.find(f => f.rule === 'calendar-listed')!.severity, 'info');
  assert.deepEqual(narrow.verdict.problems, []);
  assert.ok(words((await run(day5, {width: 440})).band).includes('+3'));
  const list = await run({...BACKGROUND, labels: 'list'});
  assert.ok(!words(list.band).includes('説明会') && !words(list.band).includes('合宿') && !words(list.band).includes('休館'));
  assert.ok(words(list.band).includes('4/14(月)〜4/18(金) 合宿'));
  // the order of the list and the numbers: by date, then off, band, event
  const listed = list.band.texts.filter(t => /\d\/\d+\(/.test(t.text)).map(t => t.text);
  assert.deepEqual(listed, ['4/3(木) 説明会', '4/3(木) 懇親会', '4/9(水) 休館', '4/14(月)〜4/18(金) 合宿']);
  // the number in a cell (or band) is the number of its item in the list: every chip of a part holds the same number, in list order
  const inChip = (t: LaidOutCalendar['texts'][number]) => list.band.chips.some(c => c.part === t.part && t.x >= c.x && t.x <= c.x + c.w && t.y > c.y && t.y < c.y + c.h);
  const numbers = new Map<string, Set<string>>();
  for (const t of list.band.texts) if (t.part && /^\d+$/.test(t.text) && inChip(t)) numbers.set(t.part, (numbers.get(t.part) ?? new Set()).add(t.text));
  const order = list.band.texts.filter(t => /\d\/\d+\(/.test(t.text)).map(t => [...numbers.get(t.part!) ?? []]);
  assert.deepEqual(order, [['1'], ['2'], ['3'], ['4']]);
  assert.ok([...numbers.values()].every(v => v.size === 1));
  // labels: list with six events on a day packs the numbers side by side (how many fit a tier depends on the font, so only fewer tiers than chips)
  const packed = await run({...day5, events: [...day5.events!, {on: '2031-04-09', label: '片付け'}], maxPerDay: 6, labels: 'list'});
  assert.ok(packed.band.rowH < 4 + 20 + 4 + 6 * 24, String(packed.band.rowH));
  assert.ok((packed.band.rowH - 28) % 24 === 0);
  // a band whose name fits no piece gets the same number on every piece
  const tight = await run({from: '2031-04-01', to: '2031-04-21', spans: [{from: '2031-04-12', to: '2031-04-13', label: '長い名前の集中講義'}]}, {width: 440});
  assert.equal(words(tight.band).filter(w => w === '1').length, 3, 'two pieces and the list chip');
  // maxPerDay: 1 on a day off still shows its name
  const one = await run({...BACKGROUND, events: [{on: '2031-04-09', label: '片付け'}, {on: '2031-04-09', label: '点検'}], maxPerDay: 1});
  assert.ok(words(one.band).includes('休館') && words(one.band).includes('ほか 2 件'));
});

test('days off: a filled polygon, muted number, the name (default 休み / Off); a range is filled only inside the period', async () => {
  const {band} = await run({from: '2031-12-14', to: '2031-12-31', off: [{on: '2031-12-17'}, {from: '2031-12-29', to: '2032-01-03', label: '年末年始'}]});
  assert.equal(band.fills.length, 4);
  assert.ok(words(band).includes('休み'));
  const svg = renderCalendar(band);
  assert.equal((svg.match(/<polygon[^>]*fill="#[0-9a-f]+"\/>/gi) ?? []).length, 4);
  assert.doesNotMatch(svg, /<rect[^>]*width="128"/, 'no cell is a rect');
  assert.ok(words((await run({from: '2031-12-14', to: '2031-12-31', off: [{on: '2031-12-17'}], lang: 'en'})).band).includes('Off'));
});

test('rows: every week the same height, a multiple of 4, set by the busiest week', async () => {
  const {band} = await run(BUSY);
  assert.equal(band.rowH % 4, 0);
  assert.deepEqual(band.rowTops.map((t, i) => t - band.rowTops[0]! - i * band.rowH), [0, 0, 0]);
  assert.equal(band.rowH, 4 + 20 + 4 + (3 + 3) * 24, 'three band tiers and three chip tiers (two chips and ほか)');
});

test('build() (lint-svg --strict) passes: the background, busy and off-start examples at 440 and 940, light, dark and transparent', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendar-'));
  for (const [name, opts] of [['bg', BACKGROUND], ['busy', BUSY], ['off', OFF_START]] as const) for (const width of [440, 940]) for (const look of [{}, {appearance: 'dark' as const}, {transparent: true}]) {
    const file = path.join(dir, `${name}-${width}-${Object.keys(look).join('')}.svg`);
    await build(diagram({theme: 'blue', title: '日程', width, ...look}).add(calendar(opts)), file);
  }
  fs.rmSync(dir, {recursive: true});
});

test('no gray-tone-collision: the background example has no warning under check --strict', async () => {
  const {verdict} = await run(BACKGROUND);
  assert.deepEqual(verdict.warnings, []);
  assert.ok(!verdict.findings.some(f => f.rule === 'gray-tone-collision'));
});

test('canvas: 1920x1080 minText 20 fits five weeks of three items; 15 weeks on the default canvas overflow with a warning', async () => {
  const five: CalendarOpts = {from: '2031-04-06', to: '2031-05-10', events: [{on: '2031-04-09', label: '説明会'}, {on: '2031-04-09', label: '懇親会'}],
    spans: [{from: '2031-04-14', to: '2031-04-18', label: '合宿'}]};
  const big = await run(five, {canvas: {width: 1920, height: 1080, minText: 20}});
  assert.equal(big.band.rowH, 8 + 28 + 8 + 3 * 36);
  assert.deepEqual(big.verdict.problems, []);
  assert.ok(!big.verdict.findings.some(f => f.rule === 'slide-canvas-overflow'));
  const long = await run({from: '2031-04-05', to: '2031-07-06', events: [{on: '2031-04-09', label: '説明会'}, {on: '2031-04-09', label: '懇親会'}, {on: '2031-04-09', label: '見学会'}]}, {canvas: 'slide'});
  assert.equal(long.verdict.findings.filter(f => f.rule === 'slide-canvas-overflow').length, 1);
});

test('findings: calendar-narrow at 360 and accept takes it; findings of a calendar in areas() are reported, with the cell as env.w', async () => {
  const narrow = await run(BACKGROUND, {width: 360});
  const f = narrow.verdict.findings.find(x => x.rule === 'calendar-narrow')!;
  assert.equal(f.severity, 'warn');
  assert.match(f.message, /^calendar: 1 マスが 44px しかない。図を広くする\(幅 440 で 56px\)$/);
  const accepted = await run(BACKGROUND, {width: 360, accept: {'calendar-narrow': 'スマホでだけ見る'}});
  assert.equal(accepted.verdict.findings.find(x => x.rule === 'calendar-narrow')!.accepted, 'スマホでだけ見る');
  // in areas() the band is placed at the top level with its cell's width as env.w
  const inArea = await checkDiagram(diagram({theme: 'blue', title: '日程', width: 600}).add(areas('a b', {a: box({title: '説明'}), b: calendar(BACKGROUND)})));
  assert.equal((inArea.laidOut.laidOut.find(b => b.type === 'calendar') as LaidOutCalendar).cw, 36);
  assert.ok(rules(inArea.verdict).includes('calendar-listed') && rules(inArea.verdict).includes('calendar-narrow'), rules(inArea.verdict).join());
});

test("lang: 'en' writes the weekdays, the heading, the list, '+3 more' and the description in English", async () => {
  const {band, verdict} = await run({...BACKGROUND, lang: 'en', events: ['a', 'b', 'c', 'd', 'e'].map(label => ({on: '2031-04-03', label}))});
  for (const w of ['Sun', 'Wed', 'April 2031', 'Apr 1', '+3 more', 'Thu Apr 3 c']) assert.ok(words(band).includes(w), w);
  assert.deepEqual(verdict.problems, []);
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 'Schedule'}).add(calendar({...BACKGROUND, lang: 'en'})), {name: 'cal', budget: 'cacheOnly'});
  assert.match(svg, /<desc[^>]*>[^<]*Calendar, April 1, 2031 – April 21, 2031 \(weeks start on Sunday\)\. Thu Apr 3: 説明会, 懇親会\. Wed Apr 9 off: 休館\. Mon Apr 14 – Fri Apr 18: 合宿\./);
});

test('describe: the SVG desc has the period, the events, the days off and the bands', async () => {
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: '日程'}).add(calendar(BACKGROUND)), {name: 'cal', budget: 'cacheOnly'});
  assert.match(svg, /<desc[^>]*>[^<]*2031年4月1日〜4月21日のカレンダー\(日曜はじまり\)。4\/3\(木\) 説明会、懇親会。4\/9\(水\) 休み: 休館。4\/14\(月\)〜4\/18\(金\) 合宿。/);
});

test('renderCalendar writes only top-level polygons, lines, rects and texts, with no data-part on a plain SVG', async () => {
  const {band} = await run(OFF_START);
  const svg = renderCalendar(band);
  assert.deepEqual([...new Set([...svg.matchAll(/<(\w+)/g)].map(m => m[1]))].sort(), ['line', 'polygon', 'rect', 'text']);
  assert.doesNotMatch(svg, /dominant-baseline|transform|opacity|font-family|<g\b|<tspan|data-part/);
  const {svg: plain} = await renderDiagram(diagram({theme: 'blue', title: '日程'}).add(calendar(OFF_START)), {name: 'cal', budget: 'cacheOnly'});
  assert.doesNotMatch(plain, /data-part/);
});

test('PowerPoint: shapes, not a picture; chips and bands are named round rectangles, marks free forms, borders lines; light and dark', async () => {
  const slideOf = async (opts: CalendarOpts, d: D = {}) => {
    const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: '日程', ...d}).add(calendar(opts)));
    return unzipEntry(Buffer.from(emitPptx(laidOut, {rasterFonts: []})), 'ppt/slides/slide1.xml').toString();
  };
  for (const look of [{}, {appearance: 'dark' as const}]) {
    const xml = await slideOf({...BACKGROUND, to: '2031-04-30', spans: [{from: '2031-04-17', to: '2031-04-23', label: '合宿'}]}, look);
    assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0, 'no picture');
    assert.match(xml, /<a:prstGeom prst="roundRect">/);
    assert.match(xml, /<a:custGeom>/);
    assert.match(xml, /<p:cxnSp>|prst="line"/);
  }
  // the band that starts on a day off: its name is the round rectangle's text, not the filled cell's
  const xml = await slideOf(OFF_START);
  const shapes = [...xml.matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)].map(m => m[1]!);
  const named = shapes.find(s => s.includes('長い名前の集中講義の週'));
  assert.ok(named, 'the name is drawn');
  assert.match(named!, /prst="roundRect"/, 'the name sits in the band\'s round rectangle');
});

test('layoutCalendar on its own: the origin goes up to the grid and the height counts the step; every text it draws was measured', () => {
  const data = calendar({...BUSY, off: [{on: '2031-04-20'}], labels: 'list'});
  const measured = new Set(calendarTexts(data, ROLES).flatMap(([t]) => splitAtoms(t).flatMap(a => [a, ...a])));
  const widthOf = (atom: string, size: number) => {
    for (const ch of atom) assert.ok(measured.has(ch) || measured.has(atom), `not measured: ${atom}`);
    return [...atom].length * size * 0.6;
  };
  assert.equal(stampLineH(ROLES), 20);
  const env = {x: 21.5, y: 33.3, w: 900, widthOf, roles: ROLES, theme: 'blue' as const, tones: NO_TONES, wrap: 'phrase' as const};
  const {laid, h} = layoutCalendar(data, env);
  assert.deepEqual([laid.x, laid.y, laid.cw], [24, 36, 128]);
  assert.ok(Math.abs(h - (laid.h + 36 - 33.3)) < 1e-9, String(h));
});

test('outside a spotlight the calendar greys itself and still passes build() (lint-svg --strict)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendar-dim-'));
  for (const look of [{}, {appearance: 'dark' as const}]) {
    await build(diagram({theme: 'blue', title: '日程', spotlight: 'k', ...look}).add(box({id: 'k', title: '今週'})).add(calendar(BACKGROUND)), path.join(dir, `dim-${Object.keys(look).join('')}.svg`));
  }
  // it is the band that greys itself: every word muted, every chip page-coloured
  const {band} = await run(BACKGROUND, {spotlight: 'k'}, box({id: 'k', title: '今週'}));
  assert.equal(band.dim, true);
  const svg = renderCalendar(band);
  assert.deepEqual([...new Set([...svg.matchAll(/<text[^>]* fill="([^"]+)"/g)].map(m => m[1]))], [PALETTE.muted]);
  assert.deepEqual([...new Set([...svg.matchAll(/<rect[^>]* fill="([^"]+)"/g)].map(m => m[1]))], [PALETTE.bg]);
  fs.rmSync(dir, {recursive: true});
});
