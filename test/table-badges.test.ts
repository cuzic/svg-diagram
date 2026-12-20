// ADR 0114: a table cell can hold a status badge {badge, tone}, drawn as a small rounded box of a box tone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, diagram, renderDiagram, table} from '../lib/dsl.ts';
import {cellOf, layoutTable} from '../lib/layout-table.ts';
import {validateSpec, specToDiagram} from '../lib/spec.ts';
import {tableBadgeColors, tableBadgeRect, BADGE_MAX_CHARS} from '../lib/table-badge.ts';
import {INK_MID} from '../lib/badge.ts';
import {renderPptxEdge} from '../lib/pptx-edge.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {realEngine} from './helpers/text-engine.ts';
import {PALETTE, ROLES, toneEnv} from '../lib/tokens.ts';
import {lineH} from '../lib/seq-table-text.ts';
import type {LaidOutTable, TableBand} from '../lib/types/sequence-table-swimlane.ts';

test.after(() => closeMeasurer());

const cols = [{label: '議題', flex: 3}, {label: '結果', align: 'center' as const}];
const laid = async (d: ReturnType<typeof diagram>): Promise<{t: LaidOutTable; svg: string; warnings: string[]}> => {
  const {laidOut, verdict} = await checkDiagram(d);
  assert.deepEqual(verdict.problems, []);
  const {svg} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly'});
  const t = laidOut.laidOut.find(b => b.type === 'table');
  assert.ok(t && t.type === 'table');
  return {t, svg, warnings: verdict.warnings};
};

test('a badge cell is a word in a rounded box of its tone, centred on the line of the row, which grows by the box', async () => {
  const {t, svg} = await laid(diagram({theme: 'blue'}).add(table(cols, [['受付の流れ', {badge: '承認済', tone: 'new'}], ['点検の頻度', '未定'], ['掲示の書式', {badge: '保留'}]])));
  const [, r1, r2, r3] = t.rows;
  const b = r1!.cells[1]!.badge!;
  assert.equal(b.tone, 'new');
  assert.deepEqual(b.lines, ['承認済']);
  assert.deepEqual(r1!.cells[1]!.lines, [], 'the word is drawn in the badge, not as the cell\'s lines');
  // the box is 28 tall (on the 4px grid), its lines on the row's text line, and the row 8px taller than a row of text
  assert.equal(b.h, 28);
  assert.equal(r1!.cells[1]!.top, r1!.cells[0]!.top, 'the badge\'s word sits on the same line as the row\'s text');
  // the box centred on the ink of the line (ADR 0118 D4): INK_MID above the baseline, about 1px above the middle of the line box
  assert.ok(Math.abs(b.y + b.h / 2 - (r1!.cells[1]!.top + ROLES.body * (1 - INK_MID))) < 1e-9);
  assert.ok(Math.abs(r1!.h - r2!.h - (28 - lineH(ROLES.body))) < 0.01, `${r1!.h} vs ${r2!.h}`);
  // centred in its column (the column's align)
  const cell = r1!.cells[1]!;
  assert.ok(Math.abs(b.x + b.w / 2 - (cell.x + cell.w / 2)) < 0.01);
  // drawn: the pill of the tone's fill and outline, the word bold in a box title's colour
  const k = tableBadgeColors('new', 'blue', toneEnv(undefined));
  assert.match(svg, new RegExp(`<rect [^>]*height="28" rx="14" fill="${k.fill}" stroke="${k.stroke}"[^>]*/>\\s*<text [^>]*text-anchor="middle" font-size="14" font-weight="700" fill="${k.text}">承認済</text>`));
  assert.equal(r3!.cells[1]!.badge!.tone, 'plain', 'the default tone is plain');
});

test('tone overrides reach the badge, and plain / muted take the lighter chip outline', () => {
  const tones = toneEnv({new: {fill: '#ffeedd', stroke: '#884400'}});
  assert.equal(tableBadgeColors('new', 'blue', tones).fill, '#ffeedd');
  assert.equal(tableBadgeColors('new', 'blue', tones).stroke, '#884400');
  assert.equal(tableBadgeColors('plain', 'blue', toneEnv(undefined)).stroke, PALETTE.muted);
  assert.equal(tableBadgeColors('danger', 'blue', toneEnv(undefined)).dashed, true);
  assert.equal(tableBadgeColors('c5', 'blue', toneEnv(undefined)).text, '#ffffff');
});

test('a badge too wide for its column wraps inside a box as wide as the cell (not an error: widths change with the canvas)', () => {
  const widthOf = (atom: string, size: number) => [...atom].length * size;
  const band: TableBand = {type: 'table', columns: [{label: 'a', flex: 9}, {label: 'b'}], rows: [['x', {badge: '確認待ちの差し戻し', tone: 'c2'}]]};
  const t = layoutTable(band, 0, 0, 600, widthOf as never, ROLES, 'char');
  const c = t.rows[1]!.cells[1]!, b = c.badge!;
  assert.ok(b.lines.length > 1, JSON.stringify(b.lines));
  assert.equal(b.w, c.w - 24);
  assert.equal(b.h % 4, 0);
  assert.ok(t.rows[1]!.h >= b.h + 16);
});

test('a word that cannot break is cut between letters, so the badge stays in its cell; a cell too narrow for a letter is an error', () => {
  const widthOf = (atom: string, size: number) => [...atom].length * size * 0.6;
  const band: TableBand = {type: 'table', columns: [{label: 'a', flex: 12}, {label: 'b'}], rows: [['x', {badge: 'Superseded'}]]};
  const c = layoutTable(band, 0, 0, 13 * 60, widthOf as never, ROLES, 'phrase').rows[1]!.cells[1]!, b = c.badge!;
  assert.ok(b.lines.length > 1, JSON.stringify(b.lines));
  assert.equal(b.lines.join(''), 'Superseded');
  assert.ok(b.x >= c.x && b.x + b.w <= c.x + c.w);
  for (const l of b.lines) assert.ok(widthOf(l, 14) <= b.w - 12);
  const tiny: TableBand = {type: 'table', columns: [{label: 'a', flex: 12}, {label: 'b'}], rows: [['x', {badge: 'Superseded'}]]};
  assert.throws(() => layoutTable(tiny, 0, 0, 13 * 30, widthOf as never, ROLES, 'phrase'), /even one letter a line/);
});

test('the badge\'s word stays within half a pixel of the row\'s other cells in the SVG, centred on its box (ADR 0118 D4)', async () => {
  const d = diagram({theme: 'blue'}).add(table(cols, [['a', {badge: '承認済'}], ['bb', {badge: '保留'}], ['ccc', {badge: '決定'}]], {dense: true}));
  const {svg} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly'});
  for (const [text, word] of [['a', '承認済'], ['bb', '保留'], ['ccc', '決定']] as const) {
    const y = (w: string) => Number(new RegExp(`<text [^>]*y="([\\d.]+)"[^>]*>${w}</text>`).exec(svg)?.[1]);
    assert.ok(Number.isFinite(y(word)) && Number.isFinite(y(text)), word);
    assert.ok(Math.abs(y(word) - y(text)) <= 0.5, `${word}: ${y(word)} vs ${y(text)}`);
    const box = new RegExp(`<rect [^>]*y="([\\d.]+)" width="[\\d.]+" height="(\\d+)"[^>]*/>\\s*<text [^>]*y="([\\d.]+)"[^>]*>${word}</text>`).exec(svg);
    assert.ok(box, word);
    assert.ok(Math.abs(Number(box[3]) - 14 * INK_MID - (Number(box[1]) + Number(box[2]) / 2)) <= 0.125, `${word}: its ink on the box's middle`);
  }
});

test('a badge is a short word alone in its cell, in a box tone', () => {
  assert.throws(() => cellOf({badge: ' '}), /needs a word/);
  assert.throws(() => cellOf({badge: 'a\nb'}), /one line/);
  assert.throws(() => cellOf({badge: 'あ'.repeat(BADGE_MAX_CHARS + 1)}), /longer than 12/);
  assert.throws(() => cellOf({badge: '済', text: 'x'} as never), /alone in its cell \(no text\)/);
  assert.throws(() => cellOf({badge: '済', icon: 'note'} as never), /no icon/);
  assert.throws(() => cellOf({badge: '済', tone: 'text'} as never), /use a box tone/);
  assert.deepEqual(cellOf({badge: '済', tone: 'c3'}, {align: 'right'}), {text: '済', bold: true, mono: false, align: 'right', vAlign: undefined, badge: {tone: 'c3'}});
  assert.throws(() => table(cols, [[{badge: '済'}, 'x']], {rowHeader: true}), /row-heading column/);
});

test('fixed-height rows centre the badge\'s line; a cellH too small for it is an error', async () => {
  const {t} = await laid(diagram({theme: 'blue'}).add(table(cols, [['a', {badge: '済'}]], {cellH: 48})));
  const r = t.rows[1]!, c = r.cells[1]!, b = c.badge!;
  assert.ok(Math.abs(c.top + lineH(ROLES.body) / 2 - (r.y + r.h / 2)) < 0.01, 'the line in the middle of the row');
  assert.ok(Math.abs(b.y + b.h / 2 - (c.top + ROLES.body * (1 - INK_MID))) < 0.01, 'the box on the line\'s ink');
  await assert.rejects(checkDiagram(diagram({theme: 'blue'}).add(table(cols, [['a', {badge: '済'}]], {cellH: 30, dense: true}))), /too small/);
});

test('a badge whose text is hard to read on its fill is reported', async () => {
  const d = diagram({theme: 'blue', tones: {new: {fill: '#3a3a3a', stroke: '#222222'}}}).add(table(cols, [['a', {badge: '承認済', tone: 'new'}]]));
  const {verdict} = await checkDiagram(d);
  assert.ok(verdict.findings.some(f => f.rule === 'a11y-text-contrast' && f.message.includes('表のセルの札「承認済」')), JSON.stringify(verdict.findings));
});

test('the HTML table draws the badge', async () => {
  const d = diagram({theme: 'blue'}).add(table(cols, [['受付の流れ', {badge: '承認済', tone: 'new'}]]));
  const {html} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly', html: true});
  assert.match(html!, /border-radius:14px;background:#[0-9a-f]{6};[^"]*font-weight:700;[^"]*">承認済<\/div>/);
});

test('JSON spec: a table cell takes {badge, tone}; journeyMap cells do not', () => {
  const ok = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: '議題'}, {label: '結果'}], rows: [['受付', {badge: '承認済', tone: 'new'}]]}]};
  assert.deepEqual(validateSpec(ok), []);
  specToDiagram(ok);
  const bad = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: '議題'}, {label: '結果'}], rows: [['受付', {badge: '承認済', tone: 'text'}]]}]};
  assert.ok(validateSpec(bad).length > 0);
  const rh = {version: 1, title: 't', parts: [{type: 'table', rowHeader: true, columns: [{label: '議題'}, {label: '結果'}], rows: [[{badge: '済'}, 'x']]}]};
  assert.deepEqual(validateSpec(rh).map(p => p.path), ['parts[0].rows[0][0]']);
  const jm = {version: 1, title: 't', parts: [{type: 'journeyMap', stages: ['a'], rows: [{label: 'b', cells: [{badge: '済'}]}]}]};
  assert.ok(validateSpec(jm).length > 0);
});

test('PPTX: the table cell is empty and the badge is a pill shape over it holding its word', async () => {
  const spec = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: '議題'}, {label: '結果'}], rows: [['受付の流れ', {badge: '承認済', tone: 'new'}]]}]};
  const r = await renderPptxEdge(spec as never, realEngine(), {rasterize: () => new Uint8Array([1])});
  const xml = unzipEntry(Buffer.from(r.pptx!), 'ppt/slides/slide1.xml').toString();
  assert.ok(xml.includes('name="badge: 承認済"'), 'the badge shape');
  const shape = xml.slice(xml.indexOf('name="badge: 承認済"'));
  assert.match(shape.slice(0, shape.indexOf('</p:sp>')), /<a:custGeom>[\s\S]*<a:t>承認済<\/a:t>/);
  const tbl = xml.slice(xml.indexOf('<a:tbl>'), xml.indexOf('</a:tbl>'));
  assert.ok(!tbl.includes('承認済'), 'not in the table');
});

test('tableBadgeRect: x and width on the 4px grid, y a whole pixel from the row\'s drawn baseline, the height kept (ADR 0118 D4)', () => {
  // the first baseline is drawn at round(top + 14) = 80: the box's middle 14 * 0.375 above it, y = round(80 - 5.25 - 14) = 61
  const b = {x: 801.3, y: 0, top: 66.4, minY: 0, w: 61.2, h: 28, tone: 'plain' as const, lines: ['済'], size: 14};
  assert.deepEqual(tableBadgeRect(b), {x: 800, y: 61, w: 64, h: 28});
  // two lines: the box is centred on the middle of the two baselines (80 and 80 + 19.6)
  assert.equal(tableBadgeRect({...b, h: 48, lines: ['確認', '待ち']}).y, Math.round(80 + 9.8 - 5.25 - 24));
  // a top on the .5 boundary: the baseline is the drawn one (round(top + size)), not one worked back from the box
  assert.equal(tableBadgeRect({...b, top: 237.5, size: 12, h: 28, lines: ['確認', '待ち']}).y, Math.round(250 + 8.4 - 4.5 - 14));
  // never closer than minY to the row's rule
  assert.equal(tableBadgeRect({...b, minY: 63}).y, 63);
});

test('a dense table on a slide keeps its badges 1px clear of the row\'s rule (the larger text lifts the box further)', async () => {
  const d = diagram({theme: 'blue', canvas: 'slide'}).add(table(cols, [['a', {badge: '承認済'}], ['bb', {badge: '保留'}]], {dense: true}));
  const {t} = await laid(d);
  for (const r of t.rows.slice(1)) {
    const box = tableBadgeRect(r.cells[1]!.badge!);
    assert.ok(box.y - 1 >= r.y + 1 + 1 - 1e-9, `box top ${box.y - 1} vs the rule's bottom ${r.y + 1}`);
  }
});

test('the badge\'s word is centred on its box in the HTML table and the PPTX too, as in the SVG (ADR 0118 D4)', async () => {
  const d = diagram({theme: 'blue'}).add(table(cols, [['a', {badge: '承認済'}]]));
  const {svg, html} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly', html: true});
  const svgY = (w: string) => Number(new RegExp(`<text [^>]*y="([\\d.]+)"[^>]*>${w}</text>`).exec(svg)?.[1]);
  // HTML: a cell's line sits at top = baseline - ascent; the badge's word at top + padding + border + half the leading + ascent. The
  // ascent cancels out of the difference of the two, which is the SVG's difference of the two baselines
  const num = (re: RegExp) => Number(re.exec(html!)?.[1]);
  const lineTop = num(/top:([\d.-]+)px;[^"]*line-height:[\d.]+px;[^"]*">a<\/div>/), lineLh = num(/line-height:([\d.]+)px;[^"]*">a<\/div>/);
  const badge = /top:([\d.-]+)px;[^"]*border:2px [^;]+;padding-top:([\d.-]+)px;[^"]*">承認済<\/div>/.exec(html!);
  assert.ok(badge && Number.isFinite(lineTop) && Number.isFinite(lineLh), 'the HTML line and badge');
  const htmlDiff = Number(badge[1]) + Number(badge[2]) + 2 + (14 * 1.4 - lineLh) / 2 - lineTop;
  // (the HTML's lines are on the unrounded baseline: the cell's top + the size)
  const aBase = (await laid(d)).t.rows[1]!.cells[0]!.top + 14;
  assert.ok(Math.abs(htmlDiff - (svgY('承認済') - aBase)) < 0.02, `HTML ${htmlDiff} vs SVG ${svgY('承認済') - aBase}`);
  // PPTX: the word's line starts 0.8 of its pitch (20) above its baseline, inkBaseline(box middle) = box top + 14 + 5.25: inset 3.25px
  const spec = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: '議題'}, {label: '結果'}], rows: [['受付の流れ', {badge: '承認済', tone: 'new'}]]}]};
  const r = await renderPptxEdge(spec as never, realEngine(), {rasterize: () => new Uint8Array([1])});
  const xml = unzipEntry(Buffer.from(r.pptx!), 'ppt/slides/slide1.xml').toString(), shape = xml.slice(xml.indexOf('name="badge: 承認済"'));
  assert.match(shape.slice(0, shape.indexOf('</p:sp>')), new RegExp(`tIns="${Math.round(3.25 * 9525)}"`));
});


test('a Latin badge word is measured letter by letter too, so the figure builds (it once failed: width was not measured for "b")', async () => {
  const {t} = await laid(diagram({theme: 'blue', width: 940}).add(table([{label: 'A', flex: 1}, {label: 'B', flex: 4}], [[{badge: 'Abc'}, 'x']])));
  assert.deepEqual(t.rows[1]!.cells[0]!.badge!.lines, ['Abc']);
  // too wide for its column: cut between letters into pieces, each measured (it once failed: width was not measured for "Ap")
  const {t: narrow} = await laid(diagram({theme: 'blue', width: 300}).add(table([{label: 'A', flex: 1}, {label: 'B', flex: 4}], [[{badge: 'Approvedxxxx'}, 'x']])));
  const lines = narrow.rows[1]!.cells[0]!.badge!.lines;
  assert.ok(lines.length > 1, String(lines));
  assert.equal(lines.join(''), 'Approvedxxxx');
});
