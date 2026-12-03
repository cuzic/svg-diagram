// node spikes/brand-palette/run.ts <outdir>: every spec part with every palette, light and dark, against the built-in blue. Writes sheet.html.
import {mkdirSync, writeFileSync} from 'node:fs';
import {partCatalog, specToDiagram} from '../../lib/spec.ts';
import {renderInBrowser} from '../../lib/web.ts';
import {lintGeometry} from '../../lib/svg-lint.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';
import {distance, generate, type Tokens} from './generate.ts';

const out = process.argv[2] ?? 'out';
mkdirSync(out, {recursive: true});
const SEEDS: [string, string, string?][] = [['teal', '#0f766e'], ['mint', '#5eead4'], ['navy', '#1e3a8a'], ['sky', '#38bdf8'], ['violet', '#7c3aed'], ['pink', '#ec4899'], ['red', '#dc2626'], ['crimson', '#9f1239'],
  ['orange', '#f97316'], ['yellow', '#facc15'], ['lime', '#84cc16'], ['green', '#166534'], ['brown', '#78350f'], ['grey', '#6b7280'], ['black', '#111111'], ['white', '#ffffff'], ['teal-cream', '#0f766e', '#faf6ee'], ['blue-grey-page', '#1d5fa8', '#e5e7eb']];
const engine = realEngine();
const specs = (partCatalog as unknown as () => {type: string; example: Record<string, unknown>}[])().map(p => ({type: p.type, spec: {version: 1, title: p.type, parts: [p.example]}}));
async function draw(spec: unknown, look: unknown) {
  const d = specToDiagram(spec); (d as unknown as {appearance: unknown}).appearance = look;
  const r = await renderInBrowser(d, {measure: engine.measure});
  const lint = lintGeometry(r.svg, engine.textBox);
  return {svg: r.svg, said: [...r.verdict.problems, ...r.verdict.warnings, ...(lint ? [JSON.stringify(lint)] : [])].map(x => typeof x === 'string' ? x : JSON.stringify(x))};
}
const colourless = (s: string) => s.replace(/#[0-9a-f]{6}/gi, '#').replace(/\d+(\.\d+)?:1/g, 'R');
const base = new Map<string, {light: Set<string>; dark: Set<string>}>();
for (const s of specs) base.set(s.type, {light: new Set((await draw(s.spec, 'light')).said.map(colourless)), dark: new Set((await draw(s.spec, 'dark')).said.map(colourless))});
const flow = specs.find(s => s.type === 'flowchart'), bar = specs.find(s => s.type === 'bars' || s.type === 'chart');
const rows: string[] = [];
for (const [name, main, page] of SEEDS) {
  let p: {light: Tokens; dark: Tokens};
  try { p = generate(main, page); } catch (e) { console.log(name, 'FAILED', (e as Error).message); continue; }
  const bad: string[] = [];
  for (const side of ['light', 'dark'] as const) for (const s of specs) {
    try {
      const r = await draw(s.spec, {dark: p[side]});
      const extra = r.said.filter(x => !base.get(s.type)?.[side].has(colourless(x)));
      if (extra.length) bad.push(`${side}/${s.type}: ${extra[0]?.slice(0, 260)}`);
    } catch (e) { bad.push(`${side}/${s.type}: THROW ${(e as Error).message.slice(0, 160)}`); }
  }
  console.log(`${name} ${main}${page ? ` on ${page}` : ''} -> light ${p.light.accent} dark ${p.dark.accent} | danger distance ${distance(p.light.accent, p.light.danger).toFixed(2)} / ${distance(p.dark.accent, p.dark.danger).toFixed(2)} | new findings ${bad.length}`);
  for (const b of bad.slice(0, 4)) console.log('   ', b);
  const cells: string[] = [];
  for (const side of ['light', 'dark'] as const) for (const s of [flow, bar]) if (s) cells.push(`<td style="background:${p[side].bg}"><img src="data:image/svg+xml,${encodeURIComponent((await draw(s.spec, {dark: p[side]})).svg)}" width="330"></td>`);
  rows.push(`<tr><th>${name}<br>${main}<br>${p.light.accent}<br>${p.dark.accent}</th>${cells.join('')}</tr>`);
}
writeFileSync(`${out}/sheet.html`, `<meta charset="utf-8"><style>body{font:13px sans-serif;margin:8px}td{padding:4px}</style><table>${rows.join('')}</table>`);
process.exit(0);
