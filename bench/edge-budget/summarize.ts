import {readFileSync} from 'node:fs';
import {EDGE_TIME_LIMIT_MS} from '../../lib/layout-work-budget.ts';

interface Sample {
  name: string;
  group?: string;
  nodes?: number;
  load: number;
  ms: number;
  used: number;
  total: number;
  simplified: boolean;
  refused: boolean;
  issues: string[];
  slides?: number;
  checkpoints?: [ms: number, total: number][];
}
const [cText, ...files] = process.argv.slice(2);
const c = Number(cText);
if (!Number.isFinite(c) || !files.length) throw new Error('usage: node bench/edge-budget/summarize.ts <C in ms> <samples.jsonl>…');
const samples = files.flatMap(file => readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line) as Sample));

function quantile(values: number[], p: number): number | undefined {
  values.sort((a, b) => a - b);
  return values[Math.ceil(p * values.length) - 1];
}

let rMin = Infinity, slowest: string | undefined;
let preparationMs = 0, gapMs = 0, singleFinishMs = 0;
const finalRates: number[] = [];
for (const s of samples) {
  const points = s.checkpoints;
  if (!points?.length) continue;
  const first = points[0]?.[0] ?? 0, last = points.at(-1)?.[0] ?? 0;
  preparationMs = Math.max(preparationMs, first);
  if ((s.slides ?? 1) === 1) singleFinishMs = Math.max(singleFinishMs, s.ms - last);
  if (last - first >= 20) finalRates.push(s.total / s.ms);
  let previous = first;
  for (const [ms, total] of points) {
    gapMs = Math.max(gapMs, ms - previous);
    previous = ms;
    if (ms > c && total / (ms - c) < rMin) { rMin = total / (ms - c); slowest = s.name; }
  }
  if (s.ms > c && s.total / (s.ms - c) < rMin) { rMin = s.total / (s.ms - c); slowest = s.name; }
}
const median = quantile(finalRates, 0.5);
const groups = [...new Set(samples.flatMap(s => s.group === undefined ? [] : [s.group]))];
const distribution = [...groups, 'all'].map(group => {
  const small = samples.filter(s => s.nodes !== undefined && s.nodes <= 20 && (group === 'all' || s.group === group));
  const drawn = small.filter(s => !s.issues.length);
  return {group, drawn: drawn.length, p95: quantile(drawn.map(s => s.used), 0.95), simplified: drawn.filter(s => s.simplified).length, refused: small.filter(s => s.refused).length};
});
console.log(JSON.stringify({
  samples: samples.length, c, preparationMs, gapMs, singleFinishMs, rMin, slowest, median,
  ratio: median === undefined ? undefined : rMin / median, upperTotal: rMin * (EDGE_TIME_LIMIT_MS - c),
  minLoad: Math.min(...samples.map(s => s.load)), maxLoad: Math.max(...samples.map(s => s.load)), distribution,
}, null, 2));
