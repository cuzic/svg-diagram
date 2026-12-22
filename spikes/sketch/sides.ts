// node spikes/sketch/sides.ts: a board link whose two ends are on the same side, drawn 'straight' or 'elbow': does the line always run along an edge of,
// or through, one of its own end boxes? Every pair of boxes of a few boards, both directions, all four sides, two widths.
import {specToDiagram} from '../../lib/spec.ts';
import {renderInBrowser} from '../../lib/web.ts';
import {engine} from './lib.ts';

type R = {x: number; y: number; w: number; h: number};
type P = {x: number; y: number};
/** The length of the line inside the box, its edges included (1px steps). */
const inside = (pts: P[], r: R): number => {
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as P, b = pts[i] as P, len = Math.hypot(b.x - a.x, b.y - a.y), k = Math.max(1, Math.round(len));
    for (let s = 0; s <= k; s++) { const x = a.x + (b.x - a.x) * s / k, y = a.y + (b.y - a.y) * s / k; if (x >= r.x - 0.5 && x <= r.x + r.w + 0.5 && y >= r.y - 0.5 && y <= r.y + r.h + 0.5) n++; }
  }
  return n;
};
const boards: {name: string; areas: string[]; cols?: number[]}[] = [
  {name: 'row', areas: ['a b c']}, {name: 'column', areas: ['a', 'b', 'c']}, {name: 'diagonal', areas: ['a . .', '. b .', '. . c']},
  {name: 'wide over narrow', areas: ['a a', 'b c']}, {name: 'tall beside', areas: ['a b', 'a c']}, {name: 'uneven', areas: ['a b .', '. c c'], cols: [3, 4, 2]}];
let total = 0, clean = 0, threw = 0, least = Infinity;
const OPPOSITE: Record<string, string> = {left: 'right', right: 'left', top: 'bottom', bottom: 'top'};
let control = 0, controlClean = 0; // the same boards with opposite sides: some of these must be clean, or the measure says nothing
for (const same of [true, false]) {
for (const width of [440, 720]) for (const b of boards) for (const from of ['a', 'b', 'c']) for (const to of ['a', 'b', 'c']) for (const side of ['left', 'right', 'top', 'bottom']) for (const route of ['straight', 'elbow']) {
  if (from === to) continue;
  const spec = {version: 1, title: 't', width, parts: [{type: 'board', areas: b.areas, ...(b.cols ? {cols: b.cols} : {}), gap: 40, rowGap: 40, nodes: ['a', 'b', 'c'].map(id => ({id, title: id})), links: [{from, to, fromSide: side, toSide: same ? side : OPPOSITE[side], route}]}]};
  try {
    const d = (await renderInBrowser(specToDiagram(spec as never), {measure: engine.measure})).laidOut as unknown as {connects: {points: P[]}[]; laidOut: (R & {id?: string})[]};
    const boxes = new Map<string, R>();
    JSON.stringify(d.laidOut, (_k, v) => { if (v && typeof v === 'object' && typeof v.id === 'string' && typeof v.w === 'number' && typeof v.x === 'number') boxes.set(v.id, v); return v; });
    const pts = (d.connects[0] as {points: P[]}).points;
    const hit = Math.max(inside(pts, boxes.get(from) as R), inside(pts, boxes.get(to) as R));
    if (!same) { control++; if (hit < 8) controlClean++; continue; }
    total++; least = Math.min(least, hit);
    if (hit < 8) { clean++; console.log('clean:', b.name, width, `${from}->${to}`, side, route, hit, JSON.stringify(pts)); }
  } catch (e) { if (threw++ < 3) console.log('threw:', b.name, width, (e as Error).message.slice(0, 200)); }
}
}
console.log({total, clean, threw, least, control, controlClean});
process.exit(0);
