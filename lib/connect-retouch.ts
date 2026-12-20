// The retouch pass (ADR 0088 D2): after layout, before verify. A straight left/right connect() that crosses
// a group title becomes an elbow: the first bend (of 'end', 'start', 0.5, 0.25, 0.75, then a frame-gap bend)
// whose legs clear every rect wins, and the line is recorded with autoRoute: 'elbow'. A written bend: 'auto'
// whose path crosses a title is re-picked the same way (R2). Anything else is left for the checks.
import type {BandDef} from './band-def.ts';
import {must} from './must.ts';
import {across, connectSegmentHits, elbowLabelAt, elbowPoints, endCells, labelOffCanvas, labelRects, pathSegments, placeElbowLabel, sideOf, straightLabelPoint} from './connect-geometry.ts';
import {hidesArrow, labelCover} from './connect-rules.ts';
import {CONNECT_LABEL_SIZE} from './tokens.ts';
import type {LaidOutConnect} from './types/containers.ts';
import type {Bend, Point, Rect, Roles} from './types/core.ts';
import type {LaidOutBand} from './types/index.ts';
import {rectOverlap} from './verify-base.ts';
import type {CheckRect} from './types/verdicts.ts';

// rect a strictly contains rect b (same 0.5px margins as within() in verify-connect-geometry.ts).
const contains = (a: Rect, b: Rect): boolean =>
  b.x > a.x + 0.5 && b.y > a.y + 0.5 && b.x + b.w < a.x + a.w - 0.5 && b.y + b.h < a.y + a.h - 0.5;

/**
 * D2 conditions 1-4 (eligibility): a plain connect(), route straight and unwritten, facing left/right apart,
 * whose laid-out path crosses a group title. The facing test reuses U1's endCells()/across(), and the crossing
 * test the shared connectSegmentHits(), so every switched line is one the U1 advice fires on.
 */
export function canAutoElbow(c: LaidOutConnect, rects: CheckRect[]): boolean {
  if (c.route !== 'straight' || c.written?.route) return false;
  if (c.annot || c.under !== undefined || c.fan || c.plumb || c.via) return false;
  const cells = endCells(c, rects);
  if (!cells || !across(c, ...cells)) return false;
  return c.pathSegments.some(seg => rects.some(r => r.title === true && connectSegmentHits(c, seg, r) !== null));
}

/**
 * D2's frame-gap bend: the outermost framed group holding the from end but not the to end (or, when the from
 * end is bare, the to end's), and the middle of the gap between the from box's facing edge and the frame's
 * facing edge, as a bend fraction. Undefined when there is no such frame, the gap is under 16px, or the
 * fraction would fall outside the line.
 */
export function gapBend(c: LaidOutConnect, rects: CheckRect[], frames: readonly Rect[]): number | undefined {
  const cells = endCells(c, rects);
  if (!cells) return undefined;
  const [fromBox, toBox] = cells;
  const outermost = (own: Rect, other: Rect): Rect | undefined =>
    frames.filter(f => contains(f, own) && !contains(f, other)).sort((a, b) => (b.w * b.h) - (a.w * a.h))[0];
  const rightward = toBox.x >= fromBox.x + fromBox.w; // eligibility guarantees facing left/right apart, so the cell order says the direction
  const boxEdge = rightward ? fromBox.x + fromBox.w : fromBox.x;
  const gf = outermost(fromBox, toBox);
  let frameEdge: number | undefined;
  if (gf !== undefined) frameEdge = rightward ? gf.x + gf.w : gf.x;
  else {
    const gt = outermost(toBox, fromBox);
    if (gt === undefined) return undefined;
    frameEdge = rightward ? gt.x : gt.x + gt.w;
  }
  const gap = Math.abs(frameEdge - boxEdge);
  if (gap < 16) return undefined;
  const bend = ((boxEdge + frameEdge) / 2 - c.from.x) / (c.to.x - c.from.x);
  return bend > 0 && bend < 1 ? bend : undefined;
}

function clearOf(c: LaidOutConnect, segs: readonly Rect[], rects: CheckRect[]): boolean {
  return !rects.some(r => segs.some(seg => connectSegmentHits(c, seg, r) !== null));
}

/** The label width back out of a laid-out label box (labelRects() is exactly invertible). */
function labelWidthOf(c: LaidOutConnect): number | undefined {
  if (c.label === undefined || c.labelBox === undefined) return undefined;
  return c.chip ? c.labelBox.w - 16 : c.labelBox.w;
}

function relabelled(c: LaidOutConnect, points: Point[], roles: Roles, ends: {from: Rect; to: Rect}): Pick<LaidOutConnect, 'labelX' | 'labelY' | 'labelBox' | 'chipBox'> {
  const lw = labelWidthOf(c);
  if (lw === undefined) return {labelX: c.labelX, labelY: c.labelY, labelBox: c.labelBox, chipBox: c.chipBox};
  // mirrors resolveConnect: a written labelAt on a 4-point elbow rides the path share (ADR 0088 U5); any other elbow rides placeElbowLabel (ADR 0089 D4-6: a 3-point L reads labelAt as the diagonal spot); anything shorter the straight formula
  const at = c.written?.labelAt && points.length === 4
    ? elbowLabelAt(points, c.labelAt, c.chip, lw, roles)
    : points.length === 4 || points.length === 3
    ? placeElbowLabel(c.chip, points, lw, ends, c.labelAt, roles.connectLabel ?? CONNECT_LABEL_SIZE)
    : {labelX: Math.round(c.from.x + (c.to.x - c.from.x) * (c.labelAt ?? 0.5)), labelY: Math.round(c.from.y + (c.to.y - c.from.y) * (c.labelAt ?? 0.5) + (c.chip ? 5 : -6))};
  const {labelBox, chipBox} = labelRects(lw, roles, c.chip, at.labelX, at.labelY);
  return {labelX: at.labelX, labelY: at.labelY, labelBox, chipBox};
}

/** An elbow candidate over c's own endpoints: its legs, or null when any leg hits an obstacle. */
function tryBend(c: LaidOutConnect, bend: Bend, rects: CheckRect[], roles: Roles, ends: {from: Rect; to: Rect}, mark: boolean): LaidOutConnect | null {
  const points = elbowPoints(bend, c.bendOffset, c.from, c.to, sideOf(c.fromLabel));
  const segments = pathSegments(points);
  if (!clearOf(c, segments, rects)) return null;
  return {...c, route: 'elbow', bend, points, pathSegments: segments, ...relabelled(c, points, roles, ends), ...(mark ? {autoRoute: 'elbow' as const} : {})};
}

/** R2: a bend: 'auto' whose path crosses a title is re-picked among the same 5 bends in the same order, now avoiding titles too. Written route/bend stay as the author set them (no autoRoute mark: auto means any bend). This also covers DSL-made autos (swimlane() flows default to bend: 'auto'): only erroring figures change either way. */
function repickAuto(c: LaidOutConnect, rects: CheckRect[], roles: Roles, ends: {from: Rect; to: Rect}): LaidOutConnect | null {
  if (!(c.route === 'elbow' && c.bend === 'auto')) return null;
  if (c.fan || c.plumb || c.via) return null;
  if (!c.pathSegments.some(seg => rects.some(r => r.title === true && connectSegmentHits(c, seg, r) !== null))) return null;
  for (const bend of ['end', 'start', 0.5, 0.25, 0.75] as const) {
    const switched = tryBend(c, bend, rects, roles, ends, false);
    if (switched) return switched;
  }
  return null;
}

/** Spots along a line to try for a failing label, nearest the middle first (same distance: the from side first). */
const SHIFT_TS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9];

/** D3 trigger: the label the layout left fails check (its box hits a solid rect, own ends included). */
export function labelFails(c: LaidOutConnect, rects: CheckRect[]): boolean {
  if (c.label === undefined || !c.labelBox) return false;
  return rects.some(r => rectOverlap(c.labelBox as Rect, r) !== null);
}

function placedIfClear(c: LaidOutConnect, labelX: number, labelY: number, lw: number, roles: Roles, rects: CheckRect[]): Pick<LaidOutConnect, 'labelX' | 'labelY' | 'labelBox' | 'chipBox'> | null {
  const {labelBox, chipBox} = labelRects(lw, roles, c.chip, labelX, labelY);
  if (rects.some(r => rectOverlap(labelBox, r) !== null)) return null;
  const cover = labelCover({points: c.points, labelBox, chipBox});
  if (cover && hidesArrow(cover)) return null;
  return {labelX, labelY, labelBox, chipBox};
}

/**
 * D3: slide a failing label along the line to the first tried spot that clears every rect without hiding
 * the arrow. Null keeps the current spot. Written labelAt, annots, loops and chips on elbows never move.
 */
export function shiftLabel(c: LaidOutConnect, rects: CheckRect[], roles: Roles): LaidOutConnect | null {
  if (c.label === undefined || !c.labelBox || c.written?.labelAt || c.annot) return null;
  if (!labelFails(c, rects)) return null;
  const lw = labelWidthOf(c);
  if (lw === undefined) return null;
  if (c.route === 'straight') {
    for (const t of SHIFT_TS) {
      const at = straightLabelPoint(c.from, c.to, t, c.chip, lw, roles);
      const placed = placedIfClear(c, at.labelX, at.labelY, lw, roles, rects);
      if (placed) return {...c, ...placed, labelAt: t};
    }
    return null;
  }
  if (c.route !== 'elbow' || c.chip) return null;
  const segs: {p0: Point; p1: Point; len: number; before: number}[] = [];
  let run = 0;
  for (let i = 0; i + 1 < c.points.length; i++) {
    const p0 = must(c.points[i]), p1 = must(c.points[i + 1]);
    const len = Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y);
    segs.push({p0, p1, len, before: run});
    run += len;
  }
  if (run <= 0) return null;
  const legs = segs.filter(s => s.p0.y === s.p1.y).sort((a, b) => b.len - a.len);
  for (const leg of legs) {
    for (const t of SHIFT_TS) {
      const x = leg.p0.x + (leg.p1.x - leg.p0.x) * t;
      const placed = placedIfClear(c, Math.round(x), Math.round(leg.p0.y - 6), lw, roles, rects);
      if (placed) return {...c, ...placed, labelAt: (leg.before + t * leg.len) / run};
    }
  }
  return null;
}

/**
 * A plain label beside a vertical straight line sits to its right; when that runs off the canvas (a line near the right edge),
 * mirror it to the left of the line, if it fits there and clears every rect and every other connect's line and label.
 * Null keeps it where it is (the check reports it).
 */
export function besideOnCanvas(c: LaidOutConnect, rects: CheckRect[], roles: Roles, canvas: {width: number; height: number}, others: readonly LaidOutConnect[] = []): LaidOutConnect | null {
  if (c.labelX === undefined || c.labelY === undefined || c.chip || c.annot || c.route !== 'straight') return null;
  if (Math.round(c.from.x) !== Math.round(c.to.x)) return null;
  const lw = labelWidthOf(c); // defined only with a label and its box
  if (lw === undefined || !labelOffCanvas(c.labelBox as Rect, canvas.width, canvas.height)) return null;
  const placed = placedIfClear(c, Math.round(2 * c.from.x - c.labelX), c.labelY, lw, roles, rects);
  if (!placed || labelOffCanvas(placed.labelBox as Rect, canvas.width, canvas.height)) return null;
  const box = placed.labelBox as Rect;
  const hits = others.some(o => o !== c && [...o.pathSegments, ...(o.labelBox ? [o.labelBox] : [])].some(r => rectOverlap(box, r) !== null));
  return hits ? null : {...c, ...placed};
}

/**
 * Run after layout (once, on the final geometry), before verify: straight title-crossers become elbows (D2),
 * erroring bend-autos are re-picked (R2), failing labels slide along the line (D3). Only figures that error
 * today can change: anything already clear keeps its path and its label spot. With the canvas given, a label beside a vertical
 * line that runs off it moves to the line's other side (besideOnCanvas).
 */
export function retouchConnects(
  connects: readonly LaidOutConnect[],
  laidOut: readonly LaidOutBand[],
  rects: CheckRect[],
  roles: Roles,
  definitionOf: (band: LaidOutBand) => BandDef | undefined,
  canvas?: {width: number; height: number},
): LaidOutConnect[] {
  const frames: Rect[] = [];
  for (const b of laidOut) {
    const f = definitionOf(b)?.connectFrame?.(b as never);
    if (f) frames.push(f);
  }
  // like the check (verify-core.ts), a backdrop picture is not an obstacle: legs may cross it
  const solid = rects.filter(r => !r.backdrop);
  const done: LaidOutConnect[] = [];
  for (const [i, c] of connects.entries()) {
    let out = c;
    if (canAutoElbow(c, solid)) {
      const bends: Bend[] = ['end', 'start', 0.5, 0.25, 0.75];
      const gap = gapBend(c, solid, frames);
      if (gap !== undefined) bends.push(gap);
      for (const bend of bends) {
        const switched = tryBend(c, bend, solid, roles, endsOf(c, solid), true);
        if (switched) { out = switched; break; }
      }
    } else out = repickAuto(c, solid, roles, endsOf(c, solid)) ?? c;
    out = shiftLabel(out, solid, roles) ?? out;
    // the other lines as they stand: the ones already retouched, and the rest as laid out
    if (canvas) out = besideOnCanvas(out, solid, roles, canvas, [...done, ...connects.slice(i + 1)]) ?? out;
    done.push(out);
  }
  return done;
}

function endsOf(c: LaidOutConnect, rects: CheckRect[]): {from: Rect; to: Rect} {
  const cells = endCells(c, rects);
  if (cells) return {from: cells[0], to: cells[1]};
  const box = (p: Point): Rect => ({x: p.x, y: p.y, w: 0, h: 0});
  return {from: box(c.from), to: box(c.to)};
}
