import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Resvg} from '@resvg/resvg-js';
import {andClashes} from '../../lib/cause-clash.ts';
import {validateDeck, type DeckSpec} from '../../lib/deck-spec.ts';
import {EDGE_WORK_BUDGET, LayoutWorkBudget, type LayoutWork} from '../../lib/layout-work-budget.ts';
import {renderBrowserDiagramWithCore} from '../../lib/legacy-core.ts';
import {renderDeckPptxEdgeWith} from '../../lib/pptx-deck-edge-core.ts';
import {renderPptxEdgeWith} from '../../lib/pptx-edge-core.ts';
import {planFigureWithWork} from '../../lib/pptx-edge-plan.ts';
import {bendsOf, crossingsOf, parallelRuns} from '../../lib/polyline-metrics.ts';
import {guardedEngine, MAX_EDGE_HEIGHT, renderDeckSpecEdgeWith, renderEdgeResult} from '../../lib/spec-edge-core.ts';
import {specToDiagram} from '../../lib/spec.ts';
import type {Config} from '../../lib/types/project.ts';
import type {Diagram} from '../../lib/types/core.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';

type Call = ['render_diagram' | 'check_diagram' | 'render_deck' | 'export_pptx' | 'export_deck_pptx', unknown];
type Project = Pick<Config, 'keepWords' | 'wrap'> & {autoCauseWidth?: boolean};
export interface Example {name: string; call: Call; project?: Project; baselineDrawn?: boolean; blankPng?: boolean}
export const inputs = (file: string): Example[] => readFileSync(new URL(file, import.meta.url), 'utf8').trim().split('\n').map(line => JSON.parse(line) as Example);
const background: Record<number, string> = {
  0: '1 枚のデッキ(27 / 15 / 13)',
  2: '1280 の canvas に原因ツリー 1 つ(21 / 24 / 15)',
  3: '原因ツリー 4 つ(21 / 14 / 9、5 因子の AND を含む)',
  4: '3840 の canvas に原因ツリー 4 つ(18 / 13 / 8)',
  7: '3840 の canvas に原因ツリー 4 つ(21 / 31 / 3)',
};
export const fixtures = {
  found39: inputs('found39.jsonl').map((example, i) => ({...example, name: background[i] ?? example.name})),
  mcp40: inputs('mcp40.jsonl'),
  stress: inputs('stress.jsonl'),
  a1: inputs('a1-table.jsonl'),
  found39bExtra: inputs('found39b-extra.jsonl'),
};
const engine = realEngine();
export const guarded = guardedEngine(engine);
const options = {rasterize: (svg: string, scale: number) => new Resvg(svg, {fitTo: {mode: 'zoom', value: scale}}).render().asPng()};
const blankPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==', 'base64');
type Drawing = Pick<Awaited<ReturnType<typeof renderBrowserDiagramWithCore>>, 'laidOut' | 'height' | 'verdict'>;
const mcpRoot = process.env['EDGE_BUDGET_MCP_LIB'];
const mcp = mcpRoot && {
  spec: await import(pathToFileURL(resolve(mcpRoot, 'spec.js')).href) as Pick<typeof import('../../lib/spec.ts'), 'specToDiagram'>,
  browser: await import(pathToFileURL(resolve(mcpRoot, 'web.js')).href) as Pick<typeof import('../../lib/web.ts'), 'renderInBrowser'>,
};

function figureSpec(input: unknown) {
  const {include_svg: _include, id_prefix: _prefix, ...spec} = input as Record<string, unknown>;
  return spec;
}

export function diagramFor(input: unknown, project?: Project) {
  return configureDiagram(specToDiagram(figureSpec(input)), project);
}

function configureDiagram(diagram: Diagram, project?: Project): Diagram {
  if (!project) return diagram;
  const bands = diagram.bands.slice();
  const index = bands.findIndex(b => b.type === 'cause');
  const first = bands[index];
  if (project.autoCauseWidth && first?.type === 'cause') bands[index] = {...first, maxNodeW: 'auto'};
  return {...diagram, keepWords: project.keepWords, wrap: project.wrap, bands};
}

async function svg(input: unknown, mode: LayoutWork | null, project?: Project) {
  const diagram = diagramFor(input, project);
  return renderEdgeResult(input, guarded, MAX_EDGE_HEIGHT, (measure, maxHeight, work) => renderBrowserDiagramWithCore(diagram, {measure, maxHeight}, work), mode);
}

export async function run({call: [tool, input], project, blankPng: useBlank}: Example, mode: LayoutWork | null) {
  const pptx = useBlank ? {rasterize: () => blankPng} : options;
  switch (tool) {
    case 'render_diagram':
    case 'check_diagram': return svg(input, mode, project);
    case 'render_deck': {
      const deck = await renderDeckSpecEdgeWith((input as DeckSpec).slides, (figure, work) => svg(figure, work, project), mode);
      const drawn = deck.slides.flatMap(slide => slide ? [slide] : []);
      const issues = [...deck.issues, ...drawn.flatMap(r => r.issues)];
      return {issues, work: deck.work, slides: deck.slides, problems: drawn.flatMap(r => r.problems), svg: !issues.length && drawn.every(r => r.svg) ? drawn.map(r => r.svg).join('\n') : null};
    }
    case 'export_pptx': return renderPptxEdgeWith(pptx, work => planFigureWithWork(input, guarded, {}, undefined, undefined, work, d => configureDiagram(d, project)), mode);
    case 'export_deck_pptx': return renderDeckPptxEdgeWith(input, engine, pptx, {
      validate: validateDeck,
      plan: (spec, text, width, size, work) => planFigureWithWork(spec, text, {}, width, size, work, d => configureDiagram(d, project)),
    }, mode);
  }
}

async function geometry(draw: () => Promise<Drawing>) {
  try {
    const result = await draw();
    let crossings = 0, andCrossings = 0, overlap = 0, bends = 0, dropped = 0;
    for (const band of result.laidOut.laidOut) {
      if (band.type !== 'cause') continue;
      const paths = band.edges.map(edge => edge.points);
      crossings += crossingsOf(paths);
      andCrossings += andClashes(band.edges, band.ands).filter(c => c.how === 'crosses').length;
      overlap += parallelRuns(paths, 4).length;
      bends += paths.reduce((total, path) => total + bendsOf(path), 0);
      dropped += Number(!!band.lineScaleDropped);
    }
    return {crossings, andCrossings, overlap, bends, height: result.height, dropped, heightFit: !!result.laidOut.heightFit, issues: result.verdict.issues?.map(x => x.message) ?? []};
  } catch (error) {
    return {error: String(error)};
  }
}

if (import.meta.main) {
  const [name = 'found39', count = '3', ...indices] = process.argv.slice(2);
  const cases = fixtures[name as keyof typeof fixtures];
  const edgeLimit = Number(process.env['EDGE_BUDGET_SAMPLE'] ?? EDGE_WORK_BUDGET);
  const edgeOnly = process.env['EDGE_BUDGET_EDGE_ONLY'] === '1';
  if (!cases || !Number.isInteger(Number(count)) || Number(count) < 0 || !Number.isSafeInteger(edgeLimit) || edgeLimit < 0) throw new Error('usage: node bench/edge-budget/measure.ts [found39|mcp40|stress|a1|found39bExtra] [runs] [indices…]');
  const chosen = indices.length ? indices.map(Number) : cases.map((_, i) => i);
  for (const index of chosen) {
    const example = cases[index];
    if (!example) throw new Error(`unknown case ${index}`);
    const [tool, input] = example.call;
    const layoutInputs = tool === 'export_deck_pptx' || tool === 'render_deck'
      ? (input as DeckSpec).slides.flatMap(s => s.figure ? [s.figure] : s.columns?.flatMap(c => c.figure ? [c.figure] : []) ?? [])
      : [input];
    if (!edgeOnly) {
      const comparison = [];
      for (const figure of layoutInputs) {
        const draw = (work?: LayoutWork) => renderBrowserDiagramWithCore(diagramFor(figure, example.project), {measure: guarded.measure, maxHeight: MAX_EDGE_HEIGHT}, work);
        const previous = mcp ? await geometry(() => mcp.browser.renderInBrowser(mcp.spec.specToDiagram(figureSpec(figure)), {measure: guarded.measure, maxHeight: MAX_EDGE_HEIGHT})) : undefined;
        comparison.push({normal: await geometry(draw), simple: await geometry(() => draw(new LayoutWorkBudget(Infinity, Infinity, true))), mcp: previous});
      }
      console.log(JSON.stringify({index, name: example.name, comparison}));
    }
    if (Number(count) === 0) continue;
    let used = 0;
    const limits = {normal: Infinity, simple: 0, edge: edgeLimit, early: 0};
    const phases = ['normal', 'simple', 'edge', 'early', 'late'] as const;
    for (const phase of edgeOnly ? ['edge'] as const : phases) {
      const cpu = [];
      for (let i = 0; i < Number(count); i++) {
        const limit = phase === 'late' ? Math.max(0, used - 1) : limits[phase];
        const budget = new LayoutWorkBudget(limit);
        const before = process.cpuUsage();
        const result = await run(example, phase === 'simple' ? new LayoutWorkBudget(Infinity, Infinity, true) : budget);
        const elapsed = process.cpuUsage(before);
        cpu.push((elapsed.user + elapsed.system) / 1000);
        if (phase === 'normal') used = budget.used;
        if (!i) console.log(JSON.stringify({index, phase, used: budget.used, crossed: budget.exceeded, issues: result.issues, problems: 'problems' in result ? result.problems.length : undefined}));
      }
      cpu.sort((a, b) => a - b);
      const mid = Math.floor(cpu.length / 2);
      console.log(JSON.stringify({index, phase, runs: cpu.length, medianMs: cpu.length % 2 ? cpu[mid] : ((cpu[mid - 1] ?? 0) + (cpu[mid] ?? 0)) / 2, maxMs: cpu.at(-1)}));
    }
  }
}
