// ADR 0138: inline code in table cells (em.code / {"code"}), spec `mono`, and note rows across every column ({note}).
import test from 'node:test';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, diagram, em, renderDiagram, table} from '../lib/dsl.ts';
import {cell} from '../lib/dsl/table.ts';
import {validateSpec, specToDiagram} from '../lib/spec.ts';
import {renderPptxEdge} from '../lib/pptx-edge.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {realEngine} from './helpers/text-engine.ts';
import {DARK_PALETTE, PALETTE, wcagRatio} from '../lib/tokens.ts';
import {cellTextOf, codeProblem} from '../lib/rich.ts';
import {noteRowFindings} from '../lib/table-rules.ts';
import type {LaidOutTable} from '../lib/types/sequence-table-swimlane.ts';

test.after(() => closeMeasurer());

const laid = async (d: ReturnType<typeof diagram>): Promise<{t: LaidOutTable; svg: string; warnings: string[]}> => {
  const {laidOut, verdict} = await checkDiagram(d);
  assert.deepEqual(verdict.problems, []);
  const {svg} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly'});
  const t = laidOut.laidOut.find(b => b.type === 'table');
  assert.ok(t && t.type === 'table');
  return {t, svg, warnings: verdict.warnings};
};
const cols = [{label: 'すること'}, {label: 'コマンド', flex: 2}];

test('inline code: the band keeps plain text and spans; SVG draws a monospace tspan over a code ground drawn first', async () => {
  const band = table(cols, [['版を見る', {text: [em.code('acme --version'), ' を打つ']}]]);
  const c = (band.rows[0] as readonly {text?: string; spans?: unknown}[])[1]!;
  assert.equal(c.text, 'acme --version を打つ');
  assert.deepEqual(c.spans, [{text: 'acme --version', code: true}, {text: ' を打つ'}]);
  const {t, svg} = await laid(diagram({theme: 'blue'}).add(band));
  assert.deepEqual(t.rows[1]!.cells[1]!.lineSpans![0]!.map(s => s.text), ['acme --version', ' を打つ']);
  assert.match(svg, /\.mono \{ font-family:/, 'the .mono rule is written for a cell with code only');
  assert.match(svg, new RegExp(`<path d="M[^"]*A3,3[^"]*" fill="${PALETTE.code}"/>\\n  <text [^>]*fill="${PALETTE.text}"><tspan x="[\\d.]+" class="mono">acme --version</tspan><tspan x="[\\d.]+"> を打つ</tspan></text>`));
  assert.equal(t.rows[1]!.cells[1]!.codeGround, true);
  assert.ok(wcagRatio(PALETTE.text, PALETTE.code) >= 4.5 && wcagRatio(DARK_PALETTE.text, DARK_PALETTE.code) >= 4.5, 'the fixed code pair reads, day and dark');
});

test('on a toned row (c5: white text; muted: a code fill) and a note row, code has no ground and keeps the row\'s text colour', async () => {
  const {t, svg} = await laid(diagram({theme: 'blue'}).add(table(cols, [{cells: ['a', {text: ['x ', em.code('acme')]}], tone: 'c5'}, {cells: ['b', {text: [em.code('y')]}], tone: 'muted'}, {note: ['z ', em.code('pwsh')]}])));
  assert.match(svg, new RegExp(`fill="${PALETTE.bg}"><tspan x="[\\d.]+">x </tspan><tspan x="[\\d.]+" class="mono">acme</tspan>`));
  assert.ok(t.rows.slice(1).every(r => r.cells.every(c => !c.codeGround)));
  assert.doesNotMatch(svg, /A3,3/);
});

test('a code piece is not broken between lines; one wider than the cell breaks at its spaces', async () => {
  const narrow = [{label: 'a'}, {label: 'b'}];
  const {t} = await laid(diagram({theme: 'blue', width: 420}).add(table(narrow, [['x', {text: ['まず ', em.code('acme --version'), ' を打って、版を確かめる']}]])));
  const lines = t.rows[1]!.cells[1]!.lineSpans!;
  assert.ok(lines.length > 1);
  assert.ok(lines.some(l => l.some(s => s.code && s.text === 'acme --version')), JSON.stringify(lines));
  const {t: t2} = await laid(diagram({theme: 'blue', width: 420}).add(table(narrow, [['x', {text: [em.code('acme deploy --region north --profile staging --wait')]}]])));
  const l2 = t2.rows[1]!.cells[1]!.lineSpans!;
  assert.ok(l2.length > 1, 'broken');
  assert.ok(l2.every(l => l.every(s => s.code)), 'every piece is still code');
  assert.deepEqual(l2.map(l => l.map(s => s.text).join('')), ['acme deploy', '--region north', '--profile staging', '--wait'], 'broken at the spaces, not after a hyphen');
  for (const [k, w] of t2.rows[1]!.cells[1]!.lineWs!.entries()) assert.ok(w <= t2.rows[1]!.cells[1]!.w - 24 + 0.5, `line ${k} fits: ${w}`);
});

test('em.code is checked: one line, single spaces, not in a mono cell, not with em.b in a cell, not outside tables', () => {
  assert.throws(() => em.code(' acme'), /no space at the start/);
  assert.throws(() => em.code('a  b'), /run of spaces/);
  assert.throws(() => em.code('a\nb'), /one line/);
  assert.throws(() => em.code(''), /non-empty/);
  assert.throws(() => table(cols, [['a', {text: [em.code('x')], mono: true}]]), /monospace already/);
  assert.throws(() => table([{label: 'a'}, {label: 'b', mono: true}], [['a', {text: [em.code('x')]}]]), /monospace already/);
  assert.throws(() => table(cols, [['a', {text: [em.b('x') as never]}]]), /em\.code\(\) parts only/);
  assert.equal(cell([em.code('x'), ' y']).text?.length, 2);
});

test('a note row spans every column: muted on the code fill, column rules cut around it, no row-heading look', async () => {
  const rows = [['版を見る', 'acme --version'], {note: ['ここから先は ', em.code('pwsh'), ' で打つ']}, ['ログイン', 'acme login']] as const;
  const {t, svg} = await laid(diagram({theme: 'blue'}).add(table(cols, rows, {rowHeader: true})));
  const note = t.rows[2]!;
  assert.equal(note.note, true);
  assert.equal(note.cells.length, 1);
  assert.equal(note.cells[0]!.x, t.x);
  assert.equal(note.cells[0]!.w, t.w);
  assert.equal(note.cells[0]!.bold, false);
  assert.match(svg, new RegExp(`fill="${PALETTE.muted}"><tspan x="[\\d.]+">ここから先は </tspan><tspan x="[\\d.]+" class="mono">`));
  // the column rule and the row heading's divider: above and below the note, not through it
  const x = Math.round(t.colX[1]!), top = Math.round(note.y), bottom = Math.round(note.y + note.h);
  assert.match(svg, new RegExp(`<path d="M${x},\\d+ V${top}" stroke="${PALETTE.border}"`));
  assert.match(svg, new RegExp(`<path d="M${x},${bottom} V\\d+" stroke="${PALETTE.border}"`));
  assert.match(svg, new RegExp(`<path d="M${x},${bottom} V\\d+" stroke="${PALETTE.text}" stroke-width="3"`));
  assert.doesNotMatch(svg, new RegExp(`<path d="M${x},\\d+ V${Math.round(t.y + t.h)}" stroke="${PALETTE.border}" stroke-width="2"/>\\n[^\\n]*M${x},${bottom}`));
});

test('a note row with a tone takes the row\'s colours like {cells, tone}; tone muted is the default look', async () => {
  const {t} = await laid(diagram({theme: 'blue'}).add(table(cols, [['a', 'b'], {note: '注意', tone: 'danger'}, {note: '注', tone: 'muted'}, {note: '注'}])));
  assert.equal(t.rows[2]!.tone, 'danger');
  assert.equal(t.rows[2]!.cells[0]!.tone, undefined);
  assert.deepEqual([t.rows[3]!.tone, t.rows[3]!.cells[0]!.tone], [t.rows[4]!.tone, t.rows[4]!.cells[0]!.tone]);
});

test('note rows: all notes throw, more notes than rows warn (table-note-rows), a row cannot have both', async () => {
  assert.throws(() => table(cols, [{note: 'a'}]), /at least one row of cells/);
  assert.throws(() => table(cols, [{note: 'a', cells: ['x', 'y']} as never, ['a', 'b']]), /cells or a note/);
  assert.throws(() => table(cols, [{note: '  '}, ['a', 'b']]), /empty/);
  const {warnings} = await laid(diagram({theme: 'blue'}).add(table(cols, [['a', 'b'], {note: 'x'}, {note: 'y'}])));
  assert.ok(warnings.some(w => /table-note-rows/.test(w)), warnings.join('\n'));
  const ok = await laid(diagram({theme: 'blue'}).add(table(cols, [['a', 'b'], {note: 'x'}])));
  assert.ok(!ok.warnings.some(w => /table-note-rows/.test(w)));
});

test('spec: columns mono, {text, mono}, {text: [.., {code}]} and {note} validate and draw; bad code and all-note tables are reported', async () => {
  const spec = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: 'すること'}, {label: 'コマンド', mono: true}, {label: '目安'}],
    rows: [['版を見る', {text: 'acme --version', mono: true}, {text: [{code: 'acme 2.1.0'}, ' が出る']}], {note: ['ここから ', {code: 'pwsh'}]}, ['ログイン', 'acme login', 'ok']]}]};
  assert.deepEqual(validateSpec(spec), []);
  const {svg} = await laid(specToDiagram(spec));
  assert.match(svg, /class="mono" font-size="14" font-weight="400" fill="#[0-9a-f]+">acme login</);
  assert.match(svg, /<tspan x="[\d.]+" class="mono">acme 2\.1\.0<\/tspan><tspan x="[\d.]+"> が出る/);
  const bad = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: 'a'}, {label: 'b'}], rows: [{note: 'x'}, {note: ['y', {code: 'a  b'}]}]}]};
  assert.deepEqual(validateSpec(bad).map(p => p.path), ['parts[0].rows', 'parts[0].rows[1].note[1].code']);
  const em1 = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: 'a'}, {label: 'b'}], rows: [['a', {text: [{b: 'x'}]}]]}]};
  assert.ok(validateSpec(em1).length > 0, 'only {code} parts');
});

test('HTML: code is <code class="sd-m">, the note a <td colspan> (not a row heading)', async () => {
  const d = diagram({theme: 'blue'}).add(table(cols, [['a', {text: [em.code('acme'), ' x']}], {note: '注'}], {rowHeader: true}));
  const {html} = await renderDiagram(d, {name: 't.svg', budget: 'cacheOnly', html: true});
  assert.match(html!, /<code class="sd-m" style="[^"]*background:#f6f8fa[^"]*">acme<\/code> x/);
  assert.match(html!, /<td colspan="2" style="">/);
  assert.doesNotMatch(html!, /<th scope="row" colspan/);
});

test('PPTX: the note is one merged cell (gridSpan + hMerge); code is a BIZ UDGothic run on a highlight', async () => {
  const spec = {version: 1, title: 't', parts: [{type: 'table', rowHeader: true, columns: [{label: 'すること'}, {label: 'コマンド'}, {label: '目安'}],
    rows: [['版を見る', {text: [{code: 'acme --version'}, ' を打つ']}, 'ok'], {note: '開き直す'}]}]};
  const r = await renderPptxEdge(spec as never, realEngine(), {rasterize: () => new Uint8Array([1])});
  const xml = unzipEntry(Buffer.from(r.pptx!), 'ppt/slides/slide1.xml').toString();
  assert.match(xml, /<a:tc gridSpan="3">[\s\S]*?<a:t>開き直す<\/a:t>[\s\S]*?<\/a:tc><a:tc hMerge="1">[\s\S]*?<\/a:tc><a:tc hMerge="1">/);
  assert.match(xml, /<a:highlight><a:srgbClr val="F6F8FA"\/><\/a:highlight><a:latin typeface="BIZ UDGothic"\/><a:ea typeface="BIZ UDGothic"\/><\/a:rPr><a:t>acme --version<\/a:t>/i);
  assert.match(xml, /<a:t> を打つ<\/a:t>/);
});

test('the helpers: codeProblem, cellTextOf and noteRowFindings', () => {
  assert.equal(codeProblem('acme --version'), undefined);
  assert.match(codeProblem('a\tb') ?? '', /one line/);
  assert.deepEqual(cellTextOf(['a ', em.code('x'), '', ' b'], 'c'), {text: 'a x b', spans: [{text: 'a '}, {text: 'x', code: true}, {text: ' b'}]});
  assert.deepEqual(cellTextOf(['a', 'b'], 'c'), {text: 'ab'});
  assert.deepEqual(noteRowFindings(table(cols, [['a', 'b'], {note: 'x'}])), []);
  assert.equal(noteRowFindings(table(cols, [['a', 'b'], {note: 'x'}, {note: 'y'}]))[0]?.rule, 'table-note-rows');
});

test('each piece is placed at its own x (a viewer font of another width keeps code on its ground), also centred; dimmed: no ground', async () => {
  const {t, svg} = await laid(diagram({theme: 'blue'}).add(table([{label: 'a'}, {label: 'b', align: 'center'}], [['x', {text: ['まず ', em.code('acme'), ' を打つ']}]])));
  const c = t.rows[1]!.cells[1]!, w = c.lineWs![0]!, mid = c.x + c.w / 2, x0 = mid - w / 2;
  const xs = [...svg.matchAll(/<tspan x="([\d.]+)"/g)].map(m => Number(m[1]));
  assert.deepEqual(xs.map(Math.round), c.lineSpans![0]!.map(sp => Math.round(x0 + sp.x)));
  const dimmed = diagram({theme: 'blue', spotlight: 'b'}).add(table(cols, [['x', {text: [em.code('acme')]}]]), box({title: 'b', id: 'b'}));
  const {svg: d} = await renderDiagram(dimmed, {name: 't.svg', budget: 'cacheOnly'});
  assert.match(d, /class="mono">acme/);
  assert.doesNotMatch(d, /A3,3/);
});

test('review fixes: a bare em.code() cell throws, code in a spec mono cell / blank note is reported at its place, a PPTX line-end space is plain', async () => {
  assert.throws(() => table(cols, [['x', em.code('acme') as never]]), /not a cell/);
  assert.match(codeProblem('​') ?? '', /non-empty/);
  const bad = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: 'a'}, {label: 'b', mono: true}], rows: [['x', {text: [{code: 'acme'}]}], ['y', {text: [{code: 'z'}], mono: false}], {note: [' ', '']}]}]};
  assert.deepEqual(validateSpec(bad).map(p => p.path), ['parts[0].rows[0][1].text', 'parts[0].rows[2].note']);
  const spec = {version: 1, title: 't', width: 420, parts: [{type: 'table', columns: [{label: 'a'}, {label: 'b'}], rows: [['x', {text: [{code: 'acme deploy --region north --profile staging'}]}]]}]};
  const r = await renderPptxEdge(spec as never, realEngine(), {rasterize: () => new Uint8Array([1])});
  const xml = unzipEntry(Buffer.from(r.pptx!), 'ppt/slides/slide1.xml').toString();
  assert.doesNotMatch(xml, /<a:highlight>(?:(?!<\/a:r>).)*<a:t>[^<]* <\/a:t>/, 'no highlighted run ends with a space');
  assert.match(xml, /<a:t> <\/a:t>/);
});
