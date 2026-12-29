// ADR 0148: a deck's figure names a .ts file's named export (`plan.ts#overview`). How the string is parted (D1), which export is drawn
// and what is said when it cannot be (D2), one import of a file per render (D3), where a problem is placed (D3), the watcher's files.
// The text in the examples is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Worker} from 'node:worker_threads';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {configureMeasure, closeMeasurer} from '../lib/measure.ts';
import {readDeckFile} from '../lib/deck-file.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {planDeckFile} from '../lib/deck-plan-node.ts';
import {planSlide} from '../lib/pptx/slide.ts';
import {drawColumnFigure, renderDeckFigure} from '../lib/deck-render-figure.ts';
import {sourceLabel} from '../lib/deck-spec-core.ts';
import {loadDiagram} from '../lib/load-source.ts';
import {failedSlides, figureHeads, placeholderReason} from '../lib/site.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-ts-named-'));
test.after(async () => { fs.rmSync(base, {recursive: true, force: true}); await closeMeasurer(); });

let n = 0;
/** A fresh folder with these files (and the project's fonts); its path. */
const project = (files: Record<string, string>): string => {
  const dir = path.join(base, String(++n));
  for (const [f, body] of Object.entries({'.svg-diagram.json': JSON.stringify(cfg), ...files})) { fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true}); fs.writeFileSync(path.join(dir, f), body); }
  return dir;
};
const box = (title: string) => `diagram({theme: 'blue', title: '${title}'}).add(box({id: 'a', title: '${title}'}))`;
/** A .ts with a counter at its top (globalThis[counter]) and named exports drawing a box titled after each. */
const plan = (counter: string, names: string[], extra = '') => `import {diagram, box} from 'svg-diagram';
(globalThis as Record<string, number>)['${counter}'] = ((globalThis as Record<string, number>)['${counter}'] ?? 0) + 1;
${names.map(x => `export function ${x}() { return ${box(`図 ${x}`)}; }`).join('\n')}
${extra}`;
const count = (counter: string): number => (globalThis as unknown as Record<string, number>)[counter] ?? 0;
const deckOf = (dir: string, slides: unknown[], extra: object = {}): string => { const f = path.join(dir, 'deck.json'); fs.writeFileSync(f, JSON.stringify({slides, ...extra})); return f; };

test('D1: the figure is parted at the last .ts# into a path and an export name; a path that ends in .ts or .json stays a path', () => {
  const dir = project({'plan.ts': plan('c0', ['overview']), 'a#b.ts': plan('c0b', []), 'a.ts#b.ts': plan('c0c', [])});
  const got = readDeckFile(deckOf(dir, [
    {title: '1', figure: 'plan.ts#overview'}, {title: '2', figure: 'a#b.ts'}, {title: '3', figure: 'a.ts#b.ts'},
    {title: '4', figure: 'plan.ts#概要'}, {title: '5', figure: 'plan.ts#default'}, {title: '6', figure: 'plan.ts'},
    {title: '7', columns: [{figure: 'plan.ts#overview'}, {text: '本文'}]},
  ]));
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const {sources, exports} = got.loaded;
  assert.deepEqual([...sources].map(([k, f]) => [k, path.basename(f)]), [['0', 'plan.ts'], ['1', 'a#b.ts'], ['2', 'a.ts#b.ts'], ['3', 'plan.ts'], ['4', 'plan.ts'], ['5', 'plan.ts'], ['6:0', 'plan.ts']]);
  assert.deepEqual([...exports ?? []], [['0', 'overview'], ['3', '概要'], ['6:0', 'overview']], '#default is the default export: not kept as a name');
});

test('D1: a name that is not an identifier, and .json#, are refused where they are written, before the file is looked for', () => {
  const dir = project({'plan.ts': plan('c1', ['a'])});
  const got = readDeckFile(deckOf(dir, [
    {title: '1', figure: 'plan.ts#'}, {title: '2', figure: 'plan.ts#a-b'}, {title: '3', figure: 'none.ts#a#b'}, {title: '4', figure: 'plan.ts#1st'},
    {title: '5', figure: 'x.json#a'}, {title: '6', columns: [{figure: 'plan.ts#a b'}, {text: '本文'}]},
    {title: '7', areas: ['a b'], cells: [{area: 'a', figure: 'plan.ts#a.b'}, {area: 'b', text: '本文'}]},
    {title: '8', figure: 'none.ts#a'},
  ]));
  assert.ok(!got.ok);
  if (got.ok) return;
  const name = (where: string, f: string) => `${where}: "${f}" の # の後ろは export の名前（関数の名前）を書く`;
  assert.deepEqual(got.errors, [
    name('slides[0].figure', 'plan.ts#'), name('slides[1].figure', 'plan.ts#a-b'), name('slides[2].figure', 'none.ts#a#b'), name('slides[3].figure', 'plan.ts#1st'),
    'slides[4].figure: a path must name a diagram source (.ts) or a spec file (.json); otherwise write the spec itself',
    name('slides[5].columns[0].figure', 'plan.ts#a b'), name('slides[6].cells[0].figure', 'plan.ts#a.b'),
    'slides[7].figure: none.ts does not exist',
  ]);
});

test('D2, D3: two named exports of one file on two slides and in a cell are each drawn, the file imported once per render (renderDeck and planDeckFile)', async () => {
  const dir = project({'plan.ts': plan('c2', ['overview', 'detail'])}); // no default export
  const deck = deckOf(dir, [
    {title: '1', figure: 'plan.ts#overview'}, {title: '2', figure: 'plan.ts#detail'},
    {title: '3', areas: ['a b'], cells: [{area: 'a', figure: 'plan.ts#detail'}, {area: 'b', text: '本文'}]},
    {title: '4', columns: [{figure: 'plan.ts#overview'}, {figure: 'plan.ts#detail'}]},
  ]);
  const got = loadDeck(deck);
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  for (const fresh of [false, true]) {
    const before = count('c2');
    const r = await renderDeck(got.loaded, cfg, {fresh});
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.slides.map(s => s?.text.match(/図 \w+/g)), [['図 overview'], ['図 detail'], ['図 detail'], ['図 overview', '図 detail']]);
    assert.equal(count('c2') - before, fresh ? 1 : before === 0 ? 1 : 0, `fresh ${fresh}: the module's top ran once in the render`);
  }
  // pptx-deck: each slide's figure as PowerPoint shapes, with the text of its own export
  const warnings: string[] = [];
  const planned = await planDeckFile(deck, {plan: planSlide, warn: w => warnings.push(w)});
  assert.ok(planned.ok, planned.ok ? '' : planned.errors.join('\n'));
  if (!planned.ok) return;
  assert.deepEqual(warnings, []);
  assert.deepEqual(planned.planned.map(p => [...new Set(p.xml.match(/図 \w+/g))]), [['図 overview'], ['図 detail'], ['図 detail'], ['図 overview', '図 detail']]);
});

test('D2: a missing name, a value that is not a function, and a function that does not return a diagram are said on their slide', async () => {
  const dir = project({
    'plan.ts': plan('c3', ['overview', 'detail'], `export const SITES = [1, 2];\nexport function text() { return 'x'; }\nexport async function later() { return ${box('later')}; }\nexport function none() { ${box('none')}; }\nexport const shape = ${box('shape')};`),
    'bad-default.ts': `export default () => 'not a diagram';\n`,
    'empty.ts': `export const N = 1;\n`,
  });
  const got = loadDeck(deckOf(dir, ['overvew', 'svg', 'SITES', 'text', 'later', 'none', 'shape'].map((x, i) => ({title: String(i), figure: `plan.ts#${x}`}))
    .concat([{title: 'd', figure: 'bad-default.ts'}, {title: 'e', figure: 'empty.ts#x'}])));
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, cfg);
  const p = path.join(dir, 'plan.ts');
  assert.deepEqual(r.errors, [
    `✗ ${p}#overvew: "overvew" という export が無い。関数の export: detail, later, none, overview, text（綴りを直すか、export function overvew() を足す）`,
    `✗ ${p}#svg: "svg" という export が無い。関数の export: detail, later, none, overview, text（綴りを直すか、export function svg() を足す）（Markdown の #svg / #html はデッキでは使えない）`,
    `✗ ${p}#SITES: "SITES" は関数ではない（配列）。図は export function SITES() { return diagram(...) } の形で書く`,
    `✗ ${p}#text: "text" が diagram() を返さなかった（string）。引数なしで図を返す関数を名指しする`,
    `✗ ${p}#later: "later" が diagram() を返さなかった（Promise。async にしない）。引数なしで図を返す関数を名指しする`,
    `✗ ${p}#none: "none" が diagram() を返さなかった（undefined。return を書き忘れていないか）。引数なしで図を返す関数を名指しする`,
    `✗ ${p}#shape: "shape" は関数ではない（図そのもの。export function X() { return … } で包む）。図は export function shape() { return diagram(...) } の形で書く`,
    `✗ ${path.join(dir, 'bad-default.ts')}: 既定の export が diagram() を返さなかった（string）。引数なしで図を返す関数を export default にする`,
    `✗ ${path.join(dir, 'empty.ts')}#x: "x" という export が無い。関数の export が無い（綴りを直すか、export function x() を足す）`,
  ]);
  // D6: build and check read the default export as before (the deck's check is the deck's only)
  await assert.rejects(loadDiagram(path.join(dir, 'bad-default.ts'), cfg), {message: "Cannot create property 'measure' on string 'not a diagram'"});
});

test("D3: 'fill' searches the width of a named export that gives none, in a file without a default export", async () => {
  const cell = (r: number, c: number) => ['項目の説明', 'ここには少し長めの説明の文が入り、折り返します', '短い文'][(r + c) % 3];
  const rows = JSON.stringify(Array.from({length: 6}, (_, r) => Array.from({length: 5}, (_, c) => cell(r, c))));
  const dir = project({'wide.ts': `import {diagram, table} from 'svg-diagram';\nexport function wide() { return diagram({theme: 'blue', title: '仮の表'}).add(table([{label: 'A'}, {label: 'B', flex: 2}, {label: 'C', flex: 2}, {label: 'D', flex: 2}, {label: 'E', flex: 2}], ${rows})); }\n`});
  const r = await renderDeckFigure(0, undefined, path.join(dir, 'wide.ts'), cfg, {name: 'wide', fill: {box: {w: 1168, h: 430}, cap: 1.5}});
  assert.ok(r.ok, r.ok ? '' : r.errors.join('\n'));
  assert.notEqual(r.result.laidOut.width, 940, 'laid out at a searched width, not the document\'s');
});

test("D3: a named export's name reaches the column search and the 'fill' width warning (both would swallow a load error)", async () => {
  const cell = (r: number, c: number) => ['項目の説明', 'ここには少し長めの説明の文が入り、折り返します', '短い文'][(r + c) % 3];
  const rows = JSON.stringify(Array.from({length: 6}, (_, r) => Array.from({length: 5}, (_, c) => cell(r, c))));
  const table = (opts: string) => `diagram({theme: 'blue', title: '仮の表'${opts}}).add(table([{label: 'A'}, {label: 'B', flex: 2}, {label: 'C', flex: 2}, {label: 'D', flex: 2}, {label: 'E', flex: 2}], ${rows}))`;
  const dir = project({'t.ts': `import {diagram, table} from 'svg-diagram';\nexport function free() { return ${table('')}; }\nexport function fixed() { return ${table(', width: 600')}; }\n`});
  const file = path.join(dir, 't.ts');
  const col = await drawColumnFigure(0, 0, undefined, file, cfg, 640, () => null, false, new Map(), 'free');
  assert.ok(col.ok, col.ok ? '' : col.why);
  const r = await renderDeckFigure(0, undefined, file, cfg, {name: 'fixed', fill: {box: {w: 1168, h: 430}, cap: 1.5}});
  assert.ok(r.ok, r.ok ? '' : r.errors.join('\n'));
  assert.match(r.fillWidth ?? '', /width/);
  // a column whose share is chosen (no width) is warned after the shares: renderDeck and planDeckFile each pass the name there too
  const cell4 = (r: number, c: number) => ['項目の説明が入ります', 'ここには少し長めの説明の文が入り、折り返します', '短い文', 'もう少し長い説明の文がここに入って、二行か三行に折り返します'][(r + c) % 4];
  const rows4 = JSON.stringify(Array.from({length: 6}, (_, r) => Array.from({length: 5}, (_, c) => cell4(r, c))));
  const wideDir = project({'t.ts': `import {diagram, table} from 'svg-diagram';\nexport function free() { return ${table('')}; }\nexport function fixed() { return diagram({theme: 'blue', title: '仮の表', width: 1200}).add(table([{label: 'A'}, {label: 'B', flex: 2}, {label: 'C', flex: 2}, {label: 'D', flex: 2}, {label: 'E', flex: 2}], ${rows4})); }\n`});
  const deck = deckOf(wideDir, [{title: '1', columns: [{figure: 't.ts#fixed'}, {figure: 't.ts#free'}]}]);
  const got = loadDeck(deck);
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const said = /^slides\[0\]\.columns\[0\]\.figure: \[deck-fill-width\]/;
  const drawn = await renderDeck(got.loaded, cfg);
  assert.deepEqual(drawn.errors, []);
  assert.equal(drawn.warnings.filter(w => said.test(w)).length, 1, drawn.warnings.join('\n'));
  const warned: string[] = [];
  const planned = await planDeckFile(deck, {plan: planSlide, warn: w => warned.push(w)});
  assert.ok(planned.ok, planned.ok ? '' : planned.errors.join('\n'));
  assert.equal(warned.filter(w => said.test(w)).length, 1, warned.join('\n'));
});

test('D3: sourceLabel names a figure by its path, and a named export by <path>#<name>', () => {
  assert.equal(sourceLabel('/w/plan.ts'), '/w/plan.ts');
  assert.equal(sourceLabel('/w/plan.ts', 'a'), '/w/plan.ts#a');
});

test('D3: with fresh, an edited named export and an edited helper are read again in the next render', async () => {
  const dir = project({
    'helper.ts': `export const WORD = '一回目';\n`,
    'plan.ts': `import {diagram, box} from 'svg-diagram';\nimport {WORD} from './helper.ts';\nexport function a() { return diagram({theme: 'blue', title: '図 ' + WORD}).add(box({id: 'a', title: 'x'})); }\n`,
  });
  const got = loadDeck(deckOf(dir, [{title: '1', figure: 'plan.ts#a'}]));
  assert.ok(got.ok);
  if (!got.ok) return;
  const title = async () => (await renderDeck(got.loaded, cfg, {fresh: true})).slides[0]?.text ?? '';
  assert.match(await title(), /図 一回目/);
  fs.writeFileSync(path.join(dir, 'helper.ts'), `export const WORD = '二回目';\n`);
  assert.match(await title(), /図 二回目/);
  fs.writeFileSync(path.join(dir, 'plan.ts'), fs.readFileSync(path.join(dir, 'plan.ts'), 'utf8').replace("'図 '", "'新しい図 '"));
  assert.match(await title(), /新しい図 二回目/);
});

test('D3: site --keep-going places a named export\'s problem on its slide, not on the default export\'s of the same file', async () => {
  const dir = project({'plan.ts': plan('c4', ['b'], `export default function () { return ${box('既定')}; }\nexport function boom() { throw new Error('token=SECRET'); }`)});
  const got = loadDeck(deckOf(dir, [{title: '1', figure: 'plan.ts'}, {title: '2', figure: 'plan.ts#boom'}, {title: '3', figure: 'plan.ts#b'}]));
  assert.ok(got.ok);
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, cfg);
  assert.equal(r.errors.length, 1, r.errors.join('\n'));
  assert.deepEqual([...failedSlides(r.errors, figureHeads(got.loaded.sources, got.loaded.exports))?.keys() ?? []], [1]);
  assert.equal(placeholderReason('✗ /w/plan.ts#a: token=SECRET'), 'plan.ts#a を実行できませんでした(誤りの全文は site の標準エラーに出ています)');
  assert.doesNotMatch(placeholderReason(r.errors[0] ?? '', [dir]), /SECRET/);
});

test('serve: the files a render watches are files, without an export name', async () => {
  const dir = project({'plan.ts': plan('c5', ['a'])});
  const deckFile = deckOf(dir, [{title: '1', figure: 'plan.ts#a'}]);
  const w = new Worker(new URL('../lib/present/render-thread.ts', import.meta.url));
  try {
    const reply = await new Promise<{errors: string[]; files: string[]}>((resolve, reject) => { w.once('message', resolve); w.once('error', reject); w.postMessage({deckFile, fresh: true}); });
    assert.deepEqual(reply.errors, []);
    assert.ok(reply.files.includes(path.join(dir, 'plan.ts')), reply.files.join('\n'));
    assert.ok(!reply.files.some(f => f.includes('#')), reply.files.join('\n'));
  } finally { await w.terminate(); }
});

test('examples/highlight-table-named-deck.json: two named exports of one .ts draw with no error or warning', async () => {
  const got = loadDeck(path.join(import.meta.dirname, '..', 'examples', 'highlight-table-named-deck.json'));
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, cfg);
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  assert.match(r.slides[0]?.svg ?? '', /p\.2/);
  assert.match(r.slides[1]?.svg ?? '', /p\.1/);
});

test("ADR 0147 with 0148: fit 'full' widens a named export's table to x 56–1224 (in a column, to the column's edges), and draws that export, not the default one", async () => {
  const head = JSON.stringify(['項目', '内容', '担当', '状態'].map(label => ({label})));
  const rows = JSON.stringify(Array.from({length: 4}, (_, r) => [`項目 ${r + 1}`, '仮の説明の文', '係 A', '進行中']));
  const table = (opts: string) => `diagram({theme: 'blue', title: '仮の表'${opts}}).add(table(${head}, ${rows}))`;
  // the default export is a canvas figure, which 'full' keeps as found: reading it in place of the named one would leave the table narrow
  const dir = project({'t.ts': `import {diagram, table, box} from 'svg-diagram';
export default () => diagram({theme: 'blue', title: '既定の図', canvas: 'slide'}).add(box({id: 'a', title: '既定の図'}));
export function free() { return ${table('')}; }
export function own() { return ${table(', width: 940')}; }
export function narrow() { return ${table(', width: 300')}; }
`});
  // ADR 0147 U2: a named export in a column is widened to its column (x 56–628), drawn from that export too
  const deck = deckOf(dir, [{title: '幅を書かない表', figure: 't.ts#free', fit: 'full'}, {title: '幅を書いた表', figure: 't.ts#own', fit: 'full'},
    {title: '段の表', fit: 'full', columns: [{figure: 't.ts#narrow', width: 1}, {text: '仮の文。', width: 1}]},
    // columns whose shares are left to choice: the widening drawing reads the named export too (#770 round 5 m1)
    {title: '比を選ぶ段の表', fit: 'full', columns: [{figure: 't.ts#free'}, {text: '仮の文。'}]}]);
  const got = loadDeck(deck);
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const near = (v: number, want: number, tol: number, what: string) => assert.ok(Math.abs(v - want) <= tol, `${what}: ${v} is not within ${tol} of ${want}`);
  const shown = await renderDeck(got.loaded, cfg);
  assert.deepEqual([shown.errors, shown.warnings], [[], []]);
  for (const [n, s] of shown.slides.entries()) {
    const svg = s?.svg ?? '';
    assert.match(svg, /項目 1/, `slide ${n + 1}: the named export's table`);
    assert.doesNotMatch(svg, /既定の図/, `slide ${n + 1}: not the default export`);
    // the figure's nested <svg>; its table's lines 4 px inside its viewBox on either side
    const m = /<svg[^>]*viewBox="0 0 ([\d.]+) ([\d.]+)"[^>]* x="([-\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg);
    assert.ok(m, `slide ${n + 1}: the figure`);
    const [vw, , x, , w] = m.slice(1).map(Number) as [number, number, number, number, number], ks = w / vw;
    near(x + 4 * ks, 56, ks, `slide ${n + 1}: the lines' left edge`);
    if (n < 3) near(x + (vw - 4) * ks, n < 2 ? 1224 : 56 + 572, ks, `slide ${n + 1}: the lines' right edge`);
  }
  // pptx-deck: the table's frame from x 56 px, 1168 px wide
  const warned: string[] = [];
  const planned = await planDeckFile(deck, {plan: planSlide, warn: w => warned.push(w)});
  assert.ok(planned.ok, planned.ok ? '' : planned.errors.join('\n'));
  if (!planned.ok) return;
  assert.deepEqual(warned, []);
  const EMU = 9525;
  for (const [n, p] of planned.planned.entries()) {
    assert.doesNotMatch(p.xml, /既定の図/, `pptx slide ${n + 1}: not the default export`);
    const f = /<p:graphicFrame>[\s\S]*?<a:off x="(-?\d+)" y="-?\d+"\/><a:ext cx="(\d+)"/.exec(p.xml);
    assert.ok(f, `pptx slide ${n + 1}: the table`);
    near(Number(f[1]), 56 * EMU, 1.5 * EMU, `pptx slide ${n + 1}: x`);
    if (n < 3) near(Number(f[2]), (n < 2 ? 1168 : 572) * EMU, 1.5 * EMU, `pptx slide ${n + 1}: width`);
  }
});
