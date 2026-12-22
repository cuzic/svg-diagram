// ADR 0122: figures → the files of a deck of Claude's Slides type (lib/slides, slides-diagram.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {box, bracket, callout, closeMeasurer, connect, diagram, renderDiagram, row, table} from '../lib/dsl.ts';
import {outlineFontFromFiles, textBox} from '../lib/font-metrics.ts';
import {exportSlides, fillUploads} from '../lib/slides/export.ts';
import {CONNECTOR_BANDS_OF, planMarked, readSlide} from '../lib/slides/read.ts';
import {uploadImg, writeSection} from '../lib/slides/write.ts';
import {isEl, kid, kids, parse} from '../lib/slides/xml.ts';
import type {FontFamily} from '../lib/types/core.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const measure = (t: string, f: FontFamily, s: number, w: number) => textBox(t, f, s, w, JA_FONTS);
const font = outlineFontFromFiles(JA_FONTS);
const AT = '2026-12-21T00:00:00Z';
const laid = async (d: ReturnType<typeof diagram>) => (await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'})).laidOut;
const flow = () => diagram({theme: 'blue', title: '受付の流れ'}).add(row([box({id: 'a', title: '受け付ける'}), box({id: 'b', title: '確かめる'})], {gap: 80}), connect('a', 'b'));
test.after(() => closeMeasurer());

test('one figure: the type\'s three kinds of file, the slide id "figure", the index as the type asks (D6)', async () => {
  const x = exportSlides([{laidOut: await laid(flow()), name: 'flow'}], {font, measure, createdAt: AT, rasterize: () => new Uint8Array()});
  assert.deepEqual(x.files.map(f => f.path), ['project/deck.json', 'project/deck.css', 'project/slides/figure.html', 'uploads.json']);
  const deck = JSON.parse(x.files[0]!.data as string) as Record<string, unknown>;
  assert.equal(deck['v'], 5);
  assert.equal(deck['lists'], 'css');
  assert.deepEqual(deck['format'], {v: 1, shared: ['project/deck.css']});
  assert.deepEqual(deck['createdOnFiles'], {v: 1, at: AT});
  assert.deepEqual(deck['order'], ['figure']);
  const html = x.files[2]!.data as string;
  assert.match(html, /^<section id="figure" lang="ja"/);
  assert.equal(html.match(/<section\b/g)?.length, 1, 'exactly one section, nothing around it');
  assert.match(html, /<x-connector [^>]*head-end="filled"/, 'the arrow is an editable connector (D2)');
  assert.match(html, /受け付ける/);
  assert.match(html, /確かめる/);
  assert.deepEqual(x.problems, []);
});

test('the same input gives the same bytes (ADR 0007); several figures are s01, s02…', async () => {
  const ld = await laid(flow());
  const a = exportSlides([{laidOut: ld, name: 'a'}, {laidOut: ld, name: 'b'}], {font, measure, createdAt: AT, rasterize: () => new Uint8Array()});
  const b = exportSlides([{laidOut: ld, name: 'a'}, {laidOut: ld, name: 'b'}], {font, measure, createdAt: AT, rasterize: () => new Uint8Array()});
  assert.deepEqual(a.files, b.files);
  assert.deepEqual(a.slides.map(s => s.id), ['s01', 's02']);
});

test('pictures: their text is outlined (no <text> reaches a slide), a raster picture waits for its upload (D5)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-')), out = path.join(dir, 'o');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/image.ts'), path.join(ROOT, 'examples/chart-combo.ts'), '--out', out, '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  const slides = ['s01', 's02'].map(id => fs.readFileSync(path.join(out, 'project/slides', `${id}.html`), 'utf8'));
  for (const s of slides) assert.doesNotMatch(s, /<text[\s>]/);
  assert.match(slides[0]!, /<img data-upload="0" alt="[^"]+"/);
  const uploads = JSON.parse(fs.readFileSync(path.join(out, 'uploads.json'), 'utf8')) as {n: number; file: string; slide: string}[];
  assert.deepEqual(uploads.map(u => [u.n, u.slide]), [[0, 's01']]);
  assert.match(uploads[0]!.file, /^assets\/00\.png$/, 'a picture holding a photo is a PNG: an uploaded SVG loses its embedded images');
  assert.deepEqual([...fs.readFileSync(path.join(out, uploads[0]!.file)).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  // the second step: the address goes in its <img>
  const u = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), '--urls', out, '0=/_blob/abc123'], {encoding: 'utf8', cwd: ROOT});
  assert.equal(u.status, 0, u.stderr);
  assert.match(fs.readFileSync(path.join(out, 'project/slides/s01.html'), 'utf8'), /<img src="\/_blob\/abc123" alt=/);
  const bad = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), '--urls', out, '0=https://example.com/a.png'], {encoding: 'utf8', cwd: ROOT});
  assert.equal(bad.status, 2, 'only an upload\'s address');
  const late = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), '--urls', out, '0=/_blob/other', '7=/_blob/x'], {encoding: 'utf8', cwd: ROOT});
  assert.equal(late.status, 1, 'a number no picture waits for: nothing is written');
  assert.match(fs.readFileSync(path.join(out, 'project/slides/s01.html'), 'utf8'), /<img src="\/_blob\/abc123"/);
  // a second export to the folder leaves none of the first one's slides or pictures (the type shows every slide file it finds)
  const again = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/chart-combo.ts'), '--out', out, '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(fs.readdirSync(path.join(out, 'project/slides')), ['figure.html']);
  assert.equal(fs.readFileSync(path.join(out, 'uploads.json'), 'utf8'), '[]\n');
  assert.deepEqual(fs.readdirSync(path.join(out, 'assets')), []);
  // a folder that is not an earlier export is refused, and nothing in it is removed
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-other-'));
  fs.mkdirSync(path.join(other, 'assets')); fs.writeFileSync(path.join(other, 'assets/logo.png'), 'x');
  const refused = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/chart-combo.ts'), '--out', other, '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(refused.status, 2);
  assert.ok(fs.existsSync(path.join(other, 'assets/logo.png')));
  // nor a deck made by hand (a deck.json but no uploads.json of this command)
  fs.mkdirSync(path.join(other, 'project/slides'), {recursive: true}); fs.writeFileSync(path.join(other, 'project/deck.json'), '{}'); fs.writeFileSync(path.join(other, 'project/slides/s01.html'), '<section></section>');
  assert.equal(spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/chart-combo.ts'), '--out', other, '--created-at', AT], {encoding: 'utf8', cwd: ROOT}).status, 2);
  assert.ok(fs.existsSync(path.join(other, 'project/slides/s01.html')));
});

test('D7: a table past the type\'s 100 rows is a problem', async () => {
  const rows = Array.from({length: 101}, (_, i) => [`${i + 1}`]);
  const x = exportSlides([{laidOut: await laid(diagram({theme: 'blue', title: 't'}).add(table([{label: 'n'}], rows))), name: 'long'}], {font, measure, createdAt: AT, rasterize: () => new Uint8Array()});
  assert.match(x.problems.join('\n'), /表が 10[12] 行 × 1 列で、上限の 100 行 × 64 列を超える/);
});

test('the time of the index: a zone is needed, SOURCE_DATE_EPOCH is whole seconds', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-'));
  const run = (extra: string[], env: Record<string, string> = {}) => spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/chart-combo.ts'), '--out', path.join(dir, 'o'), ...extra], {encoding: 'utf8', cwd: ROOT, env: {...process.env, ...env}});
  assert.equal(run(['--created-at', '2026-12-21T00:00:00']).status, 2);
  assert.equal(run([], {SOURCE_DATE_EPOCH: 'abc'}).status, 2);
  assert.equal(run([], {SOURCE_DATE_EPOCH: '1798243200'}).status, 0);
  assert.equal((JSON.parse(fs.readFileSync(path.join(dir, 'o/project/deck.json'), 'utf8')) as {createdOnFiles: {at: string}}).createdOnFiles.at, '2026-12-26T00:00:00Z');
});

test('fillUploads fills only the numbers given', () => {
  const html = '<img data-upload="0" alt="a"><img data-upload="1" alt="b">';
  assert.deepEqual(fillUploads(html, new Map([[1, '/_blob/x']])), {html: '<img data-upload="0" alt="a"><img src="/_blob/x" alt="b">', filled: [1]});
});

test('D4/D7: text under 24px once scaled is one warning per slide, with the smallest size and the count', async () => {
  const many = diagram({theme: 'blue', title: 't', width: 1800}).add(row(Array.from({length: 12}, (_, i) => box({title: `箱 ${i + 1}`})), {gap: 24}));
  const x = exportSlides([{laidOut: await laid(many), name: 'many'}], {font, measure, createdAt: AT, rasterize: () => new Uint8Array()});
  const small = x.warnings.filter(w => w.includes('24px 未満'));
  assert.equal(small.length, 1);
  assert.match(small[0]!, /^figure \(many\): 24px 未満の字が \d+ 件\(最小 [\d.]+px/);
  assert.deepEqual(x.problems, [], 'a warning, not a problem');
});

test('a failing source writes nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-')), src = path.join(dir, 'bad.ts'), out = path.join(dir, 'o');
  fs.writeFileSync(src, "export default function define() { throw new Error('broken'); }\n");
  const r = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/image.ts'), src, '--out', out, '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 1);
  assert.equal(fs.existsSync(out), false);
});

test('a deck (D4): one scale for every slide, the chrome at the type\'s places at 24px, the title an <h2>, the notes an <aside>', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-deck-'));
  fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({title: '試し', pageNumbers: true, sections: [{id: 'a', title: '第 1 部'}],
    slides: [{layout: 'cover', title: '試し'}, {section: 'a', title: '流れ', figure: path.join(ROOT, 'examples/approval-flowchart.ts'), notes: '話すこと'}]}));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(dir, 'deck.json'), '--out', path.join(dir, 'o'), '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  const deck = JSON.parse(fs.readFileSync(path.join(dir, 'o/project/deck.json'), 'utf8')) as {title: string; order: string[]};
  assert.deepEqual([deck.title, deck.order], ['試し', ['s01', 's02']]);
  const s02 = fs.readFileSync(path.join(dir, 'o/project/slides/s02.html'), 'utf8');
  assert.match(s02, /<section id="s02" lang="ja" style="padding:128px 128px 160px">/, 'the footer row under the slide\'s inside');
  assert.match(s02, /bottom:64px;[^>]*font-size:24px[^>]*>2<\/p>/, 'the page number at the type\'s footer');
  assert.match(s02, /top:60px;[^>]*font-size:24px[^>]*>第 1 部<\/p>/, 'the breadcrumb at 24px, not scaled');
  assert.match(s02, /<h2 [^>]*>流れ<\/h2>/);
  assert.match(s02, /<aside>話すこと<\/aside>/);
  assert.doesNotMatch(s02, /<text[\s>]/);
});

test('the pieces: the XML reader, reading a planned slide back, writing its section (D1–D3)', async () => {
  const x = kid(parse('<a:p xmlns:a="x"><a:r><a:t>字 &amp; 字</a:t></a:r><a:r/></a:p>'), 'a:p');
  assert.ok(isEl(x));
  assert.equal(kids(x, 'a:r').length, 2);
  const plan = planMarked(await laid(flow()));
  const stats = {};
  const {parts} = readSlide(plan.xml, plan.pictures, stats);
  const line = parts.find(p => p.kind === 'line');
  assert.ok(line && CONNECTOR_BANDS_OF(line), 'the connect is drawn as an x-connector');
  const w = writeSection('figure', parts, undefined, {k: 1, ox: 0, oy: 0}, stats, () => '');
  assert.match(w.html, /<x-connector /);
  assert.match(w.html, /受け付ける/);
  assert.match(uploadImg(3, {x: 1, y: 2, w: 30, h: 40}, '写真'), /^<img data-upload="3" alt="写真"/);
});

test('a deck without page numbers: the larger scale, no footer row; the progress bar; a long breadcrumb shortened at 24px', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-deck2-'));
  const long = '第 1 部 とても長い部の名前を書いて、パンくずが一行に収まらないようにする試しのための見出しの文字列をさらに続ける';
  fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({breadcrumb: {progress: true}, sections: [{id: 'a', title: long, sections: [{id: 'b', title: long + 'の下の節'}]}],
    slides: [{section: 'b', title: '一', figure: path.join(ROOT, 'examples/approval-flowchart.ts')}, {section: 'b', title: '二'}]}));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(dir, 'deck.json'), '--out', path.join(dir, 'o'), '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /s01\.html \(一, ×1\.25,/);
  const s01 = fs.readFileSync(path.join(dir, 'o/project/slides/s01.html'), 'utf8');
  assert.match(s01, /^<section id="s01" lang="ja">/);
  assert.doesNotMatch(s01, /bottom:64px/);
  assert.match(s01, /top:40px;width:1664px;height:6px[^>]*><div style="width:50%/);
  const crumb = /top:60px;[^>]*>([^<]*)<\/p>/.exec(s01)?.[1] ?? '';
  assert.match(crumb, /…/, 'shortened to the 1664px row');
  assert.ok(crumb.length < long.length * 2);
});

test('an annotation line is a picture named by its words (D2); a connect label sits in the connects band', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-annot-'));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), path.join(ROOT, 'examples/bracket-callout.ts'), '--out', path.join(dir, 'o'), '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  assert.equal(r.status, 0, r.stderr);
  const html = fs.readFileSync(path.join(dir, 'o/project/slides/figure.html'), 'utf8');
  assert.match(html, /<svg aria-label="注記: 対象の区間"/);
  assert.match(html, /<svg aria-label="注記: 結果はメールで届く"/);
});

test('annotations without words are named by their kind, each a picture of its own; a "--" stays readable; a connect label is in the connects band (D2)', async () => {
  const r = row([box({title: 'A'}), box({title: 'B'}), box({title: 'C'}), box({title: 'D'})], {id: 'r', arrows: 'between'});
  const d = diagram({theme: 'blue', title: 't'}).add(r, bracket(r.col(1).left, r.col(1).right), bracket(r.col(3).left, r.col(4).right), callout(r.col(2).bottom, {text: 'a--b-', side: 'below'}), callout(r.col(3).bottom, {text: 'issue #12', side: 'below'}), callout(r.col(4).bottom, {text: "a$'b $& US$$1", side: 'below'}));
  const plan = planMarked(await laid(d));
  assert.doesNotMatch(plan.xml.replace(/<!--\/?band[^>]*?-->|<!--lost-->/g, m => m.replace(/^<!--|-->$/g, '')), /<!--[^>]*--[^>]*-->/);
  const {parts} = readSlide(plan.xml, plan.pictures, {});
  const w = writeSection('figure', parts, undefined, {k: 1, ox: 0, oy: 0}, {}, () => '');
  assert.equal((w.html.match(/<svg aria-label="括弧"/g) ?? []).length, 2, 'two brackets, two pictures');
  assert.match(w.html, /<svg aria-label="注記: a‐-b‐"/, "no -- and no final - in the comment");
  assert.match(w.html, /<svg aria-label="注記: issue #12"/, 'a label that ends with #12 keeps it');
  assert.ok(w.html.includes("<svg aria-label=\"注記: a$'b $&amp; US$$1\"") && !w.html.includes('<!--svg:'), 'a $ in a label is not a replacement pattern');
  const labelled = planMarked(await laid(diagram({theme: 'blue', title: 't'}).add(row([box({id: 'a', title: 'A'}), box({id: 'b', title: 'B'})], {gap: 120}), connect('a', 'b', {label: 'ラベル'}))));
  assert.match(labelled.xml, /<!--band:connects-->(?:(?!<!--\/band-->).)*ラベル/s, 'the label is marked with the connects');
});

test('a deck written over an earlier export leaves none of its slides; the figure\'s text stays <p>, only the slide\'s title is an <h2>', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-redo-')), out = path.join(dir, 'o');
  const run = (input: string) => spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), input, '--out', out, '--created-at', AT], {encoding: 'utf8', cwd: ROOT});
  fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: '一'}, {title: '二'}, {title: '三'}]}));
  assert.equal(run(path.join(dir, 'deck.json')).status, 0);
  fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: '一'}]}));
  assert.equal(run(path.join(dir, 'deck.json')).status, 0);
  assert.deepEqual(fs.readdirSync(path.join(out, 'project/slides')), ['s01.html']);
  fs.writeFileSync(path.join(dir, 'fig.ts'), "import {box, diagram} from 'svg-diagram';\nexport default function define() { return diagram({theme: 'blue'}).add(box({id: 'title', title: '箱'})); }\n");
  fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify({slides: [{title: '見出し', figure: 'fig.ts'}]}));
  const r = run(path.join(dir, 'deck.json'));
  assert.equal(r.status, 0, r.stderr);
  const html = fs.readFileSync(path.join(out, 'project/slides/s01.html'), 'utf8');
  assert.equal((html.match(/<h2 /g) ?? []).length, 1);
  assert.match(html, /<h2 [^>]*>見出し<\/h2>/);
});
