// ADR 0111: references between slides (`{ref:<slide id>}` replaced by the slide's page in any text of the deck) and the page number drawn
// on each slide (`pageNumbers`): what they become (withRefs, withPageNumbers), the mistakes refused (refIssues), where the number goes, and
// that the .pptx and the SVG slides of serve / site show the same pages. Every name here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {deckRefFields, pageNumbersOn, REF_FORMAT, refIssues, replaceRefs, slideIdPages, slideRefFields, withPageNumbers, withRefs} from '../lib/deck-refs.ts';
import {withCalloutObjects} from '../lib/deck-spec-core.ts';
import {prepareDeck} from '../lib/deck-prepare.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {deckTexts, PAGE_NUMBER, planDeckLayout, SLIDE_H, SLIDE_W, MARGIN_X, type TextBlock} from '../lib/deck-layout.ts';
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

const TABLE = {version: 1, title: '比較', parts: [{type: 'table', columns: [{label: '案'}, {label: '出どころ'}], rows: [['午前便', '{ref:data}']]}]};
const DECK = {slides: [
  {layout: 'cover', title: '定例の打合せ'},
  {title: '配送の案', lead: '数字は {ref:data} の表から', callouts: ['出どころ: {ref:data}'], notes: '先に {ref:data} を見せる\n次へ', figure: TABLE},
  {id: 'data', title: '参考: 配送の件数', source: '社内の集計（{ref:data}）'},
]};

test('withRefs: every text of the deck, the figures and string callouts included; the ids are taken out; twice is once', () => {
  const plain = {slides: [{title: 't'}]};
  assert.equal(withRefs(plain), plain);
  const out = prepareDeck(withCalloutObjects(validated(DECK)) as never) as unknown as {slides: {title?: string; lead?: string; callouts?: {label?: string; text: string}[]; notes?: string; source?: string; figure?: typeof TABLE; id?: string}[]};
  const [, s, d] = out.slides;
  assert.equal(s?.lead, '数字は p.3 の表から');
  assert.deepEqual(s?.callouts, [{label: '出どころ: ', text: 'p.3'}]);
  assert.equal(s?.notes, '先に p.3 を見せる\n次へ');
  assert.equal(s?.figure?.parts[0]?.rows[0]?.[1], 'p.3');
  assert.equal(d?.source, '社内の集計（p.3）');
  assert.equal(d?.id, undefined);
  assert.deepEqual(withRefs(out as never), out);
  // the deck's format; the text of sections and items, which becomes a lead or a table
  const fmt = withRefs({refFormat: '{page} ページ', slides: [{title: '{ref:a}'}, {id: 'a', title: '{ref: a } と {ref:a}'}]});
  assert.deepEqual(fmt.slides.map(s => (s as {title: string}).title), ['2 ページ', '2 ページ と 2 ページ'], 'spaces around the id are allowed');
  assert.equal(fmt.refFormat, '{page} ページ', 'the format itself is not replaced');
  // replaceRefs keeps the ids (what is checked), withRefs takes them out (what is drawn)
  assert.deepEqual(replaceRefs({slides: [{id: 'a', title: '{ref:a}'}]}), {slides: [{id: 'a', title: 'p.1'}]});
  assert.equal(replaceRefs(null), null);
  const here = prepareDeck({sections: [{id: 'p', title: 'P', question: '{ref:x} で答える'}], slides: [{layout: 'here', section: 'p'}, {id: 'x', title: 'x'}]} as never) as {slides: {lead?: string}[]};
  assert.equal(here.slides[0]?.lead, 'p.2 で答える');
});

const validated = <T>(deck: T): T => { const issues = validateDeck(deck); assert.deepEqual(issues, []); return deck; };

test('slideIdPages: the page of each slide id, the cover counted', () => {
  assert.deepEqual(Object.fromEntries(slideIdPages(DECK.slides)), {data: 3});
  assert.equal(REF_FORMAT, 'p.{page}');
  assert.deepEqual(Object.keys(deckRefFields()), ['refFormat', 'pageNumbers']);
  assert.deepEqual(Object.keys(slideRefFields()), ['id']);
});

test('refIssues: an id no slide has, a reference not closed or with no id, ids twice or not ASCII, a format without its page; each where it is written', () => {
  const at = (deck: unknown) => validateDeck(deck).map(i => `${i.path}: ${i.message}`);
  assert.deepEqual(at({slides: [{id: 'a', title: 'a'}, {title: '{ref:b}'}]}), ['slides[1].title: {ref:b}: "b" is not the id of a slide (a)']);
  assert.deepEqual(at({slides: [{title: '{ref:b}'}]}), ['slides[0].title: {ref:b}: no slide has an id (a text): give the slide it names "id": "b"']);
  assert.deepEqual(at({slides: [{id: 'a', title: 'a', lead: '{ref:} と {ref:a'}]}), ['slides[0].lead: has {ref:} with no slide id in it: write {ref:<the id of a slide>}', 'slides[0].lead: has a {ref: that is not closed: write {ref:<the id of a slide>}']);
  assert.deepEqual(at({slides: [{id: 'a', title: 'a'}, {id: 'a', title: 'b'}]}), ['slides[1].id: "a" is slides[0]\'s id too: give each slide its own']);
  assert.deepEqual(at({slides: [{id: '参考', title: 'a'}]}).map(m => m.split(':')[0]), ['slides[0].id']);
  assert.deepEqual(at({refFormat: 'p.', slides: [{title: 'a'}]}).map(m => m.split(':')[0]), ['refFormat']);
  assert.deepEqual(at({refFormat: '{page}-{page}', slides: [{title: 'a'}]}).map(m => m.split(':')[0]), ['refFormat']);
  assert.deepEqual(at({refFormat: '{page}{ref:x}', slides: [{title: 'a'}]}).map(m => m.split(':')[0]), ['refFormat'], 'no other braces (and the format is not searched for references)');
  // one issue per id and text, however often it is written
  assert.deepEqual(at({slides: [{id: 'a', title: '{ref:b} {ref:b} {ref:c}'}]}).length, 2);
  // the rest is checked as drawn: a figure label of 20 characters with a reference that draws shorter is fine; one that draws longer is not
  const titled = (t: string) => ({version: 1, title: 'f', parts: [{type: 'table', title: t, columns: [{label: 'a'}], rows: [['b']]}]});
  const forty = 'あ'.repeat(20) + '{ref:cost-breakdown}'; // 40 as written, 24 as drawn
  assert.deepEqual(at({slides: [{id: 'cost-breakdown', title: 't', figure: titled(forty + 'いう')}]}), [], 'a table title (40) of 42 as written, 26 as drawn');
  assert.deepEqual(at({refFormat: '（{page} ページを参照）', slides: [{id: 'a', title: 't', figure: titled('あ'.repeat(33) + '{ref:a}')}]}).map(m => m.split(':')[0]), ['slides[0].figure.parts[0].title'], '40 as written, 43 as drawn');
  // in a figure, in notes, in a string callout (placed on the string, as other issues of a string callout are)
  assert.deepEqual(validateDeck({slides: [{title: 't', figure: {...TABLE}}]}).map(i => i.path), ['slides[0].figure.parts[0].rows[0][1]']);
  assert.deepEqual(validateDeck({slides: [{title: 't', notes: 'a\n{ref:zz}'}]}).map(i => i.path), ['slides[0].notes']);
  assert.deepEqual(validateDeck({slides: [{title: 't', callouts: ['出どころ: {ref:zz}']}]}).map(i => i.path), ['slides[0].callouts[0]']);
  assert.deepEqual(refIssues(null), []);
});

test('withPageNumbers: each slide but a cover shows its page; on by default in a deck with a reference or a table of items', () => {
  const out = withPageNumbers({slides: [{layout: 'cover', title: 'C'}, {title: 'a'}, {title: 'b'}]});
  assert.deepEqual(out.slides.map(s => (s as {page?: string}).page), [undefined, '2', '3']);
  assert.deepEqual([pageNumbersOn({slides: [{title: 'a'}]}), pageNumbersOn({pageNumbers: true, slides: [{title: 'a'}]}), pageNumbersOn({slides: [{title: '{ref:a}', id: 'a'}]}),
    pageNumbersOn({pageNumbers: false, slides: [{title: '{ref:a}', id: 'a'}]}), pageNumbersOn({slides: [{map: {items: 'k'}}]}), pageNumbersOn({refFormat: '{page}', slides: [{title: 'a'}]})], [false, true, true, false, true, false]);
  const plain = {slides: [{title: 'a'}]};
  assert.equal(prepareDeck(plain), plain, 'a deck without references, tables or pageNumbers is as it was');
});

const w = (t: string, size: number) => [...t].length * size * 0.6;

test('the page number: right-aligned in the bottom margin, under the source; nothing else moves; measured; not on a cover', () => {
  const s = {title: '題', lead: 'リード', source: '出典', callouts: [{text: '枠'}]};
  const without = planDeckLayout(s, {w: 400, h: 300}, w), withIt = planDeckLayout({...s, page: '12'}, {w: 400, h: 300}, w);
  const page = withIt.top.find(b => b.name === 'page number') as TextBlock;
  assert.deepEqual([page.align, page.wrap, page.x, page.width, page.y, page.size, page.lines[0]?.[0]?.text], ['right', 'none', MARGIN_X, SLIDE_W - 2 * MARGIN_X, PAGE_NUMBER.y, 13, '12']);
  assert.ok(page.y + page.pitch <= SLIDE_H, 'inside the slide');
  const source = withIt.bottom.flat().find(b => b.name === 'source') as TextBlock;
  assert.ok(source.y + source.lines.length * source.pitch <= page.y, 'under the source');
  assert.deepEqual({...withIt, top: withIt.top.filter(b => b !== page)}, without, 'the other blocks are where they were');
  assert.ok(deckTexts({...s, page: '12'}).some(t => t.text === '12' && t.size === 13));
  assert.equal(planDeckLayout({layout: 'cover', title: 'C', page: '1'}, undefined, w).top.some(b => b.name === 'page number'), false);
});

const DRAWN = {pageNumbers: true, refFormat: '{page} ページ', slides: [
  {layout: 'cover', title: '定例の打合せ'},
  {title: '配送の案', lead: '数字は {ref:data} の表から'},
  {id: 'data', title: '参考: 配送の件数'},
]};

test('the .pptx and the SVG slides (serve, site) show the same pages', async () => {
  const r = await renderDeckPptxEdge(DRAWN, realEngine(), {rasterize: () => new Uint8Array()});
  assert.deepEqual([r.issues, r.warnings], [[], []]);
  const zip = Buffer.from(r.pptx as Uint8Array), xml = (n: number) => unzipEntry(zip, `ppt/slides/slide${n}.xml`).toString();
  assert.ok(xml(2).includes('数字は 3 ページ の表から'));
  assert.match(xml(2), /name="page number"[\s\S]*?algn="r"[\s\S]*?<a:fld id="\{[0-9A-F-]+\}" type="slidenum"><a:rPr[^>]*sz="975"[\s\S]*?<a:t>2<\/a:t><\/a:fld>/);
  assert.match(xml(3), /name="page number"[\s\S]*?type="slidenum">[\s\S]*?<a:t>3<\/a:t>/);
  assert.ok(!xml(1).includes('name="page number"'), 'a cover has none');

  const cfg: Config = {measure: 'font', fonts: JA_FONTS};
  installResolveHook();
  configureMeasure(cfg);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-refs-'));
  try {
    const file = path.join(dir, 'deck.json');
    fs.writeFileSync(file, JSON.stringify(DRAWN));
    const got = loadDeck(file);
    assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
    assert.deepEqual(got.loaded.deck.slides.map(s => [s.lead, s.page]), [[undefined, undefined], ['数字は 3 ページ の表から', '2'], [undefined, '3']]);
    const drawn = await renderDeck(got.loaded, cfg);
    assert.deepEqual(drawn.errors, []);
    assert.ok(drawn.slides[1]?.text.includes('数字は 3 ページ の表から'));
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('review fixes: {ref: x} in a string callout is not cut at its colon; one issue per string callout; no reference issues without slides; the SVG slide draws its number', async () => {
  const {calloutOf} = await import('../lib/deck-spec-core.ts');
  assert.deepEqual(calloutOf('詳細は {ref: x}'), {text: '詳細は {ref: x}'});
  assert.deepEqual(calloutOf('出どころ: {ref: x} を見る'), {label: '出どころ: ', text: '{ref: x} を見る'});
  assert.deepEqual(validateDeck({slides: [{title: 'a', callouts: ['詳細は {ref: x}', '{ref: x} を見る']}, {id: 'x', title: 'x'}]}), []);
  assert.deepEqual(validateDeck({slides: [{title: 'a', callouts: ['{ref:zz}: see {ref:zz}']}]}).map(i => i.path), ['slides[0].callouts[0]']);
  assert.deepEqual(refIssues({slides: 'x {ref:y}'}), []);
  // serve / site: the number changes the drawn slide (its text is outlined, so the SVG is compared)
  const cfg: Config = {measure: 'font', fonts: JA_FONTS};
  installResolveHook();
  configureMeasure(cfg);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-refs-svg-'));
  try {
    const svgOf = async (deck: unknown) => { const f = path.join(dir, 'deck.json'); fs.writeFileSync(f, JSON.stringify(deck)); const got = loadDeck(f); assert.ok(got.ok); return (await renderDeck(got.loaded, cfg)).slides[0]?.svg ?? ''; };
    const plain = await svgOf({slides: [{title: '題'}]}), numbered = await svgOf({pageNumbers: true, slides: [{title: '題'}]});
    assert.notEqual(plain, numbered);
    assert.ok(numbered.length > plain.length, 'the number is drawn as more outline');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('{ref:…} written in a figure is drawn as written, and check says so (ref-in-figure)', async () => {
  const {checkDiagram, closeMeasurer, diagram, table} = await import('../lib/dsl.ts');
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 'T'}).add(table([{label: 'A'}, {label: 'B'}], [['x', '参照 {ref:two}']])));
  assert.ok(verdict.warnings.some(w => w.startsWith('[ref-in-figure] ') && w.includes('{ref:two}')), verdict.warnings.join('\n'));
  const clean = await checkDiagram(diagram({theme: 'blue', title: 'T'}).add(table([{label: 'A'}, {label: 'B'}], [['x', '参照 p.3']])));
  assert.ok(!clean.verdict.warnings.some(w => w.startsWith('[ref-in-figure] ')));
  await closeMeasurer();
});

test('examples/highlight-table-deck.json: the highlight and the full table, two .ts figures from one data, point at each other\'s page with no error or warning', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const got = loadDeck(path.join(import.meta.dirname, '..', 'examples', 'highlight-table-deck.json'));
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  assert.match(r.slides[0]?.svg ?? '', /p\.2/);
  assert.match(r.slides[1]?.svg ?? '', /p\.1/);
});
