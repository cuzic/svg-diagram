// The retouch pass (ADR 0088 D2): after layout, before verify. A straight left/right connect() that crosses
// a group title becomes an elbow: the first bend (of 'end', 'start', 0.5, 0.25, 0.75, then a frame-gap bend)
// whose legs clear every rect wins, and the line is recorded with autoRoute: 'elbow'. A written bend: 'auto'
// whose path crosses a title is re-picked the same way (R2). Anything else is left for the checks.
import type {BandDef} from './band-def.ts';
import {across, connectSegmentHits, elbowPoints, endCells, labelRects, pathSegments, placeElbowLabel, sideOf} from './connect-geometry.ts';
import {CONNECT_LABEL_SIZE} from './tokens.ts';
import type {LaidOutConnect} from './types/containers.ts';
import type {Bend, Point, Rect, Roles} from './types/core.ts';
import type {LaidOutBand} from './types/index.ts';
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
  // mirrors resolveConnect: a 4-point elbow rides placeElbowLabel, a 3-point one too, anything shorter the labelAt formula
  const at = points.length === 4 || points.length === 3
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

/**
 * Run after layout (once, on the final geometry), before verify: straight title-crossers become elbows (D2),
 * erroring bend-autos are re-picked (R2). Only figures that error today can change: anything already clear
 * keeps its path, and a switch only lands on legs clear of every rect.
 */
export function retouchConnects(
  connects: readonly LaidOutConnect[],
  laidOut: readonly LaidOutBand[],
  rects: CheckRect[],
  roles: Roles,
  definitionOf: (band: LaidOutBand) => BandDef | undefined,
): LaidOutConnect[] {
  const frames: Rect[] = [];
  for (const b of laidOut) {
    const f = definitionOf(b)?.connectFrame?.(b as never);
    if (f) frames.push(f);
  }
  // like the check (verify-core.ts), a backdrop picture is not an obstacle: legs may cross it
  const solid = rects.filter(r => !r.backdrop);
  return connects.map(c => {
    if (canAutoElbow(c, solid)) {
      const bends: Bend[] = ['end', 'start', 0.5, 0.25, 0.75];
      const gap = gapBend(c, solid, frames);
      if (gap !== undefined) bends.push(gap);
      for (const bend of bends) {
        const switched = tryBend(c, bend, solid, roles, endsOf(c, solid), true);
        if (switched) return switched;
      }
      return c;
    }
    return repickAuto(c, solid, roles, endsOf(c, solid)) ?? c;
  });
}

function endsOf(c: LaidOutConnect, rects: CheckRect[]): {from: Rect; to: Rect} {
  const cells = endCells(c, rects);
  if (cells) return {from: cells[0], to: cells[1]};
  const box = (p: Point): Rect => ({x: p.x, y: p.y, w: 0, h: 0});
  return {from: box(c.from), to: box(c.to)};
}
