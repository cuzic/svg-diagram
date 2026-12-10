// node spikes/sketch/ends.ts [outdir]: the ends of a loop moved off the middle of the side, towards the other end (0.75 / 0.25 along it), so that a loop and an
// ordinary link at the same side of a box do not share a line. Prints the paths and what today's checks say. Does each line run over another, or over a loop's label?
import {mkdirSync, writeFileSync} from 'node:fs';
import {specToDiagram} from '../../lib/spec.ts';
import {renderInBrowser} from '../../lib/web.ts';
import {engine, judge} from './lib.ts';

type Link = {from: string; to: string; label?: string; route?: string};
type P = {x: number; y: number};
const shared = (a: P[], b: P[]): number => { // the length (px) two orthogonal lines run on top of each other
  let n = 0;
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const [p, q, r, s] = [a[i - 1], a[i], b[j - 1], b[j]] as [P, P, P, P];
    for (const [u, v] of [['x', 'y'], ['y', 'x']] as const) if (p[u] === q[u] && r[u] === s[u] && Math.abs(p[u] - r[u]) < 3) n += Math.max(0, Math.min(Math.max(p[v], q[v]), Math.max(r[v], s[v])) - Math.max(Math.min(p[v], q[v]), Math.min(r[v], s[v])));
  }
  return n;
};
const out = process.argv[2];
if (out) mkdirSync(out, {recursive: true});
const html: string[] = [];
async function show(name: string, areas: string[], links: Link[], gap: number, width: number) {
  const ids = [...new Set(areas.join(' ').split(' '))].filter(i => i !== '.');
  for (const moved of [false, true]) {
    const d = specToDiagram({version: 1, title: name, width, parts: [{type: 'board', areas, gap, rowGap: 60, nodes: ids.map(id => ({id, title: id.toUpperCase()})),
      links: links.map(({route, ...l}) => route ? {...l, fromSide: route === 'loop-under' ? 'bottom' : 'right', toSide: route === 'loop-under' ? 'bottom' : 'right', route: 'elbow'} : l)}]} as never);
    (d.bands as unknown as Record<string, unknown>[]).filter(b => b['type'] === 'connect').forEach((b, i) => {
      const l = links[i] as Link;
      if (!l.route) return;
      b['route'] = l.route; b['dip'] = 32; delete b['bend']; delete b['bendOffset'];
      if (moved) { const ahead = ids.indexOf(l.to) > ids.indexOf(l.from); b['from'] += ahead ? '@0.75' : '@0.25'; b['to'] += ahead ? '@0.25' : '@0.75'; }
    });
    try {
      const {laidOut} = await renderInBrowser(d, {measure: engine.measure}), r = await judge(d);
      const pts = (laidOut as unknown as {connects: {points: P[]}[]}).connects.map(c => c.points);
      let over = 0;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) over += shared(pts[i] as P[], pts[j] as P[]);
      console.log(`${name} @${width} ${moved ? 'moved' : 'middle'}: shared ${over}px`, r.errors.map(e => e.slice(0, 120)), r.warnings.map(w => w.slice(0, 80)).join(' | '));
      html.push(`<div>${name} ${width} ${moved ? 'moved' : 'middle'}<br>${r.svg}</div>`);
    } catch (e) { console.log(`${name} @${width}: THROW ${(e as Error).message.slice(0, 160)}`); }
  }
}
for (const w of [440, 720]) {
  await show('under + down', ['a b c', 'd . .'], [{from: 'c', to: 'a', route: 'loop-under'}, {from: 'a', to: 'd'}], 24, w);
  await show('side + across', ['a h', 'b .', 'c .'], [{from: 'c', to: 'a', route: 'loop-side'}, {from: 'a', to: 'h'}], 80, w);
  await show('chained under', ['a b c'], [{from: 'a', to: 'b', route: 'loop-under'}, {from: 'b', to: 'c', route: 'loop-under'}], 24, w);
  await show('chained side', ['a .', 'b .', 'c .'], [{from: 'a', to: 'b', route: 'loop-side'}, {from: 'b', to: 'c', route: 'loop-side'}], 80, w);
}
if (out) writeFileSync(`${out}/ends.html`, `<meta charset="utf-8"><body style="display:grid;grid-template-columns:repeat(4,440px);gap:8px;font:12px sans-serif">${html.join('').replaceAll('<svg ', '<svg style="width:430px;height:auto;border:1px solid #ddd" ')}`);
process.exit(0);
