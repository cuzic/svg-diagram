import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadConfig} from '../../lib/config.ts';
import {installResolveHook} from '../../lib/resolve-hook.ts';
import type {LayoutWork} from '../../lib/layout-work-budget.ts';
import {emitPptx, rasterize} from '../../lib/pptx/emit.ts';
import {validateDeck} from '../../lib/deck-spec.ts';
import {renderDeckPptxEdgeWith} from '../../lib/pptx-deck-edge-core.ts';
import {planFigureWithWork} from '../../lib/pptx-edge-plan.ts';
import {inputs} from './measure.ts';
import {renderLegacyDiagramWithCore} from '../../lib/legacy-core.ts';
import {loadDiagram} from '../../lib/load-source.ts';
import {causeTree, diagram} from '../../lib/dsl-pure.ts';
import {fontsOf, planSlide} from '../../lib/pptx/slide.ts';
import {randomCrts} from '../../test/helpers/random-crt.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';

type Pins = {plain: {main: [number][]}; canvas: {main: [number][]}};
const fixtures = ['crt-random-pins.json', 'crt-layer-order-pins.json'].map(file => JSON.parse(readFileSync(new URL(`../../test/fixtures/${file}`, import.meta.url), 'utf8')) as Pins);
const figures = randomCrts(550);
const engine = realEngine();
const {measure} = engine;
// --baseline draws without a counter, including the individual plans in a deck.
const baselineOnly = process.argv.includes('--baseline');
const {LayoutWorkBudget} = baselineOnly ? {LayoutWorkBudget: undefined} : await import('../../lib/layout-work-budget.ts');
const fonts = fontsOf();
type Comparison = Awaited<ReturnType<typeof renderLegacyDiagramWithCore>>;
function equal(a: Comparison, b: Comparison, label: string) {
  assert.equal(a.svg, b.svg, label);
  assert.deepEqual(a.verdict, b.verdict, label);
  assert.deepEqual(planSlide(a.laidOut, fonts), planSlide(b.laidOut, fonts), label);
}

if (process.argv.includes('--examples')) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value, (key, item) =>
    key === 'work' ? undefined : item instanceof Uint8Array ? Buffer.from(item).toString('base64') : typeof item === 'string' ? item.replaceAll(root, '') : item)).digest('hex');
  installResolveHook();
  const dir = new URL('../../examples/', import.meta.url);
  const config = loadConfig(fileURLToPath(dir));
  let compared = 0;
  const rejected: string[] = [];
  for (const file of readdirSync(dir).filter(file => file.endsWith('.ts')).sort()) {
    const diagram = await loadDiagram(fileURLToPath(new URL(file, dir)), config);
    const layout = (work?: LayoutWork) => renderLegacyDiagramWithCore(diagram, {measure}, undefined, work);
    const before = await layout().catch((error: unknown) => error);
    const after = LayoutWorkBudget ? await layout(new LayoutWorkBudget(Infinity)).catch((error: unknown) => error) : before;
    if (before instanceof Error) {
      assert.ok(after instanceof Error, file);
      assert.equal(before.message, after.message, file);
      rejected.push(file);
      console.log(JSON.stringify({file, error: hash(before.message)}));
    } else {
      equal(before as Comparison, after as Comparison, file);
      const digest = (drawing: Comparison) => hash({svg: drawing.svg, verdict: drawing.verdict, xml: drawing.xml, notes: drawing.notes,
        pptx: emitPptx(drawing.laidOut, {rasterFonts: []}).toString('base64'), width: drawing.width, height: drawing.height,
        fit: drawing.fit, fontScale: drawing.fontScale});
      const beforeHash = digest(before as Comparison);
      assert.equal(digest(after as Comparison), beforeHash, file);
      console.log(JSON.stringify({file, hash: beforeHash}));
      compared++;
    }
  }
  const opts = {rasterize: (svg: string, scale: number) => rasterize(svg, [], scale)};
  const services = {validate: validateDeck, plan: (spec: unknown, text: typeof engine, width?: number, size?: number, work?: LayoutWork) =>
    planFigureWithWork(spec, text, opts, width, size, work)};
  const decks = readdirSync(dir).filter(file => file.endsWith('-deck.json')).sort();
  const cases = decks.map(file => ({file, input: JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as unknown}));
  for (const {name, call} of inputs('a3.jsonl')) cases.push({file: name, input: call[1]});
  for (const {file, input} of cases) {
    const before = await renderDeckPptxEdgeWith(input, engine, opts, services, null);
    const after = LayoutWorkBudget ? await renderDeckPptxEdgeWith(input, engine, opts, services, new LayoutWorkBudget(Infinity)) : before;
    const beforeHash = hash(before);
    assert.equal(hash(after), beforeHash, file);
    console.log(JSON.stringify({file, hash: beforeHash}));
  }
  console.log(JSON.stringify({examples: compared, rejected, decks: cases.length}));
  process.exit(0);
}
if (!LayoutWorkBudget) throw new Error('--baseline needs --examples');
const corpus = {
  plain: [...new Set([...fixtures.flatMap(f => f.plain.main.map(row => row[0])), ...figures.slice(350).map(f => f.g)])],
  canvas: [...new Set(fixtures.flatMap(f => f.canvas.main.map(row => row[0])))],
};
for (const [kind, ids] of Object.entries(corpus)) {
  let compared = 0, rejected = 0, regressions = 0;
  for (const id of ids) {
    const f = figures[id];
    if (!f) throw new Error(`missing case ${id}`);
    const d = (kind === 'canvas' ? diagram({theme: 'blue', canvas: {width: 2400, height: 1800, minText: 18, fit: 'content'}}) : diagram({theme: 'blue', width: 1800}))
      .add(causeTree(f.nodes, f.links, {tree: 'crt', dir: f.dir}));
    const mode = new LayoutWorkBudget(Infinity);
    const layout = (work?: LayoutWork) => renderLegacyDiagramWithCore(d, {measure}, undefined, work);
    const normal = await layout().catch((error: unknown) => error);
    const counted = await layout(mode).catch((error: unknown) => error);
    const label = `${kind} #${id}`;
    if (normal instanceof Error) {
      assert.ok(counted instanceof Error, label);
      assert.equal(counted.message, normal.message, label);
      rejected++;
      continue;
    }
    if (!normal || !counted || typeof normal !== 'object' || typeof counted !== 'object' || !('laidOut' in normal) || !('laidOut' in counted)) throw new Error(label);
    const a = normal as Awaited<ReturnType<typeof layout>>, b = counted as Awaited<ReturnType<typeof layout>>;
    equal(a, b, label);
    const simplified = await layout(new LayoutWorkBudget(Infinity, Infinity, true));
    const before = a.verdict.issues?.length ?? 0;
    const after = simplified.verdict.issues ?? [];
    if (after.length > before) {
      regressions++;
      console.log(JSON.stringify({label, work: mode.used, before, after: after.map(i => i.message)}));
    }
    compared++;
  }
  console.log(JSON.stringify({kind, compared, rejected, regressions}));
  if (regressions) process.exitCode = 1;
}
