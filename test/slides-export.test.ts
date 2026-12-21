// ADR 0122: figures → the files of a deck of Claude's Slides type (lib/slides, slides-diagram.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {box, closeMeasurer, connect, diagram, renderDiagram, row} from '../lib/dsl.ts';
import {outlineFontFromFiles, textBox} from '../lib/font-metrics.ts';
import {exportSlides, fillUploads} from '../lib/slides/export.ts';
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
  const x = exportSlides([{laidOut: await laid(flow()), name: 'flow'}], {font, measure, createdAt: AT});
  assert.deepEqual(x.files.map(f => f.path), ['project/deck.json', 'project/deck.css', 'project/slides/figure.html']);
  const deck = JSON.parse(x.files[0]!.data) as Record<string, unknown>;
  assert.equal(deck['v'], 5);
  assert.equal(deck['lists'], 'css');
  assert.deepEqual(deck['format'], {v: 1, shared: ['project/deck.css']});
  assert.deepEqual(deck['createdOnFiles'], {v: 1, at: AT});
  assert.deepEqual(deck['order'], ['figure']);
  const html = x.files[2]!.data;
  assert.match(html, /^<section id="figure" lang="ja"/);
  assert.equal(html.match(/<section\b/g)?.length, 1, 'exactly one section, nothing around it');
  assert.match(html, /<x-connector [^>]*head-end="filled"/, 'the arrow is an editable connector (D2)');
  assert.match(html, /受け付ける/);
  assert.match(html, /確かめる/);
  assert.deepEqual(x.problems, []);
});

test('the same input gives the same bytes (ADR 0007); several figures are s01, s02…', async () => {
  const ld = await laid(flow());
  const a = exportSlides([{laidOut: ld, name: 'a'}, {laidOut: ld, name: 'b'}], {font, measure, createdAt: AT});
  const b = exportSlides([{laidOut: ld, name: 'a'}, {laidOut: ld, name: 'b'}], {font, measure, createdAt: AT});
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
  assert.ok(fs.existsSync(path.join(out, uploads[0]!.file)));
  assert.doesNotMatch(fs.readFileSync(path.join(out, uploads[0]!.file), 'utf8'), /<text[\s>]/, 'the uploaded picture is outlined too');
  // the second step: the address goes in its <img>
  const u = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), '--urls', out, '0=/_blob/abc123'], {encoding: 'utf8', cwd: ROOT});
  assert.equal(u.status, 0, u.stderr);
  assert.match(fs.readFileSync(path.join(out, 'project/slides/s01.html'), 'utf8'), /<img src="\/_blob\/abc123" alt=/);
  const bad = spawnSync(process.execPath, [path.join(ROOT, 'slides-diagram.ts'), '--urls', out, '0=https://example.com/a.png'], {encoding: 'utf8', cwd: ROOT});
  assert.equal(bad.status, 2, 'only an upload\'s address');
});

test('fillUploads fills only the numbers given', () => {
  const html = '<img data-upload="0" alt="a"><img data-upload="1" alt="b">';
  assert.deepEqual(fillUploads(html, new Map([[1, '/_blob/x']])), {html: '<img data-upload="0" alt="a"><img src="/_blob/x" alt="b">', filled: [1]});
});

test('D4/D7: text under 24px once scaled is one warning per slide, with the smallest size and the count', async () => {
  const many = diagram({theme: 'blue', title: 't', width: 1800}).add(row(Array.from({length: 12}, (_, i) => box({title: `箱 ${i + 1}`})), {gap: 24}));
  const x = exportSlides([{laidOut: await laid(many), name: 'many'}], {font, measure, createdAt: AT});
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
