// ADR 0144 D2 (U2): preset: 'ebook' — width 640 and textScale 1.25 as defaults, from the figure, the JSON spec or .svg-diagram.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {box, checkDiagram, closeMeasurer, diagram, renderDiagram} from '../lib/dsl.ts';
import {loadConfig, readConfigFile} from '../lib/config.ts';
import {checkPreset, presetDefaults, resolvePreset} from '../lib/preset.ts';
import {loadDiagram} from '../lib/load-source.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {renderSpec, validateSpec as validateSelective} from '../lib/spec-selective.ts';
import {pyramidPart} from '../lib/spec-parts/selective/pyramid.ts';
import {renderDeckFigure} from '../lib/deck-render-figure.ts';
import {renderSource} from '../lib/render-source.ts';
import type {DiagramData} from '../lib/types/index.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

installResolveHook();
test.after(() => closeMeasurer());

const ROOT = path.resolve(import.meta.dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ebook-preset-'));
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));
const file = (rel: string, text: string) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, text); return f; };

const doc = (opts: Record<string, unknown> = {}) => diagram({theme: 'blue', title: 't', legend: false, ...opts} as never) as unknown as DiagramData;
const render = async (d: unknown) => (await renderDiagram(d as never, {name: 'd.svg', budget: 'cacheOnly'})).svg;
const fig = (opts: Record<string, unknown> = {}) => (doc(opts) as never as {add: (...b: unknown[]) => DiagramData}).add(box({title: '入口', body: '受け付ける'}));

// ---- the figure's own preset ------------------------------------------------------------------------------------------------
test("diagram({preset: 'ebook'}) is width 640 and textScale 1.25; the width it gives is not a written width", () => {
  const d = doc({preset: 'ebook'});
  assert.equal(d.width, 640);
  assert.equal(d.textScale, 1.25);
  assert.equal(d.widthSet, undefined);
  assert.equal(d.preset, 'ebook');
});

test('a width or a textScale written in the figure wins over its preset', () => {
  const wide = doc({preset: 'ebook', width: 800});
  assert.deepEqual([wide.width, wide.widthSet, wide.textScale], [800, true, 1.25]);
  const fitted = doc({preset: 'ebook', width: 'fit'});
  assert.deepEqual([fitted.width, fitted.fitWidth, fitted.textScale], [940, true, 1.25]);
  const scaled = doc({preset: 'ebook', textScale: 1.1});
  assert.deepEqual([scaled.width, scaled.textScale], [640, 1.1]);
});

test('preset: false is the figure as it is today, to the byte', async () => {
  const off = doc({preset: false});
  assert.equal(off.preset, false);
  assert.deepEqual([off.width, off.textScale], [940, undefined]);
  assert.equal(await render(fig({preset: false})), await render(fig()));
});

test('a canvas / slide / fill / day figure is not changed by the preset (no throw)', () => {
  assert.equal(doc({preset: 'ebook', canvas: 'slide'}).width, 1280);
  assert.equal(doc({preset: 'ebook', canvas: 'slide'}).textScale, undefined);
  assert.equal(doc({preset: 'ebook', slide: {page: 1, heading: 'h'}}).textScale, undefined);
  const day = diagram({day: 1, title: 't', preset: 'ebook'} as never) as unknown as DiagramData;
  assert.deepEqual([day.width, day.textScale], [940, undefined]);
});

test('an unknown preset is an error, in the figure and in .svg-diagram.json (with the file)', () => {
  assert.throws(() => doc({preset: 'book'}), /preset/);
  assert.throws(() => doc({preset: true}), /preset/);
  const f = file('bad/.svg-diagram.json', '{"preset": "book"}');
  assert.throws(() => readConfigFile(f), e => (e as Error).message.includes(f) && /preset/.test((e as Error).message));
  assert.throws(() => readConfigFile(file('bad2/.svg-diagram.json', '{"preset": false}')), /preset/);
  assert.equal(readConfigFile(file('good/.svg-diagram.json', '{"preset": "ebook"}')).preset, 'ebook');
});

test('checkPreset / presetDefaults: the names, false only where the figure can write it; no defaults for a canvas / slide / fill / day figure', () => {
  assert.equal(checkPreset('ebook', 'x'), 'ebook');
  assert.equal(checkPreset(false, 'x'), false);
  assert.equal(checkPreset(undefined, 'x'), undefined);
  assert.throws(() => checkPreset(false, '"preset"', false), /"preset" は 'ebook'\(false は使えない\)/);
  assert.throws(() => checkPreset('toString', 'x'), /'ebook' か false/);
  assert.deepEqual(presetDefaults('ebook', {}), {width: 640, textScale: 1.25});
  for (const figure of [{canvas: {}}, {slide: {}}, {fill: true}, {medium: 'slide'}]) assert.deepEqual(presetDefaults('ebook', figure), {}, JSON.stringify(figure));
  assert.deepEqual(presetDefaults('ebook', {medium: 'doc'}), {width: 640, textScale: 1.25});
  assert.deepEqual(presetDefaults(false, {}), {});
});

test('theme: 1 is a document figure: the preset and textScale apply on both paths; medium: slide is not (decided by medium)', () => {
  const own = doc({theme: 1, preset: 'ebook'});
  const project = resolvePreset(doc({theme: 1}), 'ebook');
  assert.deepEqual([own.width, own.textScale], [640, 1.25]);
  assert.deepEqual([project.width, project.textScale], [640, 1.25]);
  assert.doesNotThrow(() => doc({theme: 1, textScale: 1.25}));
  const slideOwn = doc({medium: 'slide', preset: 'ebook'}), slideProject = resolvePreset(doc({medium: 'slide'}), 'ebook');
  assert.deepEqual([slideOwn.width, slideOwn.textScale, slideProject.width, slideProject.textScale], [940, undefined, 940, undefined]);
  assert.throws(() => doc({medium: 'slide', textScale: 1.25}), /textScale/);
});

// ---- the project's preset ---------------------------------------------------------------------------------------------------
test("resolvePreset: the project's preset fills what the figure left out", () => {
  const d = resolvePreset(doc(), 'ebook');
  assert.deepEqual([d.width, d.textScale, d.widthSet], [640, 1.25, undefined]);
  const wide = resolvePreset(doc({width: 800}), 'ebook');
  assert.deepEqual([wide.width, wide.textScale], [800, 1.25]);
  const fitted = resolvePreset(doc({width: 'fit'}), 'ebook');
  assert.deepEqual([fitted.width, fitted.fitWidth], [940, true]);
  const scaled = resolvePreset(doc({textScale: 1.1}), 'ebook');
  assert.deepEqual([scaled.width, scaled.textScale], [640, 1.1]);
  assert.deepEqual([resolvePreset(doc(), undefined).width, resolvePreset(doc(), undefined).textScale], [940, undefined]);
});

test("resolvePreset: a figure that chose (preset: false, or its own) keeps it; canvas / slide / fill / day figures are not changed", () => {
  const off = resolvePreset(doc({preset: false}), 'ebook');
  assert.deepEqual([off.width, off.textScale], [940, undefined]);
  for (const opts of [{canvas: 'slide'}, {slide: {page: 1, heading: 'h'}}, {fill: true, slide: {page: 1, heading: 'h'}}]) {
    const d = resolvePreset(doc(opts), 'ebook');
    assert.equal(d.textScale, undefined, JSON.stringify(opts));
  }
  const day = resolvePreset(diagram({day: 1, title: 't'}) as unknown as DiagramData, 'ebook');
  assert.deepEqual([day.width, day.textScale], [940, undefined]);
});

const SOURCE = `import {box, diagram} from 'svg-diagram';
export default () => diagram({theme: 'blue', title: '図', legend: false}).add(box({title: '入口', body: '受け付ける'}));
`;

test("loadDiagram applies the project's preset only when asked ({preset: true})", async () => {
  const src = file('load/fig.ts', SOURCE), cfg: Config = {measure: 'font', fonts: JA_FONTS, preset: 'ebook'};
  assert.equal((await loadDiagram(src, cfg)).width, 940);
  const d = await loadDiagram(src, cfg, {preset: true});
  assert.deepEqual([d.width, d.textScale], [640, 1.25]);
});

test("decks do not get the project's preset: a .ts figure and a JSON figure", async () => {
  const src = file('deck/fig.ts', SOURCE), cfg: Config = {measure: 'font', fonts: JA_FONTS, preset: 'ebook'};
  const ts = await renderDeckFigure(0, undefined, src, cfg);
  assert.ok(ts.ok);
  assert.equal(ts.result.laidOut.width, 940);
  assert.equal(ts.result.laidOut.roles.body, 14);
  const json = await renderDeckFigure(0, {version: 1, title: 'J', parts: [{type: 'pyramid', layers: ['下', '上']}]}, undefined, cfg);
  assert.ok(json.ok);
  assert.equal(json.result.laidOut.width, 940);
});

test('renderSource (build, the overview page, markdown) draws with the project preset', async () => {
  const src = file('source/fig.ts', SOURCE);
  file('source/.svg-diagram.json', JSON.stringify({preset: 'ebook', measure: 'font', fonts: JA_FONTS}));
  const r = await renderSource(src);
  assert.equal(r.width, 640);
  assert.match(r.svg, /font-size="18"[^>]*>受け付ける</);
});

// ---- JSON spec ------------------------------------------------------------------------------------------------------------
const SPEC = {version: 1, title: 'J', legend: false, parts: [{type: 'pyramid', layers: ['下', '上']}]};

test('JSON spec: "preset": "ebook" and "textScale" (specToDiagram)', () => {
  const d = specToDiagram({...SPEC, preset: 'ebook'}) as unknown as DiagramData;
  assert.deepEqual([d.width, d.textScale], [640, 1.25]);
  const own = specToDiagram({...SPEC, preset: 'ebook', width: 800, textScale: 1.1}) as unknown as DiagramData;
  assert.deepEqual([own.width, own.textScale], [800, 1.1]);
  const off = specToDiagram({...SPEC, preset: false}) as unknown as DiagramData;
  assert.deepEqual([off.width, off.textScale], [940, undefined]);
  assert.ok(validateSpec({...SPEC, preset: 'book'}).length > 0);
  assert.ok(validateSpec({...SPEC, textScale: 2}).length > 0);
  // with a canvas: the spec's own error at the field, on both paths
  const both = {...SPEC, canvas: {}, textScale: 1.25};
  assert.deepEqual(validateSpec(both).map(i => i.path), ['textScale']);
  assert.match(validateSpec(both)[0]!.message, /does not go with canvas/);
  assert.deepEqual(validateSelective(both, {parts: [pyramidPart]}).map(i => i.path), ['textScale']);
});

test('JSON spec: the selective renderer reads "preset" and "textScale" too', async () => {
  const measure = ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size});
  const r = await renderSpec({...SPEC, preset: 'ebook'}, {parts: [pyramidPart], measure});
  assert.equal(r.width, 640);
  assert.equal(r.laidOut.roles.body, 18);
  const own = await renderSpec({...SPEC, preset: 'ebook', width: 800, textScale: 1.1}, {parts: [pyramidPart], measure});
  assert.deepEqual([own.width, own.laidOut.roles.body], [800, 15]);
  const off = await renderSpec({...SPEC, preset: false}, {parts: [pyramidPart], measure});
  assert.deepEqual([off.width, off.laidOut.roles.body], [940, 14]);
});

// ---- the CLI --------------------------------------------------------------------------------------------------------------
test('build, check, check --drift --rebuild and pptx draw with the project preset; slides does not', () => {
  const root = path.join(dir, 'cli');
  file('cli/.svg-diagram.json', JSON.stringify({preset: 'ebook', measure: 'font', fonts: JA_FONTS}));
  file('cli/src/fig.ts', SOURCE);
  const run = (script: string, ...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, script), ...args], {cwd: root, encoding: 'utf8'});
  const built = run('build-diagram.ts', 'src/fig.ts', '--out', 'svg/fig.svg');
  assert.equal(built.status, 0, built.stdout + built.stderr);
  assert.match(fs.readFileSync(path.join(root, 'svg/fig.svg'), 'utf8'), /^<svg[^>]* width="640"/);
  const drift = run('check-diagram.ts', '--drift', '--rebuild', '--no-cache', '--svg-dir', 'svg', 'src/fig.ts');
  assert.equal(drift.status, 0, drift.stdout + drift.stderr);
  // the check itself lays the figure out at 640 too: a wireframe's text is named by doc-small-text, which only a text scale gives
  file('cli/src/wf.ts', `import {diagram, wireframe, wf} from 'svg-diagram';
export default () => diagram({theme: 'blue', title: '画面', legend: false}).add(wireframe(wf.btn('a', {n: 1}), {title: 'S'}));
`);
  const checked = run('check-diagram.ts', '--format', 'json', 'src/wf.ts');
  assert.match(checked.stdout, /doc-small-text/, checked.stdout + checked.stderr);
  // pptx draws the figure build draws: a slide 640px wide (EMU)
  const pptx = run('pptx-diagram.ts', 'src/fig.ts', '--out', 'fig.pptx');
  assert.equal(pptx.status, 0, pptx.stdout + pptx.stderr);
  const sldSz = unzipEntry(fs.readFileSync(path.join(root, 'fig.pptx')), 'ppt/presentation.xml').toString().match(/<p:sldSz cx="(\d+)"/);
  assert.equal(Number(sldSz?.[1]), 640 * 9525);
  // slides (a deck of Claude's Slides type) does not read the project's preset: the figure stays 940 wide, its body 14px (×1.77 on the slide)
  const slides = run('slides-diagram.ts', 'src/fig.ts', '--out', 'slides');
  assert.equal(slides.status, 0, slides.stdout + slides.stderr);
  assert.match(slides.stdout, /×1\.77/);
  assert.match(fs.readFileSync(path.join(root, 'slides/project/slides/figure.html'), 'utf8'), /font-size:24\.8px/);
});

// ---- every example under the preset (D2: the figures it cannot make) -----------------------------------------------------------------
// The exact list depends on the fonts (text widths), so it is not pinned. What holds on any font: every example either draws or stops with
// an ordinary layout / verify error (never a crash), the kinds the README names still fail (too wide for 640: a 4-column swimlane, bowtie,
// bpmn, the auto swimlane; a px size too small for the larger text: table headerH), and the count stays near what was seen (37 here, 40 on CI).
const CERTAIN_FAILURES = ['approval-swimlane', 'bowtie', 'bpmn', 'swimlane-auto', 'table-row-h'];
const CRASHES = [TypeError, RangeError, ReferenceError, SyntaxError];

test("every example drawn with the project's preset 'ebook': it draws or stops with a layout / verify error; the certain kinds fail", async () => {
  const ex = path.join(ROOT, 'examples'), cfg: Config = {...loadConfig(ex), preset: 'ebook'};
  const failing: string[] = [], crashed: string[] = [];
  for (const f of fs.readdirSync(ex).filter(f => f.endsWith('.ts') && !f.startsWith('_')).sort()) {
    try {
      if ((await checkDiagram(await loadDiagram(path.join(ex, f), cfg, {preset: true}))).verdict.problems.length) failing.push(f.slice(0, -3));
    } catch (e) {
      if (!(e instanceof Error) || CRASHES.some(C => e instanceof C)) crashed.push(`${f}: ${String(e)}`);
      failing.push(f.slice(0, -3));
    }
  }
  assert.deepEqual(crashed, []);
  assert.deepEqual(CERTAIN_FAILURES.filter(n => !failing.includes(n)), [], 'these cannot fit 640 on any font');
  assert.ok(failing.length >= 25 && failing.length <= 60, `${failing.length} examples fail with the preset (about 40 expected): ${failing.join(', ')}`);
});
