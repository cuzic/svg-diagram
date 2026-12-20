// ADR 0116: an agenda item's status ({label, tone} written on the item, or the id of one of its kind's statuses), drawn as a badge
// (ADR 0114) in a 状態 column of the table of items: the column only when an item of the table has a status, the mistakes refused, and
// that the .pptx and the SVG slides draw the badges. Every name here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {itemStatus, itemTableFigure, MAX_ITEM_STATUSES, type DeckItem, type DeckItemKind} from '../lib/deck-items.ts';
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

const KINDS: DeckItemKind[] = [
  {id: 'approval', title: '承認事項', prefix: 'A', statuses: [{id: 'ok', label: '承認済', tone: 'new'}, {id: 'objection', label: '異論あり', tone: 'danger'}]},
  {id: 'discussion', title: '協議事項', prefix: 'K'},
];
const ITEMS: DeckItem[] = [
  {id: 'shelf', kind: 'approval', title: '倉庫の棚の追加', status: 'ok'},
  {id: 'parking', kind: 'approval', title: '駐車場の区画の変更', status: 'objection'},
  {id: 'route', kind: 'discussion', title: '配送の時間帯の見直し', status: {label: '合意', tone: 'c3'}},
  {id: 'trial', kind: 'discussion', title: '新しい梱包材の試験'},
];
type Cell = string | {badge: string; tone?: string};
const table = (spec: unknown) => (spec as {parts: {columns: {label: string}[]; rows: Cell[][]}[]}).parts[0] as {columns: {label: string}[]; rows: Cell[][]};
const deck = (slides: object[], items = ITEMS, kinds = KINDS) => ({itemKinds: kinds, items, slides});

test('itemStatus: written on the item, or named from its kind; none for no status or a name not there', () => {
  assert.deepEqual(itemStatus(ITEMS[0] as DeckItem, KINDS[0]), {label: '承認済', tone: 'new'});
  assert.deepEqual(itemStatus(ITEMS[2] as DeckItem, KINDS[1]), {label: '合意', tone: 'c3'});
  assert.deepEqual(itemStatus({id: 'x', kind: 'k', title: 'x', status: {label: '保留'}}, undefined), {label: '保留'});
  assert.equal(itemStatus(ITEMS[3] as DeckItem, KINDS[1]), undefined);
  assert.equal(itemStatus({id: 'x', kind: 'approval', title: 'x', status: 'nope'}, KINDS[0]), undefined);
  assert.equal(MAX_ITEM_STATUSES, 12);
});

test('the table: a 状態 column of badges before the page when an item of it has a status, — for the others; no column otherwise', () => {
  const both = table(itemTableFigure(deck([]), ['approval', 'discussion']));
  assert.deepEqual(both.columns.map(c => c.label), ['番号', '項目', '区分', '状態', 'ページ']);
  assert.deepEqual(both.rows.map(r => r[3]), [{badge: '承認済', tone: 'new'}, {badge: '異論あり', tone: 'danger'}, {badge: '合意', tone: 'c3'}, '—']);
  const none = table(itemTableFigure(deck([], [ITEMS[3] as DeckItem]), ['discussion']));
  assert.deepEqual(none.columns.map(c => c.label), ['番号', '項目', 'ページ'], 'no item has a status: as before');
  assert.deepEqual(validateSpec(itemTableFigure(deck([]), ['approval', 'discussion'])), []);
  // 30 rows of every column with a badge each: still a spec that validates
  const many = Array.from({length: 30}, (_, k) => ({id: `i${k}`, kind: 'discussion', title: 'あ'.repeat(80), owner: 'い'.repeat(40), due: 'う'.repeat(30), status: {label: 'え'.repeat(12), tone: 'c5'}}));
  assert.deepEqual(validateSpec(itemTableFigure(deck([], many), ['discussion'])), []);
});

test('validateDeck: a status named from a kind that has it; ids once per kind; label and tone as a badge takes them', () => {
  const at = (d: unknown) => validateDeck(d).map(i => `${i.path}: ${i.message}`);
  const table1 = {map: {items: ['approval', 'discussion']}};
  assert.deepEqual(at(deck([table1])), []);
  assert.deepEqual(at(deck([table1], [{id: 'a', kind: 'approval', title: 'a', status: 'done'}, {id: 'b', kind: 'discussion', title: 'b'}])), ['items[0].status: "done" is not one of the statuses of the kind "approval" (ok, objection)']);
  assert.deepEqual(at(deck([table1], [{id: 'a', kind: 'discussion', title: 'a', status: 'ok'}, {id: 'b', kind: 'approval', title: 'b'}])),
    ['items[0].status: names a status, but the kind "discussion" has no "statuses": list them there, or write the status here as {"label": …, "tone": …}']);
  const twice = [{...KINDS[0] as DeckItemKind, statuses: [{id: 'ok', label: 'a'}, {id: 'ok', label: 'b'}]}, KINDS[1] as DeckItemKind];
  assert.deepEqual(at(deck([table1], ITEMS.map(({status: _s, ...it}) => it), twice)), ['itemKinds[0].statuses[1].id: "ok" is itemKinds[0].statuses[0]\'s id too: give each status its own']);
  const paths = (items: unknown[]) => validateDeck(deck([table1], items as DeckItem[])).map(i => i.path);
  assert.ok(paths([{id: 'a', kind: 'discussion', title: 'a', status: {label: 'あ'.repeat(13)}}]).some(p => p.startsWith('items[0].status')), 'longer than a badge');
  assert.ok(paths([{id: 'a', kind: 'discussion', title: 'a', status: {label: '合意', tone: 'solid'}}]).some(p => p.startsWith('items[0].status')), 'not a badge\'s tone');
  assert.ok(paths([{id: 'a', kind: 'discussion', title: 'a', status: {label: '合\n意'}}]).some(p => p.startsWith('items[0].status')), 'one line');
  assert.ok(paths([{id: 'a', kind: 'discussion', title: 'a', status: {text: '合意'}}]).some(p => p.startsWith('items[0].status')), 'a label, not another field');
  assert.ok(validateDeck(deck([table1], ITEMS, [{...KINDS[0] as DeckItemKind, statuses: [{id: 'ok', label: '承認済', tone: 'bright'}]}, KINDS[1] as DeckItemKind])).some(i => i.path.startsWith('itemKinds[0].statuses[0]')));
});

const DECK = deck([
  {layout: 'cover', title: '定例の打合せ'},
  {title: '本日の議題と結果', map: {items: ['approval', 'discussion']}},
  {item: 'route'},
]);

test('the .pptx and the SVG slides (serve, site) draw the badges', async () => {
  const r = await renderDeckPptxEdge(DECK, realEngine(), {rasterize: () => new Uint8Array()});
  assert.deepEqual([r.issues, r.warnings], [[], []]);
  const xml = unzipEntry(Buffer.from(r.pptx as Uint8Array), 'ppt/slides/slide2.xml').toString();
  for (const t of ['状態', 'badge: 承認済', 'badge: 異論あり', 'badge: 合意']) assert.ok(xml.includes(t), t);

  const cfg: Config = {measure: 'font', fonts: JA_FONTS};
  installResolveHook();
  configureMeasure(cfg);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-status-'));
  try {
    const file = path.join(dir, 'deck.json');
    fs.writeFileSync(file, JSON.stringify(DECK));
    const got = loadDeck(file);
    assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
    assert.deepEqual(table(got.loaded.deck.slides[1]?.figure).rows.map(row => row.at(-2)), [{badge: '承認済', tone: 'new'}, {badge: '異論あり', tone: 'danger'}, {badge: '合意', tone: 'c3'}, '—']);
    const drawn = await renderDeck(got.loaded, cfg);
    assert.deepEqual(drawn.errors, []);
    const plain = deck(DECK.slides, ITEMS.map(({status: _s, ...it}) => it));
    fs.writeFileSync(file, JSON.stringify(plain));
    const before = loadDeck(file);
    assert.ok(before.ok);
    assert.notEqual((await renderDeck(before.loaded, cfg)).slides[1]?.svg, drawn.slides[1]?.svg, 'the badges are drawn');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('ADR review: each bad status is said once, where it is written; an unresolved one draws no badge; no emoji; the column as wide as its badges', () => {
  const table1 = {map: {items: ['approval', 'discussion']}};
  const at = (items: unknown[], kinds = KINDS) => validateDeck(deck([table1], items as DeckItem[], kinds)).map(i => i.path);
  const other = {id: 'z', kind: 'approval', title: 'z'};
  for (const status of [{label: 'あ'.repeat(13)}, {label: '合意', tone: 'red'}, {label: '合意', extra: 1}, {label: ' '}]) {
    const found = at([{id: 'a', kind: 'discussion', title: 'a', status}, other]);
    assert.equal(found.length, 1, JSON.stringify(status));
    assert.ok(found[0]?.startsWith('items[0].status'), JSON.stringify(found));
  }
  const badKind = [{...KINDS[0] as DeckItemKind, statuses: [{id: 'ok', label: 'あ'.repeat(13)}]}, KINDS[1] as DeckItemKind];
  assert.deepEqual(at([{id: 'a', kind: 'approval', title: 'a', status: 'ok'}, {id: 'b', kind: 'discussion', title: 'b'}], badKind).map(p => p.replace(/\.label$/, '')), ['itemKinds[0].statuses[0]']);
  // a name not in the kind: said once, and the table has no column for it
  assert.equal(at([{id: 'a', kind: 'approval', title: 'a', status: 'nope'}, {id: 'b', kind: 'discussion', title: 'b'}]).length, 1);
  assert.deepEqual(table(itemTableFigure(deck([], [{id: 'a', kind: 'approval', title: 'a', status: 'nope'}]), ['approval'])).columns.map(c => c.label), ['番号', '項目', 'ページ']);
  // emoji, and an id a {ref:…} could be
  assert.deepEqual(at([{id: 'a', kind: 'discussion', title: 'a', status: {label: '🟢合意'}}, other]), ['items[0].status.label']);
  assert.deepEqual(at([other], [{...KINDS[0] as DeckItemKind, statuses: [{id: 'ok', label: '🟢承認'}]}, KINDS[1] as DeckItemKind]).filter(p => p.startsWith('itemKinds')), ['itemKinds[0].statuses[0].label']);
  assert.deepEqual(at([other], [{...KINDS[0] as DeckItemKind, statuses: [{id: '承認', label: '承認済'}]}, KINDS[1] as DeckItemKind]).filter(p => p.startsWith('itemKinds')), ['itemKinds[0].statuses[0].id']);
  // the column: 2 for short badges, wider for long ones (up to 4)
  const flex = (label: string) => (itemTableFigure(deck([], [{id: 'a', kind: 'discussion', title: 'a', status: {label}}]), ['discussion']) as {parts: {columns: {label: string; flex: number}[]}[]}).parts[0]?.columns.find(c => c.label === '状態')?.flex;
  assert.deepEqual([flex('合意'), flex('異論あり'), flex('ありありありあり'), flex('あ'.repeat(12))], [2, 3, 4, 4]);
});

test('code review fixes: an emoji status is said once however many rows repeat it; the schema\'s mistakes are not said again; one rule for the checked and the drawn table', () => {
  const emoji = [{id: 'a', title: 'A', statuses: [{id: 'ok', label: '😀😀承認', tone: 'new'}]}];
  const many = Array.from({length: 16}, (_, k) => ({id: `i${k}`, kind: 'a', title: `項目 ${k}`, status: 'ok'}));
  assert.deepEqual(validateDeck({itemKinds: emoji, items: many, slides: [{map: {items: 'a'}}]}).map(i => i.path), ['itemKinds[0].statuses[0].label']);
  const one = (kinds: unknown, status: unknown) => validateDeck({itemKinds: kinds, items: [{id: 'i', kind: 'a', title: 't', status}], slides: [{map: {items: 'a'}}]}).map(i => i.path);
  assert.equal(one([{id: 'a', title: 'A', statuses: [{id: 'ok', label: 'x'}]}], ' ').length, 1, 'an empty name');
  assert.equal(one([{id: 'a', title: 'A', statuses: []}], 'ok').length, 1, 'an empty list of statuses');
  assert.equal(one([{id: 'a', title: 'A', statuses: {id: 'ok', label: 'x'}}], 'ok').length, 1, 'statuses that are not a list');
  // an id on a status written on the item: refused by the schema, and no badge in either table
  assert.equal(itemStatus({id: 'i', kind: 'a', title: 't', status: {id: 'x', label: '済'} as never}, undefined), undefined);
  assert.equal(itemStatus({id: 'i', kind: 'a', title: 't', status: 'ok'}, {id: 'a', title: 'A', statuses: {} as never}), undefined, 'statuses not a list: no crash');
});
