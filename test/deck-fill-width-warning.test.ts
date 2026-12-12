// ADR 0106 D5: a 'fill' slide's figure that gives a width of its own is drawn at that width, and the deck says (rule deck-fill-width)
// when leaving the width out would fill its room at least 1.1 times larger.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {spawnSync} from 'node:child_process';
import {renderDeckFigure} from '../lib/deck-render-figure.ts';
import {renderDeckPptxEdgeWith} from '../lib/pptx-deck-edge-core.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {planFigureEdge} from '../lib/pptx-edge.ts';
import {realEngine} from './helpers/text-engine.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {FILL_WIDTH_GAIN, fillWidthMessage, fillWidthNote, fillWidthWorthSearching} from '../lib/deck-fill-width.ts';
import type {Drawn} from '../lib/deck-layout.ts';
import {RULE_DOCS} from '../lib/rules.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-fill-width-warning-'));
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const cell = (r: number, c: number) => ['項目の説明が入ります', 'ここには少し長めの説明の文が入り、折り返します', '短い文', 'もう少し長い説明の文がここに入って、二行か三行に折り返します'][(r + c) % 4];
const rows = Array.from({length: 6}, (_, r) => Array.from({length: 5}, (_, c) => cell(r, c)));
const columns = [{label: '列 A'}, {label: '列 B', flex: 2}, {label: '列 C', flex: 2}, {label: '列 D', flex: 2}, {label: '列 E', flex: 2}];
const tableSource = (opts: string) => `import {diagram, table} from 'svg-diagram';
export default () => diagram({theme: 'blue', title: '仮の表'${opts}}).add(table(${JSON.stringify(columns)}, ${JSON.stringify(rows)}));
`;
const tableSpec = (extra: object = {}) => ({version: 1, title: '仮の表', showTitle: false, ...extra, parts: [{type: 'table', columns: columns.map(c => ({label: c.label})), rows}]});
const file = (name: string, text: string) => { const f = path.join(dir, name); fs.writeFileSync(f, text); return f; };
const wide = {w: 1168, h: 430}, narrow = {w: 420, h: 560}, cap = 1.5;


test('D5: only a figure that leaves its room empty at the sides, or is drawn smaller than 1:1, is searched', () => {
  const box = {w: 1000, h: 500};
  assert.equal(fillWidthWorthSearching(box, cap, {w: 500, h: 500}), true, 'held back by its height, 500 of 1000 wide');
  assert.equal(fillWidthWorthSearching(box, cap, {w: 950, h: 520}), false, 'held back by its height, but 912 of 1000 wide');
  assert.equal(fillWidthWorthSearching(box, cap, {w: 1200, h: 300}), true, 'held back by its width at a scale under 1');
  assert.equal(fillWidthWorthSearching(box, cap, {w: 950, h: 400}), false, 'held back by its width at a scale of 1 or more');
  assert.equal(fillWidthWorthSearching(box, cap, {w: 200, h: 100}), false, 'already at the cap');
});

test('D5: the note comes at 1.1 times the scale as written, not under it; nothing is drawn when the search is not worth it', async () => {
  const box = {w: 1000, h: 500}, written = {w: 500, h: 500, flags: []};
  const at = (gain: number) => { let n = 0; return {draws: () => n, draw: async (): Promise<Drawn<null>> => { n++; return {ok: true, w: 600, h: 500 / gain, value: null, flags: []}; }}; };
  const just = at(FILL_WIDTH_GAIN);
  const note = await fillWidthNote(box, cap, written, just.draw);
  assert.ok(note && Math.abs(note.gain - FILL_WIDTH_GAIN) < 1e-9 && note.width === null, JSON.stringify(note));
  assert.ok(just.draws() > 0);
  assert.equal(await fillWidthNote(box, cap, written, at(1.09).draw), null);
  const spared = at(2);
  assert.equal(await fillWidthNote(box, cap, {w: 950, h: 400, flags: []}, spared.draw), null);
  assert.equal(spared.draws(), 0, 'no drawing for a figure that fills its room');
  // a width found that raises a check the figure as written does not is not suggested
  assert.equal(await fillWidthNote(box, cap, written, async () => ({ok: true, w: 600, h: 250, value: null, flags: ['text-mid-word-break']})), null);
});

test('D5: the wording names a width for a .ts figure, and only leaving it out for a spec', () => {
  assert.equal(fillWidthMessage({width: 1100, gain: 1.234}, true, 940), '[deck-fill-width] width を 1100 にする(maxWidth も 1100 に。または書かない)と、マスをもっと埋めて描ける(文字が約 1.2 倍)');
  assert.equal(fillWidthMessage({width: 728, gain: 1.3}, true, 940), '[deck-fill-width] width を 728 にする(または書かない)と、マスをもっと埋めて描ける(文字が約 1.3 倍)');
  assert.equal(fillWidthMessage({width: null, gain: 1.5}, true, 940), '[deck-fill-width] width を 940 にする(または書かない)と、マスをもっと埋めて描ける(文字が約 1.5 倍)');
  assert.equal(fillWidthMessage({width: 1100, gain: 1.5}, false, 940), '[deck-fill-width] width を書かないと、マスをもっと埋めて描ける(文字が約 1.5 倍)');
  assert.ok(RULE_DOCS['deck-fill-width'], 'check --explain deck-fill-width');
});

const say = /^\[deck-fill-width\] width を (\d+) にする\((?:maxWidth も \d+ に。)?または書かない\)と、マスをもっと埋めて描ける\(文字が約 [\d.]+ 倍\)$/;

test('D5: a .ts figure held back by its height with empty sides is told a wider width, and still drawn at its own', async () => {
  const r = await renderDeckFigure(0, undefined, file('wide-600.ts', tableSource(', width: 600')), cfg, {fill: {box: wide, cap}});
  assert.ok(r.ok);
  assert.equal(r.result.laidOut.width, 600);
  const m = say.exec(r.fillWidth ?? '');
  assert.ok(m && Number(m[1] ?? 0) > 600, r.fillWidth ?? '');
});

test('D5: a .ts figure wider than its room is told a narrower width', async () => {
  const r = await renderDeckFigure(0, undefined, file('narrow-940.ts', tableSource(', width: 940')), cfg, {fill: {box: narrow, cap}});
  assert.ok(r.ok);
  assert.equal(r.result.laidOut.width, 940);
  const m = say.exec(r.fillWidth ?? '');
  assert.ok(m && Number(m[1] ?? 940) < 940, r.fillWidth ?? '');
});

test('D5: a spec is told to leave its width out; a width-less figure and an accepted one are not told', async () => {
  const spec = await renderDeckFigure(0, tableSpec({width: 600}), undefined, cfg, {fill: {box: wide, cap}});
  assert.ok(spec.ok);
  assert.equal(spec.result.laidOut.width, 600);
  assert.match(spec.fillWidth ?? '', /^\[deck-fill-width\] width を書かないと、マスをもっと埋めて描ける\(文字が約 [\d.]+ 倍\)$/);
  const free = await renderDeckFigure(0, undefined, file('free.ts', tableSource('')), cfg, {fill: {box: wide, cap}});
  assert.ok(free.ok && free.fillWidth === undefined);
  const own = await renderDeckFigure(0, undefined, file('accepted.ts', tableSource(", width: 600, accept: {'deck-fill-width': '仮の理由'}")), cfg, {fill: {box: wide, cap}});
  assert.ok(own.ok && own.fillWidth === undefined, 'diagram({accept})');
  const project: Config = {...cfg, accept: {'deck-fill-width': '仮の理由'}};
  const ts = await renderDeckFigure(0, undefined, file('project.ts', tableSource(', width: 600')), project, {fill: {box: wide, cap}});
  assert.ok(ts.ok && ts.fillWidth === undefined, 'the project accept, for a .ts figure');
  const json = await renderDeckFigure(0, tableSpec({width: 600}), undefined, project, {fill: {box: wide, cap}});
  assert.ok(json.ok && json.fillWidth === undefined, 'the project accept, for a spec');
});

const deck = (slides: unknown[]) => { const f = path.join(dir, 'deck.json'); fs.writeFileSync(f, JSON.stringify({slides})); const r = loadDeck(f); assert.ok(r.ok); return r.loaded; };

test('D5: renderDeck lists the warning at the figure on a fill slide only, and the slide drawn is the same with it accepted', async () => {
  file('deck-600.ts', tableSource(', width: 600'));
  file('deck-free.ts', tableSource(''));
  const slides = [
    {title: '表', figure: 'deck-600.ts'},
    {title: '表', figure: 'deck-free.ts'},
    {title: '表', figure: 'deck-600.ts', fit: 'width'},
    {title: '表', columns: [{figure: tableSpec({width: 940}), width: 1}, {text: '仮の説明の文がここに入ります。', width: 1}]},
    {title: '表', columns: [{figure: tableSpec({width: 940})}, {figure: tableSpec()}]},
  ];
  const out = await renderDeck(deck(slides), cfg);
  assert.deepEqual(out.errors, []);
  const told = out.warnings.filter(w => w.includes('[deck-fill-width]'));
  assert.equal(told.length, 3, JSON.stringify(told));
  assert.match(told[0] ?? '', /^slides\[0\]\.figure: \[deck-fill-width\] width を \d+ にする/);
  assert.match(told[1] ?? '', /^slides\[3\]\.columns\[0\]\.figure: \[deck-fill-width\] width を書かないと/);
  assert.match(told[2] ?? '', /^slides\[4\]\.columns\[0\]\.figure: \[deck-fill-width\] width を書かないと/, 'columns whose shares are chosen');
  const quiet = await renderDeck(deck(slides), {...cfg, accept: {'deck-fill-width': '仮の理由'}});
  assert.deepEqual(quiet.warnings.filter(w => w.includes('deck-fill-width')), [], 'not even as info');
  assert.deepEqual(quiet.slides.map(x => x?.hash), out.slides.map(x => x?.hash), 'the warning does not change what is drawn');
});

test('D5: the edge writer (MCP render_deck) returns the warning in its warnings, at the figure, on a fill slide only', async () => {
  const {renderDeckPptxEdge} = await import('../lib/pptx-deck-edge.ts');
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const r = await renderDeckPptxEdge({slides: [{title: '表', figure: tableSpec({width: 600})}, {title: '表', figure: tableSpec()}, {title: '表', figure: tableSpec({width: 600}), fit: 'width'}]}, realEngine(), {rasterize: () => png});
  assert.deepEqual(r.issues, []);
  const told = r.warnings.filter(w => w.message.includes('[deck-fill-width]'));
  assert.deepEqual(told.map(w => w.path), ['slides[0].figure']);
  assert.match(told[0]?.message ?? '', /^\[deck-fill-width\] width を書かないと、/);
});

test('D5: the search counts its checks from the figure as written, and a written 940 is not drawn again', async () => {
  const box = {w: 1000, h: 500}, written = {w: 500, h: 500, flags: ['text-narrow-wrap']};
  const tried: (number | null)[] = [];
  // 940 drops the written figure's check, a wider width brings it back: that is no new check, so the wider width is still taken
  const draw = async (width: number | null): Promise<Drawn<null>> => { tried.push(width); return width === null ? {ok: true, w: 600, h: 500, value: null, flags: []} : {ok: true, w: 900, h: 400, value: null, flags: ['text-narrow-wrap']}; };
  const note = await fillWidthNote(box, cap, written, draw);
  assert.ok(note && note.width === 1000, JSON.stringify(note));
  tried.length = 0;
  await fillWidthNote(box, cap, {w: 500, h: 500, flags: []}, draw, true);
  assert.ok(!tried.includes(null), `the default width was drawn again: ${tried}`);
});

test('D5: the edge writer warns a column figure wider than its column (the narrower side)', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const {renderDeckPptxEdge} = await import('../lib/pptx-deck-edge.ts');
  const r = await renderDeckPptxEdge({slides: [{title: '表', columns: [{figure: tableSpec({width: 940}), width: 1}, {text: '仮の説明の文がここに入ります。', width: 1}]}]}, realEngine(), {rasterize: () => png});
  assert.deepEqual(r.issues, []);
  const told = r.warnings.filter(w => w.message.includes('[deck-fill-width]'));
  assert.deepEqual(told.map(w => w.path), ['slides[0].columns[0].figure'], JSON.stringify(r.warnings));
});

test('D5: no drawing is added for a figure that gives no width, nor on a fit "width" slide', async () => {
  const calls: string[] = [];
  const services = {validate: (i: unknown) => validateDeck(i), plan: (spec: unknown, engine: Parameters<typeof planFigureEdge>[1], width?: number, textSize?: number) => {
    calls.push(JSON.stringify([(spec as {width?: number}).width ?? null, width ?? null, textSize ?? null]));
    return planFigureEdge(spec, engine, {}, width, textSize);
  }};
  const opts = {rasterize: () => new Uint8Array([0])};
  await renderDeckPptxEdgeWith({slides: [{title: '表', figure: tableSpec()}]}, realEngine(), opts, services);
  assert.ok(calls.length > 1);
  assert.equal(new Set(calls).size, calls.length, `a width drawn twice (a second search): ${calls}`);
  calls.length = 0;
  await renderDeckPptxEdgeWith({slides: [{title: '表', figure: tableSpec({width: 600}), fit: 'width'}]}, realEngine(), opts, services);
  assert.ok(calls.length > 0 && calls.every(c => c.startsWith('[600,null,')), `a drawing at another width: ${calls}`);
});

test('D5: pptx-deck writes the warning to stderr, and still writes the file', () => {
  const sub = fs.mkdtempSync(path.join(dir, 'cli-'));
  fs.writeFileSync(path.join(sub, 'fixed.ts'), tableSource(', width: 600'));
  fs.writeFileSync(path.join(sub, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  fs.writeFileSync(path.join(sub, 'deck.json'), JSON.stringify({slides: [{title: '表', figure: 'fixed.ts'}]}));
  const out = path.join(sub, 'o.pptx');
  const r = spawnSync(process.execPath, [path.join(import.meta.dirname, '../pptx-deck-diagram.ts'), path.join(sub, 'deck.json'), '--out', out], {encoding: 'utf8'});
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /⚠ slides\[0\]\.figure: \[deck-fill-width\] width を \d+ にする/);
  assert.ok(fs.existsSync(out));
});
