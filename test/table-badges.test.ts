// ADR 0114: a table cell can hold a status badge {badge, tone}, drawn as a small rounded box of a box tone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, diagram, renderDiagram, table} from '../lib/dsl.ts';
import {cellOf, layoutTable} from '../lib/layout-table.ts';
import {validateSpec, specToDiagram} from '../lib/spec.ts';
import {tableBadgeColors, tableBadgeRect, BADGE_MAX_CHARS} from '../lib/table-badge.ts';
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
  assert.equal(b.y, r1!.cells[1]!.top - (28 - lineH(ROLES.body)) / 2);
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

test('the badge keeps the baseline of the row\'s other cells in the SVG (y is not moved to the grid)', async () => {
  const d = diagram({theme: 'blue'}).add(table(cols, [['a', {badge: '承認済'}], ['bb', {badge: '保留'}], ['ccc', {badge: '決定'}]], {dense: true}));
  const {svg} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly'});
  for (const [text, word] of [['a', '承認済'], ['bb', '保留'], ['ccc', '決定']] as const) {
    const y = (w: string) => Number(new RegExp(`<text [^>]*y="([\\d.]+)"[^>]*>${w}</text>`).exec(svg)?.[1]);
    assert.ok(Number.isFinite(y(word)) && Number.isFinite(y(text)), word);
    assert.equal(y(word), y(text), word);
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

test('fixed-height rows centre the badge; a cellH too small for it is an error', async () => {
  const {t} = await laid(diagram({theme: 'blue'}).add(table(cols, [['a', {badge: '済'}]], {cellH: 48})));
  const r = t.rows[1]!, b = r.cells[1]!.badge!;
  assert.ok(Math.abs(b.y + b.h / 2 - (r.y + r.h / 2)) < 0.01);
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

test('tableBadgeRect: x and width on the 4px grid, y only rounded, the height kept', () => {
  assert.deepEqual(tableBadgeRect({x: 801.3, y: 65.6, w: 61.2, h: 28}), {x: 800, y: 66, w: 64, h: 28});
});
