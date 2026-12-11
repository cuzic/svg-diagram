// ADR 0098: the map of a deck drawn from its sections (a slide's `map`), and the "here" slide (`layout: "here"`) made from a section: the
// spec they become (mapFigure), the slides they become (withMaps), the mistakes they refuse (validateDeck), and that they draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import {HERE_LABELS, mapFigure, withMaps, type DeckSection} from '../lib/deck-sections.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {validateSpec} from '../lib/spec.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {closeMeasurer} from '../lib/dsl.ts';

test.after(() => closeMeasurer());

const SECTIONS: DeckSection[] = [
  {id: 'p1', title: '第 1 部 なぜ図か', short: '第 1 部'},
  {id: 'p2', title: '第 2 部 テストで縛る', short: '第 2 部', question: 'AI の困った行動を、どう止めるか', receives: '要件の書き方', passes: '判定できるテスト', sections: [
    {id: 'k1', title: 'コマ 1 受け入れテスト', question: 'どこまで書けば足りるか', sections: [
      {id: 'q1', title: '問 1', question: '例はいくつ要るか'},
      {id: 'q2', title: '問 2', question: '判定は誰がするか'},
      {id: 'q3', title: '問 3', question: '外れたらどうするか'},
    ]},
    {id: 'k2', title: 'コマ 2 単体テスト'},
  ]},
  {id: 'p3', title: '第 3 部 まとめ', short: '第 3 部'},
];
type Part = {type: string; steps?: {label: string; tone?: string}[]; current?: number; rows?: unknown; columns?: {label: string}[]; rows_?: unknown};
const parts = (spec: unknown) => (spec as {parts: Part[]}).parts;
const tableRows = (spec: unknown) => ((spec as {parts: {rows: {cells: string[]; tone?: string}[]}[]}).parts[1]?.rows ?? []).map(r => [r.cells.at(-1), r.tone ?? '']);

test('mapFigure: the parts as a chevron, the current one marked, the ones after muted; the part\'s sections as a table, each 済 / いまここ / これから', () => {
  const deck = {sections: SECTIONS, slides: [{title: 'a', section: 'p1'}, {title: 'b', section: 'k1'}, {title: 'c', section: 'k2'}]};
  const one = mapFigure(deck, 0);
  assert.deepEqual(parts(one).map(p => p.type), ['chevron'], 'a part without sections: the parts only');
  assert.deepEqual(parts(one)[0]?.steps, [{label: '第 1 部'}, {label: '第 2 部', tone: 'muted'}, {label: '第 3 部', tone: 'muted'}]);
  assert.equal(parts(one)[0]?.current, 1);
  const three = mapFigure(deck, 2);
  assert.equal(parts(three)[0]?.current, 2);
  assert.deepEqual(parts(three)[0]?.steps?.map(s => s.tone ?? ''), ['', '', 'muted']);
  assert.deepEqual(parts(three)[1]?.columns?.map(c => c.label), ['節', '答える問い', '状態']);
  assert.deepEqual(tableRows(three), [['済', ''], ['いまここ', 'accent']]);
  // on the part itself (its "here" slide), none of its sections is current yet
  assert.deepEqual(tableRows(mapFigure(deck, 1, {current: 'p2'})), [['これから', 'muted'], ['これから', 'muted']]);
  assert.deepEqual(parts(mapFigure(deck, 2, {detail: 'parts'})).map(p => p.type), ['chevron']);
  assert.equal(mapFigure({sections: SECTIONS, slides: [{title: 'x'}]}, 0), null, 'before any section, no current: no map');
  assert.equal(parts(mapFigure({sections: SECTIONS, slides: [{title: 'x'}]}, 0, {current: 'p3'}))[0]?.current, 3);
  // more than 8 parts wrap
  const many = Array.from({length: 10}, (_, k) => ({id: `s${k}`, title: `部 ${k + 1}`}));
  assert.equal(parts(mapFigure({sections: many, slides: [{section: 's4'}]}, 0))[0]?.rows, 'auto');
});

test('mapFigure: questions are answered when all their slides come before this one, being answered when this slide is in one, else not yet', () => {
  const slides = [{title: 'q1-a', section: 'q1'}, {title: 'q1-b'}, {title: 'q3', section: 'q3'}, {title: 'map', section: 'k1', map: {detail: 'questions' as const}}, {title: 'q2', section: 'q2'}];
  const deck = {sections: SECTIONS, slides};
  assert.deepEqual(tableRows(mapFigure(deck, 3, {detail: 'questions'})), [['答えた', ''], ['まだ', 'muted'], ['答えた', '']]);
  assert.deepEqual(tableRows(mapFigure(deck, 1, {detail: 'questions'})), [['いまここ', 'accent'], ['まだ', 'muted'], ['まだ', 'muted']]);
  assert.deepEqual((mapFigure(deck, 3, {detail: 'questions'}) as {parts: {rows: {cells: string[]}[]}[]}).parts[1]?.rows.map(r => r.cells[0]), ['例はいくつ要るか', '判定は誰がするか', '外れたらどうするか'], 'the question, else the title');
});

test('every map is a spec that validates', () => {
  const deck = {sections: SECTIONS, slides: [{title: 'a', section: 'q2'}]};
  for (const detail of ['parts', 'chapters', 'questions'] as const) assert.deepEqual(validateSpec(mapFigure(deck, 0, {detail})), [], detail);
  const long = [{id: 'a', title: 'あ'.repeat(80), short: 'い'.repeat(30)}, {id: 'b', title: 'う'.repeat(80), sections: [{id: 'c', title: 'え'.repeat(80), question: 'お'.repeat(120)}]}];
  assert.deepEqual(validateSpec(mapFigure({sections: long, slides: [{section: 'c'}]}, 0)), [], 'long names are clipped to what the parts take');
});

test('withMaps: a "here" slide takes its section\'s title, question and what it receives and passes; what the slide writes wins', () => {
  const plain = {slides: [{title: 't'}]};
  assert.equal(withMaps(plain), plain);
  const out = withMaps({sections: SECTIONS, slides: [{layout: 'here', section: 'p2'}, {layout: 'here', title: '自分の題', lead: '自分のリード', callouts: [{text: '自分の'}]}, {title: 'm', map: {}}]});
  const [here, own, map] = out.slides as {title?: string; lead?: string; callouts?: unknown; figure?: unknown; layout?: string; map?: unknown}[];
  assert.deepEqual([here?.title, here?.lead, here?.callouts, here?.layout], ['第 2 部 テストで縛る', 'AI の困った行動を、どう止めるか',
    [{label: HERE_LABELS.receives, text: '要件の書き方'}, {label: HERE_LABELS.passes, text: '判定できるテスト'}], undefined]);
  assert.ok(here?.figure);
  assert.deepEqual([own?.title, own?.lead, own?.callouts], ['自分の題', '自分のリード', [{text: '自分の'}]]);
  assert.deepEqual([map?.title, map?.map, parts(map?.figure)[0]?.current], ['m', undefined, 2]);
});

test('validateDeck: a map or a "here" slide has no figure or columns of its own, needs a section, and names one that is there', () => {
  const at = (slides: unknown[]) => validateDeck({sections: SECTIONS, slides}).map(i => `${i.path}: ${i.message}`);
  assert.deepEqual(at([{layout: 'here', section: 'p2'}, {map: {}}, {map: {current: 'p1', detail: 'questions'}}]), []);
  assert.deepEqual(at([{layout: 'here'}]), ['slides[0].layout: has no section to draw the map for: give the slide a "section" (or one before it), or the map a "current"']);
  assert.deepEqual(at([{title: 't', map: {}}]).map(m => m.split(':')[0]), ['slides[0].map']);
  assert.deepEqual(at([{title: 't', section: 'p1', map: {current: 'zz'}}]), ['slides[0].map.current: "zz" is not a section of the deck']);
  // ADR 0096 D1: a slide's areas are not drawn on a map slide either
  assert.deepEqual(at([{layout: 'here', section: 'p2', areas: ['a'], cells: [{area: 'a', text: 'x'}]}]).map(m => m.split(':')[0]), ['slides[0].areas', 'slides[0].cells']);
  assert.deepEqual(at([{section: 'p1', map: {}, columns: [{text: 'a'}, {text: 'b'}]}]).map(m => m.split(':')[0]), ['slides[0].columns']);
  assert.deepEqual(validateDeck({sections: SECTIONS, slides: [{section: 'p1', map: {detail: 'all'}}]}).map(i => i.path), ['slides[0].map.detail']);
});

test('a "here" slide draws: the .pptx has its title, its map and its callouts', async () => {
  const r = await renderDeckPptxEdge({sections: SECTIONS, slides: [{layout: 'here', section: 'p2'}, {title: '中身', section: 'k1'}]}, realEngine(), {rasterize: () => new Uint8Array()});
  assert.deepEqual([r.issues, r.warnings], [[], []]);
  const slide1 = unzipEntry(Buffer.from(r.pptx as Uint8Array), 'ppt/slides/slide1.xml').toString();
  for (const t of ['第 2 部 テストで縛る', 'AI の困った行動を、どう止めるか', '要件の書き方', '第 1 部', '第 3 部', 'コマ 1 受け入れテスト', 'これから']) assert.ok(slide1.includes(t), t);
});

test('review fixes: a cover takes no map; another layout stays with a map; a long map stays a spec that validates', () => {
  const deck = (slides: unknown[]) => ({sections: SECTIONS, slides});
  assert.ok(validateDeck(deck([{layout: 'cover', title: 'C', map: {current: 'p2'}}])).some(i => i.path === 'slides[0].map'));
  const kept = withMaps({sections: SECTIONS, slides: [{layout: 'other' as never, title: 't', section: 'p1', map: {}}]});
  assert.equal((kept.slides[0] as {layout?: string}).layout, 'other');
  const long: DeckSection[] = [{id: 'p', title: 'P', sections: Array.from({length: 30}, (_, k) => ({id: `c${k}`, title: 'あ'.repeat(80), question: 'い'.repeat(120)}))}];
  const fig = mapFigure({sections: long, slides: [{section: 'c3'}]}, 0, {detail: 'chapters'});
  assert.deepEqual(validateSpec(fig), []);
});

test('review fix: a .ts figure written on a "here" slide is refused, not drawn in place of the map', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const {loadDeck} = await import('../lib/deck-load.ts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'here-ts-'));
  try {
    fs.writeFileSync(path.join(dir, 'fig.ts'), 'export default () => null;\n');
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({sections: SECTIONS, slides: [{layout: 'here', section: 'p1', figure: 'fig.ts'}]}));
    const r = loadDeck(path.join(dir, 'deck.json'));
    assert.equal(r.ok, false);
    assert.match(JSON.stringify(r), /slides\[0\]\.figure: is not drawn on a slide with layout \\"here\\"/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
