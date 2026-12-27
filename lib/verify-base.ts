// Geometry helpers the per-band-type checks of verify-handlers.ts share.

import {must} from './must.ts';
import {statesWords} from './states-words.ts';
import type {SourceRef} from './source-ref.ts';
import type {Rect} from './types/core.ts';
import type {Issue} from './types/verdicts.ts';

export const CONTRAST_THRESHOLD = 70; // same threshold lint-svg.ts's own contrast check uses

export function issueAt(message: string, loc?: SourceRef, related?: SourceRef): Issue {
  return {message, ...(loc ? {loc} : {}), ...(related ? {related: [related]} : {})};
}

/**
 * Returns the overlap {dx,dy} if two rects share more than `tolerance`px of area in both axes, else null. Rects that merely
 * touch at a shared edge (adjacent row children, a box and the row's own bounding rect) are not overlaps.
 */
export function rectOverlap(a: Rect, b: Rect, tolerance = 0.5): {dx: number; dy: number} | null {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (ox <= tolerance || oy <= tolerance) return null;
  return {dx: ox, dy: oy};
}

export function labelOf(band: object): string {
  // bands name themselves differently (box title, banner headline, caption text, or just an id)
  const b = band as {title?: string; headline?: string; id?: string; text?: string};
  return b.title ?? b.headline ?? b.id ?? b.text ?? '(band)';
}

export const neverTogether = (a: {reveal?: number; until?: number}, b: {reveal?: number; until?: number}): boolean =>
  (a.until !== undefined && a.until <= (b.reveal ?? 0)) || (b.until !== undefined && b.until <= (a.reveal ?? 0));

type Pt = {x: number; y: number};
/** The 1px-padded box of one straight run of a route. */
export const segBox = (p: Pt, q: Pt): Rect => ({x: Math.min(p.x, q.x) - 1, y: Math.min(p.y, q.y) - 1, w: Math.abs(p.x - q.x) + 2, h: Math.abs(p.y - q.y) + 2});
/** Does any run of the route touch `r`? */
export const routeHits = (points: readonly Pt[], r: Rect): boolean => points.slice(1).some((q, m) => !!rectOverlap(r, segBox(must(points[m]), q)));
/** For each route and each node it does not start or end at: the first run that touches the node reports once (`say`). */
export function routesThroughNodes<E extends {from: string; to: string; points: readonly Pt[]}, N extends Rect & {id: string}>(
  edges: readonly E[], nodes: readonly N[], say: (e: E, n: N) => string,
): string[] {
  const problems: string[] = [];
  for (const e of edges) {
    for (const n of nodes) {
      if (n.id === e.from || n.id === e.to) continue;
      for (let i = 0; i + 1 < e.points.length; i++) {
        if (rectOverlap(segBox(must(e.points[i]), must(e.points[i + 1])), n)) {
          problems.push(say(e, n));
          break;
        }
      }
    }
  }
  return problems;
}

/** Every pair (earlier, later) of `items` that overlap: `report(a, b, overlap)`. */
export function eachOverlap<T extends Rect>(items: readonly T[], report: (a: T, b: T, o: {dx: number; dy: number}, i: number, j: number) => void): void {
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = must(items[i]), b = must(items[j]), o = rectOverlap(a, b);
    if (o) report(a, b, o, i, j);
  }
}

export const dxdy = (o: {dx: number; dy: number}): string => `${Math.round(o.dx)}x${Math.round(o.dy)}px`;
/** Past the left or right edge of the figure. */
export const outsideX = (r: Rect, fig: Rect): boolean => r.x < fig.x - 0.5 || r.x + r.w > fig.x + fig.w + 0.5;
/** Past any edge of the figure. */
export const outsideBox = (r: Rect, fig: Rect): boolean => outsideX(r, fig) || r.y < fig.y - 0.5 || r.y + r.h > fig.y + fig.h + 0.5;

/**
 * What the check finds wrong in a laid-out state diagram: a transition through a state it does not touch, a label chip outside the figure, on a state, on another arrow or on another chip.
 * `canvas`: the whole picture, known to the check only. The check (verify-handlers.ts) and the layout (states.ts: `density: 'compact'` falls back to the normal gaps when this finds more) use the same list.
 */
export function statesProblems(band: Rect & {flavor?: 'flowchart'; arrange?: 'ladder'; edges: readonly {from: string; to: string; points: readonly Pt[]; outer?: true}[]; anchors: readonly (Rect & {id: string})[]; labels: readonly (Rect & {text: string; edge: number})[]}, canvas?: Rect): string[] {
  const w = statesWords(band.flavor, band.arrange);
  const problems = routesThroughNodes(band.edges, band.anchors, (e, n) => `${w.prefix}: ${w.edge} ${e.from} -> ${e.to} runs through ${w.node} "${n.id}" (reorder the ${w.node}s, or change dir)`);
  for (const [i, l] of band.labels.entries()) {
    if (outsideX(l, band)) problems.push(`${w.prefix}: label "${l.text}" runs outside the figure (shorten it or widen the figure)`);
    // ADR 0123 D3.7: an outer arrow's label (route: 'outer') has its room inside the band, above and below too
    else if (band.edges[l.edge]?.outer && outsideBox(l, band)) problems.push(`${w.prefix}: label "${l.text}" runs outside the figure above or below (shorten it, or remove route: 'outer' from its ${w.edge})`);
    // #670: what svg-lint stops the build for (a chip past the top or bottom of the picture, by its 2px), the check finds too
    else if (canvas && (l.y < canvas.y - 2 || l.y + l.h > canvas.y + canvas.h + 2)) problems.push(`${w.prefix}: label "${l.text}" runs outside the picture above or below (raise pad.y, shorten the label, or change dir)`);
    for (const n of band.anchors) if (rectOverlap(l, n)) problems.push(`${w.prefix}: label "${l.text}" overlaps ${w.node} "${n.id}" (shorten the label)`);
    band.edges.forEach((e, k) => { // the chip is white: on another arrow it would cut it
      if (k !== l.edge && routeHits(e.points, l)) problems.push(`${w.prefix}: label "${l.text}" sits on the arrow ${e.from} -> ${e.to} (it belongs to another arrow)`);
    });
    for (let j = i + 1; j < band.labels.length; j++) {
      const other = must(band.labels[j]), o = rectOverlap(l, other);
      if (o) problems.push(`${w.prefix}: label "${l.text}" overlaps label "${other.text}" by ${dxdy(o)}`);
    }
  }
  return problems;
}
