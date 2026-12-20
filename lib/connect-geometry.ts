import {textWidth} from './atoms.ts';
import {must} from './must.ts';
import {CONNECT_LABEL_SIZE} from './tokens.ts';
import {rectOverlap} from './verify-base.ts';
import type {ConnectBand, LaidOutConnect} from './types/containers.ts';
import type {ConnectRef, Point, Rect, Roles, WidthOf} from './types/core.ts';
import type {CheckRect} from './types/verdicts.ts';

// 'id', 'id:side', or 'id:side@t' — t (0..1) slides the anchor along that side
// (default 0.5) so several connectors can leave/enter the same side in parallel.
/** The side a connect ref names (`'p:right@0.5'` → `'right'`; missing or bare → `'center'`). */
export const sideOf = (ref: string): string => (ref.split(':')[1] ?? 'center').split('@')[0] ?? 'center';
export function parseRef(ref: string): ConnectRef {
  const [id, sideAt] = ref.split(':');
  const [side, at] = (sideAt ?? 'center').split('@');
  return {id: must(id), side: must(side), at: at === undefined ? 0.5 : Number(at)};
}

/** The width of a connect's label text (the chip, if any, is 16px wider). */
export const connectLabelWidth = (label: string, roles: Roles, widthOf: WidthOf): number => textWidth(widthOf, label, roles.connectLabel ?? CONNECT_LABEL_SIZE, 400);

/**
 * The rectangle a connect's label takes, its text baseline at (labelX, labelY): the text itself, or, for a chip, the pill (24px high at 14px, taller for a larger text so a
 * descender stays 3px inside; centred on the line: labelY is the line + 5) and 16px wider than the text (then `labelBox` is the chip too). One formula for the layout and for labelRoom() (lib/connect-rules.ts, ADR 0069 D1).
 */
export function labelRects(labelWidth: number, roles: Roles, chip: boolean, labelX = 0, labelY = 0): {labelBox: Rect; chipBox?: Rect} {
  const size = roles.connectLabel ?? CONNECT_LABEL_SIZE;
  if (chip) { const h = Math.max(24, 2 * Math.ceil(0.625 * size + 3)), chipBox = {x: labelX - (labelWidth + 16) / 2, y: labelY - 5 - h / 2, w: labelWidth + 16, h}; return {labelBox: chipBox, chipBox}; }
  return {labelBox: {x: labelX - labelWidth / 2, y: labelY - size, w: labelWidth, h: size + 4}};
}

/**
 * How far (px) a connect label's box keeps in from the canvas's left and right edges. The width is estimated from the font
 * files, and a browser draws it a little wider: a 10-character 32px label estimated at 316px draws 320px, 2px past each end
 * of its centred box, so a label flush with the edge by the estimate is cut off by 2px. Top and bottom need nothing: the box
 * is already 4px taller than the text.
 */
export const LABEL_EDGE = 2;

/** A connect label box that leaves the canvas: past any edge, with the 0.5px slack of the other canvas checks, and LABEL_EDGE in from the sides. */
export const labelOffCanvas = (r: Rect, width: number, height: number): boolean =>
  r.x < LABEL_EDGE - 0.5 || r.y < -0.5 || r.x + r.w > width - LABEL_EDGE + 0.5 || r.y + r.h > height + 0.5;

const CONNECT_STROKE_PAD = 3; // half-thickness allowance so a perfectly horizontal/vertical path segment still has a non-zero-area bbox to check

function segRect(x0: number, y0: number, x1: number, y1: number): Rect {
  const xa = Math.min(x0, x1), xb = Math.max(x0, x1);
  const ya = Math.min(y0, y1), yb = Math.max(y0, y1);
  return {x: xa - CONNECT_STROKE_PAD, y: ya - CONNECT_STROKE_PAD, w: (xb - xa) + 2 * CONNECT_STROKE_PAD, h: (yb - ya) + 2 * CONNECT_STROKE_PAD};
}

// Polyline the connector follows. 'straight' is a single segment; 'loop-under'
// is down/across/up; 'elbow' is orthogonal — vertical-horizontal-vertical when
// leaving a top/bottom side, horizontal-vertical-horizontal when leaving a
// left/right side (`bend`, 0..1, is where the middle leg sits between the two
// endpoints). Collinear/duplicate points are dropped so a degenerate elbow
// (aligned endpoints) is just a straight line.
/** An elbow's polyline on its own (ADR 0088 D2): the retouch pass needs only this, without the loop routes. */
export function elbowPoints(bend: ConnectBand['bend'], bendOffset: number | undefined, from: Point, to: Point, fromSide: string): Point[] {
  const vertical = fromSide === 'top' || fromSide === 'bottom' || (fromSide === 'center' && Math.abs(to.y - from.y) > Math.abs(to.x - from.x));
  let pts: Point[];
  if (vertical) {
    const midY = bend === 'end' ? to.y - Math.sign(to.y - from.y) * (bendOffset ?? 14) : bend === 'start' ? from.y + Math.sign(to.y - from.y) * (bendOffset ?? 14) : from.y + (to.y - from.y) * (bend as number); // 'auto' only reaches here from resolveConnect, which replaces the result
    pts = [from, {x: from.x, y: midY}, {x: to.x, y: midY}, to];
  } else {
    const midX = bend === 'end' ? to.x - Math.sign(to.x - from.x) * (bendOffset ?? 14) : bend === 'start' ? from.x + Math.sign(to.x - from.x) * (bendOffset ?? 14) : from.x + (to.x - from.x) * (bend as number);
    pts = [from, {x: midX, y: from.y}, {x: midX, y: to.y}, to];
  }
  return pts.filter((p, i) => i === 0 || p.x !== must(pts[i - 1]).x || p.y !== must(pts[i - 1]).y);
}

export function routePoints(band: Pick<ConnectBand, 'route' | 'bend' | 'bendOffset' | 'dip'>, from: Point, to: Point, fromSide: string): Point[] {
  let pts: Point[];
  if (band.route === 'loop-side') {
    // out past the shared side, along it, and back in: the way round a column (or row) of boxes that a straight line would cut through
    if (fromSide === 'top') { const y = Math.min(from.y, to.y) - band.dip; pts = [from, {x: from.x, y}, {x: to.x, y}, to]; }
    else { const x = fromSide === 'left' ? Math.min(from.x, to.x) - band.dip : Math.max(from.x, to.x) + band.dip; pts = [from, {x, y: from.y}, {x, y: to.y}, to]; }
  } else if (band.route === 'loop-under') {
    const midY = Math.max(from.y, to.y) + band.dip;
    pts = [from, {x: from.x, y: midY}, {x: to.x, y: midY}, to];
  } else if (band.route === 'elbow') {
    return elbowPoints(band.bend, band.bendOffset, from, to, fromSide);
  } else {
    pts = [from, to];
  }
  return pts.filter((p, i) => i === 0 || p.x !== must(pts[i - 1]).x || p.y !== must(pts[i - 1]).y);
}

// The path's ink as a list of thin segment rects rather than one bounding
// box — a loop-under/elbow path's bbox would cover empty space that other
// boxes legitimately occupy.
/** A label anchor on a line point: plain labels ride above it, chips on it; `beside` (a plain label on a vertical line) puts it to the right. */
function labelAnchor(x: number, y: number, beside: boolean, chip: boolean, labelWidth: number, roles: Roles): {labelX: number; labelY: number} {
  if (beside) return {labelX: Math.round(x + labelWidth / 2 + 8), labelY: Math.round(y + (roles.connectLabel ?? CONNECT_LABEL_SIZE) / 2 - 2)};
  return {labelX: Math.round(x), labelY: Math.round(y + (chip ? 5 : -6))};
}

/** The label anchor for a straight connect at t (resolveConnect's formula, shared with the U5 shift search): plain labels ride above the point, chips on it; a plain label on a vertical line sits beside it. */
export function straightLabelPoint(from: Point, to: Point, t: number, chip: boolean, labelWidth: number, roles: Roles): {labelX: number; labelY: number} {
  const beside = !chip && Math.round(from.x) === Math.round(to.x);
  return labelAnchor(beside ? from.x : from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, beside, chip, labelWidth, roles);
}

/** The point at share f of a polyline's length (past either end reads the endpoint). */
export function pathPointAt(points: readonly Point[], f: number): {x: number; y: number; vertical: boolean} {
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p = must(points[i]), q = must(points[i + 1]);
    const len = Math.abs(q.x - p.x) + Math.abs(q.y - p.y); // elbow legs are axis-aligned
    lens.push(len);
    total += len;
  }
  let rest = total * f;
  for (let i = 0; i + 1 < points.length; i++) {
    const len = must(lens[i]);
    if (rest <= len) {
      const p = must(points[i]), q = must(points[i + 1]), t = len === 0 ? 0 : rest / len;
      return {x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, vertical: p.x === q.x && p.y !== q.y};
    }
    rest -= len;
  }
  const last = must(points[points.length - 1]);
  return {x: last.x, y: last.y, vertical: false};
}

/** The label anchor at share f of an elbow's path length (a written labelAt, ADR 0088 U5): plain labels ride above the point, chips on it; on a vertical leg a plain label sits beside it, as on a vertical straight. */
export function elbowLabelAt(points: readonly Point[], f: number, chip: boolean, labelWidth: number, roles: Roles): {labelX: number; labelY: number} {
  const at = pathPointAt(points, f);
  return labelAnchor(at.x, at.y, !chip && at.vertical, chip, labelWidth, roles);
}

/**
 * Where an elbow's label sits, shared by resolveConnect and the retouch pass (ADR 0088 D2).
 * 4 points: the middle of the first leg (the middle, horizontal leg for a vertical-first elbow); a chip goes to the first spot on the longest leg where the pill touches neither endpoint box.
 * 3 points (an L, ADR 0089 D4-6): the labelAt spot on the from-to diagonal stays when it lies on the line (within 6px of a leg), so figures that were fine do not move. Off the line, a chip takes the longest-leg search above, and a plain label the middle of the horizontal leg, else beside the vertical leg (on the outer side of the L; `size` is the label font size, as labelRects uses), else the diagonal spot, whichever first clears both endpoint boxes. `labelAt` matters only for that diagonal spot.
 */
export function placeElbowLabel(chip: boolean, points: readonly Point[], labelWidth: number, ends: {from: Rect; to: Rect}, labelAt = 0.5, size = CONNECT_LABEL_SIZE): {labelX: number; labelY: number} {
  // vertical-first: label rides the middle (horizontal) leg; horizontal-
  // first: it rides the first leg, so a fan of branches from one box
  // gets labels at distinct x positions.
  const a = must(points[0]), b = must(points[1]), c2 = must(points[2]);
  const hit = (r: Rect, bx: Rect) => !(bx.x + bx.w <= r.x || r.x + r.w <= bx.x || bx.y + bx.h <= r.y || r.y + r.h <= bx.y);
  if (points.length === 3) {
    const dx = a.x + (c2.x - a.x) * labelAt, dy0 = a.y + (c2.y - a.y) * labelAt;
    const diagonal = {labelX: Math.round(dx), labelY: Math.round(dy0 + (chip ? 5 : -6))};
    if (Math.min(Math.abs(dx - b.x), Math.abs(dy0 - b.y)) <= 6) return diagonal;
    if (!chip) {
      const vf = a.x === b.x, h0 = vf ? b : a, h1 = vf ? c2 : b, v0 = vf ? a : b, v1 = vf ? b : c2; // the horizontal and the vertical leg
      const sign = (vf ? c2.x : a.x) > v0.x ? -1 : 1, lo = Math.min(ends.from.x, ends.to.x), hi = Math.max(ends.from.x + ends.from.w, ends.to.x + ends.to.w), vy = Math.round((v0.y + v1.y) / 2 + size / 2 - 2);
      // beside the vertical leg: the outer side of the L first, unless it would leave the span of the two end boxes (a stand-in for the figure's edge); the inner side is judged by the boxes alone
      const spots = [{labelX: Math.round((h0.x + h1.x) / 2), labelY: Math.round(h0.y - 6)}, ...[sign, -sign].map(sg => ({labelX: Math.round(v0.x + sg * (labelWidth / 2 + 8)), labelY: vy}))];
      return spots.find(({labelX, labelY}, i) => { const bx = {x: labelX - labelWidth / 2, y: labelY - size, w: labelWidth, h: size + 4}; return (i !== 1 || (bx.x >= lo && bx.x + bx.w <= hi)) && !hit(ends.from, bx) && !hit(ends.to, bx); }) ?? diagonal;
    }
  }
  const [p, q] = a.x === b.x ? [b, c2] : [a, b];
  const dy = chip ? 5 : -6; // a chip sits ON the line; a plain label sits above it
  let labelX = Math.round((p.x + q.x) / 2), labelY = Math.round(p.y + dy);
  // A chip sits on the longest leg, at the first spot along it where the pill touches neither endpoint box.
  if (chip && points.length >= 3) {
    const cw2 = labelWidth + 16, ch = must(labelRects(labelWidth, {connectLabel: size} as Roles, true).chipBox).h; // the pill labelRects draws: taller than 24 for a large text
    const legs: {p0: Point; p1: Point; len: number}[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = must(points[i]), p1 = must(points[i + 1]);
      legs.push({p0, p1, len: Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y)});
    }
    legs.sort((x, y) => y.len - x.len);
    let pick: {mx: number; my: number} | null = null;
    // positions along a leg to try for a chip, nearest the middle first (built per call: a module-level Array.from would run at import time)
    const chipTs = Array.from({length: 41}, (_, i) => 0.1 + i * 0.02).sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5));
    for (const l of legs) {
      if (l.len < ch) continue;
      for (const t of chipTs) {
        const mx = l.p0.x + (l.p1.x - l.p0.x) * t, my = l.p0.y + (l.p1.y - l.p0.y) * t;
        const bx = {x: mx - cw2 / 2, y: my - ch / 2, w: cw2, h: ch};
        if (!hit(ends.from, bx) && !hit(ends.to, bx)) { pick = {mx, my}; break; }
      }
      if (pick) break;
    }
    if (pick) { labelX = Math.round(pick.mx); labelY = Math.round(pick.my + dy); }
  }
  return {labelX, labelY};
}

export function pathSegments(points: Point[]): Rect[] {
  const segs: Rect[] = [];
  for (let i = 0; i < points.length - 1; i++) segs.push(segRect(must(points[i]).x, must(points[i]).y, must(points[i + 1]).x, must(points[i + 1]).y));
  return segs;
}

function within(r: Rect, a: Rect): boolean {
  return Math.min(r.x + r.w, a.x + a.w) - Math.max(r.x, a.x) > 0.5 && Math.min(r.y + r.h, a.y + a.h) - Math.max(r.y, a.y) > 0.5;
}

// Whether rect r is one of c's own ends: the boxes it leaves / enters (an end that is a row / a column of a row
// owns the boxes in it; a box spanning several columns belongs to each of them), their holders, or the boxes in
// a frame an end stops on (connect({via})).
export function isOwnConnectEnd(c: Pick<LaidOutConnect, 'fromId' | 'toId' | 'fromArea' | 'toArea' | 'fromVia' | 'toVia'>, r: CheckRect): boolean {
  return (r.id !== null && (r.id === c.fromId || r.id === c.toId)) || !!r.holds?.some(h => h === c.fromId || h === c.toId)
    || (c.fromArea !== undefined && within(r, c.fromArea)) || (c.toArea !== undefined && within(r, c.toArea))
    || (c.fromVia !== undefined && within(r, c.fromVia)) || (c.toVia !== undefined && within(r, c.toVia));
}

/**
 * Shared by checkConnects and the retouch pass (ADR 0088 D2/M1): the overlap of c's i-th path segment with
 * rect r, unless r is one of c's own ends. The 0.5px tolerance comes from rectOverlap (and from within() above).
 * A slanted leg's bounding rect also takes in the empty corners beside the line, so a box is a hit only when the
 * leg itself (from c.points) comes within the stroke reach of it; for a level or upright leg that is exactly its rect.
 */
export function connectSegmentHits(c: Pick<LaidOutConnect, 'fromId' | 'toId' | 'fromArea' | 'toArea' | 'fromVia' | 'toVia' | 'points' | 'pathSegments'>, i: number, r: CheckRect): {dx: number; dy: number} | null {
  if (isOwnConnectEnd(c, r)) return null;
  // The bounding-rect overlap settles the x and y axes; the line's normal is the last separating axis: a miss when
  // r's centre is further from the line than r's half-extent across it, grown by the stroke reach (2.5px: CONNECT_STROKE_PAD
  // less rectOverlap's 0.5px tolerance). Both sides are doubled and scaled by the leg's length. pathSegments(points) made
  // the segments, so leg i always has both points.
  const a = c.points[i] as Point, b = c.points[i + 1] as Point, dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs(dx * (2 * (r.y - a.y) + r.h) - dy * (2 * (r.x - a.x) + r.w)) < Math.abs(dx) * (r.h + 5) + Math.abs(dy) * (r.w + 5) ? rectOverlap(c.pathSegments[i] as Rect, r) : null;
}

/**
 * The ends face left/right with the target cell apart on the facing side (ADR 0088 D2 condition 3):
 * `right → left` with the to cell right of the from cell, or the mirror. The elbow's middle leg
 * fits between the cells only then; a backward line, or cells at the same x, keep the loop guidance.
 */
export function across(c: LaidOutConnect, from: Rect, to: Rect): boolean {
  const f = sideOf(c.fromLabel), t = sideOf(c.toLabel);
  return (f === 'right' && t === 'left' && to.x >= from.x + from.w) || (f === 'left' && t === 'right' && to.x + to.w <= from.x);
}

/** The two end cells of a connect (id lookup, else the row/column/areas end): undefined when an end has none. */
export function endCells(c: LaidOutConnect, rects: CheckRect[]): readonly [Rect, Rect] | undefined {
  const from = rects.find(r => r.id === c.fromId) ?? c.fromArea;
  const to = rects.find(r => r.id === c.toId) ?? c.toArea;
  return from && to ? [from, to] : undefined;
}
