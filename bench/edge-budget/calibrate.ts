import {readdirSync} from 'node:fs';
import {loadavg} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {loadConfig} from '../../lib/config.ts';
import {loadDiagram} from '../../lib/load-source.ts';
import {installResolveHook} from '../../lib/resolve-hook.ts';
import {renderLegacyDiagramWithCore} from '../../lib/legacy-core.ts';
import {EDGE_TOTAL_BUDGET, EDGE_WORK_BUDGET, LayoutWorkBudget, layoutTooHeavyIssue} from '../../lib/layout-work-budget.ts';
import {fixtures, guarded, run, type Example} from './measure.ts';

const [mode = 'sample', corpus = 'random', repeats = '1'] = process.argv.slice(2);
const searchLimit = Number(process.env['EDGE_BUDGET_SAMPLE'] ?? EDGE_WORK_BUDGET);
const totalLimit = Number(process.env['EDGE_TOTAL_SAMPLE'] ?? EDGE_TOTAL_BUDGET);
const linear = process.env['EDGE_BUDGET_LINEAR'] === '1';
const cpuMs = (start: NodeJS.CpuUsage) => {
  const {user, system} = process.threadCpuUsage(start);
  return (user + system) / 1000;
};
class Sample extends LayoutWorkBudget {
  checkpoints: [number, number][] = [];
  start = process.threadCpuUsage();

  override add(units: number): void {
    this.checkpoints.push([cpuMs(this.start), this.total]);
    super.add(units);
  }

  override place(nodes: number, edges: number): void {
    if (linear) this.add(80 * nodes + 60 * edges);
    else super.place(nodes, edges);
  }

  override route(edges: number): void {
    if (linear) this.add(12 * edges);
    else super.route(edges);
  }
}

interface Job {
  name: string;
  group?: string;
  nodes?: number;
  baselineDrawn?: boolean;
  slides?: number;
  draw(work: Sample | null): Promise<unknown>;
}
function asJob(e: Example): Job {
  const [tool, input] = e.call;
  const slides = tool === 'export_deck_pptx' ? (input as {slides?: unknown[]}).slides?.length : undefined;
  return {name: e.name, baselineDrawn: e.baselineDrawn, slides, draw: work => run(e, work)};
}

// The review generator (seed 90210 / 31337, +4242 for short labels).
function randomJobs(): Job[] {
  const jobs: Job[] = [];
  for (const canvas of [false, true]) for (const short of [false, true]) {
    let seed = (canvas ? 31337 : 90210) + (short ? 4242 : 0);
    const rand = (a: number, b: number): number => a + Math.floor(((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * (b - a + 1));
    const alphabet = 'あいうえおかきくけこ売上在庫納期品質顧客対応工程管理人員設備遅延不足増加低下発生確認計画変更';
    for (let i = 0; i < 30; i++) for (const min of [6, 11, 16, 21, 26]) {
      const n = rand(min, min + 4);
      const nodes = Array.from({length: n}, (_, k) => ({
        id: `n${k}`,
        label: Array.from({length: short ? rand(3, 8) : rand(4, 16)}, () => alphabet[rand(0, alphabet.length - 1)]).join(''),
      }));
      const links: {from: string | string[]; to: string}[] = [];
      const seen = new Set<string>();
      const target = Math.round(n * (1 + ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 0.5));
      const wanted = rand(1, 3);
      const link = (from: number, to: number) => {
        links.push({from: `n${from}`, to: `n${to}`});
        seen.add(`${from}:${to}`);
      };
      for (let k = 1; k < n; k++) link(rand(0, k - 1), k);
      for (let k = 0, found = 0; k < 4 * wanted && found < wanted; k++) {
        const to = rand(2, n - 1), size = rand(0, 9) < 8 ? 2 : 3, from = new Set<number>();
        for (let t = 0; t < 10 && from.size < size; t++) {
          const a = rand(0, to - 1);
          if (!seen.has(`${a}:${to}`)) from.add(a);
        }
        if (from.size < size) continue;
        for (const a of from) seen.add(`${a}:${to}`);
        links.push({from: [...from].map(a => `n${a}`), to: `n${to}`});
        found++;
      }
      for (let k = 0; k < 200 && links.length < target; k++) {
        const from = rand(0, n - 1), to = rand(0, n - 1);
        if (from < to && !seen.has(`${from}:${to}`)) link(from, to);
      }
      const group = `${canvas ? 'canvas' : 'plain'}-${short ? 'short' : 'long'}`;
      const spec = {version: 1, title: 't', ...(canvas ? {canvas: {width: 1920, height: 1080, minText: 18}} : {}), parts: [{type: 'causeTree', nodes, links}]};
      jobs.push({...asJob({name: `${group} ${min} #${i}`, call: ['render_diagram', spec]}), group, nodes: n});
    }
  }
  return jobs;
}

function deckJobs(): Job[] {
  const figure = fixtures.a1.find(e => e.name === '20 plain')?.call[1];
  const slides = (n: number, figures: boolean) => Array.from({length: n}, (_, i) => ({title: `スライド ${i + 1}`, ...(figures ? {figure} : {lead: '本文'})}));
  return [
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20, 40, 300].map(n => asJob({name: `原因ツリーのデッキ ${n} 枚`, call: ['export_deck_pptx', {slides: slides(n, true)}]})),
    asJob({name: '本文だけのデッキ 300 枚', call: ['export_deck_pptx', {slides: slides(300, false)}]}),
  ];
}

async function exampleJobs(): Promise<Job[]> {
  installResolveHook();
  const dir = new URL('../../examples/', import.meta.url);
  const config = loadConfig(fileURLToPath(dir));
  return readdirSync(dir).filter(name => name.endsWith('.ts')).sort().map(name => ({
    name,
    async draw(work) {
      const diagram = await loadDiagram(fileURLToPath(new URL(name, dir)), config);
      return renderLegacyDiagramWithCore(diagram, {measure: guarded.measure}, undefined, work ?? undefined);
    },
  }));
}

const sizeLimit = fixtures.stress[0];
if (!sizeLimit) throw new Error('missing the 30-node stress case');
const {parts, canvas, ...single} = sizeLimit.call[1] as {parts: unknown[]; canvas: unknown};
const atLimit: Example[] = [
  {name: '30 節の原因ツリー、単体', call: ['render_diagram', {...single, parts: parts.slice(0, 1)}]},
  {name: '30 節の原因ツリー、単体 canvas', call: ['render_diagram', {...single, canvas, parts: parts.slice(0, 1)}]},
];
const jobs = corpus === 'random' ? randomJobs() : corpus === 'decks' ? deckJobs() : corpus === 'examples' ? await exampleJobs() :
  [...(corpus === 'heavy' ? [...fixtures.a1, ...fixtures.found39bExtra, ...fixtures.found39, ...fixtures.mcp40, ...fixtures.stress, ...atLimit] : fixtures[corpus as keyof typeof fixtures])].map(asJob);
const match = new RegExp(process.env['EDGE_BUDGET_CASE'] ?? '.');
function status(value: unknown) {
  const r = value as {issues?: {message: string}[]; problems?: unknown[]; verdict?: {problems: unknown[]}};
  return {issues: r.issues?.map(issue => issue.message) ?? [], problems: r.problems?.length ?? r.verdict?.problems.length ?? 0};
}

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value, (_k, v) => v instanceof Uint8Array ? Buffer.from(v).toString('base64') : v)).digest('hex');
for (const job of jobs.filter(job => match.test(job.name))) {
  for (let i = 0; i < Number(repeats); i++) {
    const budget = mode === 'sample' ? new Sample(Infinity, totalLimit) : new Sample(searchLimit, totalLimit);
    const draw = (work: Sample | null) => job.draw(work).catch((error: Error) => ({issues: [{message: error.message}]}));
    const result = await draw(budget);
    const ms = cpuMs(budget.start);
    const {issues, problems} = status(result);
    const paired = mode === 'parity' && !budget.simplified && !issues.length;
    const baseline = paired || (mode === 'parity' && (corpus === 'random' || corpus === 'examples'))
      ? await draw(null) : undefined;
    const baselineStatus = baseline === undefined ? undefined : status(baseline);
    const same = paired ? hash(result) === hash(baseline) : undefined;
    console.log(JSON.stringify({
      name: job.name, group: job.group, nodes: job.nodes, baselineDrawn: job.baselineDrawn ?? (baselineStatus && !baselineStatus.issues.length), baselineProblems: baselineStatus?.problems, slides: job.slides, sample: i,
      load: loadavg()[0], ms, used: budget.used, total: budget.total, simplified: budget.simplified, issues, problems, same,
      refused: budget.tooHeavy || issues.includes(layoutTooHeavyIssue().message),
      checkpoints: mode === 'sample' ? budget.checkpoints : undefined,
    }));
  }
}
