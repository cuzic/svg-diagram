// decisionLadder() placement (ADR 0083 D2): a fixed two-column figure for a chain of yes/no questions.
// Column 0: the questions stacked down, then the final box. Column 1: each question's "yes" answer on its row.
// "yes" runs right along the row, "no" runs straight down to the next question: every arrow is a 2 point line, so there is no layered layout and no routing.
// The states are q1 a1 q2 a2 ... qN aN otherwise and the arrows yes1 no1 yes2 no2 ... (what decisionLadder() writes).
import {chipH, textWidth} from './atoms.ts';
import {diamondLines} from './flow-nodes.ts';
import {fitFailure, isNoFit, marginsOf, type NoFit, widenTo, widerThan} from './fit-width.ts';
import {measureNode, nodeRuns} from './tree.ts';
import type {NodeLines} from './tree.ts';
import {must} from './must.ts';
import {LADDER_SLIDE_ASPECT, stepBadgeGeom, tooTall} from './layout-util.ts';
import type {Roles, WidthOf, WrapEnv} from './types/core.ts';
import type {LaidOutStates, StatesBand} from './types/diagrams.ts';

const MIN_BOX = 80, STEP = 8, TAIL = 4;
const GAP_FLOOR = 20, LEAD_PAD = 12; // the least row gap, for a ladder without arrow words: the arrowhead (12) + 8 (with words the strip must hold the no chip: lh + 3); the space left of a numbered question's badge
const grid4 = (v: number): number => Math.ceil(v / 4) * 4;
type Col = {lines: NodeLines[]; w: number};

export function layoutLadder(band: StatesBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv, probe = false): LaidOutStates | NoFit {
  const S = roles.note, sp = env.space ?? 1, n = (band.states.length - 1) / 2, cap = band.maxNodeW ?? 360, lh = chipH(S); // lh: a chip's height
  const rows = Array.from({length: n}, (_, i) => i), qIds = [...rows.map(i => 2 * i), 2 * n], aIds = rows.map(i => 2 * i + 1);
  const state = (i: number) => must(band.states[i]);
  const chipW = (k: number): number => { const t = band.transitions[k]?.label; return t ? Math.ceil(textWidth(widthOf, t, S, 400)) + 12 : 0; };
  const yesW = Math.max(...rows.map(i => chipW(2 * i))), noW = Math.max(...rows.map(i => chipW(2 * i + 1)));
  // room for the yes chip above the arrow between the columns; the no chip (right of the middle of the question column) must not reach the answers
  const stub = Math.round(10 * sp), baseGap = Math.max(Math.round(48 * sp), yesW + 2 * stub + 14);
  const gapFor = (qW: number): number => Math.max(baseGap, noW ? Math.ceil(noW + 6 + stub - qW / 2) : 0);
  // The strip between two rows holds the no chip (at the top of it) and the next row's yes chip, which rises above that row's top when the row is short:
  // the strip is as tall as both, so the two chips never meet (a row of one line of text rises 7px).
  const rise = (i: number, rowH: number): number => i < n && chipW(2 * i) ? Math.max(0, lh + 3 - rowH / 2) : 0;
  // numbered: each question (not the final box) carries the step badge of box({step}) at its left; its text is wrapped in what is left of it
  const badge = stepBadgeGeom(roles), lead = band.numbered ? LEAD_PAD + 2 * badge.r : 0, numberedAt = (i: number): boolean => !!band.numbered && i % 2 === 0 && i < 2 * n;
  const measure = (i: number, max: number): NodeLines => {
    const s = state(i);
    // Every width probe wraps the whole label, even when it comes from a larger layout retry.
    env.budget?.add(25 * (s.label.length + (s.sub?.length ?? 0)));
    if (s.shape === 'diamond') return diamondLines(s.label, s.sub, max, 0, widthOf, roles, env.nodeWrap ?? env.wrap, env.keepWords);
    if (!numberedAt(i)) return measureNode(s.label, s.sub, max, widthOf, roles, env.nodeWrap ?? env.wrap, env.keepWords);
    const l = measureNode(s.label, s.sub, Math.max(MIN_BOX - lead, max - lead), widthOf, roles, env.nodeWrap ?? env.wrap, env.keepWords);
    return {...l, w: l.w + lead};
  };
  const column = (ids: number[], max: number): Col => { const lines = ids.map(i => measure(i, max)), wd = Math.max(...lines.map(l => l.w)); return {lines, w: Math.max(Math.ceil(wd), Math.min(grid4(wd), max))}; };
  const rowHs = (q: Col, a: Col): number[] => rows.map(i => grid4(Math.max(must(q.lines[i]).h, must(a.lines[i]).h)));
  const total = (q: Col, a: Col): number => rowHs(q, a).reduce((s, v) => s + v, 0) + must(q.lines[n]).h;
  const gaps = Math.max(0, n) * Math.round(32 * sp); // the row gaps (at least)
  // The question column's width is tried from the cap down on a fixed grid (so a wider figure only adds candidates), and the narrowest wrap last (when it does not fit, nothing does).
  // The answers take the widest wrap that fits beside it: a box may come out a few px wider than the width it was wrapped at, so narrower wraps are tried.
  const widths = [...Array.from({length: Math.ceil((cap - MIN_BOX) / STEP) + 1}, (_, k) => cap - k * STEP).filter(m => m >= MIN_BOX && m <= w - MIN_BOX - baseGap), MIN_BOX];
  // 'stretch' without maxNodeW (ADR 0121 D2): the question column may also be wider than the cap (which a canvas does not scale), up to what leaves the answers MIN_BOX;
  // the widths 'center' tries stay, so its choice is still a candidate
  const stretch = band.stretch === true, wider = stretch && band.maxNodeW === undefined ? Array.from({length: Math.max(0, Math.floor((w - MIN_BOX - baseGap - cap) / STEP))}, (_, k) => cap + (k + 1) * STEP) : [];
  const cands = [...widths, ...wider].flatMap(m => {
    const q = column(qIds, m), gap = gapFor(q.w), room = w + 0.5 - q.w - gap;
    if (room < MIN_BOX) return [];
    // an answer may be as wide as the room: its second line (`sub`) stays on one line when it can (an explicit maxNodeW still caps it)
    for (let am = Math.min(band.maxNodeW ?? Infinity, Math.floor(room)); ; am -= STEP) {
      const a = column(aIds, Math.max(am, MIN_BOX));
      if (a.w <= room) return [{q, a, gap, wider: m > cap, h: total(q, a), ok: q.lines.every(l => l.label.length < 2 || [...must(l.label.at(-1))].length >= TAIL)}];
      if (am <= MIN_BOX) return [];
    }
  });
  // fewest lines (the shortest figure) first; of those a wrap with no stray last line; then the narrower column (ADR 0083 D2)
  type Cand = (typeof cands)[number];
  const pick = (list: Cand[]): Cand | undefined => list.reduce<Cand | undefined>((b, c) => !b || (c.h !== b.h ? c.h < b.h : c.ok !== b.ok ? c.ok : c.q.w < b.q.w) ? c : b, undefined);
  const centred = pick(cands.filter(c => !c.wider)), best = pick(cands);
  if (!best) {
    const q = column(qIds, MIN_BOX), a = column(aIds, MIN_BOX), need = q.w + gapFor(q.w) + a.w;
    return {noFit: true, failure: frame => fitFailure('decisionLadder()', w, [{label: `narrowest wrap (questions ${q.w}px, answers ${a.w}px)`, w: Math.ceil(need), h: total(q, a) + gaps}],
      // the band sits inside the diagram's margins (40px when not told): the width to write is the one the figure needs plus them
      `${widenTo(widerThan([{label: '', w: need, h: 0}], marginsOf(w, frame) ?? 40), frame)} or shorten the text`, ['the other direction (a ladder always has the questions down the left, the answers on their rows)'], undefined, undefined, frame)};
  }
  // every row's rect first (the "no" arrow of a row ends at the next one)
  // The gap between two rows is 32 (scaled by the figure's spacing), and no less than the no chip and the next yes chip need. A figure taller than a 16:9 slide
  // allows (LADDER_SLIDE_ASPECT) packs the gaps toward GAP_FLOOR first: the slide then draws it larger, as its height is what holds it back.
  // The gap is one value for every row (even spacing). The no chip hangs right of the arrow in the question column and the next yes chip sits between the columns: when they
  // are side by side, the strip needs only the no chip's height; when they are not, the yes chip's rise above its row (a short row) is added, for the tallest of them.
  // Decided at the columns' own widths: 'stretch' only moves the chips apart (the no chip by half what the question column gains, the yes chip by all of it).
  const margins = env.margins ?? {x: 40, y: 40}; // the diagram's margins around the band (2 * padX, 2 * padY, ADR 0121 D2): the slide aspect is the diagram's
  const rowsOf = ({q: qc, a: ac, gap}: Cand) => {
    const heights = rowHs(qc, ac);
    const noRight = qc.w / 2 + 6 + noW, yesLeft = qc.w + gap / 2 - yesW / 2, clear = noW === 0 || yesW === 0 || noRight + 2 <= yesLeft;
    const needed = (noW ? lh + Math.round(3 * sp) : 0) + (clear ? 0 : Math.max(0, ...heights.map((_h, i) => rise(i + 1, heights[i + 1] ?? 0))));
    const rowGap = (g: number): number => Math.max(g, needed);
    const stacked = (g: number): number => rise(0, must(heights[0])) + heights.reduce((t, rh) => t + rh + rowGap(g), 0) + must(qc.lines[n]).h;
    let rowG = Math.round(32 * sp);
    while (tooTall(stacked(rowG), w, margins) && rowG > GAP_FLOOR) rowG = Math.max(GAP_FLOOR, rowG - 2);
    return {heights, gapOf: rowGap(rowG), h: stacked(rowG)};
  };
  // a wider question column has fewer lines, but its row gaps may pack less: 'stretch' is never taller than 'center'
  const chosen = centred && best !== centred && rowsOf(best).h > rowsOf(centred).h ? centred : best;
  const {q: qc, a: ac, gap} = chosen, {heights, gapOf} = rowsOf(chosen), diamond = state(0).shape === 'diamond';
  // 'stretch' (ADR 0121 D2): what is left of the band goes to the two columns by their widths (a diamond keeps its size: all of it to the answers); the gap between them stays
  const spare = stretch ? Math.max(0, w - qc.w - gap - ac.w) : 0, qw0 = diamond ? qc.w : qc.w + spare * qc.w / (qc.w + ac.w), aw0 = ac.w + spare - (qw0 - qc.w);
  const x0 = x + (stretch ? 0 : Math.max(0, (w - qc.w - gap - ac.w) / 2)), ax = x0 + qw0 + gap, cx = x0 + qw0 / 2;
  const out: LaidOutStates = {
    type: 'states', flavor: 'flowchart', arrange: 'ladder', id: band.id, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), x, y, w, h: 0,
    nodes: [], edges: [], texts: [], icons: [], labels: [], anchors: [], labelBoxes: [],
  };
  // box i of the states, laid out as `l` in rect r
  const place = (i: number, l: NodeLines, r: {x: number; y: number; w: number; h: number}) => {
    const s = state(i), textH = l.label.length * Math.round(roles.body * 1.4) + l.sub.length * Math.round(roles.note * 1.4), ind = numberedAt(i) ? lead : 0;
    out.nodes.push({...r, tone: s.tone ?? 'plain', ...(s.shape === 'diamond' ? {shape: 'diamond' as const} : {})});
    out.anchors.push({id: s.id, ...r});
    // a box as tall as its row holds its text in the middle (a box as tall as its text: no shift)
    out.texts.push(...nodeRuns({x: r.x + ind, y: s.shape === 'diamond' ? r.y + (r.h - textH) / 2 - 8 : r.y + (r.h - l.h) / 2, w: r.w - ind}, l, roles));
    if (ind) (out.badges ??= []).push({cx: r.x + LEAD_PAD + badge.r, cy: r.y + r.h / 2, r: badge.r, size: badge.size, label: String(i / 2 + 1)});
    out.labelBoxes.push({label: s.label, ...r});
    return r;
  };
  // arrow k (a 2 point line) and its chip, whose left edge is at `chipX(width)` and centre at height `cy`
  const arrow = (k: number, from: number, to: number, a: {x: number; y: number}, b: {x: number; y: number}, chipX: (cw: number) => number, cy: number): void => {
    const t = must(band.transitions[k]);
    out.edges.push({from: state(from).id, to: state(to).id, points: [a, b], line: t.line ?? 'solid', ...(t.tone ? {tone: t.tone} : {})});
    if (!t.label) return;
    const cw = chipW(k), box = {x: chipX(cw), y: cy - lh / 2, w: cw, h: lh};
    out.labels.push({text: t.label, ...box, tx: box.x + cw / 2, ty: box.y + S + 2, size: S, edge: out.edges.length - 1});
    out.labelBoxes.push({label: t.label, ...box});
  };
  const tops: number[] = [];
  let cy = y + rise(0, must(heights[0])); // the first yes chip rises above its row: the band starts above it
  for (const rh of heights) { tops.push(cy); cy += rh + gapOf; }
  // a question box is as tall as its row (as the answer is), so the gap between two boxes is the row gap in both columns, whatever an answer's second line adds; a diamond keeps its own height
  const qRect = (i: number) => {
    const l = must(qc.lines[i]), top = must(tops[i] ?? cy), rh = i < n ? must(heights[i]) : l.h, qw = diamond ? l.w : qw0, h = diamond || i === n ? l.h : rh;
    return {x: x0 + (qw0 - qw) / 2, y: top + (rh - h) / 2, w: qw, h};
  };
  for (const i of rows) {
    const rh = must(heights[i]), top = must(tops[i]), mid = top + rh / 2, al = must(ac.lines[i]);
    const qr = place(2 * i, must(qc.lines[i]), qRect(i)), ar = place(2 * i + 1, al, {x: ax, y: top, w: aw0, h: rh}), next = qRect(i + 1);
    arrow(2 * i, 2 * i, 2 * i + 1, {x: qr.x + qr.w, y: mid}, {x: ar.x, y: mid}, cw => (qr.x + qr.w + ar.x) / 2 - cw / 2, mid - lh / 2 - 3); // the yes chip: centred over the arrow, just above it
    arrow(2 * i + 1, 2 * i, 2 * i + 2, {x: cx, y: qr.y + qr.h}, {x: cx, y: next.y}, () => cx + 6, qr.y + qr.h + 2 + lh / 2); // the no chip: right of the arrow, at the top of it
  }
  place(2 * n, must(qc.lines[n]), qRect(n));
  out.h = qRect(n).y + must(qc.lines[n]).h - y;
  // The width that draws this figure larger on a slide: lay it out at the other widths and score each by the text scale of a slide's figure room (min(room w / W, room h / H) with
  // the room 0.47 as tall as wide; the diagram is the band + its margins, 2 * padX and 2 * padY). Named by `ladder-height-bound` only when it beats this width by 3 %. Only for a figure too tall for a slide.
  if (margins.x !== 40 || margins.y !== 40) out.margins = margins;
  if (!probe && tooTall(out.h, w, margins)) {
    const score = (bw: number, bh: number): number => Math.min(1 / (bw + margins.x), LADDER_SLIDE_ASPECT / (bh + margins.y)), now = score(w, out.h);
    let top = {w, h: out.h, s: now}, probes = 0;
    const at = (m: number): void => {
      if (m === w || m < 380 || m > 900) return;
      probes++;
      const l = layoutLadder(band, x, y, m, widthOf, roles, env, true);
      if (!isNoFit(l) && score(m, l.h) > top.s) top = {w: m, h: l.h, s: score(m, l.h)};
    };
    // A wider figure is never taller, so the widest one gives the least height there is: when even that cannot beat this width by 3 %, nothing can (one layout; a diamond ladder, whose height
    // does not depend on the width, ends here). Else a coarse pass (32px), then the 8px steps around its best.
    const widest = layoutLadder(band, x, y, 900, widthOf, roles, env, true);
    probes++;
    if (!isNoFit(widest) && LADDER_SLIDE_ASPECT / (widest.h + margins.y) >= now * 1.03) {
      for (let m = 380; m <= 900 && 1 / (m + margins.x) > top.s; m += 32) at(m); // a wider figure cannot beat the best so far once its width alone caps the scale below it
      const c = top.w;
      for (let m = c - 24; m <= c + 24 && 1 / (m + margins.x) > top.s; m += 8) at(m);
    }
    out.searched = probes;
    if (top.w !== w && top.s >= now * 1.03) out.betterW = {w: top.w, fromH: out.h, toH: top.h, gain: top.s / now};
  }
  return out;
}
