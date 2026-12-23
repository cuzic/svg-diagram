// ADR 0096 D1: a deck slide laid out by named areas — the input and its checks, where the cells go (tracks, 'auto' rows, spans), the cells
// drawn as the columns that know their places (on a PowerPoint slide and as `serve` draws them), and the messages placed back on the cells.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {validateDeck} from '../lib/deck-spec.ts';
import {autoRowIssues, cellFigurePath, cellPaths, rowShares, slideTemplate, withAreaColumns, type DeckSpec} from '../lib/deck-spec-core.ts';
import {COLUMN_GAP, columnWidths, figureRooms, MARGIN_X, planDeckLayout, SLIDE_W, type TextWidth} from '../lib/deck-layout.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {partCatalog} from '../lib/spec.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {checkSlideSvg} from '../lib/present/svg-allow.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const example = (type: string) => partCatalog().find(p => p.type === type)?.example;
const spec = (type: string) => ({version: 1, title: type, parts: [example(type)]});
const width: TextWidth = (t, size, bold) => [...t].length * size * (bold ? 1.05 : 1);
const MAIN = {areas: ['main side', 'strip strip'], cols: [7, 3], cells: [{area: 'main', figure: spec('flowchart')}, {area: 'side', figure: spec('valueChain'), caption: '右'}, {area: 'strip', text: '・一つ目\n・二つ目'}]};

test('the input: areas with one cell per name; cols and rows one per track; figure, columns and areas do not go together', () => {
  assert.deepEqual(validateDeck({slides: [{title: '割り付け', ...MAIN}]}), []);
  assert.deepEqual(validateDeck({slides: [{title: 't', ...MAIN, rows: [3, 'auto']}]}), []);
  assert.equal(cellFigurePath(2, 1, 'parts[0]'), 'slides[2].cells[1].figure.parts[0]');
  const at = (slide: object) => validateDeck({slides: [{title: 't', ...slide}]}).map(x => `${x.path} ${x.message}`);
  assert.deepEqual(at({...MAIN, figure: spec('flowchart')}).map(m => m.split(' ')[0]), ['slides[0]']);
  assert.match(at({...MAIN, columns: [{text: 'a'}, {text: 'b'}]})[0] ?? '', /^slides\[0\] has both areas and columns/);
  assert.match(at({cols: [1, 2]})[0] ?? '', /^slides\[0\]\.cols is for areas/);
  assert.match(at({areas: ['a b']})[0] ?? '', /^slides\[0\]\.cells areas needs cells/);
  // the template's own mistakes, said for the deck (row numbers as areas[k], no rowGap advice)
  assert.match(at({areas: ['a b', 'b a'], cells: [{area: 'a', text: 'x'}, {area: 'b', text: 'y'}]})[0] ?? '', /^slides\[0\]\.areas "a" is not a rectangle \(row 1 \(areas\[0\]\), cell 2 is "b"\)/);
  assert.match(at({areas: ['a .', '. .'], cells: [{area: 'a', text: 'x'}]})[0] ?? '', /all empty cells \(\.\) — drop the row$/);
  // cells and the template
  assert.deepEqual(at({areas: ['a b'], cells: [{area: 'a', text: 'x'}, {area: 'c', text: 'y'}]}), [
    'slides[0].cells[1].area "c" is not a name in areas (a, b)',
    'slides[0].cells has no cell for "b": write one cell {area, figure | text | list} per area name']);
  assert.match(at({areas: ['a'], cells: [{area: 'a', text: 'x'}, {area: 'a', text: 'y'}]})[0] ?? '', /cells\[1\]\.area "a" has a cell already \(cells\[0\]\)/);
  assert.match(at({areas: ['a b'], cols: [1], cells: [{area: 'a', text: 'x'}, {area: 'b', text: 'y'}]})[0] ?? '', /^slides\[0\]\.cols has 1 shares but areas has 2 columns/);
  assert.match(at({areas: ['a'], cells: [{area: 'a', figure: spec('flowchart'), text: 'x'}]})[0] ?? '', /^slides\[0\]\.cells\[0\] has both figure and text/);
  const five = {areas: ['a b c d e'], cells: ['a', 'b', 'c', 'd', 'e'].map(area => ({area, figure: spec('flowchart')}))};
  assert.match(at(five).join('\n'), /slides\[0\]\.cells has 5 figure cells \(at most 4\)/);
  // an 'auto' row is as tall as its text: a figure that sits in it alone, or no text there, is a mistake
  assert.match(at({areas: ['a', 'b'], rows: ['auto', 1], cells: [{area: 'a', figure: spec('flowchart')}, {area: 'b', text: 'x'}]})[0] ?? '', /^slides\[0\]\.rows\[0\] is "auto".*a figure cell sits in this row alone/);
  assert.match(at({areas: ['a b', 'a c'], rows: [1, 'auto'], cells: [{area: 'a', text: 'x'}, {area: 'b', text: 'y'}, {area: 'c', figure: spec('flowchart')}]})[0] ?? '', /rows\[1\] is "auto"/);
  // a cell's figure is checked as a figure, at its own place; a canvas is refused there too
  assert.ok(at({areas: ['a'], cells: [{area: 'a', figure: {version: 1, title: 't', parts: []}}]}).every(m => m.startsWith('slides[0].cells[0].figure')));
  assert.deepEqual(at({areas: ['a'], cells: [{area: 'a', figure: {...spec('flowchart'), canvas: {width: 1920}}}]}).map(m => m.split(' ')[0]), ['slides[0].cells[0].figure.canvas']);
  // a cover has no areas
  assert.deepEqual(validateDeck({slides: [{layout: 'cover', title: 't', ...MAIN}]}).map(x => x.path), ['slides[0].areas', 'slides[0].cols', 'slides[0].cells']);
});

test('withAreaColumns: the cells become columns that know their place, in the order written; the default rows; messages placed back on the cells', () => {
  const deck = {slides: [{title: 'a', figure: spec('flowchart')}, {title: 'b', ...MAIN}]} as DeckSpec;
  const out = withAreaColumns(deck);
  assert.equal(out.slides[0], deck.slides[0], 'a slide without areas is left as it is');
  const s = out.slides[1];
  assert.deepEqual(s?.grid, {cols: [7, 3], rows: [1, 'auto']}, 'the strip of text alone in its row is as tall as its text');
  assert.deepEqual(s?.columns?.map(c => c.cell), [{col: 0, row: 0, cs: 1, rs: 1}, {col: 1, row: 0, cs: 1, rs: 1}, {col: 0, row: 1, cs: 2, rs: 1}]);
  assert.equal(s?.areas, undefined);
  assert.equal(s?.cells, undefined);
  const t = slideTemplate(['a b', 'a c']);
  assert.ok(typeof t !== 'string');
  // a text cell that spans into a row does not make it 'auto'; a row of text cells alone is 'auto'
  assert.deepEqual(rowShares(t, [{col: 0, row: 0, cs: 1, rs: 2}, {col: 1, row: 0, cs: 1, rs: 1}, {col: 1, row: 1, cs: 1, rs: 1}], () => true), [1, 1]);
  assert.deepEqual(rowShares(t, [{col: 0, row: 0, cs: 1, rs: 2}, {col: 1, row: 0, cs: 1, rs: 1}, {col: 1, row: 1, cs: 1, rs: 1}], () => true, [2, 'auto']), [2, 'auto']);
  const paths = cellPaths(deck);
  assert.equal(paths.line('slides[1].columns[2].text: the text does not fit the column: shorten it, or give the column a larger width'),
    'slides[1].cells[2].text: the text does not fit the cell: shorten it, or give its area more room (cols / rows)');
  assert.equal(paths.line('slides[0].columns[1].figure: x'), 'slides[0].columns[1].figure: x', 'a slide of columns keeps its places');
  assert.deepEqual(paths.issue({path: 'slides[1].columns', message: 'm'}), {path: 'slides[1].cells', message: 'm'});
});

test('the cells take their rectangles: column shares, an auto row as tall as its text, spans, each figure at the top of its cell', () => {
  const grid = {cols: [7, 3], rows: [1, 'auto'] as (number | 'auto')[]};
  const cols = [
    {figure: {w: 600, h: 400}, width: 1, cell: {col: 0, row: 0, cs: 1, rs: 1}},
    {figure: {w: 300, h: 300}, width: 1, caption: '右', cell: {col: 1, row: 0, cs: 1, rs: 1}},
    {text: '・一つ目\n・二つ目', width: 1, cell: {col: 0, row: 1, cs: 2, rs: 1}},
  ];
  const l = planDeckLayout({title: '見出し', grid}, undefined, width, cols);
  assert.equal(l.noRoom, false);
  const [main, side, strip] = l.columns;
  assert.ok(main && side && strip);
  const inner = SLIDE_W - 2 * MARGIN_X - COLUMN_GAP;
  assert.equal(main.x, MARGIN_X);
  assert.ok(Math.abs(main.width - inner * 0.7) < 1e-9 && Math.abs(side.width - inner * 0.3) < 1e-9);
  assert.ok(Math.abs(side.x - (MARGIN_X + main.width + COLUMN_GAP)) < 1e-9);
  assert.ok(Math.abs(strip.width - (SLIDE_W - 2 * MARGIN_X)) < 1e-9, 'the strip spans both columns');
  // the strip's row is as tall as its two lines; the figures' row takes the rest
  const pitch = Math.round(19 * 1.3), stripTop = strip.text[0]?.y ?? 0;
  assert.ok(Math.abs(strip.box.h - (2 * pitch + 4)) < 1e-6, `strip room ${strip.box.h}`);
  assert.ok(Math.abs(stripTop - (main.figure?.y ?? 0) - main.box.h - COLUMN_GAP) < 1e-6, 'the strip starts a gap under the figures\' row');
  assert.equal(main.figure?.y, side.caption?.y, 'each cell starts at its own top: the side\'s caption is level with the main figure');
  assert.ok((side.figure?.y ?? 0) > (main.figure?.y ?? 0), 'the side\'s figure is under its caption');
  assert.ok(main.figure && Math.abs(main.figure.x + main.figure.w / 2 - (main.x + main.width / 2)) < 1e-9, 'centred across its cell');
  assert.deepEqual(columnWidths(cols, grid), [main.width, side.width, strip.width]);
  // the room each figure is fitted into is its cell's (under its caption), and none for the text
  const rooms = figureRooms({title: '見出し', grid, columns: cols.map(c => ({...c, figure: undefined, text: c.text}))}, width);
  assert.ok(Math.abs((rooms.columns[0]?.w ?? 0) - main.width) < 1e-9 && rooms.columns[2] === null);
  // 'same' puts both figures at one scale
  const same = planDeckLayout({title: '見出し', grid}, undefined, width, cols, 'same');
  assert.equal(same.columns[0]?.figure?.k, same.columns[1]?.figure?.k);
  // text that does not fit its cell, and 'auto' rows that leave the others no height
  const long = planDeckLayout({title: '見出し', grid: {cols: [1, 1], rows: [1, 1]}}, undefined, width, [{text: 'とても長い文。'.repeat(80), cell: {col: 0, row: 0, cs: 1, rs: 1}}, {text: 'x', cell: {col: 1, row: 0, cs: 1, rs: 1}}, {figure: {w: 100, h: 100}, cell: {col: 0, row: 1, cs: 2, rs: 1}}]);
  assert.equal(long.columns[0]?.noRoom, true);
  const tall = planDeckLayout({title: '見出し', grid: {cols: [1], rows: ['auto', 1]}}, undefined, width, [{text: 'とても長い文。'.repeat(300), cell: {col: 0, row: 0, cs: 1, rs: 1}}, {figure: {w: 100, h: 100}, cell: {col: 0, row: 1, cs: 1, rs: 1}}]);
  assert.equal(tall.noRoom, true);
});

test('the edge writer: a slide of areas becomes one PowerPoint slide of native shapes; issues are placed on the cells', async () => {
  const r = await renderDeckPptxEdge({slides: [{title: '割り付け', ...MAIN}]}, realEngine(), {rasterize: () => PNG});
  assert.deepEqual(r.issues, []);
  assert.ok(r.pptx);
  assert.equal(r.slides[0]?.columns.length, 3);
  assert.ok(r.warnings.every(w => /^slides\[0\]\.cells\[\d\]/.test(w.path)), JSON.stringify(r.warnings));
  const xml = unzipEntry(Buffer.from(r.pptx), 'ppt/slides/slide1.xml').toString();
  const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(xml, /name="column caption"/);
  assert.match(xml, /一つ目/);
  const bad = await renderDeckPptxEdge({slides: [{areas: ['a b'], cells: [{area: 'a', figure: {version: 1, title: 't', parts: [{type: 'flowchart', nodes: [{id: 'a', label: 'x'}], edges: [{from: 'a', to: 'zz'}]}]}}, {area: 'b', text: 'x'}]}]}, realEngine(), {rasterize: () => PNG});
  assert.ok(bad.issues.length && bad.issues.every(i => i.path.startsWith('slides[0].cells[0].figure')), JSON.stringify(bad.issues));
});

test('serve draws a slide of areas: each figure nested with ids of its own, a .ts figure in a cell, and the allowlist passes', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-areas-'));
  try {
    fs.writeFileSync(path.join(dir, 'fig.ts'), `import {diagram, box} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: 'ts'}).add(box({id: 'a', title: 'ソース'}));\n`);
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: '割り付け', areas: ['main side', 'strip strip'], cols: [7, 3], cells: [{area: 'main', figure: spec('flowchart')}, {area: 'side', figure: 'fig.ts'}, {area: 'strip', text: '下の帯'}]}]}));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.ok(got.ok, JSON.stringify(got));
    assert.deepEqual([...got.loaded.sources.keys()], ['0:1']);
    const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
    assert.deepEqual(r.errors, []);
    assert.ok(r.warnings.every(w => !/columns/.test(w)), JSON.stringify(r.warnings));
    const svg = r.slides[0]?.svg ?? '';
    assert.equal((svg.match(/<svg\b/g) ?? []).length, 3, 'the slide and two nested figures');
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'no id twice on the page');
    assert.deepEqual(checkSlideSvg(svg), {ok: true});
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('a deck without areas is drawn as before (the same .pptx bytes with and without the areas code path)', async () => {
  const deck = {slides: [{title: '左右', columns: [{caption: '前', figure: spec('valueChain')}, {caption: '後', figure: spec('flowchart')}]}, {title: '一つ', figure: spec('flowchart')}]};
  assert.equal(withAreaColumns(deck as DeckSpec), deck);
  const a = await renderDeckPptxEdge(deck, realEngine(), {rasterize: () => PNG}), b = await renderDeckPptxEdge(structuredClone(deck), realEngine(), {rasterize: () => PNG});
  assert.ok(a.pptx && b.pptx);
  assert.equal(unzipEntry(Buffer.from(a.pptx), 'ppt/slides/slide1.xml').toString(), unzipEntry(Buffer.from(b.pptx), 'ppt/slides/slide1.xml').toString());
});

test('examples/areas-deck.json: a chart over two rows, steps and text beside it, a strip of text under them, with no error or warning', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const file = path.join(import.meta.dirname, '..', 'examples', 'areas-deck.json');
  assert.deepEqual(validateDeck(JSON.parse(fs.readFileSync(file, 'utf8'))), []);
  const got = loadDeck(file);
  assert.ok(got.ok, JSON.stringify(got));
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  const p = await renderDeckPptxEdge(got.loaded.deck, realEngine(), {rasterize: () => PNG});
  assert.deepEqual([p.issues, p.warnings], [[], []]);
});

test('"auto" rows that do not fit are said at slides[i].rows, with the height, in the PowerPoint writer and in serve alike', async () => {
  const lines = Array.from({length: 12}, (_, k) => `・${k + 1} 行目の要点`).join('\n');
  // every row "auto" (the default for text cells): the text runs past the callouts
  const allText = planDeckLayout({title: 'T', grid: {cols: [1], rows: ['auto', 'auto']}, callouts: [{text: '強調'}]}, undefined, width,
    [{text: lines, cell: {col: 0, row: 0, cs: 1, rs: 1}}, {text: lines, cell: {col: 0, row: 1, cs: 1, rs: 1}}]);
  assert.equal(allText.noRoom, true);
  assert.match(allText.gridError ?? '', /^the text of the cells needs \d+px more height/);
  // "auto" text that leaves the figure's row under 48px
  const deck = {slides: [{title: 'T', areas: ['f', 'b'], cells: [{area: 'f', figure: spec('flowchart')}, {area: 'b', text: `${lines}\n${lines}`}]}]};
  const r = await renderDeckPptxEdge(deck, realEngine(), {rasterize: () => PNG});
  assert.deepEqual(r.issues.map(x => x.path), ['slides[0].rows']);
  assert.match(r.issues[0]?.message ?? '', /^the text of the "auto" rows takes \d+px, which leaves the other rows \d+px \(under 48px\)/);
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-areas-'));
  try {
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify(deck));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.ok(got.ok, JSON.stringify(got));
    const s = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
    assert.deepEqual(s.errors.map(e => e.split(':')[0]), ['slides[0].rows']);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('a .ts figure in a cell counts as a figure for the "auto" rows; a figure\'s own words are not reworded', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-areas-'));
  try {
    fs.writeFileSync(path.join(dir, 'fig.ts'), 'export default () => null;\n');
    fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: 'T', areas: ['a', 'b'], rows: [1, 'auto'], cells: [{area: 'a', text: '上'}, {area: 'b', figure: 'fig.ts'}]}]}));
    const got = loadDeck(path.join(dir, 'deck.json'));
    assert.ok(!got.ok);
    assert.deepEqual(got.errors, ['slides[0].rows[1]: is "auto" (as tall as its text), but a figure cell sits in this row alone: give the row a share (a number)']);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
  const paths = cellPaths({slides: [{areas: ['a'], cells: [{area: 'a', text: 'x'}]}]} as DeckSpec);
  assert.equal(paths.line('slides[0].columns[0].figure.parts[0]: the column label "x" is too long'), 'slides[0].cells[0].figure.parts[0]: the column label "x" is too long');
  assert.equal(paths.line('slides[0].columns[0].figure: does not fit the column\'s 300px'), 'slides[0].cells[0].figure: does not fit the cell\'s 300px');
  assert.equal(paths.line('slides[0].columns[0].figure: [heatmap-x] the column label "x" is too long'), 'slides[0].cells[0].figure: [heatmap-x] the column label "x" is too long');
  assert.equal(paths.line('✗ slides[0].columns[0].figure: stackedBars(): the column totals do not fit'), '✗ slides[0].cells[0].figure: stackedBars(): the column totals do not fit');
});

test('autoRowIssues: a written "auto" row holding a figure (as the caller counts figures) alone, or no text alone; none for areas that are not valid', () => {
  const slide = {areas: ['a b', 'c c'], rows: [1, 'auto'], cells: [{area: 'a', text: 'x'}, {area: 'b', text: 'y'}, {area: 'c', text: 'z'}]};
  assert.deepEqual(autoRowIssues(slide, 3, () => false), []);
  assert.deepEqual(autoRowIssues(slide, 3, k => k === 2).map(x => x.path), ['slides[3].rows[1]']);
  assert.deepEqual(autoRowIssues({...slide, areas: ['a b', 'c c'], rows: ['auto', 1]}, 0, () => false), []);
  assert.deepEqual(autoRowIssues({...slide, areas: ['a', 'a'], rows: [1, 'auto'], cells: [{area: 'a', text: 'x'}]}, 0, () => false).map(x => x.message.split(':')[0]), ['is "auto" (as tall as its text), but no text cell sits in this row alone']);
  assert.deepEqual(autoRowIssues({...slide, areas: ['a b', 'b a']}, 0, () => true), []);
});
