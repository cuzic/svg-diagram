import type {LayoutWorkBudget} from './layout-work-budget.ts';
import {must} from './must.ts';
import {searchLayerRows, type RowSearchResult} from './layer-order-search.ts';
// Pure graph layout for the diagram parts that place themselves: org charts and trees (layoutTree), mind maps (layoutBalanced),
// state machines and flows (layoutLayered). No bands, fonts or SVG here: sizes in, rectangles and edge polylines out, so each
// part measures its own boxes, calls one of these, and draws the result. Deterministic: the same input is the same output,
// ties are broken by input order.

export interface Size {w: number; h: number}
export interface Placed extends Size {x: number; y: number}
export interface Pt {x: number; y: number}
export type Dir = 'down' | 'right';

export interface TreeNode {id: string; size: Size; children?: TreeNode[]}
export interface TreeOpts {dir?: Dir; /** space between siblings */ gap?: number; /** space between a level and the next */ levelGap?: number}
/** A `{` brace gathering the children of one parent (map-layouts.ts): its spine at x from y1 to y2, the tip at (tipX, ymid) pointing at the parent. */
export interface Brace {x: number; y1: number; y2: number; ymid: number; tipX: number; side: 'right' | 'left'; /** The id of the parent whose children it gathers (ADR 0054: it is in that parent's branch). */ of?: string}
export interface TreeLayout {
  nodes: Map<string, Placed>;
  /** parent -> child polylines (centre to centre, elbow at the half-way level); `curve`: drawn as a smooth S along that axis; `bold`: a spine */
  edges: {from: string; to: string; points: Pt[]; curve?: 'x' | 'y'; bold?: boolean}[];
  braces?: Brace[];
  w: number;
  h: number;
}

const GAP = 24, LEVEL_GAP = 40;

const dupCheck = (seen: Set<string>, id: string): void => {
  if (seen.has(id)) throw new Error(`graph layout: duplicate node id "${id}"`);
  seen.add(id);
};

/**
 * A tidy tree. Levels are aligned (every node of a level starts at the same depth offset), a parent is centred over its
 * children, and a subtree never overlaps its sibling. Not the most compact tree (no contour packing) but never overlaps and
 * reads as an org chart.
 */
export function layoutTree(root: TreeNode, opts: TreeOpts = {}): TreeLayout {
  const dir = opts.dir ?? 'down', gap = opts.gap ?? GAP, levelGap = opts.levelGap ?? LEVEL_GAP;
  // across = the axis siblings spread on, along = the axis levels grow on
  const across = (s: Size): number => dir === 'down' ? s.w : s.h, along = (s: Size): number => dir === 'down' ? s.h : s.w;
  const seen = new Set<string>(), levelDepth: number[] = [];
  const span = new Map<TreeNode, number>();
  const measure = (n: TreeNode, level: number): number => {
    dupCheck(seen, n.id);
    levelDepth[level] = Math.max(levelDepth[level] ?? 0, along(n.size));
    const kids = n.children ?? [];
    const kidsSpan = kids.reduce((s, k, i) => s + measure(k, level + 1) + (i ? gap : 0), 0);
    const mine = Math.max(across(n.size), kidsSpan);
    span.set(n, mine);
    return mine;
  };
  measure(root, 0);
  const levelAt: number[] = [];
  levelDepth.reduce((at, d, i) => (levelAt[i] = at, at + d + levelGap), 0);
  const centres = new Map<string, number>(), levels = new Map<string, number>();
  const place = (n: TreeNode, from: number, level: number): void => {
    const mine = must(span.get(n)), kids = n.children ?? [];
    centres.set(n.id, from + mine / 2);
    levels.set(n.id, level);
    const kidsSpan = kids.reduce((s, k, i) => s + must(span.get(k)) + (i ? gap : 0), 0);
    let at = from + (mine - kidsSpan) / 2;
    for (const k of kids) { place(k, at, level + 1); at += must(span.get(k)) + gap; }
  };
  place(root, 0, 0);
  const nodes = new Map<string, Placed>();
  const index = (n: TreeNode): void => {
    const c = must(centres.get(n.id)), l = must(levels.get(n.id));
    nodes.set(n.id, dir === 'down' ? {x: c - n.size.w / 2, y: must(levelAt[l]), ...n.size} : {x: must(levelAt[l]), y: c - n.size.h / 2, ...n.size});
    for (const k of n.children ?? []) index(k);
  };
  index(root);
  const edges: TreeLayout['edges'] = [];
  const link = (n: TreeNode): void => {
    const p = must(nodes.get(n.id));
    for (const k of n.children ?? []) {
      const q = must(nodes.get(k.id));
      const [a, b] = dir === 'down' ? [{x: p.x + p.w / 2, y: p.y + p.h}, {x: q.x + q.w / 2, y: q.y}] : [{x: p.x + p.w, y: p.y + p.h / 2}, {x: q.x, y: q.y + q.h / 2}];
      const mid = dir === 'down' ? (a.y + b.y) / 2 : (a.x + b.x) / 2;
      edges.push({from: n.id, to: k.id, points: dir === 'down' ? [a, {x: a.x, y: mid}, {x: b.x, y: mid}, b] : [a, {x: mid, y: a.y}, {x: mid, y: b.y}, b]});
      link(k);
    }
  };
  link(root);
  const total = must(span.get(root)), depth = must(levelAt[levelAt.length - 1]) + must(levelDepth[levelDepth.length - 1]);
  return {nodes, edges, w: dir === 'down' ? total : depth, h: dir === 'down' ? depth : total};
}

/**
 * A mind map: the root in the middle, its children split into a right and a left half (balanced by height, input order kept
 * inside each half), each half a tree growing outward. `sides` pins a child to a side.
 */
export function layoutBalanced(root: TreeNode, opts: Omit<TreeOpts, 'dir'> & {sides?: Record<string, 'left' | 'right'>} = {}): TreeLayout {
  const levelGap = opts.levelGap ?? LEVEL_GAP, gap = opts.gap ?? GAP;
  const kids = root.children ?? [];
  const heightOf = (k: TreeNode): number => layoutTree(k, {dir: 'right', gap, levelGap}).h;
  const heights = kids.map(heightOf);
  const side: ('left' | 'right')[] = kids.map(k => opts.sides?.[k.id] ?? 'right');
  const load = {left: 0, right: 0};
  kids.forEach((k, i) => { if (opts.sides?.[k.id]) load[must(side[i])] += must(heights[i]); });
  // unpinned children: in the order written, the first half of what is left (by height) goes right, the rest left; each side reads top to bottom
  const free = kids.map((_, i) => i).filter(i => !opts.sides?.[must(kids[i]).id]);
  const freeTotal = free.reduce((s, i) => s + must(heights[i]), 0);
  let acc = 0;
  for (const i of free) {
    const mid = acc + must(heights[i]) / 2;
    side[i] = load.right + mid <= (load.left + load.right + freeTotal) / 2 ? 'right' : 'left';
    acc += must(heights[i]);
  }
  const half = (which: 'left' | 'right'): TreeLayout | null => {
    const ks = kids.filter((_, i) => side[i] === which);
    return ks.length ? layoutTree({id: `${root.id}\u0000${which}`, size: {w: 0, h: 0}, children: ks}, {dir: 'right', gap, levelGap}) : null;
  };
  const right = half('right'), left = half('left');
  const rightW = right ? right.w - levelGap : 0, leftW = left ? left.w - levelGap : 0; // a half's own root (0 wide) plus a gap leads each half
  const H = Math.max(right?.h ?? 0, left?.h ?? 0, root.size.h);
  const rootX = leftW + (left ? levelGap : 0);
  const nodes = new Map<string, Placed>(), edges: TreeLayout['edges'] = [];
  const seen = new Set<string>([root.id]);
  nodes.set(root.id, {x: rootX, y: (H - root.size.h) / 2, ...root.size});
  const rootP = must(nodes.get(root.id));
  const take = (t: TreeLayout | null, which: 'left' | 'right'): void => {
    if (!t) return;
    const ghost = `${root.id}\u0000${which}`, dy = (H - t.h) / 2;
    const shiftX = which === 'right' ? rootX + root.size.w : 0;
    for (const [id, p] of t.nodes) {
      if (id === ghost) continue;
      dupCheck(seen, id);
      // the left half is mirrored: its depth runs from the root outward to the left
      nodes.set(id, {...p, x: which === 'right' ? p.x + shiftX : t.w - p.x - p.w, y: p.y + dy});
    }
    const rootEdge = (to: string): Pt[] => {
      const q = must(nodes.get(to));
      const a = {x: which === 'right' ? rootP.x + rootP.w : rootP.x, y: rootP.y + rootP.h / 2}, b = {x: which === 'right' ? q.x : q.x + q.w, y: q.y + q.h / 2};
      const m = (a.x + b.x) / 2;
      return [a, {x: m, y: a.y}, {x: m, y: b.y}, b];
    };
    for (const e of t.edges) {
      if (e.from === ghost) { edges.push({from: root.id, to: e.to, points: rootEdge(e.to)}); continue; }
      const pts = e.points.map(p => ({x: which === 'right' ? p.x + shiftX : t.w - p.x, y: p.y + dy}));
      edges.push({from: e.from, to: e.to, points: pts});
    }
  };
  take(right, 'right');
  take(left, 'left');
  return {nodes, edges, w: leftW + (left ? levelGap : 0) + root.size.w + (right ? levelGap : 0) + rightW, h: H};
}

// ---- layered (Sugiyama-lite): state machines, flows ----

export interface LayeredNode {id: string; size: Size}
export interface LayeredEdge {from: string; to: string}
export interface LayeredOpts {
  budget?: LayoutWorkBudget | undefined;
  dir?: Dir; gap?: number; levelGap?: number; /** crossing-reduction sweeps (default 4) */ sweeps?: number;
  /** @internal The gap needed by the first placement. Reuse its rows and across-axis positions when it changes. */
  regap?: (lay: LayeredLayout) => number;
  /** Pull a node that only has edges going out (no edge into it, not a `start`) down to just before its nearest target, so its edges stop being long (default false: the longest-path layer, layer 0). */
  tighten?: boolean;
  /** ALAP (ADR 0019 D1): every node of the input side (no edge into it, or only edges from other such nodes) moves down to just before its nearest target, in turn from the targets back,
   *  so a chain of inputs (obstacle → action → goal) is short too. `keep` ids stay on their longest-path layer (and so do `start` nodes). Layers only grow; the cycle breaking is not changed. Default: off. */
  alap?: {keep: readonly string[]};
  /** Keep the order with the fewest crossings seen in the sweeps, then swap neighbours in a layer while that cuts crossings (default false: the order the last sweep left). */
  transpose?: boolean;
  /** How the across coordinates are found: 'relax' (default: centre each layer, then pull toward the neighbours) or 'bk' (Brandes-Köpf: long edges and chains come out straight). */
  coord?: 'relax' | 'bk';
  /**
   * Returns (reversed edges) that skip two layers or more run in a lane outside the figure instead of through dummies: `which` is 'all'
   * of them or only the `declared` ones (`back`). The first lane is `gap` beyond the boxes on the far across side, the next ones `step` further out,
   * the longest return outermost. Such an edge comes out with `outer` set and four points (its two centres and two points on its lane); the router draws it.
   */
  outer?: {
    which?: 'all' | 'declared'; gap: number; step: number; /** which side of the figure a return's lane is on: 'far' (default) past the boxes on the high across side, 'near' on the side its two ends are nearer to (fewer arrows to cross on the way to the lane), 'low' all of them on the low across side */ side?: 'far' | 'near' | 'low';
    /** ADR 0123 D3.1: edges (by input index) that run in an outer lane whatever the layers they skip and their direction (`route: 'outer'`). */
    pick?: ReadonlySet<number>;
    /** ADR 0123 D3.1: edges that stay inside even when `which` takes them (`route: 'inline'`). */
    keep?: ReadonlySet<number>;
    /** ADR 0123 D2: the side of each outer edge's lane, by its index and whether the layering reversed it (in place of `side`). */
    sideOf?: (index: number, reversed: boolean) => 'low' | 'high';
    /** ADR 0123 D3.4: the room from an outer edge's lane to the next lane out (default `step`). */
    stepAfter?: (index: number) => number;
    /** ADR 0123 D3.4/D3.8: the room past the outermost lane of a side (its label), by that lane's edge. Default 2. */
    roomAfter?: (index: number) => number;
    /** ADR 0123 D3.6: added before the first lane of a side (a self-loop and its label sit between the boxes and the lanes). */
    extraGap?: {low?: number; high?: number};
  };
  /**
   * The most a row may take on the across axis (ADR 0010 D7). A layer whose nodes (and the dummies of the arrows passing through it) add up to more is cut,
   * in input order, into rows, and each row is a layer of its own (the later layers move down one number per row), so the corridors between layers still
   * hold. A layer that fits is not touched; without `fold` nothing is added to the layering. `folded` in the result lists the layers that were cut.
   */
  fold?: number;
  /** Stop once the order of each layer is found, and return only how many links cross between the layers (`orderCrossings`): a search ranks orders with it (ADR 0053). */
  orderOnly?: boolean;
  /**
   * ADR 0075 (a cause tree's search for the order of the rows): once the sweeps have ordered the rows, search a better order and leave it in `result` (the first call that has no `result` yet; the layout itself is not changed).
   * `andTo` are the AND effects (their links weigh more). Not with `orderOnly`.
   */
  rowSearch?: {andTo: ReadonlySet<string>; result?: RowSearchResult; budget?: LayoutWorkBudget; onSearch?: () => void};
  /**
   * ADR 0075: put these rows in place of the sweeps' order. They are taken only when they hold the same nodes and dummies in every layer; `took` says whether this call took them (a call that does not, lays out the sweeps' order).
   * Not with `orderOnly`.
   */
  forceRows?: {rows: readonly (readonly string[])[]; took?: boolean};
}
export interface LayeredEdgeOut {from: string; to: string; /** index of this edge in the input list */ index: number; /** centre to centre, through the layers it skips; reversed edges are drawn from `from` anyway */ points: Pt[]; reversed: boolean; self: boolean; /** runs in an outer lane (see LayeredOpts.outer) */ outer?: true}
export interface LayeredLayout {/** Only with `orderOnly`: the links that cross between the layers once they are ordered. */ orderCrossings?: number; nodes: Map<string, Placed>; edges: LayeredEdgeOut[]; /** layer index of each node (0 = first) */ layers: Map<string, number>; w: number; h: number; /** only with `fold`, when a layer was cut: its number before the cut (from 0) and the rows it became */ folded?: {layer: number; rows: number}[]}

/**
 * Which edges (by index in `edges`) a layering reverses to be acyclic. The `declared` ones (a return the author named, `back: true`)
 * are reversed first and the DFS only runs over the rest, so the layers no longer depend on the order the nodes are written in; with
 * none declared it is the plain DFS (from `start`, then the nodes in input order; an edge to a node on the stack is reversed).
 * A declared edge must close a cycle through the other edges, and one cycle takes one declared edge: otherwise it throws.
 */
export function breakCycles(nodes: readonly {id: string}[], edges: readonly LayeredEdge[], declared: readonly number[] = [], start: readonly string[] = []): Set<number> {
  const decl = new Set<number>();
  for (const i of declared) {
    if (!Number.isInteger(i) || i < 0 || i >= edges.length) throw new Error(`graph layout: back edge index ${i} is not one of the ${edges.length} edges`);
    const e = must(edges[i]);
    if (e.from !== e.to) decl.add(i);
  }
  const edge = (i: number): LayeredEdge => must(edges[i]); // i is one of the declared indices, bounds-checked above
  const name = (i: number): string => `${edge(i).from} -> ${edge(i).to}`;
  const rest = new Map<string, string[]>(nodes.map(n => [n.id, []]));
  edges.forEach((e, i) => { if (e.from !== e.to && !decl.has(i)) rest.get(e.from)?.push(e.to); });
  const reach = (from: string, to: string, avoid: ReadonlySet<string> = new Set()): boolean => {
    const seen = new Set<string>([from]), todo = [from];
    while (todo.length) {
      const u = must(todo.pop());
      if (u === to) return true;
      for (const v of rest.get(u) ?? []) if (!seen.has(v) && !avoid.has(v)) { seen.add(v); todo.push(v); }
    }
    return false;
  };
  const list = [...decl];
  // two declared edges on one simple cycle: two vertex-disjoint ways d1.to => d2.from and d2.to => d1.from (search capped: a huge graph is not refused for it)
  let budget = 20000;
  const twoOnOneCycle = (d1: number, d2: number): boolean => {
    const e1 = edge(d1), e2 = edge(d2), goal = e2.from, onPath = new Set<string>();
    const walk = (u: string): boolean => {
      if (--budget < 0) return false;
      onPath.add(u);
      let found = false;
      if (u === goal) found = reach(e2.to, e1.from, onPath) && !onPath.has(e2.to);
      else for (const v of rest.get(u) ?? []) if (!onPath.has(v) && walk(v)) { found = true; break; }
      onPath.delete(u);
      return found;
    };
    return walk(e1.to);
  };
  for (const [i, d1] of list.entries()) for (const d2 of list.slice(i + 1)) {
    if (twoOnOneCycle(d1, d2)) throw new Error(`graph layout: back edges ${name(d1)} and ${name(d2)} are on one cycle. One back edge cuts a cycle: keep back on the one edge that is the return in meaning`);
  }
  for (const d of list) {
    const e = edge(d);
    if (!reach(e.to, e.from)) throw new Error(`graph layout: back edge ${name(d)} closes no cycle: there is no way from ${e.to} back to ${e.from} along the other edges. Mark only the edge that returns to the start of a loop`);
  }
  const state = new Map<string, 0 | 1 | 2>(), backPairs = new Set<string>();
  const dfs = (u: string): void => {
    state.set(u, 1);
    for (const v of must(rest.get(u))) {
      if (state.get(v) === 1) backPairs.add(`${u}\u0000${v}`);
      else if (!state.get(v)) dfs(v);
    }
    state.set(u, 2);
  };
  const known = new Set(nodes.map(n => n.id));
  for (const s of [...start.filter(s => known.has(s)), ...nodes.map(n => n.id)]) if (!state.get(s)) dfs(s);
  const out = new Set<number>(decl);
  edges.forEach((e, i) => { if (e.from !== e.to && !decl.has(i) && backPairs.has(`${e.from}\u0000${e.to}`)) out.add(i); });
  return out;
}

/**
 * Brandes-Köpf coordinates for one connected component: rows of slot ids in order, `succ` / `pred` the links to the next / previous
 * row. Four alignments (each long edge or chain lined up with its median neighbour, long edges between dummies first), each packed
 * to the left or to the right, then the average of the two middle values per node. Returns the centre of each slot across the rows
 * (any origin; the caller sets the range down).
 */
function brandesKoepf(rows: string[][], succ: Map<string, string[]>, pred: Map<string, string[]>, width: (id: string) => number, gap: number, dummy: (id: string) => boolean): Map<string, number> {
  const ids = rows.flat(), layouts: Map<string, number>[] = [];
  for (const up of [false, true]) for (const right of [false, true]) {
    const view = (up ? [...rows].reverse() : rows).map(r => right ? [...r].reverse() : r);
    const prev = up ? succ : pred; // the neighbours in the row before, in this view
    const pos = new Map<string, number>(), rowOf = new Map<string, string[]>();
    for (const r of view) r.forEach((id, i) => { pos.set(id, i); rowOf.set(id, r); });
    const before = (v: string): string[] => must(prev.get(v)).toSorted((a, b) => must(pos.get(a)) - must(pos.get(b)));
    // 1. a segment that crosses an inner one (dummy to dummy) never gets aligned
    const conflict = new Set<string>();
    for (let i = 0; i + 1 < view.length; i++) {
      const high = must(view[i]), low = must(view[i + 1]); // i + 1 < view.length
      let k0 = 0, l = 0;
      for (let l1 = 0; l1 < low.length; l1++) {
        const lowId = must(low[l1]);
        const inner = dummy(lowId) ? must(prev.get(lowId)).find(dummy) : undefined;
        if (l1 === low.length - 1 || inner !== undefined) {
          const k1 = inner !== undefined ? must(pos.get(inner)) : high.length - 1;
          for (; l <= l1; l++) { const lid = must(low[l]); for (const u of must(prev.get(lid))) { const k = must(pos.get(u)); if (k < k0 || k > k1) conflict.add(`${u}\u0000${lid}`); } }
          k0 = k1;
        }
      }
    }
    // 2. vertical alignment with a median neighbour
    const root = new Map(ids.map(id => [id, id])), align = new Map(ids.map(id => [id, id]));
    for (const r of view.slice(1)) {
      let last = -1;
      for (const v of r) {
        const ns = before(v), d = ns.length;
        if (!d) continue;
        for (const m of d % 2 ? [must(ns[(d - 1) / 2])] : [must(ns[d / 2 - 1]), must(ns[d / 2])]) {
          if (align.get(v) === v && !conflict.has(`${m}\u0000${v}`) && last < must(pos.get(m))) {
            align.set(m, v); root.set(v, must(root.get(m))); align.set(v, must(root.get(v))); last = must(pos.get(m));
          }
        }
      }
    }
    // 3. horizontal compaction of the blocks (a block is a chain of aligned slots: one x)
    const sink = new Map(ids.map(id => [id, id])), shift = new Map(ids.map(id => [id, Infinity])), x = new Map<string, number>();
    const placeBlock = (v: string): void => {
      if (x.has(v)) return;
      x.set(v, 0);
      let w = v;
      do {
        const i = must(pos.get(w));
        if (i > 0) {
          const p = must(must(rowOf.get(w))[i - 1]), u = must(root.get(p)), d = (width(p) + width(w)) / 2 + gap;
          placeBlock(u);
          if (sink.get(v) === v) sink.set(v, must(sink.get(u)));
          if (sink.get(v) !== sink.get(u)) shift.set(must(sink.get(u)), Math.min(must(shift.get(must(sink.get(u)))), must(x.get(v)) - must(x.get(u)) - d));
          else x.set(v, Math.max(must(x.get(v)), must(x.get(u)) + d));
        }
        w = must(align.get(w));
      } while (w !== v);
    };
    for (const id of ids) if (root.get(id) === id) placeBlock(id);
    const out = new Map<string, number>();
    for (const id of ids) {
      const rt = must(root.get(id)), sh = must(shift.get(must(sink.get(rt))));
      out.set(id, (must(x.get(rt)) + (sh < Infinity ? sh : 0)) * (right ? -1 : 1));
    }
    layouts.push(out);
  }
  // line the four up on the narrowest (the left ones by their left end, the right ones by their right end), then take the middle two
  const lo = (m: Map<string, number>): number => Math.min(...ids.map(id => must(m.get(id)) - width(id) / 2)), hi = (m: Map<string, number>): number => Math.max(...ids.map(id => must(m.get(id)) + width(id) / 2));
  const narrow = layouts.reduce((a, b) => hi(b) - lo(b) < hi(a) - lo(a) ? b : a);
  const aligned = layouts.map((m, k) => { const d = k % 2 === 0 ? lo(narrow) - lo(m) : hi(narrow) - hi(m); return new Map(ids.map(id => [id, must(m.get(id)) + d] as const)); });
  const result = new Map<string, number>();
  for (const id of ids) { const v = aligned.map(m => must(m.get(id))).sort((a, b) => a - b); result.set(id, (must(v[1]) + must(v[2])) / 2); }
  // averaging can leave two neighbours closer than they may be: push them apart, left to right
  for (const r of rows) for (let i = 1; i < r.length; i++) { const cur = must(r[i]), prv = must(r[i - 1]); result.set(cur, Math.max(must(result.get(cur)), must(result.get(prv)) + (width(prv) + width(cur)) / 2 + gap)); }
  return result;
}

/** @internal Count links in opposite order between consecutive rows, using scratch space shared across calls. */
export function crossingsAt(row: readonly string[], succ: ReadonlyMap<string, readonly string[]>, pos: ReadonlyMap<string, number>, seen: number[]): number {
  let n = 0, crossings = 0;
  for (const u of row) {
    const end = n; // Links from the same source cannot cross.
    for (const v of must(succ.get(u))) {
      const target = must(pos.get(v));
      for (let i = 0; i < end; i++) if ((seen[i] as number) > target) crossings++;
      seen[n++] = target;
    }
  }
  return crossings;
}

/** How many links cross between the layers when the nodes are written in this order: the ordering of layoutLayered and nothing after it, so a search can rank orders without laying each one out. */
export function orderCrossings(nodes: LayeredNode[], edges: LayeredEdge[], opts: LayeredOpts & {start?: string[]; back?: readonly number[]} = {}): number {
  return layoutLayered(nodes, edges, {...opts, orderOnly: true}).orderCrossings ?? 0;
}

/**
 * Layers by longest path after breaking cycles (a DFS back edge is reversed for layering, and drawn from its real tail).
 * Nodes keep input order inside a layer until barycentre sweeps cut crossings; an edge that skips layers goes through a
 * dummy slot per layer so it does not run over the nodes in between. `start` ids (the entry states) are pinned to layer 0.
 */
export function layoutLayered(nodes: LayeredNode[], edges: LayeredEdge[], opts: LayeredOpts & {start?: string[]; back?: readonly number[]} = {}): LayeredLayout {
  opts.budget?.place(nodes.length, edges.length);
  const dir = opts.dir ?? 'right', gap = opts.gap ?? GAP, levelGap = opts.levelGap ?? LEVEL_GAP * 1.5, sweeps = opts.sweeps ?? 4;
  const ids = new Set<string>();
  for (const n of nodes) dupCheck(ids, n.id);
  for (const e of edges) for (const id of [e.from, e.to]) if (!ids.has(id)) throw new Error(`graph layout: edge ${e.from} -> ${e.to} names unknown node "${id}"`);
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  const across = (s: Size): number => dir === 'down' ? s.w : s.h, along = (s: Size): number => dir === 'down' ? s.h : s.w;

  // 1. break cycles: edges declared as returns first, then a DFS (from the start nodes, then the rest in input order) over the others
  const reversedAt = breakCycles(nodes, edges, opts.back ?? [], opts.start);
  const starts = (opts.start ?? []).filter(s => ids.has(s));
  const dag = edges.map((e, index) => ({e, index})).filter(({e}) => e.from !== e.to).map(({e, index}) => reversedAt.has(index) ? {a: e.to, b: e.from, e, index, rev: true} : {a: e.from, b: e.to, e, index, rev: false});

  // 2. longest-path layering (a start node stays on layer 0)
  const layer = new Map<string, number>(), preds = new Map<string, string[]>(nodes.map(n => [n.id, []]));
  for (const d of dag) must(preds.get(d.b)).push(d.a);
  const depth = (u: string, trail: Set<string>): number => {
    if (layer.has(u)) return must(layer.get(u));
    if (starts.includes(u) && !must(preds.get(u)).length) { layer.set(u, 0); return 0; } // a start with an edge into it is placed by that edge
    if (trail.has(u)) return 0;
    trail.add(u);
    const l = must(preds.get(u)).reduce((m, p) => Math.max(m, depth(p, trail) + 1), 0);
    trail.delete(u);
    layer.set(u, l);
    return l;
  };
  for (const n of nodes) depth(n.id, new Set());
  if (opts.tighten) {
    // a node with edges only going out moves up to its nearest target - 1 (one pass: a mover has no edge into it, so no layer it reads moves)
    const nearest = new Map<string, number>();
    for (const d of dag) nearest.set(d.a, Math.min(nearest.get(d.a) ?? Infinity, must(layer.get(d.b))));
    for (const [u, l] of nearest) if (!must(preds.get(u)).length && !starts.includes(u) && l - 1 > must(layer.get(u))) layer.set(u, l - 1);
  }
  if (opts.alap) {
    const keep = new Set([...opts.alap.keep, ...starts]), movers = new Set<string>(), succs = new Map<string, string[]>(nodes.map(n => [n.id, []]));
    for (const d of dag) must(succs.get(d.a)).push(d.b);
    // the input side, from the first layer on (a node's predecessors lie on lower layers): all of a node's in-edges come from the input side
    const byLayer = [...layer.keys()].sort((p, q) => must(layer.get(p)) - must(layer.get(q)));
    for (const u of byLayer) if (!keep.has(u) && must(preds.get(u)).every(p => movers.has(p))) movers.add(u);
    // then from the last layer back, so a mover's targets (movers too) have already moved
    for (const u of byLayer.toReversed()) {
      const ts = must(succs.get(u));
      if (!movers.has(u) || !ts.length) continue;
      const l = Math.min(...ts.map(t => must(layer.get(t)))) - 1;
      if (l > must(layer.get(u))) layer.set(u, l);
    }
  }

  // an edge that runs in an outer lane (no dummies): a return two layers or more long that `which` takes, or one `pick` names (ADR 0123 D3.1); `keep` stays inside
  const declaredSet = new Set(opts.back ?? []);
  const outerEdge = (d: typeof dag[number]): boolean => {
    const o = opts.outer;
    if (!o || o.keep?.has(d.index)) return false;
    return !!o.pick?.has(d.index) || (d.rev && Math.abs(must(layer.get(d.b)) - must(layer.get(d.a))) >= 2 && (o.which === 'all' || (o.which === 'declared' && declaredSet.has(d.index))));
  };
  // 2b. fold: a layer wider than `fold` becomes rows, each its own layer (ADR 0010 D7). The order is not known yet, so the nodes go to the rows in input order.
  const folded = opts.fold === undefined ? [] : foldLayers();
  function foldLayers(): {layer: number; rows: number}[] {
    const limit = must(opts.fold), nOld = Math.max(0, ...layer.values()) + 1;
    const through = dag.filter(d => must(layer.get(d.a)) !== must(layer.get(d.b)) && !outerEdge(d)); // the edges that get dummies
    const skips = Array.from({length: nOld}, () => 0); // dummies of the arrows that pass over a whole layer: in every row of it
    const inOf = new Map<string, number>(), outOf = new Map<string, number>(); // edges that begin / end at a node and go to another layer
    for (const d of through) {
      for (let l = must(layer.get(d.a)) + 1; l < must(layer.get(d.b)); l++) skips[l] = must(skips[l]) + 1;
      outOf.set(d.a, (outOf.get(d.a) ?? 0) + 1); inOf.set(d.b, (inOf.get(d.b) ?? 0) + 1);
    }
    const members = Array.from({length: nOld}, () => [] as LayeredNode[]);
    for (const n of nodes) must(members[must(layer.get(n.id))]).push(n);
    const used = (ns: LayeredNode[], dummies: number): number => ns.reduce((t, n) => t + across(n.size), 0) + gap * (Math.max(0, ns.length - 1) + dummies);
    const rowsOf: LayeredNode[][][] = [];
    const cut: {layer: number; rows: number}[] = [];
    members.forEach((ns, l) => {
      const skip = skips[l] ?? 0;
      if (ns.length < 2 || used(ns, skip) <= limit) { rowsOf.push([ns]); return; }
      // The dummies of a row depend on the cut: an arrow into a node of a later row passes the rows before it, an arrow out of a node of an earlier row the rows after it.
      // So the cut is made, the dummies counted, and made again with those counted, until every row fits (the counts only grow).
      let extra: number[] = [], rows: LayeredNode[][] = [];
      for (let round = 0; round <= ns.length * 2; round++) {
        rows = [[]];
        for (const n of ns) {
          const cur = must(rows[rows.length - 1]);
          if (cur.length && used([...cur, n], skip + (extra[rows.length - 1] ?? 0)) > limit) rows.push([n]); else cur.push(n);
        }
        const counted = rows.map(() => 0);
        rows.forEach((r, k) => { for (const n of r) { for (let j = 0; j < k; j++) counted[j] = (counted[j] ?? 0) + (inOf.get(n.id) ?? 0); for (let j = k + 1; j < rows.length; j++) counted[j] = (counted[j] ?? 0) + (outOf.get(n.id) ?? 0); } });
        if (rows.every((r, k) => r.length < 2 || used(r, skip + (counted[k] ?? 0)) <= limit)) break;
        extra = counted.map((c, k) => Math.max(c, extra[k] ?? 0));
      }
      rowsOf.push(rows);
      cut.push({layer: l, rows: rows.length});
    });
    if (!cut.length) return cut;
    let base = 0;
    rowsOf.forEach(rows => { rows.forEach((r, k) => { for (const n of r) layer.set(n.id, base + k); }); base += rows.length; });
    return cut;
  }

  // 3. dummies for edges that skip layers
  interface Slot {id: string; real: boolean; size: Size; layer: number}
  const slots = new Map<string, Slot>(nodes.map(n => [n.id, {id: n.id, real: true, size: n.size, layer: must(layer.get(n.id))}]));
  const chains: {e: LayeredEdge; index: number; ids: string[]; rev: boolean; outer?: true}[] = [];
  const succ = new Map<string, string[]>(), pred = new Map<string, string[]>();
  for (const s of slots.keys()) { succ.set(s, []); pred.set(s, []); }
  const link = (a: string, b: string): void => { must(succ.get(a)).push(b); must(pred.get(b)).push(a); };
  dag.forEach((d, i) => {
    const la = must(layer.get(d.a)), lb = must(layer.get(d.b));
    const chain = [d.a];
    // longest-path layering puts the head of every edge below its tail, so ends on one layer cannot happen; kept straight if it ever does
    const to = d.b, step = lb >= la ? 1 : -1;
    if (la === lb) { chain.push(d.b); chains.push({e: d.e, index: d.index, ids: chain, rev: d.rev}); return; }
    // a return two layers or more long that runs outside the figure: no dummies, so it neither crosses the layers it skips nor widens them
    if (outerEdge(d)) { chains.push({e: d.e, index: d.index, ids: [d.a, d.b], rev: d.rev, outer: true}); return; }
    for (let l = la + step; l !== lb; l += step) {
      const id = `\u0000d${i}.${l}`;
      slots.set(id, {id, real: false, size: {w: 1, h: 1}, layer: l});
      succ.set(id, []); pred.set(id, []);
      chain.push(id);
    }
    chain.push(to);
    chains.push({e: d.e, index: d.index, ids: chain, rev: d.rev});
    // links always run from the lower layer to the higher one
    const asc = la < lb ? chain : chain.toReversed();
    for (let k = 0; k + 1 < asc.length; k++) link(must(asc[k]), must(asc[k + 1]));
  });

  const nLayers = Math.max(0, ...[...slots.values()].map(s => s.layer)) + 1;
  const rank = (id: string): number => id.startsWith('\u0000') ? 1e6 + (order.get(id) ?? 0) : order.get(id) ?? 0;
  // connected components of the slot graph, numbered by the earliest node written: with coord 'bk' each stays together in a row and is placed on its own (D8)
  const parent = new Map<string, string>([...slots.keys()].map(k => [k, k]));
  const find = (a: string): string => { while (parent.get(a) !== a) { parent.set(a, must(parent.get(must(parent.get(a))))); a = must(parent.get(a)); } return a; };
  for (const [a, bs] of succ) for (const b of bs) parent.set(find(a), find(b));
  const byRank = [...slots.values()].sort((p, q) => rank(p.id) - rank(q.id) || (p.id < q.id ? -1 : 1));
  const compIdx = new Map<string, number>(), compOfRoot = new Map<string, number>();
  for (const sl of byRank) { const r = opts.coord === 'bk' ? find(sl.id) : ''; // the plain layout keeps one component: its sweeps and its settling are as they were
     if (!compOfRoot.has(r)) compOfRoot.set(r, compOfRoot.size); compIdx.set(sl.id, must(compOfRoot.get(r))); }
  const nComp = compOfRoot.size;
  const rows: string[][] = Array.from({length: nLayers}, () => []);
  const rowAt = (l: number): string[] => must(rows[l]); // l < nLayers at every call
  for (const sl of byRank.toSorted((p, q) => must(compIdx.get(p.id)) - must(compIdx.get(q.id)))) rowAt(sl.layer).push(sl.id); // stable: input order inside a component

  // 4. barycentre sweeps, down then up, keeping the order of nodes with no neighbour
  const pos = new Map<string, number>();
  const reindex = (): void => rows.forEach(r => r.forEach((id, i) => pos.set(id, i)));
  reindex();
  const sortBy = (r: string[], nb: Map<string, string[]>): void => {
    const key = new Map(r.map((id, i) => {
      const ns = must(nb.get(id));
      return [id, ns.length ? ns.reduce((s, n) => s + must(pos.get(n)), 0) / ns.length : i] as const;
    }));
    r.sort((a, b) => must(compIdx.get(a)) - must(compIdx.get(b)) || must(key.get(a)) - must(key.get(b)) || must(pos.get(a)) - must(pos.get(b)));
    r.forEach((id, i) => pos.set(id, i));
  };
  const seen: number[] = [];
  const crossings = (l: number): number => crossingsAt(rowAt(l), succ, pos, seen);
  const allCrossings = (): number => { let c = 0; for (let l = 0; l + 1 < nLayers; l++) c += crossings(l); return c; };
  let best = opts.transpose ? {rows: rows.map(r => [...r]), cross: allCrossings()} : undefined;
  for (let s = 0; s < sweeps; s++) {
    for (let l = 1; l < nLayers; l++) sortBy(rowAt(l), pred);
    for (let l = nLayers - 2; l >= 0; l--) sortBy(rowAt(l), succ);
    if (best) { const c = allCrossings(); if (c < best.cross) best = {rows: rows.map(r => [...r]), cross: c}; }
  }
  if (best) {
    best.rows.forEach((r, l) => rowAt(l).splice(0, rowAt(l).length, ...r));
    reindex();
    const local = (l: number): number => (l > 0 ? crossings(l - 1) : 0) + (l + 1 < nLayers ? crossings(l) : 0);
    for (let pass = 0, improved = true; improved && pass < 20; pass++) {
      improved = false;
      for (let l = 0; l < nLayers; l++) for (let i = 0; i + 1 < rowAt(l).length; i++) {
        const before = local(l), r = rowAt(l);
        const ri = must(r[i]), rj = must(r[i + 1]);
        if (compIdx.get(ri) !== compIdx.get(rj)) continue;
        r[i] = rj; r[i + 1] = ri;
        pos.set(rj, i); pos.set(ri, i + 1);
        if (local(l) < before) improved = true;
        else { r[i] = ri; r[i + 1] = rj; pos.set(ri, i); pos.set(rj, i + 1); }
      }
    }
  }

  if (!opts.orderOnly && opts.forceRows) {
    const f = opts.forceRows.rows;
    const same = f.length === nLayers && f.every((r, l) => r.length === rowAt(l).length && r.every(id => rowAt(l).includes(id)));
    opts.forceRows.took = same;
    if (same) { f.forEach((r, l) => rowAt(l).splice(0, rowAt(l).length, ...r)); reindex(); }
  } else if (!opts.orderOnly && opts.rowSearch && !opts.rowSearch.result) {
    const search = opts.rowSearch;
    const run = () => {
      search.onSearch?.();
      return searchLayerRows(rows, succ, id => must(compIdx.get(id)), search.andTo);
    };
    search.result = search.budget ? search.budget.trial(() => {
      const result = run();
      search.budget?.add(result.moves);
      return result;
    }) : run();
  }
  if (opts.orderOnly) return {nodes: new Map(), edges: [], layers: new Map(), w: 0, h: 0, orderCrossings: allCrossings()} as unknown as LayeredLayout;

  // 5. coordinates: layers along one axis, each layer centred on the widest, then relaxed toward the neighbours without overlap
  const thick = rows.map(r => Math.max(0, ...r.map(id => along(must(slots.get(id)).size))));
  const cross = new Map<string, number>(); // centre on the across axis
  const wOf = (id: string): number => across(must(slots.get(id)).size);
  let packed = 0, hi = 0;
  for (let c = 0; c < nComp; c++) {
    const mine = rows.map(r => r.filter(id => compIdx.get(id) === c)), members = mine.flat();
    if (opts.coord === 'bk') {
      for (const [id, x] of brandesKoepf(mine, succ, pred, wOf, gap, id => !must(slots.get(id)).real)) cross.set(id, x);
    } else {
      const extent = (r: string[]): number => r.reduce((t, id, i) => t + wOf(id) + (i ? gap : 0), 0);
      const widest = Math.max(0, ...mine.map(extent));
      for (const r of mine) {
        let a = (widest - extent(r)) / 2;
        for (const id of r) { const w = wOf(id); cross.set(id, a + w / 2); a += w + gap; }
      }
      const settle = (r: string[], nb: Map<string, string[]>): void => {
        const want = r.map(id => { const ns = must(nb.get(id)); return ns.length ? ns.reduce((t, n) => t + must(cross.get(n)), 0) / ns.length : must(cross.get(id)); });
        // left to right push-apart, then right to left, so the result is the closest non-overlapping arrangement to `want`
        const w = r.map(wOf);
        const cs = want.slice();
        // cs, w and want all have one entry per node of r, so every index below is in range
        for (let i = 1; i < r.length; i++) cs[i] = Math.max(must(cs[i]), must(cs[i - 1]) + (must(w[i - 1]) + must(w[i])) / 2 + gap);
        const shift = (want.reduce((t, v, i) => t + v - must(cs[i]), 0)) / Math.max(1, r.length);
        for (let i = 0; i < r.length; i++) cs[i] = must(cs[i]) + shift;
        for (let i = 1; i < r.length; i++) cs[i] = Math.max(must(cs[i]), must(cs[i - 1]) + (must(w[i - 1]) + must(w[i])) / 2 + gap);
        r.forEach((id, i) => cross.set(id, must(cs[i])));
      };
      // the rows of one component only: the average shift of a row must not be pulled by a node of another component
      for (let t = 0; t < 3; t++) {
        for (let l = 1; l < nLayers; l++) settle(must(mine[l]), pred);
        for (let l = nLayers - 2; l >= 0; l--) settle(must(mine[l]), succ);
      }
    }
    // the component's own range, set down after the previous one (the first starts at 0)
    const lo = Math.min(...members.map(id => must(cross.get(id)) - wOf(id) / 2));
    for (const id of members) cross.set(id, must(cross.get(id)) - lo + packed);
    packed = Math.max(...members.map(id => must(cross.get(id)) + wOf(id) / 2)) + gap;
    hi = packed - gap;
  }

  // outer lanes: past the boxes on the across side the return is assigned to (far = the high side; near = the side its ends are nearer to), the shortest return nearest
  const laneOf = new Map<LayeredEdge, number>();
  const outers = chains.filter(c => c.outer).sort((p, q) => Math.abs(must(layer.get(p.e.from)) - must(layer.get(p.e.to))) - Math.abs(must(layer.get(q.e.from)) - must(layer.get(q.e.to))) || p.index - q.index);
  const oo = opts.outer;
  const lowSide = (c: typeof outers[number]): boolean => must(oo).sideOf ? must(oo).sideOf?.(c.index, c.rev) === 'low' : must(oo).side === 'low' || (must(oo).side === 'near' && (must(cross.get(c.e.from)) + must(cross.get(c.e.to))) / 2 < hi / 2);
  const lows = outers.filter(lowSide), highs = outers.filter(c => !lowSide(c));
  // a side's lanes from the boxes out: the first `gap` (+ extraGap) beyond them, each next one `stepAfter` of the one inside it, then the room past the last
  const stepOf = (c: typeof outers[number]): number => must(oo).stepAfter?.(c.index) ?? must(oo).step;
  const offsets = (list: typeof outers, extra: number): number[] => { if (!list.length) return []; let at = must(oo).gap + extra; return list.map((c, k) => { const o = at; at += k + 1 < list.length ? stepOf(c) : 0; return o; }); };
  const reach = (list: typeof outers, offs: number[]): number => list.length ? must(offs[offs.length - 1]) + (must(oo).roomAfter?.(must(list[list.length - 1]).index) ?? 2) : 0;
  const lowOffs = offsets(lows, oo?.extraGap?.low ?? 0), highOffs = offsets(highs, oo?.extraGap?.high ?? 0);
  const lowShift = reach(lows, lowOffs); // the figure moves over by what the low lanes take
  lows.forEach((c, k) => laneOf.set(c.e, lowShift - must(lowOffs[k])));
  highs.forEach((c, k) => laneOf.set(c.e, lowShift + hi + must(highOffs[k])));
  hi = lowShift + hi + reach(highs, highOffs);
  // The level gap changes only the along-axis coordinates.
  const finish = (levelGap: number): LayeredLayout => {
    const at: number[] = [];
    thick.reduce((a, t, i) => (at[i] = a, a + t + levelGap), 0);
    const centre = (id: string): Pt => {
      const s = must(slots.get(id)), a = must(at[s.layer]) + must(thick[s.layer]) / 2, c = must(cross.get(id)) + lowShift;
      return dir === 'down' ? {x: c, y: a} : {x: a, y: c};
    };
    const placed = new Map<string, Placed>();
    for (const n of nodes) {
      const p = centre(n.id);
      placed.set(n.id, {x: p.x - n.size.w / 2, y: p.y - n.size.h / 2, ...n.size});
    }
    const edgesOut: LayeredEdgeOut[] = [];
    edges.forEach((e, index) => { if (e.from === e.to) edgesOut.push({from: e.from, to: e.to, index, points: [centre(e.from)], reversed: false, self: true}); });
    for (const c of chains) {
      if (c.outer) {
        const a = centre(c.e.from), b = centre(c.e.to), lane = must(laneOf.get(c.e));
        const at2 = (p: Pt, d: number): Pt => dir === 'down' ? {x: lane, y: p.y + d} : {x: p.x + d, y: lane};
        // a return leaves its tail toward the earlier layers; a forward edge in an outer lane (ADR 0123 D3.2) toward the later ones
        const s = c.rev ? -1 : 1;
        edgesOut.push({from: c.e.from, to: c.e.to, index: c.index, points: [a, at2(a, s), at2(b, -s), b], reversed: c.rev, self: false, outer: true});
        continue;
      }
      // the chain runs in layering order; a reversed edge's real direction is the other way
      const pts = (c.rev ? c.ids.toReversed() : c.ids).map(centre);
      edgesOut.push({from: c.e.from, to: c.e.to, index: c.index, points: pts, reversed: c.rev, self: false});
    }
    const total = must(at[nLayers - 1]) + must(thick[nLayers - 1]);
    return {nodes: placed, edges: edgesOut, layers: layer, w: dir === 'down' ? hi : total, h: dir === 'down' ? total : hi, ...(folded.length ? {folded} : {})};
  };
  const first = finish(levelGap);
  const need = opts.regap?.(first);
  return need !== undefined && need > (opts.levelGap ?? 0) ? finish(need) : first;
}
