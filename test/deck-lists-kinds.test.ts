// ADR 0127 U2: the kinds of a list's items beside its rows — large numbers, dated events, flows and chips: their input and errors, their
// plain text, where they go (tiles, the date column, rounded frames broken onto more lines), a word too wide for its column, the rounded
// frames on the slide SVG, the .pptx and Claude's Slides, the numbers' baseline, and the checks that ask for less.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {validateDeck} from '../lib/deck-spec.ts';
import {withAreaColumns, type DeckSpec} from '../lib/deck-spec-core.ts';
import {deckTexts, LINE, LIST_STYLE, planDeckLayout, type Block, type RectBlock, type TextBlock, type TextWidth} from '../lib/deck-layout.ts';
import {isNumbered, kindOf, plainList, type ListItem} from '../lib/deck-lists.ts';
import {prepareDeck} from '../lib/deck-prepare.ts';
import {deckFindings} from '../lib/deck-rules.ts';
import {planDeckSlide} from '../lib/pptx/deck.ts';
import {fontsOf} from '../lib/pptx/slide.ts';
import {readSlide} from '../lib/slides/read.ts';
import {outlineFontFromFiles, textBox} from '../lib/font-metrics.ts';
import {splitAtoms, textWidth} from '../lib/measure.ts';
import {slideSvg} from '../lib/present/slide-svg.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const width: TextWidth = (t, size, bold) => [...t].length * size * (bold ? 1.05 : 1);
const EXAMPLE = path.join(import.meta.dirname, '..', 'examples', 'lists-deck.json');
const slides = (JSON.parse(fs.readFileSync(EXAMPLE, 'utf8')) as DeckSpec).slides;
/** ADR 0127 D9 example 1 (a fictional self-introduction) and example 3 (a timetable and a flow). */
const INTRO = slides[0] as DeckSpec['slides'][number], DAY = slides[2] as DeckSpec['slides'][number];
const texts = (bs: readonly Block[]) => bs.filter((b): b is TextBlock => b.kind === 'text');
const rects = (bs: readonly Block[]) => bs.filter((b): b is RectBlock => b.kind === 'rect');
const lineOf = (b: TextBlock) => b.lines.map(l => l.map(r => r.text).join('')).join('|');
const laid = (list: ListItem[], numbered = false) => {
  const c = planDeckLayout({title: 'T'}, undefined, width, [{list, numbered}, {text: 'x'}]).columns[0];
  assert.ok(c);
  return c;
};

test('the input: a number, an event, a flow and chips; one kind per item, said once; an event has a head or a text', () => {
  assert.deepEqual(validateDeck({slides: [INTRO, DAY]}), []);
  const at = (item: unknown) => validateDeck({slides: [{title: 't', columns: [{list: [item]}, {text: 'x'}]}]}).map(x => `${x.path}: ${x.message}`);
  assert.deepEqual(at({stat: '200', when: '2020'}), ['slides[0].columns[0].list[0]: has both stat and when: write one kind per item (split it into two items)']);
  assert.deepEqual(at({flow: ['a', 'b'], chips: ['c'], head: 'h'}), ['slides[0].columns[0].list[0]: has both flow and chips: write one kind per item (split it into two items)']);
  assert.deepEqual(at({when: '2020'}), ['slides[0].columns[0].list[0]: has neither head nor text: write one of them']);
  assert.deepEqual(at({flow: ['a']}), ['slides[0].columns[0].list[0].flow: needs at least 1 item(s)'.replace('1 item', '2 item')]);
  assert.deepEqual(at({chips: Array.from({length: 17}, () => 'a')}), ['slides[0].columns[0].list[0].chips: has 17 items; the limit is 16']);
  assert.deepEqual(at({stat: '1', emphasis: true}).map(m => m.split(':')[0]), ['slides[0].columns[0].list[0].emphasis']);
  assert.deepEqual(at({stat: '12345678901'}).map(m => m.split(':')[0]), ['slides[0].columns[0].list[0].stat']);
  assert.deepEqual(['a', {head: 'a'}, {text: 'a', emphasis: true}, {stat: '1'}, {when: '1', head: 'a'}].map(isNumbered), [true, true, false, false, false], 'only rows are numbered');
  assert.deepEqual([kindOf('a'), kindOf({head: 'a'}), kindOf({stat: '1'}), kindOf({when: '1', head: 'a'}), kindOf({flow: ['a', 'b']}), kindOf({chips: ['a']})], ['row', 'row', 'stat', 'when', 'flow', 'chips']);
});

test('the plain text of each kind', () => {
  assert.equal(plainList([{stat: '200', unit: '店舗以上', text: '国内の拠点'}, {when: '2020', text: '東証に上場'}, {when: '10:00', head: '講義', text: '見方'}, {flow: ['調べる', '試す', '広げる']}, {head: '資格', chips: ['A', 'B']}]),
    '200店舗以上 国内の拠点\n2020 東証に上場\n10:00 講義: 見方\n調べる → 試す → 広げる\n資格: A、B');
});

test('numbers: tiles side by side, 4 to a row; the unit on the number\'s baseline, 4px after it; the text under the number', () => {
  const st = LIST_STYLE.stat, c = laid(Array.from({length: 5}, (_, k) => ({stat: `${k + 1}0`, unit: '社', text: '説明'})));
  const nums = texts(c.text).filter(b => b.name === 'list stat'), units = texts(c.text).filter(b => b.name === 'list unit');
  assert.deepEqual(nums.map(b => b.y === nums[0]?.y), [true, true, true, true, false], 'the fifth starts the next row');
  const tileW = (c.width - 3 * st.tileGap) / 4;
  assert.deepEqual(nums.slice(0, 4).map(b => Math.round(b.x - c.x)), [0, 1, 2, 3].map(j => Math.round(j * (tileW + st.tileGap))));
  const [n, u] = [nums[0], units[0]];
  assert.ok(n && u);
  assert.deepEqual([n.size, n.pitch, n.wrap, n.lines[0]?.[0]?.color, u.size, u.pitch, u.wrap], [40, 52, 'none', '1F5FA8', 19, 25, 'none']);
  assert.equal(u.y, n.y + 0.8 * (52 - 25));
  assert.equal(u.x, n.x + width('10', 40, true) + 4);
  const text = texts(c.text).find(b => b.name === 'list text');
  assert.deepEqual([text?.y, text?.size, text?.width], [n.y + n.pitch, 16, tileW]);
  // the numbers are not counted when the rows are numbered, and a kind changing leaves 16px
  const mixed = laid(['一', {stat: '3'}, '二'], true);
  assert.deepEqual(texts(mixed.text).filter(b => b.name === 'list number').map(lineOf), ['1', '2']);
  const [one, three, two] = [texts(mixed.text)[1], texts(mixed.text).find(b => b.name === 'list stat'), texts(mixed.text).filter(b => b.name === 'list text')[1]];
  assert.ok(one && three && two);
  assert.deepEqual([three.y - (one.y + one.pitch), two.y - (three.y + three.pitch)], [16, 16]);
});

test('the baseline of a number and its unit: within 2px on the slide SVG and as Claude\'s Slides centres a line (1280px slide)', () => {
  const st = LIST_STYLE.stat, numPitch = Math.round(st.size * LINE), unitPitch = Math.round(st.unit * LINE), unitY = st.baseline * (numPitch - unitPitch);
  const m = (size: number) => textBox('あ', 'sans', size, 700, JA_FONTS);
  // the slide SVG: the pitch split as the font's ascent and descent split its height (lib/present/slide-svg.ts)
  const svg = (y: number, size: number, pitch: number) => { const k = m(size); return y + pitch * k.ascent / (k.ascent + k.descent); };
  // Claude's Slides: CSS line-height, the line's extra room split above and below
  const css = (y: number, size: number, pitch: number) => { const k = m(size); return y + (pitch - (k.ascent + k.descent)) / 2 + k.ascent; };
  assert.ok(Math.abs(svg(0, st.size, numPitch) - svg(unitY, st.unit, unitPitch)) <= 2, `svg ${svg(0, st.size, numPitch)} vs ${svg(unitY, st.unit, unitPitch)}`);
  assert.ok(Math.abs(css(0, st.size, numPitch) - css(unitY, st.unit, unitPitch)) <= 2, `css ${css(0, st.size, numPitch)} vs ${css(unitY, st.unit, unitPitch)}`);
});

test('events: the dates in one column as wide as the widest of the run; what happened beside them, as a row', () => {
  const c = laid([{when: '9:00', head: '受付'}, {when: '10:00', head: '講義', text: '見方'}, '行', {when: '2020', text: '上場'}]);
  const whens = texts(c.text).filter(b => b.name === 'list when');
  assert.deepEqual(whens.map(b => [b.x, b.wrap, b.lines[0]?.[0]?.color]), whens.map(() => [c.x, 'none', '1F5FA8']));
  const heads = texts(c.text).filter(b => b.name === 'list head');
  const left = c.x + width('10:00', 19, true) + LIST_STYLE.when.gap;
  assert.deepEqual(heads.map(b => b.x), [left, left], 'both heads after the widest date of their run');
  const lone = texts(c.text).find(b => lineOf(b) === '上場');
  assert.deepEqual([lone?.x, lone?.size], [c.x + width('2020', 19, true) + LIST_STYLE.when.gap, 19], 'a run of its own; a text without a head is a row\'s text');
  assert.equal(texts(c.text).filter(b => b.name === 'list bullet').length, 1, 'only the plain row has a bullet');
});

test('a flow: rounded frames joined by arrows, onto the next line after an arrow; chips in rounded frames, onto the next line', () => {
  const steps = Array.from({length: 6}, (_, k) => `段階の名前${k + 1}`);
  const c = planDeckLayout({title: 'T'}, undefined, width, [{list: [{head: '流れ', flow: steps}, {chips: steps}]}, {text: 'x'}, {text: 'y'}]).columns[0];
  assert.ok(c);
  const boxes = rects(c.text).filter(b => b.name === 'list flow'), arrows = texts(c.text).filter(b => b.name === 'list arrow');
  const box = LIST_STYLE.box, h = Math.round(16 * LINE) + 2 * box.padY;
  assert.deepEqual([boxes.length, arrows.length], [6, 5]);
  assert.ok(boxes.every(b => b.radius === LIST_STYLE.flow.radius && b.stroke === 'C9D3DF' && b.fill === 'EEF4FB' && b.h === h));
  assert.ok(new Set(boxes.map(b => b.y)).size > 1, 'the flow breaks onto more lines');
  assert.ok(boxes.every(b => b.x + b.w <= c.x + c.width + 0.5));
  assert.ok(arrows.every(b => b.x + b.width <= c.x + c.width + 0.5), 'no arrow runs past the column');
  // an arrow ends a line, never starts one
  for (const a of arrows) assert.ok(boxes.some(b => b.y === a.y - (h - 25) / 2 && b.x + b.w + LIST_STYLE.flow.arrowGap === a.x));
  const head = texts(c.text).find(b => b.name === 'list head');
  assert.deepEqual([head?.size, head?.lines[0]?.[0]?.bold], [16, true]);
  const chips = rects(c.text).filter(b => b.name === 'list chip');
  assert.ok(chips.length === 6 && chips.every(b => b.radius === h / 2 && b.fill === 'F3F6FA' && b.stroke === 'C9D3DF'));
  assert.ok(new Set(chips.map(b => b.y)).size > 1 && chips.every(b => b.x + b.w <= c.x + c.width + 0.5));
  const chipText = texts(c.text).find(b => b.name === 'list chip text');
  assert.deepEqual([chipText?.wrap, chipText?.inset, chipText?.size], ['none', {x: box.padX, y: box.padY}, 16]);
});

test('a word wider than its column (a number, a date, a step, a chip) does not fit: said at its item', () => {
  // a narrow cell (a seventh of the slide's width, about 156px)
  for (const item of [{stat: '1234567890'}, {when: '2026年12月23日', head: 'a'}, {flow: ['あ'.repeat(12), 'b']}, {chips: ['あ'.repeat(12)]}] as ListItem[]) {
    const c = planDeckLayout({title: 'T', grid: {cols: [1, 6], rows: [1]}}, undefined, width, [{list: ['行', item], cell: {col: 0, row: 0, cs: 1, rs: 1}}, {text: 'x', cell: {col: 1, row: 0, cs: 1, rs: 1}}]).columns[0];
    assert.deepEqual([c?.noRoom, c?.noRoomItem], [true, 1], JSON.stringify(item));
  }
});

test('the rounded frames on the .pptx (roundRect, a 1px line) and on Claude\'s Slides; a plain rectangle is written as before', () => {
  const columns = [{list: [{flow: ['集める', '決める']}, {chips: ['資格']}, {text: '強調', emphasis: true}] as ListItem[]}, {text: 'x'}];
  const layout = planDeckLayout({title: 'T'}, undefined, width, columns);
  const p = planDeckSlide({title: 'T', columns}, fontsOf(), width);
  const flow = rects(layout.columns[0]?.text ?? []).find(b => b.name === 'list flow');
  assert.ok(flow?.radius);
  assert.match(p.xml, new RegExp(`name="list flow"[\\s\\S]*?<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(flow.radius / Math.min(flow.w, flow.h) * 100000)}"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="EEF4FB"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D3DF"/></a:solidFill></a:ln>`));
  assert.match(p.xml, /name="list band"[\s\S]*?<a:prstGeom prst="rect"><a:avLst\/><\/a:prstGeom><a:solidFill><a:srgbClr val="EEF4FB"\/><\/a:solidFill><a:ln><a:noFill\/><\/a:ln>/, 'the band as before');
  const {parts} = readSlide(p.xml, p.pictures, {});
  for (const b of rects(layout.columns[0]?.text ?? []).filter(r => r.radius)) {
    const part = parts.find(q => q.name === b.name && Math.abs(q.x - b.x) < 0.01 && Math.abs(q.y - b.y) < 0.01);
    assert.ok(part?.geo?.k === 'round' && Math.abs(part.geo.r - (b.radius ?? 0)) < 0.05, `${b.name} read back round`);
    assert.match(JSON.stringify(part.paint), /c9d3df/i);
  }
  // the slide SVG: rx and a 1px stroke on the frames, nothing new on the band
  const svg = slideSvg(layout, undefined, outlineFontFromFiles(JA_FONTS), (t, f, size, weight) => textBox(t, f, size, weight, JA_FONTS)).svg;
  assert.match(svg, /<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="[\d.]+" rx="6" fill="#EEF4FB" stroke="#C9D3DF" stroke-width="1"\/>/);
  assert.match(svg, /<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="[\d.]+" fill="#EEF4FB"\/>/);
});

test('deckTexts records every text of the numbers, events, flows and chips: examples 1 and 3 laid out with only those', () => {
  for (const s0 of [INTRO, DAY]) {
    const s = withAreaColumns(prepareDeck({slides: [s0]})).slides[0];
    assert.ok(s?.columns);
    const known = new Set(deckTexts(s).flatMap(t => splitAtoms(t.text).map(a => `${t.size}|${t.bold}|${a}`)));
    const strict: TextWidth = (text, size, bold) => textWidth((atom, sz, weight) => {
      if (!known.has(`${sz}|${weight === 700}|${atom}`)) throw new Error(`not measured first: 「${atom}」 at ${sz}px`);
      return [...atom].length * sz * 0.9;
    }, text, size, bold ? 700 : 400);
    const l = planDeckLayout(s, undefined, strict, s.columns.map(c => ({caption: c.caption, text: c.text, list: c.list, numbered: c.numbered, width: 1, ...(c.cell ? {cell: c.cell} : {})})));
    assert.equal(l.noRoom || l.columns.some(c => c.noRoom), false);
  }
});

test('the checks of the kinds: a number with no digit, too many numbers, a long flow, a long timeline, many chips', () => {
  const find = (list: unknown[]) => {
    const written = {slides: [{title: '一覧の試し', columns: [{list}, {text: 'x'}]}]} as DeckSpec;
    return deckFindings(prepareDeck(written), {}, written).map(f => `${f.rule} ${f.severity} ${f.path}`);
  };
  assert.deepEqual(find(['+15%', '¥3億', '約 200', '２０'].map(stat => ({stat}))), []);
  assert.deepEqual(find([{stat: '多数'}, {stat: '十分'}]), ['deck-list-stat-text warn slides[0].columns[0].list[0].stat', 'deck-list-stat-text warn slides[0].columns[0].list[1].stat']);
  assert.deepEqual(find(Array.from({length: 5}, (_, k) => ({stat: String(k)}))), ['deck-list-stat-many info slides[0].columns[0].list[0]']);
  assert.deepEqual(find([{stat: '1'}, {stat: '2'}, '行', {stat: '3'}, {stat: '4'}, {stat: '5'}]), [], 'runs are counted apart');
  assert.deepEqual(find([{flow: ['a', 'b', 'c', 'd', 'e']}]), []);
  assert.deepEqual(find([{flow: ['a', 'b', 'c', 'd', 'e', 'f']}]), ['deck-list-flow-long info slides[0].columns[0].list[0].flow']);
  assert.deepEqual(find(Array.from({length: 6}, (_, k) => ({when: String(2000 + k), text: '出来事'}))), []);
  assert.deepEqual(find(Array.from({length: 7}, (_, k) => ({when: String(2000 + k), text: '出来事'}))), ['deck-list-many warn slides[0].columns[0].list', 'deck-list-when-many info slides[0].columns[0].list[0]']);
  assert.deepEqual(find([{chips: Array.from({length: 10}, (_, k) => `語${k}`)}]), []);
  assert.deepEqual(find([{chips: Array.from({length: 11}, (_, k) => `語${k}`)}]), ['deck-list-chips-many info slides[0].columns[0].list[0].chips']);
  assert.deepEqual(find([{when: '2020', head: 'あ'.repeat(17)}]), ['deck-list-long info slides[0].columns[0].list[0].head']);
});

test('a flow whose frame ends at the column\'s edge moves to the next line with its arrow; a wide date is said at its own item', () => {
  const box = LIST_STYLE.box, a = LIST_STYLE.flow;
  const c0 = planDeckLayout({title: 'T'}, undefined, width, [{list: ['x']}, {text: 'x'}]).columns[0];
  assert.ok(c0);
  // a one-character frame, its arrow, then a frame that ends under 16px before the column's edge: no room for its arrow there
  const arrowAdvance = 2 * a.arrowGap + width('→', a.arrow.size, true), start = 16 + 2 * box.padX + arrowAdvance;
  const chars = Math.floor((c0.width - start - 2 * box.padX) / 16);
  const c = planDeckLayout({title: 'T'}, undefined, width, [{list: [{flow: ['い', 'あ'.repeat(chars), 'う']}]}, {text: 'x'}]).columns[0];
  const arrows = texts(c?.text ?? []).filter(b => b.name === 'list arrow');
  assert.ok(c && arrows.length === 2 && arrows.every(b => b.x + b.width <= c.x + c.width + 0.5), JSON.stringify(arrows.map(b => b.x + b.width)));
  assert.ok(a.arrowGap > 0);
  const cell = {title: 'T', grid: {cols: [1, 6], rows: [1]}};
  const when = planDeckLayout(cell, undefined, width, [{list: [{when: '1', head: 'a'}, {when: '2026年12月23日', head: 'b'}], cell: {col: 0, row: 0, cs: 1, rs: 1}}, {text: 'x', cell: {col: 1, row: 0, cs: 1, rs: 1}}]).columns[0];
  assert.deepEqual([when?.noRoom, when?.noRoomItem], [true, 1]);
});

test('numbers too wide for 4 tiles to a row go 3, 2 or 1 to a row; their texts are measured character by character too', () => {
  const stats = ['120', '15', '3', '42'].map(stat => ({stat, unit: '店舗以上', text: 'Salesforceを導入'}));
  const c = planDeckLayout({title: 'T'}, undefined, width, [{list: stats}, {text: 'x'}, {text: 'y'}]).columns[0];
  const ys = texts(c?.text ?? []).filter(b => b.name === 'list stat').map(b => b.y);
  assert.ok(c && !c.noRoom && new Set(ys).size > 1, 'more than one row');
  // a narrow cell: the text beside a date breaks 'Salesforce' character by character
  const s = withAreaColumns(prepareDeck({slides: [{title: 'T', areas: ['a b b b b b b'], cells: [{area: 'a', list: [{when: '2026', text: 'Salesforceを導入'}]}, {area: 'b', list: stats}]}]} as DeckSpec)).slides[0];
  assert.ok(s?.columns);
  const known = new Set(deckTexts(s).flatMap(t => splitAtoms(t.text).map(a => `${t.size}|${t.bold}|${a}`)));
  const strict: TextWidth = (text, size, bold) => textWidth((atom, sz, weight) => {
    if (!known.has(`${sz}|${weight === 700}|${atom}`)) throw new Error(`not measured first: 「${atom}」 at ${sz}px`);
    return [...atom].length * sz * 0.9;
  }, text, size, bold ? 700 : 400);
  planDeckLayout(s, undefined, strict, s.columns.map(k => ({text: k.text, list: k.list, width: 1, ...(k.cell ? {cell: k.cell} : {})})));
});
