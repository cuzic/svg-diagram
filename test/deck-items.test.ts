// ADR 0110: a deck's agenda items: the labels numbered per kind in the order of the slides (itemLabels), a slide's title headed by its
// item's label (withItems), the table of items a slide's `map: {items}` draws (itemTableFigure), the mistakes refused (itemIssues), the page
// numbers (slidePages), and that the .pptx and the SVG slides of serve / site draw the same. Every name and item here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {deckItemFields, itemDeckOf, ITEM_TABLE_TITLE, itemIssues, itemLabels, itemTableFigure, mapItemsField, mapKinds, slideItemFields, withItems, type DeckItem, type DeckItemKind} from '../lib/deck-items.ts';
import {slidePages} from '../lib/deck-pages.ts';
import {prepareDeck} from '../lib/deck-prepare.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {validateSpec} from '../lib/spec.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {closeMeasurer} from '../lib/dsl.ts';

test.after(() => closeMeasurer());

const KINDS: DeckItemKind[] = [{id: 'decision', title: '決定事項', prefix: 'D'}, {id: 'approval', title: '承認事項', prefix: 'A'}, {id: 'discussion', title: '協議事項', prefix: 'K'}];
const ITEMS: DeckItem[] = [
  {id: 'shelf', kind: 'approval', title: '倉庫の棚の追加'},
  {id: 'route', kind: 'discussion', title: '配送の時間帯の見直し', owner: '物流チーム', due: '1 月末'},
  {id: 'trial', kind: 'discussion', title: '新しい梱包材の試験'},
  {id: 'lunch', kind: 'decision', title: '社内の昼食会の日程'},
  {id: 'parking', kind: 'approval', title: '駐車場の区画の変更'},
];
type Row = (string | number)[];
const table = (spec: unknown) => (spec as {parts: {title: string; columns: {label: string}[]; rows: Row[]}[]}).parts[0] as {title: string; columns: {label: string}[]; rows: Row[]};

test('slidePages: every slide is one page, the first is 1', () => {
  assert.deepEqual(slidePages([{layout: 'cover'}, {}, {layout: 'here'}, {}]), [1, 2, 3, 4]);
  assert.deepEqual(slidePages([]), []);
});

test('itemLabels: each kind numbered in the order of the slides; items on no slide after, as written; a label of its own wins and counts', () => {
  const deck = {itemKinds: KINDS, items: ITEMS, slides: [{item: 'trial'}, {title: 'x'}, {item: 'route'}, {item: 'trial'}, {item: 'lunch'}]};
  assert.deepEqual(Object.fromEntries(itemLabels(deck)), {trial: 'K1', route: 'K2', lunch: 'D1', shelf: 'A1', parking: 'A2'});
  // reordering the slides renumbers the items
  assert.deepEqual(itemLabels({...deck, slides: [{item: 'route'}, {item: 'trial'}]}).get('route'), 'K1');
  // an own label is used as it is and takes no number; the numbers skip the labels of the kind (ADR 0110 D3's example: K2, –, – → K2, K1, K3)
  const own = itemLabels({itemKinds: KINDS, items: [{id: 'a', kind: 'discussion', title: 'a', label: 'K9'}, {id: 'b', kind: 'discussion', title: 'b'}], slides: [{item: 'a'}, {item: 'b'}]});
  assert.deepEqual([own.get('a'), own.get('b')], ['K9', 'K1']);
  const skip = itemLabels({itemKinds: KINDS, items: [{id: 'a', kind: 'discussion', title: 'a', label: 'K2'}, {id: 'b', kind: 'discussion', title: 'b'}, {id: 'c', kind: 'discussion', title: 'c'}], slides: [{item: 'a'}, {item: 'b'}, {item: 'c'}]});
  assert.deepEqual([skip.get('a'), skip.get('b'), skip.get('c')], ['K2', 'K1', 'K3']);
  // a kind without a prefix gives no label
  assert.equal(itemLabels({itemKinds: [{id: 'n', title: 'N'}], items: [{id: 'a', kind: 'n', title: 'a'}], slides: []}).get('a'), undefined);
});

test('withItems: the title is headed by the label (the item\'s title when the slide has none); a question slide\'s question; twice is once', () => {
  const plain = {slides: [{title: 't'}]};
  assert.equal(withItems(plain), plain);
  const deck = {itemKinds: KINDS, items: ITEMS, slides: [{item: 'route'}, {item: 'route', title: '時間帯の案'}, {layout: 'question', question: 'どの案にするか', item: 'trial'}, {item: 'nolabel'}]};
  const out = withItems({...deck, items: [...ITEMS, {id: 'nolabel', kind: 'none', title: '番号なし'}], itemKinds: [...KINDS, {id: 'none', title: 'その他'}]});
  const slides = out.slides as {title?: string; question?: string; item?: string}[];
  assert.deepEqual(slides.map(s => s.title ?? s.question), ['K1 配送の時間帯の見直し', 'K1 時間帯の案', 'K2 どの案にするか', '番号なし']);
  assert.ok(slides.every(s => s.item === undefined), 'item is taken out');
  assert.deepEqual(withItems(out), out, 'a deck drawn already stays as it is');
  // the question becomes the title after the question slide is rewritten, with its label
  const prepared = prepareDeck({...deck, slides: [deck.slides[2]]} as never) as {slides: {title?: string}[]};
  assert.equal(prepared.slides[0]?.title, 'K1 どの案にするか');
});

test('itemTableFigure: label, item, (kind), (owner), (due), page; in the order of the kinds asked, then of the slides; — where there is none', () => {
  const deck = {itemKinds: KINDS, items: ITEMS, slides: [{layout: 'cover', title: 'C'}, {map: {items: 'discussion'}}, {item: 'trial'}, {item: 'route'}, {item: 'route'}]};
  const one = table(itemTableFigure(deck, ['discussion']));
  assert.equal(one.title, '協議事項');
  assert.deepEqual(one.columns.map(c => c.label), ['番号', '項目', '担当', '期限', 'ページ']);
  assert.deepEqual(one.rows, [['K1', '新しい梱包材の試験', '—', '—', '3'], ['K2', '配送の時間帯の見直し', '物流チーム', '1 月末', '4']]);
  const two = table(itemTableFigure(deck, ['approval', 'decision']));
  assert.equal(two.title, ITEM_TABLE_TITLE);
  assert.deepEqual(two.columns.map(c => c.label), ['番号', '項目', '区分', 'ページ']);
  assert.deepEqual(two.rows, [['A1', '倉庫の棚の追加', '承認事項', '—'], ['A2', '駐車場の区画の変更', '承認事項', '—'], ['D1', '社内の昼食会の日程', '決定事項', '—']]);
  assert.equal(itemTableFigure(deck, ['nope']), null);
  assert.deepEqual(validateSpec(itemTableFigure(deck, ['decision', 'approval', 'discussion'])), []);
  const long = {itemKinds: KINDS, items: Array.from({length: 30}, (_, k) => ({id: `i${k}`, kind: 'discussion', title: 'あ'.repeat(80), owner: 'い'.repeat(40), due: 'う'.repeat(30)})), slides: []};
  assert.deepEqual(validateSpec(itemTableFigure(long, ['discussion'])), [], 'long names are clipped to what a table takes');
  const longRows = table(itemTableFigure(long, ['discussion'])).rows;
  assert.ok([...String(longRows[0]?.[1])].length >= 50, 'the item\'s name keeps most of its room: the label and the page take little');
  assert.equal(table(itemTableFigure({...long, items: long.items.slice(0, 3)}, ['discussion'])).rows[0]?.[1], 'あ'.repeat(80), 'a short table is not cut');
  const all3 = {itemKinds: KINDS, items: [...long.items.slice(0, 10), ...Array.from({length: 20}, (_, k) => ({id: `j${k}`, kind: 'decision', title: 'え'.repeat(80), owner: 'お'.repeat(40), due: 'か'.repeat(30)}))], slides: []};
  assert.deepEqual(validateSpec(itemTableFigure(all3, ['discussion', 'decision'])), [], '30 rows of 6 columns');
  // withItems puts the table in place of the map
  const s = withItems(deck).slides[1] as {map?: unknown; figure?: unknown};
  assert.deepEqual([s.map, table(s.figure).rows.length], [undefined, 2]);
});

test('mapKinds and the schema fields', () => {
  assert.deepEqual([mapKinds({items: 'a'}), mapKinds({items: ['a', 'b']}), mapKinds({}), mapKinds(undefined)], [['a'], ['a', 'b'], undefined, undefined]);
  assert.deepEqual(Object.keys(deckItemFields()), ['itemKinds', 'items']);
  assert.deepEqual(Object.keys(slideItemFields()), ['item']);
  assert.ok(mapItemsField().oneOf);
  // what the check draws a table from: the well-formed kinds and items only
  assert.deepEqual(itemDeckOf({itemKinds: [{id: 'k', title: 'K', prefix: 7}, {id: 'x'}], items: [{id: 'a', kind: 'k', title: 'A', owner: 'o', due: 3}, {id: 'b', kind: 'k'}], slides: [null, {item: 'a'}]}),
    {itemKinds: [{id: 'k', title: 'K'}], items: [{id: 'a', kind: 'k', title: 'A', owner: 'o'}], slides: [{}, {item: 'a'}]});
  assert.deepEqual(itemDeckOf(null), {itemKinds: [], items: [], slides: []});
});

const at = (deck: unknown) => validateDeck(deck).map(i => `${i.path}: ${i.message}`);
const paths = (deck: unknown) => validateDeck(deck).map(i => i.path);

test('validateDeck: a deck of items, a slide without a title of its own and a table of items without sections are fine', () => {
  assert.deepEqual(at({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval']}}, {item: 'route'}, {item: 'trial', figure: {version: 1, title: '比較', parts: [{type: 'table', columns: [{label: 'a'}], rows: [['b']]}]}}]}), []);
});

test('validateDeck: ids, kinds and items named are the deck\'s', () => {
  assert.deepEqual(paths({itemKinds: [...KINDS, KINDS[0]], items: [...ITEMS, ITEMS[0]], slides: [{map: {items: ['decision', 'approval', 'discussion']}}]}), ['itemKinds[3].id', 'items[5].id', 'itemKinds[3].prefix']);
  assert.deepEqual(at({items: ITEMS, slides: [{title: 't'}]})[0], 'items: needs "itemKinds": list the kinds of item there (such as {"id": "discussion", "title": "協議事項", "prefix": "K"})');
  assert.match(at({itemKinds: KINDS, items: [{id: 'a', kind: 'report', title: 'a'}], slides: [{item: 'a'}]})[0] ?? '', /^items\[0\]\.kind: "report" is not one of the deck's itemKinds \(decision, approval, discussion\)/);
  assert.match(at({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion']}}, {item: 'rout'}]})[0] ?? '', /^slides\[1\]\.item: "rout" is not an item of the deck \(shelf, route/);
  assert.deepEqual(paths({slides: [{item: 'a'}]}), ['slides[0].item']);
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'nope']}}, {item: 'route'}, {item: 'trial'}]}), ['slides[0].map.items[2]']);
  assert.deepEqual(paths({slides: [{map: {items: 'decision'}}]}), ['slides[0].map.items']);
});

test('validateDeck: an item on a cover or a "here" slide; a title that writes the label; labels that clash; an item shown nowhere', () => {
  const all = {map: {items: ['decision', 'approval', 'discussion']}};
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [all, {layout: 'cover', title: 'C', item: 'route'}]}), ['slides[1].item']);
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, sections: [{id: 'p', title: 'P'}], slides: [all, {layout: 'here', section: 'p', item: 'route'}]}), ['slides[1].item']);
  assert.deepEqual(at({itemKinds: KINDS, items: ITEMS, slides: [all, {item: 'route', title: 'K1 配送'}]}), ['slides[1].title: starts with the item\'s label "K1", which is put there by itself: take it out of the title']);
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [all, {layout: 'question', item: 'route', question: 'K1　どうするか'}]}), ['slides[1].question']);
  assert.deepEqual(at({itemKinds: KINDS, items: ITEMS, slides: [all, {item: 'route', title: 'K10 は別'}]}), [], 'K10 is not K1');
  // a number by hand never clashes with the automatic ones, whatever the order of the slides; two by hand do (across kinds too)
  const mixed = {itemKinds: KINDS, items: [{id: 'a', kind: 'discussion', title: 'a'}, {id: 'b', kind: 'discussion', title: 'b', label: 'K1'}], slides: [{item: 'a'}, {item: 'b'}]};
  assert.deepEqual([at(mixed), at({...mixed, slides: [{item: 'b'}, {item: 'a'}]})], [[], []]);
  const twice = {itemKinds: KINDS, items: [{id: 'a', kind: 'discussion', title: 'a', label: 'X1'}, {id: 'b', kind: 'decision', title: 'b', label: 'X1'}], slides: [{item: 'a'}, {item: 'b'}]};
  assert.deepEqual(at(twice), ['items[1].label: its label "X1" is items[0]\'s too: give each item a label of its own']);
  assert.deepEqual(at({itemKinds: [...KINDS, {id: 'other', title: 'その他', prefix: 'K'}], items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion']}}]}), ['itemKinds[3].prefix: "K" is itemKinds[2]\'s prefix too: their labels would be the same (give each kind its own)']);
  // a title too long with its label
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [all, {item: 'route', title: 'あ'.repeat(118)}]}), ['slides[1].title']);
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [all, {item: 'route', title: 'あ'.repeat(117)}]}), []);
  assert.deepEqual(at({itemKinds: KINDS, items: ITEMS, slides: [{item: 'route'}]}).map(m => m.split(':')[0]), ['items[0]', 'items[2]', 'items[3]', 'items[4]']);
  assert.match(at({itemKinds: KINDS, items: ITEMS, slides: [{item: 'route'}]})[0] ?? '', /is on no slide and in no table of items/);
});

test('validateDeck: a table of items is not a map of sections, not on a "here" slide, and holds 30 rows', () => {
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion'], detail: 'parts'}}]}), ['slides[0].map.detail']);
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion']}, figure: {version: 1, parts: []}}]}).includes('slides[0].figure'), true);
  const of = (kind: string, n: number) => Array.from({length: n}, (_, k) => ({id: `${kind}${k}`, kind, title: `項目 ${k}`}));
  assert.deepEqual(at({itemKinds: KINDS, items: of('discussion', 31), slides: [{map: {items: 'discussion'}}]}), [
    'items[30]: is item 31 of the kind "discussion": a kind holds 30 (as many as one table shows): split it into two kinds',
    'slides[0].map.items: lists 31 items; a table holds 30: draw the kinds on tables of their own']);
  assert.deepEqual(at({itemKinds: KINDS, items: [...of('discussion', 20), ...of('decision', 11)], slides: [{map: {items: ['discussion', 'decision']}}]}), ['slides[0].map.items: lists 31 items; a table holds 30: draw the kinds on tables of their own']);
  // a kind with no items, and a kind named twice
  assert.deepEqual(at({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion', 'approval']}}]}), ['slides[0].map.items[3]: names "approval" a second time: write each kind once']);
  assert.deepEqual(at({itemKinds: KINDS, items: [ITEMS[0] as DeckItem], slides: [{map: {items: ['approval', 'decision']}}]}), ['slides[0].map.items[1]: the kind "decision" has no items: a table needs one (add items of the kind, or take the kind out)']);
  assert.deepEqual(itemIssues(null), []);
});

const DECK = {itemKinds: KINDS, items: ITEMS, slides: [
  {layout: 'cover', title: '定例の打合せ'},
  {title: '本日の協議事項', map: {items: 'discussion'}},
  {item: 'trial', lead: '梱包材を 2 種類で比べる'},
  {item: 'route', title: '時間帯の案'},
  {title: '承認・決定事項', map: {items: ['approval', 'decision']}},
]};

test('the .pptx and the SVG slides (serve, site) draw the same labels, titles and table', async () => {
  const r = await renderDeckPptxEdge(DECK, realEngine(), {rasterize: () => new Uint8Array()});
  assert.deepEqual([r.issues, r.warnings], [[], []]);
  const zip = Buffer.from(r.pptx as Uint8Array), xml = (n: number) => unzipEntry(zip, `ppt/slides/slide${n}.xml`).toString();
  for (const t of ['協議事項', '番号', 'ページ', 'K1', '新しい梱包材の試験', 'K2', '配送の時間帯の見直し', '物流チーム']) assert.ok(xml(2).includes(t), t);
  assert.ok(xml(3).includes('K1 新しい梱包材の試験'));
  assert.ok(xml(4).includes('K2 時間帯の案'));
  for (const t of ['議題の一覧', 'A1', '倉庫の棚の追加', '承認事項', 'D1']) assert.ok(xml(5).includes(t), t);

  const cfg: Config = {measure: 'font', fonts: JA_FONTS};
  installResolveHook();
  configureMeasure(cfg);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-items-'));
  try {
    const file = path.join(dir, 'deck.json');
    fs.writeFileSync(file, JSON.stringify(DECK));
    const got = loadDeck(file);
    assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
    const drawn = await renderDeck(got.loaded, cfg);
    assert.deepEqual(drawn.errors, []);
    assert.deepEqual(drawn.slides.map(s => s?.title), ['定例の打合せ', '本日の協議事項', 'K1 新しい梱包材の試験', 'K2 時間帯の案', '承認・決定事項']);
    const figure = got.loaded.deck.slides[1]?.figure;
    assert.deepEqual(table(figure).rows.map(row => [row[0], row.at(-1)]), [['K1', '3'], ['K2', '4']], 'the pages are the slide numbers, the cover counted');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('review fixes: a table checked as the spec it becomes; text counted as a spec counts it; labels never clash across kinds; titles headed without a space; one error per mistake', async () => {
  // 1: 60 emoji in the table is said at the map's items, not at a figure the author never wrote
  const emoji = {itemKinds: KINDS, items: Array.from({length: 30}, (_, k) => ({id: `i${k}`, kind: 'discussion', title: `🚚 配送 ${k}`, owner: '👤'})), slides: [{title: 'list', map: {items: 'discussion'}}]};
  assert.deepEqual(validateDeck(emoji).map(i => i.path), ['slides[0].map.items']);
  // 2: characters outside the BMP count twice, as the spec counts them
  const wide = {itemKinds: KINDS, items: Array.from({length: 30}, (_, k) => ({id: `w${k}`, kind: k % 2 ? 'discussion' : 'decision', label: `ラベル${String(k).padStart(4, '0')}`, title: '𠮷'.repeat(40), owner: '𠮷'.repeat(20), due: '𠮷'.repeat(15)})), slides: []};
  assert.deepEqual(validateSpec(itemTableFigure(wide, ['decision', 'discussion'])), []);
  assert.equal(table(itemTableFigure({...wide, items: wide.items.slice(0, 2)}, ['decision', 'discussion'])).rows[0]?.[1], '𠮷'.repeat(40), 'a short table is not cut');
  // 3: a label written on one kind is skipped by the numbers of another; a prefix ending in a digit is refused
  const across = {itemKinds: KINDS, items: [{id: 'a', kind: 'approval', title: 'a', label: 'K1'}, {id: 'b', kind: 'discussion', title: 'b'}], slides: [{item: 'a'}, {item: 'b'}]};
  assert.deepEqual([at(across), itemLabels(across).get('b')], [[], 'K2']);
  assert.deepEqual(paths({itemKinds: [{id: 'k', title: 'K', prefix: 'K'}, {id: 'k1', title: 'K1', prefix: 'K1'}], items: [{id: 'a', kind: 'k', title: 'a'}, {id: 'b', kind: 'k1', title: 'b'}], slides: [{item: 'a'}, {item: 'b'}]}), ['itemKinds[1].prefix']);
  // 5: 「K1配送」 is headed by K1 too; 「K10 …」 and 「K1a」 are not
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion']}}, {item: 'route', title: 'K1配送の見直し'}]}), ['slides[1].title']);
  assert.deepEqual(paths({itemKinds: KINDS, items: ITEMS, slides: [{map: {items: ['decision', 'approval', 'discussion']}}, {item: 'route', title: 'K1a 案'}]}), []);
  // 6: an item of an unknown kind is told about its kind only
  assert.deepEqual(paths({itemKinds: KINDS, items: [{id: 'a', kind: 'report', title: 'a'}], slides: [{title: 't'}]}), ['items[0].kind']);
  // 4: an item's slide with a .ts figure and no title gets no stand-in title (which a label "-" would have said is headed by it)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-items-ts-'));
  try {
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({itemKinds: KINDS, items: [{id: 'a', kind: 'discussion', title: 'あ', label: '-'}], slides: [{item: 'a', figure: path.resolve(import.meta.dirname, '../examples/bars.ts')}]}));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
    assert.equal(got.loaded.deck.slides[0]?.title, '- あ');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
