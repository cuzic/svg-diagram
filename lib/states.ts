// stateDiagram(): states and transitions that place themselves (graph-layout.ts layoutLayered). A state is a box like a tree
// node; a transition is an orthogonal arrow routed through the layers it skips; a label sits on the arrow in a white chip.
import {chipH, textWidth} from './atoms.ts';
import {fitOrThrow, isNoFit, type NoFit, planFit} from './fit-width.ts';
import {LayoutBudgetReached} from './layout-work-budget.ts';
import {statesProblems} from './verify-base.ts';
import {faceEnds, gapFor, laneStepOf, layeredAttempt, stubOf} from './layered-route.ts';
import type {Faces} from './layered-route.ts';
import type {LayeredLayout, Pt} from './graph-layout.ts';
import {crossingsOf, parallelRuns} from './polyline-metrics.ts';
import {measureNode, nodeRuns} from './tree.ts';
import {diamondLines, ontoDiamond, pillLines, vertexDrops} from './flow-nodes.ts';
import {statesWords} from './states-words.ts';
import type {NodeLines} from './tree.ts';
import type {FontFamily, Roles, WidthOf, WrapEnv} from './types/core.ts';
import type {LaidOutStates, StatesBand} from './types/diagrams.ts';

import {must} from './must.ts';
import {layoutLadder} from './ladder.ts';
import {approvalSize} from './approval.ts';
import type {ApprovalChip} from './approval.ts';
export const STATE_ICON = 24;
const ICON_ROOM = STATE_ICON + 4; // an icon above the label: its size and a gap
const ARROW = 14, GAP = 28, DOT = 8, LOOP = 26, LOOP_W = 12, CHIP_PAD = 6, INIT = '\u0000init';

export function statesTexts(band: StatesBand, roles: Roles): [string, number, number, FontFamily][] {
  const out: [string, number, number, FontFamily][] = [];
  for (const s of band.states) out.push([s.label, roles.body, 700, 'sans'], [s.sub ?? '', roles.note, 400, 'sans']);
  for (const t of band.transitions) if (t.label) out.push([t.label, roles.note, 400, 'sans']);
  for (const t of band.transitions) if (t.approval) out.push([t.approval.label, roles.note, 700, 'sans']); // an approval chip (ADR 0096 D4)
  return out;
}

const swap = (p: Pt): Pt => ({x: p.y, y: p.x});
type Box = {x: number; y: number; w: number; h: number};
/**
 * The arrows that leave a diamond straight and start at its corners instead (`vertexDrops`), by edge index: their new points. `routed` (ADR 0123 D3.5, revised by the
 * owner 2026-12-22): an outer arrow is not one of them, and a diamond an outer arrow meets at a corner moves none (the outer arrow keeps the corner, the answers keep their paths).
 */
function diamondDrops(dir: 'right' | 'down', lay: LayeredLayout, routes: ReadonlyMap<number, Pt[]>, rects: ReadonlyMap<string, Box>, diamonds: ReadonlyMap<string, Box>, routed: boolean): Map<number, Pt[]> {
  const drops = new Map<number, Pt[]>();
  for (const [id, dr] of diamonds) {
    const idxs = lay.edges.flatMap((e, i) => e.from === id && e.to !== id && routes.get(i) && rects.get(e.to) && !(routed && e.outer) ? [i] : []);
    const corners = [{x: dr.x + dr.w / 2, y: dr.y}, {x: dr.x + dr.w / 2, y: dr.y + dr.h}, {x: dr.x, y: dr.y + dr.h / 2}, {x: dr.x + dr.w, y: dr.y + dr.h / 2}];
    const onCorner = (p: Pt | undefined): boolean => !!p && corners.some(c => Math.hypot(c.x - p.x, c.y - p.y) < 1);
    if (!idxs.length || (routed && lay.edges.some((e, i) => e.outer && ((e.from === id && onCorner(routes.get(i)?.[0])) || (e.to === id && onCorner(routes.get(i)?.at(-1))))))) continue;
    const flip = dir === 'right', sw = (p: Pt): Pt => flip ? {x: p.y, y: p.x} : p, swR = (r: Box) => flip ? {x: r.y, y: r.x, w: r.h, h: r.w} : r;
    const original = idxs.map(i => must(routes.get(i)).map(sw));
    const res = vertexDrops(idxs.map((i, k) => ({pts: must(original[k]), target: swR(must(rects.get(must(lay.edges[i]).to)))})), swR(dr), [...rects].filter(([k]) => k !== id).map(([, r]) => swR(r)));
    idxs.forEach((i, k) => { if (res[k] !== original[k]) drops.set(i, must(res[k]).map(sw)); });
  }
  return drops;
}
/** ADR 0123 D3.7: an outer arrow's run along its lane, and the outer side of it (-1: above / to the left, 1: below / to the right). */
type Lane = {p: Pt; q: Pt; out: -1 | 1};

/** The point a fraction t of the way along a polyline's length. */
function pointAt(pts: Pt[], t: number): Pt {
  const len = pts.slice(1).map((p, i) => Math.abs(p.x - must(pts[i]).x) + Math.abs(p.y - must(pts[i]).y));
  let half = len.reduce((a, b) => a + b, 0) * t;
  for (let i = 0; i < len.length; i++) {
    if (half <= must(len[i]) || i === len.length - 1) { const t = len[i] ? half / must(len[i]) : 0; return {x: must(pts[i]).x + (must(pts[i + 1]).x - must(pts[i]).x) * t, y: must(pts[i]).y + (must(pts[i + 1]).y - must(pts[i]).y) * t}; }
    half -= must(len[i]);
  }
  return must(pts[0]);
}

/** #670: how far a label may reach past the band above or below: the diagram's margin (padY; absent = 20). */
const labelRoom = (env: WrapEnv): number => (env.margins?.y ?? 40) / 2;

export function layoutStatesBand(band: StatesBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv, heightBudget?: number): LaidOutStates {
  const seeds = new Map<LaidOutStates, HintSeed>(), note = (out: LaidOutStates, seed: HintSeed): void => { seeds.set(out, seed); };
  const hinted = (out: LaidOutStates, env: WrapEnv): LaidOutStates => withOuterHint(band, out, seeds.get(out), x, y, w, widthOf, roles, env, heightBudget);
  const out = fitOrThrow(layoutStatesBandAt(band, x, y, w, widthOf, roles, env, heightBudget, note));
  if (env.space === undefined || env.space === 1) return hinted(out, env);
  // `density: 'compact'` must not make the check find more wrong in a state diagram (a label on another label or arrow, an arrow through a state): then it is drawn at the normal gaps
  // #670: a label past the band by more than the margin (padY) runs past the picture, so it counts as one too
  const room = labelRoom(env), picture = (o: LaidOutStates) => ({x: o.x, y: o.y - room, w: o.w, h: o.h + 2 * room});
  const bad = statesProblems(out, picture(out)).length;
  if (bad === 0) return hinted(out, env);
  const normal = layoutStatesBandAt(band, x, y, w, widthOf, roles, {...env, space: 1}, heightBudget, note);
  if (isNoFit(normal) || statesProblems(normal, picture(normal)).length >= bad) return hinted(out, env);
  normal.densityRestored = true;
  return hinted(normal, {...env, space: 1});
}

/** ADR 0123 D5: what the trial of `withOuterHint` starts from, noted by the layout (its direction and node width, the arrows it would take outside, the tangle now). */
type HintSeed = {dir: 'right' | 'down'; maxNodeW?: number; cands: number[]; crossings: number; runs: number};
/** The crossings and the pairs of arrows on one line (`parallelRuns` at 4px) among the arrows that are not self-loops, and the arrows (by their index in `routes`) that take part. */
function tangle(routes: readonly Pt[][]): {crossings: number; runs: number; involved: Set<number>} {
  const involved = new Set<number>();
  let crossings = 0;
  for (let i = 0; i < routes.length; i++) for (let j = i + 1; j < routes.length; j++) {
    const n = crossingsOf([must(routes[i]), must(routes[j])], {margin: 2, tol: 0.5});
    if (n) { crossings += n; involved.add(i).add(j); }
  }
  const pairs = new Set(parallelRuns(routes, 4).map(r => { involved.add(r.a).add(r.b); return `${r.a}:${r.b}`; }));
  return {crossings, runs: pairs.size, involved};
}
/**
 * ADR 0123 D5: a state diagram whose arrows cross or run on one line is laid out once more with route: 'outer' on the arrows that take part in that (and have no
 * route, and skip a layer forward or go back), in the same direction and node width. When that has strictly fewer crossings + runs and no more problems, the band
 * notes it (`outerHint`, read by `states-outer-hint`). Nothing is drawn differently.
 */
function withOuterHint(band: StatesBand, out: LaidOutStates, from: HintSeed | undefined, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv, heightBudget?: number): LaidOutStates {
  if (!from) return out;
  const pick = new Set(from.cands);
  const trialBand: StatesBand = {...band, dir: from.dir, ...(from.maxNodeW === undefined ? {} : {maxNodeW: from.maxNodeW}), transitions: band.transitions.map((t, i) => pick.has(i) ? {...t, route: 'outer' as const} : t)};
  let trial: LaidOutStates | NoFit;
  try { trial = layoutStatesBandAt(trialBand, x, y, w, widthOf, roles, env, heightBudget); }
  catch (error) {
    if (error instanceof LayoutBudgetReached) throw error;
    return out;
  }
  if (isNoFit(trial)) return out;
  const after = tangle(trial.edges.filter(e => e.from !== e.to).map(e => e.points));
  if (after.crossings + after.runs >= from.crossings + from.runs || statesProblems(trial).length > statesProblems(out).length) return out;
  out.outerHint = {crossings: from.crossings, runs: from.runs, after: {crossings: after.crossings, runs: after.runs}, edges: from.cands.map(i => ({index: i, from: must(band.transitions[i]).from, to: must(band.transitions[i]).to}))};
  return out;
}

function layoutStatesBandAt(band: StatesBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv, heightBudget?: number, note?: (out: LaidOutStates, seed: HintSeed) => void): LaidOutStates | NoFit {
  const S = roles.note, words = statesWords(band.flavor, band.arrange);
  // a state's icon grows with the text on a canvas
  const icon = Math.round(STATE_ICON * (env.geometryScale ?? 1)), ICON_H = Math.round(ICON_ROOM * (env.geometryScale ?? 1));
  const ids = new Set<string>();
  for (const s of band.states) {
    if (typeof s.id !== 'string' || !s.id || s.id === INIT) throw new Error(`${words.who}: every ${words.node} needs an id`);
    if (typeof s.label !== 'string' || !s.label.trim()) throw new Error(`${words.who}: ${words.node} "${s.id}" needs a label`);
    if (ids.has(s.id)) throw new Error(`${words.who}: duplicate ${words.node} id "${s.id}"`);
    ids.add(s.id);
  }
  for (const t of band.transitions) for (const e of [t.from, t.to]) if (!ids.has(e)) throw new Error(`${words.who}: ${words.edge} ${t.from} -> ${t.to} names unknown ${words.node} "${e}"`);
  if (band.arrange === 'ladder') return layoutLadder(band, x, y, w, widthOf, roles, env);
  if (band.initial !== undefined && !ids.has(band.initial)) throw new Error(`${words.who}: initial names unknown ${words.node} "${band.initial}"`);


  const circles = new Set(band.states.filter(s => s.shape === 'circle').map(s => s.id)); // round nodes: arrows keep to the middle of their side (ADR 0016 D3)
  const labelW = (t: string): number => Math.ceil(textWidth(widthOf, t, S, 400)) + 2 * CHIP_PAD;
  // an arrow's label, or its approval chip (ADR 0096 D4): its width and height
  const chipOf = (t: {approval?: ApprovalChip}) => t.approval ? approvalSize(t.approval.label, roles, widthOf) : undefined;
  const edgeW = (t: {label?: string; approval?: ApprovalChip}): number => chipOf(t)?.w ?? (t.label ? labelW(t.label) : 0);
  const tallChip = Math.max(0, ...band.transitions.map(t => chipOf(t)?.h ?? 0));
  const widest = Math.max(0, ...band.transitions.map(edgeW));
  const edges = band.transitions.map(t => ({from: t.from, to: t.to}));
  const loops = band.transitions.filter(t => t.from === t.to);
  // the most arrows that meet one state (each needs its own lane in the gap beside it)
  const degree = Math.max(1, ...band.states.map(s => Math.max(band.transitions.filter(t => t.from === s.id && t.from !== t.to).length, band.transitions.filter(t => t.to === s.id && t.from !== t.to).length)));
  if (band.initial) edges.push({from: INIT, to: band.initial});
  const swapSize = (s: {w: number; h: number}): {w: number; h: number} => ({w: s.h, h: s.w});
  const loopLabelH = loops.some(t => t.label || t.approval) ? Math.max(loops.some(t => t.label) ? S + 10 : 0, ...loops.map(t => (chipOf(t)?.h ?? 0) + 2)) : 0;
  // ADR 0123: the transitions written route: 'outer' (a loop has none: it is always outside) and route: 'inline'; a band with one routes its outer arrows face to face
  const picked = new Set<number>(), kept = new Set<number>();
  band.transitions.forEach((t, i) => { if (t.route === 'outer' && t.from !== t.to) picked.add(i); else if (t.route === 'inline') kept.add(i); });
  const routed = picked.size > 0;
  const labeled = (t: {label?: string; approval?: ApprovalChip}): boolean => !!(t.label || t.approval);
  // One whole attempt: the text wrapped at maxW, laid out running `dir`. Everything that depends on either is in here.
  // `lanesOutside`: (ADR 0123 D3.6) the lanes are on the loops' side, so the loops' room is taken inside the first lane and not again above (right) / beside (down)
  const build = (dir: 'right' | 'down', maxW: number, floor: boolean, lanesOutside = false): ReturnType<typeof attempt> => {
    const a = attempt(dir, maxW, floor, lanesOutside);
    const lowOf = (e: {points: Pt[]; from: string}): boolean => must(e.points[1]).y < must(a.run.lay.nodes.get(e.from)).y;
    if (routed && loops.length && !lanesOutside && a.run.lay.edges.some(e => e.outer && lowOf(e) === (dir === 'right'))) return build(dir, maxW, floor, true);
    return a;
  };
  const attempt = (dir: 'right' | 'down', maxW: number, floor: boolean, lanesOutside: boolean) => {
    // a round node is as wide as its text needs and as tall as it is wide
    const lines = new Map<string, NodeLines>(band.states.map(s => {
      const iconH = s.icon ? ICON_H : 0;
      if (s.shape === 'diamond') return [s.id, diamondLines(s.label, s.sub, maxW, iconH, widthOf, roles, env.wrap, floor)];
      const fixed = (s.shape === undefined || s.shape === 'box') && band.nodeW && Object.hasOwn(band.nodeW, s.id) ? band.nodeW[s.id] : undefined; // ADR 0115 D3: a box of a given width
      const l = measureNode(s.label, s.sub, fixed ?? maxW, widthOf, roles, env.wrap, floor, {keepWords: s.shape !== 'circle'});
      if (s.shape === 'pill') return [s.id, pillLines(l, iconH)];
      if (s.shape !== 'circle') return [s.id, {...l, ...(fixed === undefined ? {} : {w: Math.max(l.w, fixed)}), h: l.h + iconH}];
      const text = Math.max(...l.label.map(t => textWidth(widthOf, t, roles.body, 700)), ...l.sub.map(t => textWidth(widthOf, t, roles.note, 400))), inner = l.h - 16 + iconH;
      const d = Math.max(44, Math.ceil((Math.hypot(text, inner) + 10) / 8) * 8); // a multiple of 8: the radius sits on the 4px grid
      return [s.id, {...l, w: d, h: d}];
    }));
    const nodes = band.states.map(s => { const m = must(lines.get(s.id)); return {id: s.id, size: {w: m.w, h: m.h}}; });
    if (band.initial) nodes.unshift({id: INIT, size: {w: 2 * DOT, h: 2 * DOT}});
    // layered layout runs on a 'right' axis; a 'down' diagram is the same layout transposed
    const reserve = dir === 'down' && loops.length && !lanesOutside ? LOOP + 4 + Math.max(...loops.map(edgeW)) : 0;
    const top = loops.length && dir === 'right' && !lanesOutside ? LOOP + loopLabelH + 6 : 0;
    // ADR 0123 D3: the faces the outer arrows meet (a state's self-loop keeps the middle of its face), the room of each lane (its label, D3.4) and past the last one
    const space = env.space ?? 1;
    const faces: Faces = {
      loopSide: dir === 'right' ? 'low' : 'high',
      loop: id => {
        const own = loops.filter(t => t.from === id), m = lines.get(id);
        if (!own.length || !m) return undefined;
        // the loop's label along the face: its width (right: the face is the top), its height (down: the right side)
        const along = Math.max(0, ...own.map(t => labeled(t) ? (dir === 'right' ? edgeW(t) : chipOf(t)?.h ?? chipH(S)) : 0)), len = dir === 'right' ? m.w : m.h;
        return {clear: Math.max(LOOP_W, along / 2) + 14, turn: Math.max(stubOf(env.space), (along - len) / 2 + 14)};
      },
      round: id => { const sh = band.states.find(st => st.id === id)?.shape; return sh === 'circle' || sh === 'diamond' || sh === 'pill'; },
    };
    const thick = (t: {label?: string; approval?: ApprovalChip}): number => dir === 'right' ? chipOf(t)?.h ?? chipH(S) : edgeW(t) + 6;
    const tOf = (i: number) => band.transitions[i];
    const route = routed ? {
      pick: picked, faces,
      stepAfter: (i: number) => { const t = tOf(i); return t && labeled(t) ? Math.max(laneStepOf(space), thick(t) + 3 + 9) : laneStepOf(space); },
      roomAfter: (i: number) => { const t = tOf(i); return t && labeled(t) ? thick(t) + (dir === 'right' ? 3 : 0) + 2 : 2; },
      ...(loops.length ? {extraGap: dir === 'right' ? {low: LOOP + loopLabelH + 6} : {high: LOOP + Math.max(...loops.map(edgeW)) + 6}} : {}),
    } : undefined;
    // D3.6: a turn beside a state whose loop label sticks out keeps clear of it; the gap between the layers makes room for it
    const loopTurn = routed ? Math.max(0, ...band.states.map(st => faces.loop?.(st.id)?.turn ?? 0)) : 0;
    const placeIn = (total: {w: number; h: number}) => (p: Pt): Pt => { const q = dir === 'down' ? swap(p) : p; return {x: q.x + x + (w - total.w - reserve) / 2, y: q.y + y + top}; };
    const run = layeredAttempt(dir === 'down' ? nodes.map(n => ({id: n.id, size: swapSize(n.size)})) : nodes, edges, {
      // a loop needs room beside its state (down) or between rows (right), so states do not crowd it
      dir: 'right', gap: loops.length ? GAP + LOOP + (dir === 'down' ? Math.max(...loops.map(edgeW)) : 0) : Math.round(GAP * (env.space ?? 1)),
      // dir down: the layers are 72 apart, more when an approval chip (taller than a label) must fit between them with the arrow's ends
      levelGap: Math.max(dir === 'down' ? Math.max(Math.round(72 * (env.space ?? 1)), tallChip ? tallChip + stubOf(env.space) + ARROW + 8 : 0) : widest ? widest + stubOf(env.space) + ARROW + 8 : Math.round(64 * (env.space ?? 1)), gapFor(degree, 0, env.space), loopTurn ? loopTurn + stubOf(env.space) + ARROW + 8 : 0), ...(band.initial ? {start: [INIT]} : {}),
    }, {budget: env.budget, transpose: dir === 'down', maxAcross: w + 0.5 - reserve, place: placeIn, tighten: true, round: id => circles.has(id), ...(env.space === undefined || env.space === 1 ? {} : {space: env.space}), ...(band.straighten === false ? {straighten: false} : {}), ...(band.returns === 'outer' ? {returns: 'all' as const} : {}), ...(route ? {route} : {}), ...(kept.size ? {keep: kept} : {})});
    const at = (id: string) => { const p = must(run.lay.nodes.get(id)); return dir === 'down' ? {x: p.y, y: p.x, w: p.h, h: p.w} : p; };
    return {...run, run, dir, lines, reserve, top, at, faces};
  };

  const explicitDir = band.dir !== undefined && band.dir !== 'auto';
  const start: 'right' | 'down' = band.dir === 'down' || (band.dir === undefined && band.defaultDir === 'down') ? 'down' : 'right';
  const fitted = planFit({
    who: words.who, w, start, keepWords: env.keepWords, alt: start === 'right' ? 'down' : 'right', explicitDir, mode: band.dir === 'auto' ? 'auto' : 'omitted',
    ...(band.maxNodeW === undefined ? {} : {maxNodeW: band.maxNodeW}), build: (d: 'right' | 'down', m: number, f: boolean) => build(d, m, f), widthOf: r => r.size.w + r.reserve, best: band.dir === 'auto', ...(heightBudget === undefined ? {} : {heightBudget}),
    ...(band.returns === 'outer' ? {notTried: ["returns: 'inline' (returns is written: 'outer')"]} : {}),
  });
  if (!fitted.ok) return {noFit: true, failure: fitted.failure};
  const {dir, lines, reserve, top, at, lay, routes, size: total, faces} = fitted.result, fitApplied = fitted.applied;
  if (routed) { // ADR 0123 D3.2: an arrow between neighbouring layers neither end of which reaches its lane from its outer face would go out and back in one gap
    const [i] = faceEnds(lay, faces).blocked, e = i === undefined ? undefined : lay.edges[i];
    if (e) throw new Error(`${words.who}: ${words.edge} ${e.from} -> ${e.to}: route: 'outer' cannot go outside here (neither end can reach the lane from its outer side: another ${words.node} or arrow is in the way, a self-loop with its label is on that side, or a round / diamond ${words.node}'s outer side is taken; remove route, or change dir)`);
  }



  // a loop sits above its state when the flow runs right (room is made at the top), and to its right when the flow runs down
  // dir down: the loop and its label stick out to the right of the rightmost state (`reserve`)
  const dx = x + (w - total.w - reserve) / 2, dy = y + top;
  const out: LaidOutStates = {
    type: 'states', ...(band.flavor ? {flavor: band.flavor} : {}), id: band.id, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), x, y, w, h: total.h + top,
    nodes: [], edges: [], texts: [], icons: [], labels: [], anchors: [], labelBoxes: [],
    ...(fitApplied.length ? {fitApplied} : {}),
  };
  const rects = new Map<string, {x: number; y: number; w: number; h: number}>();
  const diamonds = new Map<string, {x: number; y: number; w: number; h: number}>(); // the diamonds' rects, filled in below
  for (const s of band.states) {
    const p = at(s.id), r = {x: p.x + dx, y: p.y + dy, w: p.w, h: p.h};
    rects.set(s.id, r);
    if (s.shape === 'diamond') diamonds.set(s.id, r);
    out.nodes.push({...r, tone: s.tone ?? 'plain', ...(s.final ? {final: true} : {}), ...(s.shape === 'circle' ? {circle: true} : {}), ...(s.shape === 'diamond' || s.shape === 'pill' ? {shape: s.shape} : {})});
    out.anchors.push({id: s.id, ...r});
    const nl = must(lines.get(s.id)), textH = (nl.label.length * Math.round(roles.body * 1.4)) + (nl.sub.length * Math.round(roles.note * 1.4));
    // the text of a round node sits in its middle; an icon is above the text
    const iconH = s.icon ? ICON_H : 0, y0 = s.shape === 'circle' || s.shape === 'diamond' ? r.y + (r.h - textH - iconH) / 2 - 8 : r.y;
    out.texts.push(...nodeRuns({x: r.x, y: y0 + iconH, w: r.w}, nl, roles));
    if (s.icon) out.icons.push({node: out.nodes.length - 1, name: s.icon, glyph: must(s.iconGlyph), x: r.x + (r.w - icon) / 2, y: y0 + 8, size: icon});
    out.labelBoxes.push({label: s.label, ...r});
  }
  if (band.initial) { const p = at(INIT); out.initial = {x: p.x + dx + DOT, y: p.y + dy + DOT, r: DOT}; }

  // transitions: routed in the layout's own ('right') axes, then transposed for dir down and moved into the figure
  const used = new Set<number>();
  const pickTransition = (from: string, to: string) => {
    const k = band.transitions.findIndex((tr, i) => !used.has(i) && tr.from === from && tr.to === to);
    if (k >= 0) used.add(k);
    return k >= 0 ? band.transitions[k] : undefined;
  };
  const hit = (a: {x: number; y: number; w: number; h: number}, b: {x: number; y: number; w: number; h: number}): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // a label sits on its arrow, in a chip: the middle of the arrow if free, else the nearest spot along it that clears the states and the other chips
  const addLabel = (own: number, text: string, at: (t: number) => Pt, on: Pt[] = [], approval?: ApprovalChip, lane?: Lane): void => {
    const chip = approval ? approvalSize(approval.label, roles, widthOf) : undefined, lw = chip?.w ?? labelW(text), lh = chip?.h ?? chipH(S);
    const boxAt = (c: Pt) => ({x: c.x - lw / 2, y: c.y - lh / 2, w: lw, h: lh});
    const tip = on.length ? {x: must(on[on.length - 1]).x - ARROW, y: must(on[on.length - 1]).y - ARROW, w: 2 * ARROW, h: 2 * ARROW} : null; // the arrowhead
    // a chip is white: on another arrow it would cut that arrow, so it keeps off every arrow but its own
    const onOther = (b: ReturnType<typeof boxAt>): boolean => out.edges.some((e, k) => k !== own && e.points.slice(1).some((q, m) => {
      const p = must(e.points[m]);
      return hit(b, {x: Math.min(p.x, q.x) - 1, y: Math.min(p.y, q.y) - 1, w: Math.abs(p.x - q.x) + 2, h: Math.abs(p.y - q.y) + 2});
    }));
    // ADR 0123 D3.7: an outer arrow's label stays inside the band on all four sides (its lane's room is in the band)
    const outside = (b: ReturnType<typeof boxAt>): boolean => !!lane && (b.x < out.x - 0.5 || b.x + b.w > out.x + out.w + 0.5 || b.y < out.y - 0.5 || b.y + b.h > out.y + out.h + 0.5);
    // #670: a chip reaches past the band above or below at most into the diagram's margin (padY), if any clear spot does: a chip further out ran past the picture
    const room = labelRoom(env), offBand = (b: ReturnType<typeof boxAt>): boolean => b.y < out.y - room - 0.5 || b.y + b.h > out.y + out.h + room + 0.5;
    const free = (b: ReturnType<typeof boxAt>): boolean => !out.labels.some(o => hit(b, o)) && !out.nodes.some(n => hit(b, n)) && !(tip && hit(b, tip)) && !onOther(b) && !outside(b);
    // first choice: beside the arrow's straight runs, last run first (above a horizontal one, to the right of a vertical one)
    const runs: Pt[] = [];
    for (let k = on.length - 2; k >= 0; k--) {
      const p = must(on[k]), q = must(on[k + 1]), last = k === on.length - 2, trim = last ? ARROW : 0;
      if (dir === 'right' && p.y === q.y) {
        const len = Math.abs(q.x - p.x) - trim;
        if (len >= lw) runs.push({x: p.x + Math.sign(q.x - p.x) * (len / 2), y: p.y - lh / 2 - 3});
      } else if (dir === 'down' && p.x === q.x) {
        const len = Math.abs(q.y - p.y) - trim;
        if (len >= lh + 4) runs.push({x: p.x + 6 + lw / 2, y: p.y + Math.sign(q.y - p.y) * (len / 2)}, {x: p.x - 6 - lw / 2, y: p.y + Math.sign(q.y - p.y) * (len / 2)});
      }
    }
    // an arrow that leaves a decision (Yes / No): its chip sits at the diamond, beside the first stretch of the arrow, so it reads as the answer to that question
    const from = diamonds.get(out.edges[own]?.from ?? ''), p0 = on[0];
    if (from && p0) {
      const first = on[1];
      if (dir === 'down' && first && first.x === p0.x) { const right = p0.x >= from.x + from.w / 2; runs.unshift({x: p0.x + (right ? 1 : -1) * (6 + lw / 2), y: from.y + from.h + lh / 2 + 2}); }
      else if (dir === 'right' && first && first.y === p0.y) runs.unshift({x: from.x + from.w + 4 + lw / 2, y: p0.y + (p0.y < from.y + from.h / 2 ? -1 : 1) * (lh / 2 + 3)});
    }
    // candidates, nearest to the arrow first: its straight runs, then points along it, then spots beside those (right / left / above / below)
    const offs: [number, number][] = [[0, 0], [lw / 2 + 8, 0], [-(lw / 2 + 8), 0], [0, lh + 2], [0, -(lh + 2)], [lw / 2 + 8, lh + 2], [-(lw / 2 + 8), lh + 2], [lw / 2 + 8, -(lh + 2)], [-(lw / 2 + 8), -(lh + 2)], [0, 2 * (lh + 2)], [0, -2 * (lh + 2)], [lw + 12, 0], [-(lw + 12), 0]];
    // ADR 0123 D3.7: an outer arrow's label goes beside the middle of its lane's run, on the outer side (D3.4 left room there), else along that run
    if (lane) {
      const level = lane.p.y === lane.q.y, len = Math.abs(lane.q.x - lane.p.x) + Math.abs(lane.q.y - lane.p.y), size = level ? lw : lh;
      const side = level ? {x: 0, y: lane.out * (3 + lh / 2)} : {x: lane.out * (6 + lw / 2), y: 0};
      const spots: Pt[] = [];
      for (let k = 0; k <= 20; k++) for (const f of k ? [0.5 - k * 0.025, 0.5 + k * 0.025] : [0.5]) {
        if (f * len < size / 2 || (1 - f) * len < size / 2) continue; // the chip stays beside the run
        spots.push({x: lane.p.x + (lane.q.x - lane.p.x) * f + side.x, y: lane.p.y + (lane.q.y - lane.p.y) * f + side.y});
      }
      runs.unshift(...spots);
    }
    const cands: {p: Pt; cost: number}[] = runs.map(p => ({p, cost: -1}));
    for (let f = 0.05; f < 0.96; f += 0.05) for (const [ox, oy] of offs) { const q = at(f); cands.push({p: {x: q.x + ox, y: q.y + oy}, cost: Math.hypot(ox, oy) + Math.abs(f - 0.5) * 30}); }
    cands.sort((u, v) => u.cost - v.cost);
    // none is clear (a crowded figure): the least bad one, a chip on another chip counting most, so two labels are never stacked while a spot beside a node or an arrow is left
    const crowd = (k: {p: Pt}): number => { const bx = boxAt(k.p); return out.labels.filter(o => hit(bx, o)).length * 4 + out.nodes.filter(n => hit(bx, n)).length * 2 + (tip && hit(bx, tip) ? 2 : 0) + (onOther(bx) ? 1 : 0) + (bx.x < out.x || bx.x + bx.w > out.x + out.w ? 5 : 0) + (outside(bx) ? 100 : 0); };
    const c = must(cands.find(k => free(boxAt(k.p)) && !offBand(boxAt(k.p))) ?? cands.find(k => free(boxAt(k.p))) ?? cands.reduce((a, k) => (crowd(k) < crowd(a) ? k : a), must(cands[0]))).p;
    const b = boxAt(c);
    out.labels.push({text, ...b, tx: c.x, ty: b.y + S + 2, size: S, edge: own, ...(approval ? {approval} : {})});
    out.labelBoxes.push({label: text, ...b});
  };
  // every arrow is routed first, then the labels are placed (a chip must know where the other arrows run)
  const pending: {edge: number; text: string; at: (t: number) => Pt; on?: Pt[]; approval?: ApprovalChip; lane?: Lane}[] = [];
  // ADR 0123 D3.7: an outer arrow's run along its lane (the longest run outside the states, the way the layers run) and which way is outward
  const lo = Math.min(...out.nodes.map(n => dir === 'right' ? n.y : n.x)), hi = Math.max(...out.nodes.map(n => dir === 'right' ? n.y + n.h : n.x + n.w));
  const laneRun = (pts: Pt[]): Lane | undefined => {
    let best: Lane | undefined, len = 0;
    for (let k = 1; k < pts.length; k++) {
      const p = must(pts[k - 1]), q = must(pts[k]), along = dir === 'right' ? p.y === q.y : p.x === q.x, c = dir === 'right' ? p.y : p.x;
      const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      if (along && (c < lo || c > hi) && d > len) { best = {p, q, out: c < lo ? -1 : 1}; len = d; }
    }
    return best;
  };
  // the arrows that drop straight from a diamond start at its corners (one answer each) instead of at spots on its lower sides
  const drops = diamondDrops(dir, lay, routes, rects, diamonds, routed);
  // a corner an answer leaves from is not where an arrow coming in from that side ends too: that one comes in a little above it
  // (dir 'right': the corners are the top and bottom vertices and the return comes in vertically, so it ends a little to the left of it)
  const cornerUsed = (id: string, side: 'left' | 'right'): boolean => {
    const r = diamonds.get(id);
    if (!r) return false;
    const [lo, hi] = dir === 'right' ? [r.y, r.y + r.h] : [r.x, r.x + r.w];
    return [...drops].some(([i, p]) => lay.edges[i]?.from === id && Math.abs(must(p[0])[dir === 'right' ? 'y' : 'x'] - (side === 'left' ? lo : hi)) < 1);
  };
  for (const [i, e] of lay.edges.entries()) {
    // a band with route: the transition by its index (two transitions between the same states may differ in route)
    const t = e.from === INIT ? undefined : routed ? band.transitions[e.index] : pickTransition(e.from, e.to);
    if (e.self) {
      const a = must(rects.get(e.from)), cx = a.x + a.w / 2, cy = a.y + a.h / 2;
      if (dir === 'down') {
        const pts = [{x: a.x + a.w, y: cy - LOOP_W}, {x: a.x + a.w + LOOP, y: cy - LOOP_W}, {x: a.x + a.w + LOOP, y: cy + LOOP_W}, {x: a.x + a.w, y: cy + LOOP_W}];
        out.edges.push({from: e.from, to: e.to, points: pts, line: t?.line ?? 'solid', ...(t?.tone ? {tone: t.tone} : e.from === INIT && band.initialTone ? {tone: band.initialTone} : {}), ...(t?.strong ? {strong: true} : {})});
        if (t?.label) { const lw = labelW(t.label); pending.push({edge: out.edges.length - 1, text: t.label, at: () => ({x: a.x + a.w + LOOP + 4 + lw / 2, y: cy})}); }
        continue;
      }
      const pts = [{x: cx + LOOP_W, y: a.y}, {x: cx + LOOP_W, y: a.y - LOOP}, {x: cx - LOOP_W, y: a.y - LOOP}, {x: cx - LOOP_W, y: a.y}];
      out.edges.push({from: e.from, to: e.to, points: pts, line: t?.line ?? 'solid', ...(t?.tone ? {tone: t.tone} : e.from === INIT && band.initialTone ? {tone: band.initialTone} : {}), ...(t?.strong ? {strong: true} : {})});
      if (t?.label) pending.push({edge: out.edges.length - 1, text: t.label, at: () => ({x: cx, y: a.y - LOOP - chipH(S) / 2 - 2})});
      continue;
    }
    const dropped = drops.get(i), pts = (dropped ?? must(routes.get(i))).slice();
    // an end on a diamond is moved onto its outline (the arrows that share a side are spread around its middle)
    const dFrom = diamonds.get(e.from), dTo = diamonds.get(e.to);
    if (dFrom && !dropped && pts.length > 1) pts[0] = ontoDiamond(must(pts[0]), must(pts[1]), dFrom);
    const last = pts[pts.length - 1], before = pts[pts.length - 2];
    if (dTo && last && before && pts.length > 2 && dir === 'down' && last.y === before.y && ((last.x <= dTo.x + 1 && cornerUsed(e.to, 'left')) || (last.x >= dTo.x + dTo.w - 1 && cornerUsed(e.to, 'right')))) {
      const up = -Math.min(14, dTo.h / 4);
      pts[pts.length - 1] = {x: last.x, y: last.y + up}; pts[pts.length - 2] = {x: before.x, y: before.y + up};
    } else if (dTo && last && before && pts.length > 2 && dir === 'right' && last.x === before.x && ((last.y <= dTo.y + 1 && cornerUsed(e.to, 'left')) || (last.y >= dTo.y + dTo.h - 1 && cornerUsed(e.to, 'right')))) {
      const left = -Math.min(14, dTo.w / 4);
      pts[pts.length - 1] = {x: last.x + left, y: last.y}; pts[pts.length - 2] = {x: before.x + left, y: before.y};
    }
    if (dTo && pts.length > 1) pts[pts.length - 1] = ontoDiamond(must(pts[pts.length - 1]), must(pts[pts.length - 2]), dTo);
    const outer = routed && e.outer;
    out.edges.push({from: e.from, to: e.to, points: pts, line: t?.line ?? 'solid', ...(t?.tone ? {tone: t.tone} : e.from === INIT && band.initialTone ? {tone: band.initialTone} : {}), ...(t?.strong ? {strong: true} : {}), ...(outer ? {outer: true as const} : {})});
    const lane = outer ? laneRun(pts) : undefined;
    if (t?.label) pending.push({edge: out.edges.length - 1, text: t.label, at: f => pointAt(pts, f), on: pts, ...(lane ? {lane} : {})});
    else if (t?.approval) pending.push({edge: out.edges.length - 1, text: t.approval.label, at: f => pointAt(pts, f), on: pts, approval: t.approval, ...(lane ? {lane} : {})});
  }
  for (const p of pending) addLabel(p.edge, p.text, p.at, p.on, p.approval, p.lane);
  // ADR 0123 D5: a tangled state diagram notes what a trial with route: 'outer' starts from (withOuterHint)
  if (note && !env.budget?.simplified && !band.flavor && !band.arrange && band.hint !== false) {
    const arrows = lay.edges.flatMap((e, k) => e.self ? [] : [{e, pts: must(out.edges[k]).points}]), now = tangle(arrows.map(a => a.pts));
    if (now.crossings + now.runs > 0) {
      const layerOf = (id: string): number => must(lay.layers.get(id));
      const cands = [...now.involved].map(k => must(arrows[k]).e).filter(e => e.from !== INIT && band.transitions[e.index]?.route === undefined && (e.reversed || layerOf(e.to) - layerOf(e.from) >= 2)).map(e => e.index).sort((p, q) => p - q);
      const node = fitApplied.find(f => f.what === 'maxNodeW')?.to;
      if (cands.length) note(out, {dir, ...(typeof node === 'number' ? {maxNodeW: node} : band.maxNodeW === undefined ? {} : {maxNodeW: band.maxNodeW}), cands, crossings: now.crossings, runs: now.runs});
    }
  }
  return out;
}
