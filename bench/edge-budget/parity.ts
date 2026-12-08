import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadConfig} from '../../lib/config.ts';
import {installResolveHook} from '../../lib/resolve-hook.ts';
import {LayoutWorkBudget, type LayoutWork} from '../../lib/layout-work-budget.ts';
import {renderLegacyDiagramWithCore} from '../../lib/legacy-core.ts';
import {loadDiagram} from '../../lib/load-source.ts';
import {causeTree, diagram} from '../../lib/dsl-pure.ts';
import {fontsOf, planSlide} from '../../lib/pptx/slide.ts';
import {randomCrts} from '../../test/helpers/random-crt.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';

type Pins = {plain: {main: [number][]}; canvas: {main: [number][]}};
const fixtures = ['crt-random-pins.json', 'crt-layer-order-pins.json'].map(file => JSON.parse(readFileSync(new URL(`../../test/fixtures/${file}`, import.meta.url), 'utf8')) as Pins);
const figures = randomCrts(550);
const {measure} = realEngine();
const fonts = fontsOf();
type Comparison = Awaited<ReturnType<typeof renderLegacyDiagramWithCore>>;
function equal(a: Comparison, b: Comparison, label: string) {
  assert.equal(a.svg, b.svg, label);
  assert.deepEqual(a.verdict, b.verdict, label);
  assert.deepEqual(planSlide(a.laidOut, fonts), planSlide(b.laidOut, fonts), label);
}

if (process.argv.includes('--examples')) {
  installResolveHook();
  const dir = new URL('../../examples/', import.meta.url);
  const config = loadConfig(fileURLToPath(dir));
  let compared = 0;
  const rejected: string[] = [];
  for (const file of readdirSync(dir).filter(file => file.endsWith('.ts')).sort()) {
    const diagram = await loadDiagram(fileURLToPath(new URL(file, dir)), config);
    const layout = (work?: LayoutWork) => renderLegacyDiagramWithCore(diagram, {measure}, undefined, work);
    const before = await layout().catch((error: unknown) => error);
    const after = await layout(new LayoutWorkBudget(Infinity)).catch((error: unknown) => error);
    if (before instanceof Error) {
      assert.ok(after instanceof Error, file);
      assert.equal(before.message, after.message, file);
      rejected.push(file);
    } else {
      equal(before as Comparison, after as Comparison, file);
      compared++;
    }
  }
  console.log(JSON.stringify({examples: compared, rejected}));
  process.exit(0);
}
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
