// renderSource(): the programmatic entry (`svg-diagram/render`) — a source file in, an SVG string out, nothing on disk.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {expandMarkdown} from '../lib/markdown.ts';
import {renderSource, close} from '../lib/render-source.ts';
import {renderSpec} from '../lib/spec-render.ts';

test.after(() => close());

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'render-source-'));

test('renders a source that imports from "svg-diagram" and lists the files it depends on', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'helper.ts'), `export const title = '見出し';\n`);
  const src = path.join(dir, 'ok.ts');
  fs.writeFileSync(src, `import {diagram, box} from 'svg-diagram';\nimport {title} from './helper.ts';\nexport default function define() { return diagram({theme: 'blue'}).add(box({title, body: '本文'})); }\n`);
  const r = await renderSource(src);
  assert.equal(r.ok, true);
  assert.match(r.svg, /^<svg\b/);
  assert.deepEqual(r.deps, [src, path.join(dir, 'helper.ts')]);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['helper.ts', 'ok.ts']);
  fs.rmSync(dir, {recursive: true});
});

test('public subpath imports render the same diagram through renderSource and expandMarkdown', async (t) => {
  const dir = tmp();
  t.after(() => fs.rmSync(dir, {recursive: true}));
  const split = path.join(dir, 'split.diagram.ts');
  const full = path.join(dir, 'full.diagram.ts');
  const define = `
export default function define() {
  return diagram({theme: 'blue', title: '承認の流れ'}).add(
    caption('申請から承認まで'),
    row([
      box({id: 'a', title: '申請', body: 'フォームに入力'}),
      box({id: 'b', title: '確認'}),
      box({id: 'c', title: '承認'}),
    ]),
    connect('a', 'b'),
    connect('b', 'c'),
  );
}
`;
  fs.writeFileSync(split, `import {diagram} from 'svg-diagram';
import {row} from 'svg-diagram/bands/row';
import {box} from 'svg-diagram/bands/box';
import {connect} from 'svg-diagram/bands/connect';
import {caption} from 'svg-diagram/bands/caption';${define}`);
  fs.writeFileSync(full, `import {diagram, row, box, connect, caption} from 'svg-diagram';${define}`);

  const expected = await renderSource(full, {html: true, fresh: true});
  const actual = await renderSource(split, {html: true, fresh: true});
  assert.deepEqual(actual.problems, []);
  assert.equal(actual.svg, expected.svg);
  assert.equal(actual.html, expected.html);
  assert.deepEqual(actual.warnings, expected.warnings);
  assert.deepEqual(actual.deps, [split]);

  const page = await expandMarkdown('![申請](split.diagram.ts)\n\n![申請](full.diagram.ts)', {
    file: path.join(dir, 'page.md'), root: dir, fresh: true,
  });
  assert.deepEqual(page.problems, []);
  assert.equal(page.figures.length, 2);
  for (const figure of page.figures) {
    assert.equal(figure.svg, expected.svg);
    assert.equal(figure.html, expected.html);
    assert.deepEqual(figure.warnings, expected.warnings);
  }
});

test('a source that fails verification still returns its picture, with ok: false and the problems', async () => {
  const dir = tmp();
  const src = path.join(dir, 'crowded.ts');
  fs.writeFileSync(src, `import {diagram, row, box, connect} from 'svg-diagram';\nexport default function define() {\n  return diagram({theme: 'blue'}).add(row([box({id: 'a', title: '左', body: '本文'}), box({id: 'b', title: '右', body: '本文'})], {gap: 24}), connect('a:right', 'b:left', {label: '長めのラベルです', chip: true, route: 'elbow'}));\n}\n`);
  const r = await renderSource(src);
  assert.equal(r.ok, false);
  assert.ok(r.problems.length > 0);
  assert.match(r.svg, /^<svg\b/);
  fs.rmSync(dir, {recursive: true});
});

test('fresh: true re-reads an edited source; a source without a default export function throws', async () => {
  const dir = tmp();
  const src = path.join(dir, 'edit.ts');
  const body = (t: string) => `import {diagram, box} from 'svg-diagram';\nexport default function define() { return diagram({theme: 'blue'}).add(box({title: '${t}'})); }\n`;
  fs.writeFileSync(src, body('first'));
  assert.match((await renderSource(src, {fresh: true})).svg, /first/);
  fs.writeFileSync(src, body('second'));
  const r = await renderSource(src, {fresh: true});
  assert.match(r.svg, /second/);
  fs.writeFileSync(path.join(dir, 'bad.ts'), `export const x = 1;\n`);
  await assert.rejects(renderSource(path.join(dir, 'bad.ts')), /no default export function/);
  fs.rmSync(dir, {recursive: true});
});

const ROOT = path.resolve(import.meta.dirname, '..');
const body = (title: string) => `import {diagram, box} from 'svg-diagram';\nexport default function define() { return diagram({theme: 'blue'}).add(box({title: '${title}'})); }\n`;
const rootAttr = (svg: string, name: string) => Number(new RegExp(`<svg\\b[^>]*\\s${name}="([0-9.]+)"`).exec(svg)![1]);

test('deps lists the source first, then everything it imports, however deep, and nothing from node_modules', async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'lib'));
  fs.writeFileSync(path.join(dir, 'lib', 'c.ts'), `export const c = 'C';\n`);
  fs.writeFileSync(path.join(dir, 'lib', 'b.ts'), `import {c} from './c.ts';\nexport const b = c + 'B';\n`);
  const src = path.join(dir, 'a.ts');
  fs.writeFileSync(src, `import {diagram, box} from 'svg-diagram';\nimport {b} from './lib/b.ts';\nexport default function define() { return diagram({theme: 'blue'}).add(box({title: b})); }\n`);
  const r = await renderSource(src);
  assert.equal(r.deps[0], src);
  assert.deepEqual(new Set(r.deps), new Set([src, path.join(dir, 'lib', 'b.ts'), path.join(dir, 'lib', 'c.ts')]));
  assert.ok(r.deps.every(d => path.isAbsolute(d) && !d.includes('node_modules')));
  assert.match(r.svg, /CB/);
  fs.rmSync(dir, {recursive: true});
});

test('a path relative to the working directory works and gives the same figure as the absolute one', async () => {
  const dir = tmp();
  const src = path.join(dir, 'rel.ts');
  fs.writeFileSync(src, body('relative'));
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const rel = await renderSource('./rel.ts', {fresh: true});
    const abs = await renderSource(src, {fresh: true});
    assert.equal(rel.svg, abs.svg);
    assert.deepEqual(rel.deps, [fs.realpathSync(src) === src ? src : path.resolve('rel.ts')]);
  } finally { process.chdir(cwd); fs.rmSync(dir, {recursive: true}); }
});

test('without fresh, an edited source is not re-read in the same process (that is what fresh is for)', async () => {
  const dir = tmp();
  const src = path.join(dir, 'cache.ts');
  fs.writeFileSync(src, body('first'));
  assert.match((await renderSource(src)).svg, /first/);
  fs.writeFileSync(src, body('second'));
  assert.match((await renderSource(src)).svg, /first/);
  assert.match((await renderSource(src, {fresh: true})).svg, /second/);
  fs.rmSync(dir, {recursive: true});
});

test('errors in the source reach the caller with their own message: syntax, define(), a missing file', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'syntax.ts'), `export default function define( {\n`);
  fs.writeFileSync(path.join(dir, 'throws.ts'), `export default function define() { throw new Error('define blew up'); }\n`);
  fs.writeFileSync(path.join(dir, 'notdiagram.ts'), `export default function define() { return 42; }\n`);
  await assert.rejects(renderSource(path.join(dir, 'syntax.ts'), {fresh: true}));
  await assert.rejects(renderSource(path.join(dir, 'throws.ts'), {fresh: true}), /define blew up/);
  await assert.rejects(renderSource(path.join(dir, 'notdiagram.ts'), {fresh: true}));
  await assert.rejects(renderSource(path.join(dir, 'missing.ts')), /missing\.ts/);
  fs.rmSync(dir, {recursive: true});
});

test('width and height are the root attributes of the SVG', async () => {
  const dir = tmp();
  const src = path.join(dir, 'size.ts');
  fs.writeFileSync(src, body('size'));
  const r = await renderSource(src);
  assert.equal(r.width, rootAttr(r.svg, 'width'));
  assert.equal(r.height, rootAttr(r.svg, 'height'));
  fs.rmSync(dir, {recursive: true});
});

test('the SVG is well-formed XML and says nothing in notes for a plain figure', async () => {
  const dir = tmp();
  const src = path.join(dir, 'plain.ts');
  fs.writeFileSync(src, body('a & b <c>'));
  const r = await renderSource(src);
  assert.equal(r.ok, true);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.notes, []);
  assert.ok(!/<(?!\/?[a-zA-Z!?])/.test(r.svg), 'a stray < in the SVG');
  assert.match(r.svg, /a &amp; b &lt;c&gt;/);
  fs.rmSync(dir, {recursive: true});
});

test('a figure for a slide with no measured budget is drawn at the default size with a note, and starts nothing (cacheOnly)', async () => {
  const dir = tmp();
  const src = path.join(dir, 'slide.ts');
  fs.writeFileSync(src, `import {diagram, box} from 'svg-diagram';\nexport default function define() { return diagram({theme: 'blue', slide: {page: 'no-such-page.md', heading: 'x'}}).add(box({title: 'a'})); }\n`);
  const r = await renderSource(src);
  assert.equal(r.ok, true);
  assert.equal(r.notes.length, 1);
  assert.match(r.notes[0]!, /未計測|キャッシュ/);
  fs.rmSync(dir, {recursive: true});
});

test('.svg-diagram.json is read from the source\'s directory by default, and from configFrom when given', async () => {
  const dir = tmp(), other = tmp();
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: {sans: {regular: '/no/such/font.ttf', bold: '/no/such/font.ttf'}}}));
  const src = path.join(dir, 'cfg.ts');
  fs.writeFileSync(src, body('cfg'));
  await assert.rejects(renderSource(src, {fresh: true}), /font\.ttf/);
  assert.equal((await renderSource(src, {fresh: true, configFrom: other})).ok, true);
  fs.rmSync(dir, {recursive: true}); fs.rmSync(other, {recursive: true});
});

test('a figure that fails verification still comes back with its size, ok false, and each problem as a string', async () => {
  const dir = tmp();
  const src = path.join(dir, 'crowded.ts');
  fs.writeFileSync(src, `import {diagram, row, box, connect} from 'svg-diagram';\nexport default function define() {\n  return diagram({theme: 'blue'}).add(row([box({id: 'a', title: '左', body: '本文'}), box({id: 'b', title: '右', body: '本文'})], {gap: 24}), connect('a:right', 'b:left', {label: '長めのラベルです', chip: true, route: 'elbow'}));\n}\n`);
  const bad = await renderSource(src, {fresh: true});
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.length > 0 && bad.problems.every(p => typeof p === 'string' && p.length > 0));
  assert.equal(bad.width, rootAttr(bad.svg, 'width'));
  fs.rmSync(dir, {recursive: true});
});

test('several renders at once give what the same renders one after another give', async () => {
  const dir = tmp();
  const files = ['one', 'two', 'three'].map(n => { const f = path.join(dir, `${n}.ts`); fs.writeFileSync(f, body(n)); return f; });
  const together = await Promise.all(files.map(f => renderSource(f, {fresh: true})));
  const apart = [];
  for (const f of files) apart.push(await renderSource(f, {fresh: true}));
  assert.deepEqual(together.map(r => r.svg), apart.map(r => r.svg));
  assert.ok(together[0]!.svg !== together[1]!.svg);
  fs.rmSync(dir, {recursive: true});
});

test('renders the same picture the committed example SVGs show (what `svg-diagram build` wrote)', async () => {
  for (const name of ['inventory-flow', 'inventory-wireframe', 'inventory-component-spec']) {
    const r = await renderSource(path.join(ROOT, 'examples', `${name}.ts`));
    assert.equal(r.ok, true, name);
    const golden = fs.readFileSync(path.join(ROOT, 'examples', 'out', `${name}.svg`), 'utf8');
    assert.equal(r.width, rootAttr(golden, 'width'), name);
    assert.equal(r.height, rootAttr(golden, 'height'), name);
  }
});

test('the README narrow board renders at 440px in JSON and TypeScript without findings', async (t) => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const section = readme.split('### Web ページに貼る小さな図\n')[1]?.split(/^##+ /m)[0];
  const json = section?.match(/```json\n([\s\S]+?)\n```/)?.[1];
  const ts = section?.match(/```ts\n([\s\S]+?)\n```/)?.[1];
  assert.ok(json && ts, 'the narrow board section must show both complete examples');

  const dir = tmp();
  t.after(() => fs.rmSync(dir, {recursive: true}));
  const src = path.join(dir, 'narrow-board.ts');
  fs.writeFileSync(src, ts);
  const input: unknown = JSON.parse(json);
  assert.deepEqual(input, JSON.parse(fs.readFileSync(path.join(ROOT, 'examples/narrow-board.json'), 'utf8')));
  const spec = await renderSpec(input, {name: 'narrow-board.svg'});
  const dsl = await renderSource(src);
  const example = await renderSource(path.join(ROOT, 'examples/narrow-board.ts'));
  assert.deepEqual([spec.issues, spec.problems, spec.findings], [[], [], []]);
  assert.deepEqual([dsl.problems, dsl.warnings, example.problems, example.warnings], [[], [], [], []]);
  assert.deepEqual([spec.width, dsl.width, example.width], [440, 440, 440]);
  assert.equal(dsl.svg, spec.svg);
  assert.equal(example.svg, spec.svg);
  const sizes = [...example.svg.matchAll(/<text\b[^>]*\bfont-size="([\d.]+)"/g)];
  assert.ok(sizes.length >= 3);
  for (const entry of sizes) assert.ok(Number(entry[1]) >= 14, entry[0]);
});

test('close() can be called more than once', async () => {
  await close();
  await close();
});

test('package.json exposes ./render, and the build covers it', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.exports['./render'].default, './dist/lib/render-source.js');
  assert.equal(pkg.exports['./render'].types, './dist/lib/render-source.d.ts');
  assert.ok(pkg.files.includes('dist'));
  const build = JSON.parse(fs.readFileSync(path.join(ROOT, 'tsconfig.build.json'), 'utf8'));
  assert.ok(build.include.includes('lib/**/*.ts'));
  assert.ok(fs.existsSync(path.join(ROOT, 'lib', 'render-source.ts')));
});

test('fresh re-reads the files a source imports too, however deep; without fresh they stay as first loaded', async () => {
  const dir = tmp();
  const helper = path.join(dir, 'deep.ts'), mid = path.join(dir, 'mid.ts'), src = path.join(dir, 'top.ts');
  const text = (t: string) => `export const label = '${t}';\n`;
  fs.writeFileSync(helper, text('deep-v1'));
  fs.writeFileSync(mid, `export {label} from './deep.ts';\n`);
  fs.writeFileSync(src, `import {diagram, box} from 'svg-diagram';\nimport {label} from './mid.ts';\nexport default function define() { return diagram({theme: 'blue'}).add(box({title: label})); }\n`);
  assert.match((await renderSource(src)).svg, /deep-v1/);
  fs.writeFileSync(helper, text('deep-v2'));
  assert.match((await renderSource(src)).svg, /deep-v1/);
  assert.match((await renderSource(src, {fresh: true})).svg, /deep-v2/);
  fs.writeFileSync(helper, text('deep-v3'));
  assert.match((await renderSource(src, {fresh: true})).svg, /deep-v3/);
  fs.rmSync(dir, {recursive: true});
});

test('many fresh renders in a row stay correct and keep drawing with the one shared DSL', async () => {
  const dir = tmp();
  const src = path.join(dir, 'many.ts');
  for (let i = 0; i < 8; i++) {
    fs.writeFileSync(src, body(`round ${i}`));
    const r = await renderSource(src, {fresh: true});
    assert.match(r.svg, new RegExp(`round ${i}`));
    assert.equal(r.ok, true);
  }
  fs.rmSync(dir, {recursive: true});
});
