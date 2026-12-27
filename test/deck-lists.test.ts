// ADR 0127: a column's or cell's list — the input and its errors, the plain text it is read out as, where its rows go (bullets, numbers,
// heads and texts, the emphasis band, sub-items), what does not fit and where that is said, the checks that ask for less, and the same
// blocks on the slide SVG, the .pptx and Claude's Slides.
import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validateDeck} from '../lib/deck-spec.ts';
import {cellPaths, columnKind, listOf, withAreaColumns, type DeckSpec} from '../lib/deck-spec-core.ts';
import {chooseColumns, deckTexts, LIST_STYLE, planDeckLayout, type Block, type TextBlock, type TextWidth} from '../lib/deck-layout.ts';
import {bare, isEmphasis, plainList, withLists} from '../lib/deck-lists.ts';
import {prepareDeck} from '../lib/deck-prepare.ts';
import {deckFindings, LIST_LIMITS} from '../lib/deck-rules.ts';
import {listPath, planDeckSlide, slideIssues} from '../lib/pptx/deck.ts';
import {fontsOf} from '../lib/pptx/slide.ts';
import {readSlide} from '../lib/slides/read.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {configureMeasure, splitAtoms, textWidth} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const width: TextWidth = (t, size, bold) => [...t].length * size * (bold ? 1.05 : 1);
const EXAMPLE = path.join(import.meta.dirname, '..', 'examples', 'lists-deck.json');
const example = (): DeckSpec => JSON.parse(fs.readFileSync(EXAMPLE, 'utf8')) as DeckSpec;
/** ADR 0127 D9 example 2: numbered heads and texts, one emphasis, in one cell. */
const LEARN_AT = example().slides.findIndex(s => s.title?.startsWith('この 90 分')), LEARN = example().slides[LEARN_AT] as DeckSpec['slides'][number];
const texts = (bs: readonly Block[]) => bs.filter((b): b is TextBlock => b.kind === 'text');
const lineOf = (b: TextBlock) => b.lines.map(l => l.map(r => r.text).join('')).join('|');

test('the input: a column or cell holds one of figure, text and list; numbered goes with a list; a row has a head or a text', () => {
  assert.deepEqual(validateDeck({slides: [LEARN]}), []);
  assert.deepEqual(validateDeck({slides: [{title: 't', columns: [{list: ['一', {head: '二', sub: ['子']}]}, {text: 'x'}]}]}), []);
  const at = (deck: unknown) => validateDeck(deck).map(x => `${x.path}: ${x.message}`);
  const cols = (c: object) => at({slides: [{title: 't', columns: [c, {text: 'x'}]}]});
  assert.deepEqual(cols({text: 'a', list: ['b']}), ['slides[0].columns[0]: has both text and list: write one of them']);
  assert.deepEqual(cols({figure: {version: 1, title: 'f', parts: [{type: 'steps', items: [{title: 'a'}, {title: 'b'}]}]}, list: ['b']}), ['slides[0].columns[0]: has both figure and list: write one of them']);
  assert.deepEqual(cols({caption: 'c'}), ['slides[0].columns[0]: needs a figure, text or list']);
  assert.deepEqual(cols({text: 'a', numbered: true}), ['slides[0].columns[0].numbered: is for a list: write list, or leave numbered out']);
  assert.deepEqual(cols({list: [{emphasis: true}]}), ['slides[0].columns[0].list[0]: has neither head nor text: write one of them']);
  assert.deepEqual(cols({list: [{head: 'a', sub: [{head: 'b'}]}]}).map(m => m.split(':')[0]), ['slides[0].columns[0].list[0].sub[0]'], 'no list in a list');
  assert.deepEqual(cols({list: Array.from({length: 17}, () => 'a')}), ['slides[0].columns[0].list: has 17 items; the limit is 16']);
  assert.deepEqual(cols({list: []}), ['slides[0].columns[0].list: needs at least 1 item(s)']);
  assert.deepEqual(cols({list: [{head: 'a', sub: ['子', '・']}]}), ['slides[0].columns[0].list[0].sub[1]: is only a bullet: write the row\'s text']);
  assert.deepEqual(cols({list: ['・', '- ']}), ['slides[0].columns[0].list[0]: is only a bullet: write the row\'s text', 'slides[0].columns[0].list[1]: is only a bullet: write the row\'s text']);
  assert.deepEqual(cols({list: ['a\nb']}).map(m => m.split(':')[0]), ['slides[0].columns[0].list[0]'], 'no line breaks in a list');
  assert.deepEqual(at({slides: [{title: 't', areas: ['a'], cells: [{area: 'a', list: ['x'], text: 'y'}]}]}), ['slides[0].cells[0]: has both text and list: write one of them']);
  assert.match(at({slides: [{title: 't', areas: ['a', 'b'], cells: [{area: 'a', list: ['x']}]}]}).join(), /write one cell \{area, figure \| text \| list\} per area name/);
});

test('a .ts figure beside a list is said as figure and list', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-lists-'));
  try {
    fs.writeFileSync(path.join(dir, 'fig.ts'), 'export default () => null;\n');
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: 't', columns: [{figure: 'fig.ts', list: ['a']}, {text: 'x'}]}]}));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.deepEqual(got.ok ? [] : got.errors, ['slides[0].columns[0]: has both figure and list: write one of them']);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('withLists: each list read out as plain text in its column\'s text, the list kept; {ref:…} replaced; a deck with none as it is', () => {
  assert.deepEqual([bare('・一'), bare('- 二'), bare('-3'), isEmphasis({text: 'a', emphasis: true}), isEmphasis('a')], ['一', '二', '-3', true, false]);
  assert.deepEqual([columnKind({list: ['a'], text: '・a'}), columnKind({text: 'a'}), columnKind({figure: {}})], ['list', 'text', 'figure']);
  assert.deepEqual([listOf({list: ['a'], numbered: true, text: 'x'}), listOf({text: 'x'})], [{list: ['a'], numbered: true}, {}]);
  assert.deepEqual([listPath('slides[0].columns[1]', 2), listPath('slides[0].columns[1]', undefined)], ['slides[0].columns[1].list[2]', 'slides[0].columns[1].list']);
  assert.equal(plainList(['・一', '- 二', {head: '見出し', text: '説明', sub: ['- 子']}, {head: '見出しだけ'}, {text: '言いたいこと', emphasis: true}]),
    '・一\n・二\n・見出し: 説明\n  ・子\n・見出しだけ\n言いたいこと');
  const plain: DeckSpec = {slides: [{title: 't', columns: [{text: 'a'}, {text: 'b'}]}]};
  assert.equal(withLists(plain), plain);
  const deck = prepareDeck({slides: [{title: 't', id: 'x'}, {title: 'u', areas: ['a b'], cells: [{area: 'a', list: ['{ref:x} を見る']}, {area: 'b', text: 'y'}]}]} as DeckSpec);
  const cell = deck.slides[1]?.cells?.[0];
  assert.deepEqual([cell?.list, cell?.text], [['p.1 を見る'], '・p.1 を見る']);
  // a list cell is a text cell: its row is "auto"
  assert.deepEqual(withAreaColumns(deck).slides[1]?.grid?.rows, ['auto']);
});

test('a list laid out: numbers for the rows (not the emphasis), their width the widest number; a head, its smaller text under it; the band as wide as its text', () => {
  const list = [{head: '見出し', text: '説明'}, ...Array.from({length: 8}, (_, k) => `行${k + 2}`), {text: '強調の行', emphasis: true}, '十番目'];
  const l = planDeckLayout({title: 'T'}, undefined, width, [{list, numbered: true}, {text: 'x'}], 'each');
  const c = l.columns[0];
  assert.ok(c && !c.noRoom);
  const numbers = texts(c.text).filter(b => b.name === 'list number');
  assert.deepEqual(numbers.map(lineOf), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], 'the emphasis is not counted');
  const markW = width('10', 19, true) + LIST_STYLE.number.gap;
  assert.ok(numbers.every(b => b.width === markW && b.wrap === 'none' && b.lines[0]?.[0]?.color === '1F5FA8'));
  const head = texts(c.text).find(b => b.name === 'list head'), text = texts(c.text).find(b => b.name === 'list text');
  assert.ok(head && text);
  assert.deepEqual([head.x, head.size, head.lines[0]?.[0]?.bold, text.size, text.lines[0]?.[0]?.color], [c.x + markW, 19, true, 16, '5B6370']);
  assert.equal(text.y, head.y + head.pitch, 'the text right under its head');
  const band = c.text.find(b => b.name === 'list band'), bar = c.text.find(b => b.name === 'list bar');
  assert.ok(band?.kind === 'rect' && bar?.kind === 'rect');
  const st = LIST_STYLE.band;
  assert.deepEqual([band.x, band.w, band.fill, bar.w, bar.fill], [c.x, st.barW + 2 * st.padX + Math.ceil(width('強調の行', 19, true)), 'EEF4FB', 4, '1F5FA8']);
  const bandText = texts(c.text).find(b => b.y === band.y && b.name === 'list text');
  assert.deepEqual([bandText?.wrap, bandText?.inset, bandText?.lines[0]?.[0]?.bold, bandText?.lines[0]?.[0]?.color], ['none', {x: 16, y: 8}, true, '1A2A3A']);
  // a long emphasis wraps in the column's width: the band is the column's width, and its text wraps as any text does
  const long = planDeckLayout({title: 'T'}, undefined, width, [{list: [{text: 'あ'.repeat(60), emphasis: true}]}, {text: 'x'}]).columns[0];
  const lb = long?.text.find(b => b.name === 'list band');
  assert.ok(long && lb?.kind === 'rect' && lb.w === long.width);
  assert.equal(texts(long.text)[0]?.wrap, undefined);
});

test('bullets, sub-items one character in, and the gaps: 4px between strings, 10px between rows', () => {
  const l = planDeckLayout({title: 'T'}, undefined, width, [{list: ['・一', '二', {head: '親', sub: ['子']}]}, {text: 'x'}]);
  const c = l.columns[0];
  assert.ok(c);
  const bullets = texts(c.text).filter(b => b.name === 'list bullet');
  assert.deepEqual(bullets.map(lineOf), ['・', '・', '・'], 'a ・ written is taken off: one bullet each');
  const [one, two] = texts(c.text).filter(b => b.name === 'list text');
  const head = texts(c.text).find(b => b.name === 'list head'), sub = texts(c.text).find(b => b.name === 'list sub'), dash = texts(c.text).find(b => b.name === 'list sub bullet');
  assert.ok(one && two && head && sub && dash);
  assert.deepEqual([lineOf(one), two.y - (one.y + one.pitch), head.y - (two.y + two.pitch)], ['一', 4, 10]);
  assert.deepEqual([dash.x, lineOf(dash), sub.size, sub.y], [head.x + 16, '–', 16, head.y + head.pitch + 2]);
});

test('a text column is laid out as before; blank lines at its ends do not change the shares chooseColumns takes', async () => {
  const l = planDeckLayout({title: 'T'}, undefined, width, [{text: '・一つ目\n普通の行'}, {text: 'x'}]);
  assert.deepEqual(texts(l.columns[0]?.text ?? []).map(b => [b.name, lineOf(b)]), [['column bullet', '・'], ['column text', '一つ目'], ['column text', '普通の行']]);
  const pick = async (a: string) => {
    const r = await chooseColumns({title: 'T', columns: [{text: a}, {figure: 'f'} as never]}, width, 1.5, async () => ({ok: true, w: 400, h: 300, value: null, flags: [], minPt: 12}));
    return r.ok ? r.shares : r.why;
  };
  assert.deepEqual(await pick('\n・一\n・二\n'), await pick('・一\n・二'));
});

test('a list that does not fit: said at the item, in serve and in the PowerPoint writer; a cell\'s "column" becomes "cell"', async () => {
  const list = Array.from({length: 16}, (_, k) => ({head: `項目 ${k + 1}`, text: '説明の文'}));
  const l = planDeckLayout({title: 'T'}, undefined, width, [{list}, {text: 'x'}]);
  const c = l.columns[0];
  assert.ok(c?.noRoom);
  // every item is a 19px head and a 16px text (25 + 21px) with 10px between: the first whose bottom passes the room
  const item = (h: number) => Array.from({length: 16}, (_, k) => k * 56 + 46).findIndex(b => b > h + 0.5);
  assert.equal(c.noRoomItem, item(c.box.h));
  const p = planDeckSlide({title: 'T', columns: [{list}, {text: 'x'}]}, fontsOf(), width);
  assert.deepEqual(slideIssues(p, 2, false, ['list', 'text']).errors, [{path: `slides[2].columns[0].list[${c.noRoomItem}]`, message: 'the text does not fit the column: shorten the items or split the list into two slides'}]);
  const areaDeck: DeckSpec = {slides: [{title: 'T', areas: ['a'], cells: [{area: 'a', list}]}]};
  assert.equal(cellPaths(areaDeck).line('slides[0].columns[0].list[3]: the text does not fit the column: shorten the items or split the list into two slides'),
    'slides[0].cells[0].list[3]: the text does not fit the cell: shorten the items or split the list into two slides');
  // columns left to choice: no shares fit the list, said at its item
  const chosen = await chooseColumns({title: 'T', columns: [{list, text: plainList(list)}, {text: 'x'}]}, width, 1.5, async () => ({ok: false, why: 'none'}));
  assert.ok(!chosen.ok && chosen.column === 0 && chosen.item !== undefined);
  // the edge writer (MCP's export): the same place
  const edge = await renderDeckPptxEdge({slides: [{title: 'T', columns: [{list}, {text: 'x'}], fit: 'width'}]}, realEngine(), {rasterize: () => PNG});
  assert.match(edge.issues.map(x => `${x.path}: ${x.message}`).join(), /^slides\[0\]\.columns\[0\]\.list\[\d+\]: the text does not fit the column: shorten the items/);
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-lists-'));
  try {
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify(areaDeck));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.ok(got.ok);
    const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
    // a row left 'auto' (the one-cell form): the list, not the rows the author did not write, says which item does not fit
    assert.match(r.errors.join(), /^slides\[0\]\.cells\[0\]\.list\[\d+\]: the text does not fit the cell: shorten the items/);
    const cell = planDeckLayout({title: 'T', grid: {cols: [1], rows: ['auto']}}, undefined, width, [{list, cell: {col: 0, row: 0, cs: 1, rs: 1}}]);
    assert.deepEqual([cell.gridError, cell.columns[0]?.noRoomItem], [undefined, item(cell.columns[0]?.box.h ?? 0)]);
    // two 'auto' rows of lists: the last one gives up the height; a text cell taller than the list in its row keeps the rows error; more
    // than a row can give up keeps it too
    const at = (row: number, col = 0) => ({col, row, cs: 1, rs: 1});
    const two = planDeckLayout({title: 'T', grid: {cols: [1, 1], rows: ['auto', 'auto']}}, undefined, width, [{list: list.slice(0, 6), cell: at(0)}, {list: list.slice(0, 8), cell: at(1)}]);
    assert.deepEqual([two.gridError, two.columns.map(c => c.noRoom)], [undefined, [false, true]]);
    const text = planDeckLayout({title: 'T', grid: {cols: [1, 1], rows: ['auto']}}, undefined, width, [{list: list.slice(0, 2), cell: at(0)}, {text: Array.from({length: 40}, (_, k) => `・行 ${k}`).join('\n'), cell: at(0, 1)}]);
    assert.match(text.gridError ?? '', /^the text of the cells needs/);
    const lots = planDeckLayout({title: 'T', grid: {cols: [1], rows: ['auto', 'auto']}}, undefined, width, [{list, cell: at(0)}, {list, cell: at(1)}]);
    assert.match(lots.gridError ?? '', /^the text of the cells needs/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('deckTexts records every text a list\'s layout measures: laid out with only those, nothing is left to a guess', () => {
  const s = withAreaColumns(prepareDeck({slides: [LEARN]})).slides[0];
  assert.ok(s?.columns);
  const known = new Set(deckTexts(s).flatMap(t => splitAtoms(t.text).map(a => `${t.size}|${t.bold}|${a}`)));
  const strict: TextWidth = (text, size, bold) => textWidth((atom, sz, weight) => {
    if (!known.has(`${sz}|${weight === 700}|${atom}`)) throw new Error(`not measured first: 「${atom}」 at ${sz}px`);
    return [...atom].length * sz * 0.9;
  }, text, size, bold ? 700 : 400);
  const l = planDeckLayout(s, undefined, strict, s.columns.map(c => ({caption: c.caption, text: c.text, list: c.list, numbered: c.numbered, cell: c.cell})));
  assert.equal(l.noRoom, false);
});

test('the same blocks on the slide SVG, the .pptx and Claude\'s Slides: the band, its bar and the texts where the layout puts them', async () => {
  const deck = prepareDeck({slides: [LEARN]}), s = withAreaColumns(deck).slides[0];
  assert.ok(s?.columns);
  const columns = s.columns.map(c => ({caption: c.caption, text: c.text, list: c.list, numbered: c.numbered, cell: c.cell}));
  const layout = planDeckLayout({...s}, undefined, width, columns);
  const blocks = layout.columns.flatMap(c => c.text);
  const p = planDeckSlide({title: s.title, grid: s.grid, columns}, fontsOf(), width);
  const {parts} = readSlide(p.xml, p.pictures, {});
  for (const b of blocks.filter(b => b.kind === 'rect')) {
    const part = parts.find(q => q.name === b.name && Math.abs(q.x - b.x) < 0.01 && Math.abs(q.y - b.y) < 0.01);
    assert.ok(part, `${b.name} is read back`);
    assert.deepEqual([Math.round(part.w), Math.round(part.h)], [Math.round(b.w), Math.round(b.h)]);
    assert.match(JSON.stringify(part.paint), new RegExp(b.fill, "i"));
  }
  for (const name of ['list number', 'list head', 'list text']) assert.ok(parts.some(q => q.name === name), name);
  // serve's slide SVG draws the same rectangles
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const got = loadDeck(EXAMPLE);
  assert.ok(got.ok, JSON.stringify(got));
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.match(r.slides[LEARN_AT]?.svg ?? '', /<rect [^>]*fill="#EEF4FB"\/><rect [^>]*width="4"[^>]*fill="#1F5FA8"\/>/);
  assert.match(r.slides[LEARN_AT]?.text ?? '', /・在庫の 3 つの数字: 手元の量/, 'the alt text reads the list');
});

test('examples/lists-deck.json: drawn by serve and the PowerPoint writer with no error, warning or finding', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  assert.deepEqual(validateDeck(example()), []);
  const got = loadDeck(EXAMPLE);
  assert.ok(got.ok, JSON.stringify(got));
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  const p = await renderDeckPptxEdge(example(), realEngine(), {rasterize: () => PNG});
  assert.deepEqual([p.issues, p.warnings, p.findings], [[], [], []]);
});

test('the checks (D6): many items, long texts, emphasis, a wall of text; by what is written, not the column\'s width', () => {
  const L = LIST_LIMITS;
  const find = (slides: DeckSpec['slides'], accept?: Record<string, string>) => {
    const written: DeckSpec = {slides};
    return deckFindings(prepareDeck(written), accept, written).map(f => `${f.rule} ${f.severity} ${f.path}`);
  };
  const col = (c: object) => [{title: '一覧の試し', columns: [c, {text: 'x'}]}];
  const items = (n: number) => Array.from({length: n}, (_, k) => `項目${k}`);
  assert.deepEqual(find(col({list: items(L.items)})), []);
  assert.deepEqual(find(col({list: items(L.items + 1)})), ['deck-list-many warn slides[0].columns[0].list'], 'a long list is not a wall of text');
  assert.deepEqual(find(col({list: items(L.items + 1)}), {'deck-list-many': '理由'}), ['deck-list-many info slides[0].columns[0].list']);
  const n = (k: number) => 'あ'.repeat(k);
  assert.deepEqual(find(col({list: [{head: n(L.head), text: n(L.text), sub: [n(L.sub)]}, n(L.text)]})), []);
  assert.deepEqual(find(col({list: [{head: `${n(L.head)} い`, text: n(L.text + 1), sub: [n(L.sub + 1)]}, `・${n(L.text + 1)}`]})), [
    'deck-list-long info slides[0].columns[0].list[0].head', 'deck-list-long info slides[0].columns[0].list[0].text',
    'deck-list-long info slides[0].columns[0].list[0].sub[0]', 'deck-list-long info slides[0].columns[0].list[1]']);
  assert.deepEqual(find(col({list: [{head: n(20), text: n(L.emphasis - 20), emphasis: true}]})), []);
  assert.deepEqual(find(col({list: [{head: n(20), text: n(L.emphasis - 19), emphasis: true}]})), ['deck-list-emphasis-long info slides[0].columns[0].list[0]']);
  assert.deepEqual(find([{title: '強調', columns: [{list: [{text: 'a', emphasis: true}]}, {list: [{text: 'b', emphasis: true}]}]}]), ['deck-list-emphasis-many warn slides[0]']);
  assert.deepEqual(find(col({list: ['一文目。二文目。']})), ['text-two-sentences info slides[0].columns[0].list[0]']);
  // a text column (not a list) of many lines or a long line
  assert.deepEqual(find(col({text: items(L.wallLines).join('\n')})), []);
  assert.deepEqual(find(col({text: items(L.wallLines + 1).join('\n')})), ['deck-text-wall info slides[0].columns[0].text']);
  assert.deepEqual(find([{title: 't', areas: ['a'], cells: [{area: 'a', text: `・${n(L.wallLine + 1)}`}]}]), ['deck-text-wall info slides[0].cells[0].text']);
});

test('D7: columns and cells of text are placed and written as before lists came (hashes recorded from main before ADR 0127)', () => {
  const columns = [{text: '\n・在庫の数字を読む\n・グラフにする、季節の波と分けて見る\n\n'}, {caption: '進め方', text: '普通の行がここに続く、少し長めの文を書く。'.repeat(3)}];
  const cells = [{text: '・一\n・二', cell: {col: 0, row: 0, cs: 1, rs: 1}}, {caption: 'cap', text: 'あいう', cell: {col: 1, row: 0, cs: 1, rs: 1}}, {text: '下の段', cell: {col: 0, row: 1, cs: 2, rs: 1}}];
  const h = (x: unknown) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 16);
  assert.deepEqual([
    h(planDeckLayout({title: 'T'}, undefined, width, columns)),
    h(planDeckLayout({title: 'T', grid: {cols: [1, 1], rows: ['auto', 1]}}, undefined, width, cells)),
    h(planDeckSlide({title: 'T', columns}, fontsOf(), width).xml),
  ], ['0f9e282be51da0c8', '879e12fa4e311eed', '7306b3dd5e10d103']);
});
