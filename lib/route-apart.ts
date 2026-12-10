// Long arrows that run side by side (ADR 0016 D14). Two arrows with different tails and different heads whose runs lie within 4px of each other
// read as one line: the layout puts the turns of the long arrows (and the runs through the layers) on shared lines, one per gap or layer.
// This moves one run of one arrow across, a few px at a time, and keeps a move only when that leaves the arrow beside fewer others and makes nothing worse
// (crossings, bends, a box pierced, leaving the figure, an arrow's neighbouring runs too short). Pure: placed routes in, placed routes out.
import {bendsOf, crossingsWith, gainsRunPairs, runsTogether} from './polyline-metrics.ts';
import type {RoutedRuns} from './polyline-metrics.ts';
import type {Pt} from './graph-layout.ts';
import {must} from './must.ts';
import type {LayoutWorkBudget} from './layout-work-budget.ts';

export interface ApartEdge {from: string; to: string; self?: boolean; outer?: boolean}
export interface ApartIn {
  routes: ReadonlyMap<number, Pt[]>;
  edges: ReadonlyMap<number, ApartEdge>;
  /** The boxes of the placed figure by id. A move may not leave the area the boxes and routes already take. */
  rects: ReadonlyMap<string, {x0: number; x1: number; y0: number; y1: number}>;
  /** The shortest last run into the head of an arrow (by its key in `routes`): room for the arrowhead, and for an AND's arc (ADR 0070 D8). Default 22. */
  headRun?: (edge: number) => number;
  /** ADR 0070 D4 (U4c): a move may not add a pair of runs under this far apart, nor two runs on one line whose ends are under it apart (`runPairs`). Default: not asked. */
  sep?: number;
  /** ADR 0070 D7: the scale of the lines (a cause tree's own band on a canvas): `CLEAR`, `JOG` and the steps are multiplied by it. Default 1. */
  scale?: number;
  budget?: LayoutWorkBudget | undefined;
}

/** A moved run keeps this clear of every box that is not an end of its arrow (the pierce test then counts a run that comes nearer). */
const CLEAR0 = 6;
/** The shortest run left on either side of a moved one (a 6px jog reads as a kink); next to a port and next to an arrowhead the stub / the head's room. */
const JOG0 = 10;
const STEPS0 = [8, -8, 16, -16, 24, -24];

/** Arrows from one tail or into one head merge on purpose (the ones into an AND are D11-D13's): only arrows with no end in common are counted as beside. An AND's arrow may move, but never next to another arrow (`near`). */
const related = (a: ApartEdge, b: ApartEdge): boolean => a.from === b.from || a.to === b.to;

export function moveApart({routes, edges, rects, headRun, sep, scale = 1, budget}: ApartIn): Map<number, Pt[]> {
  const CLEAR = Math.round(CLEAR0 * scale), JOG = Math.round(JOG0 * scale), STEPS = STEPS0.map(d => Math.round(d * scale));
  const out = new Map(routes);
  const runCache = new WeakMap<Pt[], RoutedRuns>();
  /** Would route `t` instead of the one `out` holds (arrow `i`) lie against another route in a way `r` did not (`gainsRunPairs`)? */
  const gains = (i: number, t: Pt[], step: number): boolean => gainsRunPairs(out, new Map(out).set(i, t), step, runCache);
  const cache = new WeakMap<Pt[], {p: Pt; q: Pt}[]>(); // per call: the rendering core holds no module-level state
  const segs = (r: Pt[]): {p: Pt; q: Pt}[] => {
    let s = cache.get(r);
    if (!s) { s = []; for (let k = 1; k < r.length; k++) { const p = r[k - 1], q = r[k]; if (p && q) s.push({p, q}); } cache.set(r, s); }
    return s;
  };
  const movable = (i: number): boolean => { const e = edges.get(i); return e !== undefined && !e.self && !e.outer; };
  // Which arrows have a run along a given run: two runs lie along each other only when they go the same way under 4px apart (runsTogether), so each run is
  // filed under its across coordinate in 4px buckets and only the two buckets beside its own are looked at, not every run of every arrow (ADR 0053)
  const bucketOf = (x: {p: Pt; q: Pt}): string => x.p.y === x.q.y ? `h${Math.floor(x.p.y / 4)}` : `v${Math.floor(x.p.x / 4)}`;
  const filed = new Map<string, {j: number; s: {p: Pt; q: Pt}}[]>();
  const file = (j: number, r: Pt[], add: boolean): void => {
    for (const s of segs(r)) {
      const k = bucketOf(s), list = filed.get(k) ?? [];
      if (add) list.push({j, s}); else { const at = list.findIndex(e => e.j === j && e.s === s); if (at >= 0) list.splice(at, 1); }
      filed.set(k, list);
    }
  };
  for (const [j, r] of out) file(j, r, true);
  const along = (r: Pt[], skip: number): Set<number> => {
    const found = new Set<number>();
    for (const x of segs(r)) {
      const k = bucketOf(x), n = Number(k.slice(1)), kind = k[0];
      for (const b of [n - 1, n, n + 1]) for (const e of filed.get(`${kind}${b}`) ?? []) if (e.j !== skip && !found.has(e.j) && runsTogether(x, e.s)) found.add(e.j);
    }
    return found;
  };
  const beside = (i: number, r: Pt[]): number[] => {
    const ei = edges.get(i), hits = along(r, i), res: number[] = [];
    for (const [j] of out) if (ei && hits.has(j) && movable(j) && !related(ei, must(edges.get(j)))) res.push(j);
    return res;
  };
  /** How many other arrows (any: an outer return, a loop, one from the same tail or into the same head, an AND's) lie along this route. A move may not bring a new one beside it (swapping one for another does not count as fewer). */
  const near = (i: number, r: Pt[]): Set<number> => along(r, i);
  const pierces = (i: number, r: Pt[]): number => {
    const e = must(edges.get(i)); let n = 0;
    for (const [id, b] of rects) if (id !== e.from && id !== e.to && segs(r).some(({p, q}) => Math.min(p.x, q.x) < b.x1 + CLEAR && Math.max(p.x, q.x) > b.x0 - CLEAR && Math.min(p.y, q.y) < b.y1 + CLEAR && Math.max(p.y, q.y) > b.y0 - CLEAR)) n++;
    return n;
  };
  /** Does a run from `from` to `to` of `t` come nearer than CLEAR to a box that is not an end of the arrow, nearer than the same runs of `r` did (box by box)? */
  const crowds = (i: number, r: Pt[], t: Pt[], from: number, to: number): boolean => {
    const e = must(edges.get(i));
    const gap = (route: Pt[], b: {x0: number; x1: number; y0: number; y1: number}): number => {
      let g = Infinity;
      for (let m = from; m <= to; m++) { const p = route[m], q = route[m + 1]; if (!p || !q) continue; g = Math.min(g, Math.hypot(Math.max(b.x0 - Math.max(p.x, q.x), Math.min(p.x, q.x) - b.x1, 0), Math.max(b.y0 - Math.max(p.y, q.y), Math.min(p.y, q.y) - b.y1, 0))); }
      return g;
    };
    for (const [id, b] of rects) if (id !== e.from && id !== e.to) { const after = gap(t, b); if (after < CLEAR && after < gap(r, b)) return true; }
    return false;
  };
  const all = [...routes.values()].flat();
  const lo = {x: Math.min(...all.map(p => p.x), ...[...rects.values()].map(b => b.x0)), y: Math.min(...all.map(p => p.y), ...[...rects.values()].map(b => b.y0))};
  const hi = {x: Math.max(...all.map(p => p.x), ...[...rects.values()].map(b => b.x1)), y: Math.max(...all.map(p => p.y), ...[...rects.values()].map(b => b.y1))};
  const inside = (r: Pt[]): boolean => r.every(p => p.x >= lo.x && p.x <= hi.x && p.y >= lo.y && p.y <= hi.y);
  for (let round = 0; round < 3; round++) {
    let moved = false;
    for (const i of [...out.keys()]) {
      if (!movable(i)) continue;
      const r = out.get(i);
      if (!r || r.length < 4) continue;
      if (budget) budget.route((r.length - 1) * Math.ceil(Math.sqrt(out.size)));
      const now = beside(i, r);
      if (!now.length) continue;
      const rest = [...out].filter(([j]) => j !== i).map(([, p]) => p), baseX = crossingsWith(r, rest), baseP = pierces(i, r), baseN = near(i, r);
      let done = false;
      // an inner run only: the first and the last stay on their ports; each is tried across, the smallest step first
      for (let k = 1; k + 2 < r.length && !done; k++) {
        const pk = must(r[k]), qk = must(r[k + 1]); // k + 2 < r.length
        const vertical = pk.x === qk.x;
        if (!vertical && pk.y !== qk.y) continue;
        const s = {p: pk, q: qk};
        if (!now.some(j => segs(out.get(j) ?? []).some(y => runsTogether(s, y)))) continue;
        for (const d of STEPS) {
          const t = r.map(p => ({...p}));
          for (const m of [k, k + 1]) { const tm = must(t[m]); if (vertical) tm.x += d; else tm.y += d; }
          // the runs on both sides keep their direction and a length that still shows a turn (the last one room for the arrowhead)
          const c = vertical ? 'x' : 'y';
          const keeps = (m: number, min: number): boolean => { const r0 = must(r[m]), r1 = must(r[m + 1]), t0 = must(t[m]), t1 = must(t[m + 1]), before = r1[c] - r0[c], after = t1[c] - t0[c]; return before === 0 || (Math.sign(before) === Math.sign(after) && Math.abs(after) >= min); };
          if (!keeps(k - 1, JOG) || !keeps(k + 1, k + 2 === r.length - 1 ? headRun?.(i) ?? 22 : JOG)) continue;
          if (!inside(t) || pierces(i, t) > baseP || bendsOf(t) > bendsOf(r) || [...near(i, t)].some(j => !baseN.has(j)) || crossingsWith(t, rest) > baseX) continue;
          // the moved run and its neighbours may not come nearer to a box than CLEAR unless they were that near before (counting the boxes alone lets a run onto the outline of a box another run already passes)
          if (crowds(i, r, t, k - 1, k + 1)) continue;
          if (beside(i, t).length >= now.length) continue;
          if (sep !== undefined && gains(i, t, sep) && crossingsWith(t, rest) >= baseX) continue;
          file(i, r, false); file(i, t, true);
          out.set(i, t); done = moved = true;
          break;
        }
      }
    }
    if (!moved) break;
  }
  return out;
}
