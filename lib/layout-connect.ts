// connect() resolution: the "id:side@t" reference syntax, the polyline a connector follows, its label / chip placement, and
// bracket() / callout() annotations. Pure functions of the anchors laid out so far.

import type {LayoutCtx} from './layout-ctx.ts';
import {connectLabelWidth, elbowLabelAt, labelRects, parseRef, pathSegments, placeElbowLabel, routePoints, straightLabelPoint} from './connect-geometry.ts';
export {connectLabelWidth, labelRects, parseRef} from './connect-geometry.ts';
import {textWidth} from './atoms.ts';
import {resolveAnchor, unknownHint} from './scope-table.ts';
import type {ScopeTable} from './scope-table.ts';
import {CONNECT_LABEL_SIZE} from './tokens.ts';
import type {ConnectBand, LaidOutConnect} from './types/containers.ts';
import type {Anchor, Bend, ConnectRef, Point, Rect, Roles, WidthOf} from './types/core.ts';

import {must} from './must.ts';
/**
 * A reference as written, with its id turned into the name the anchor is registered under (ADR 0012): a qualified name is itself,
 * a bare id that only one scoped item answers to is that item's qualified name, and one several answer to throws. Without scoped
 * items (the usual case) the reference comes back as it is.
 */
export function resolveRef(ref: string, anchors: ReadonlyMap<string, Rect>, scopes?: ScopeTable): ConnectRef {
  const r = parseRef(ref);
  return scopes?.byBare.size ? {...r, id: resolveAnchor(scopes, r.id, n => anchors.has(n)) ?? r.id} : r;
}

function anchorPoint(rect: Rect, side: string, at = 0.5): Point {
  switch (side) {
    case 'left': return {x: rect.x, y: rect.y + rect.h * at};
    case 'right': return {x: rect.x + rect.w, y: rect.y + rect.h * at};
    case 'top': return {x: rect.x + rect.w * at, y: rect.y};
    case 'bottom': return {x: rect.x + rect.w * at, y: rect.y + rect.h};
    default: return {x: rect.x + rect.w / 2, y: rect.y + rect.h / 2};
  }
}

/** How far (px) a levelled end stays from the top and bottom of its box: clear of the rounded corners (rx 8). */
const LEVEL_CLEAR = 12;
/** How far (px) apart the two ends of a straight up-down line may be for levelSides to make it vertical: inside the flat edge of a chevron step even when ten share 900px. */
const NEAR_VERTICAL = 12;

/**
 * a.right → b.left (or a.left → b.right) between boxes of different heights: each side's middle is at a different y, so the
 * line would come out slightly slanted (or, as an elbow, with a tiny step). When one end's middle is well inside the other box's
 * height, only the other end moves (to that middle; when both qualify, the end on the taller box); otherwise, when the two heights overlap enough, both ends move to the middle
 * of the overlap. An arrow of a branch() fan moves only its target end, so the fan keeps one start. An end placed with `@` stays put.
 * a.bottom → b.top (or a.top → b.bottom), as a straight line whose ends are at most NEAR_VERTICAL apart, is the same across x (ADR 0146 U2):
 * a chevron step over a column box gets a vertical line, so a plain label sits beside it, not on it.
 */
function levelSides(band: ConnectBand, fromSide: string, toSide: string, fromRect: Rect, toRect: Rect, from: Point, to: Point): void {
  if (band.route !== 'straight' && band.route !== 'elbow') return;
  const across = (a: string, b: string, ahead: boolean) => (fromSide === a && toSide === b && ahead) || (fromSide === b && toSide === a && !ahead);
  const sideways = across('right', 'left', to.x >= from.x), upDown = across('bottom', 'top', to.y >= from.y);
  const placed = (ref: string): boolean => /:[^:]*@/.test(ref);
  if ((!sideways && !upDown) || placed(band.from) || placed(band.to)) return;
  // up-down: only a straight line a few px off vertical (a chevron step over a column). An elbow, a fan of connects, a far diagonal keep
  // their shape: an elbow made straight loses the leg its label or chip sat on (PR #743 round 1)
  if (!sideways && (band.route !== 'straight' || Math.abs(from.x - to.x) > NEAR_VERTICAL)) return;
  const keepFrom = band.fan || !sideways; // a fan keeps one start; so do connects drawn from one end to several boxes below (PR #743 round 2)
  // the coordinate to level and the box's extent along it: y and height for a sideways line, x and width for an up-down one
  const [k, len] = sideways ? ['y', 'h'] as const : ['x', 'w'] as const;
  if (from[k] === to[k]) return;
  // a side that is not one straight edge (a chevron's point, notch): an end slid along it stops off the shape (short of the point, in the V). It stays at the middle
  const pointed = (r: Rect, side: string): boolean => !!(r as Anchor).pointed?.includes(side as never);
  const fromFixed = pointed(fromRect, fromSide), toFixed = pointed(toRect, toSide);
  // the two ends of the straight part of a side: a vertical chevron step's left and right sides slant into the V for their last `foot` px, a cylinder's curve into its rims
  const near = (r: Rect): number => r[k] + (k === 'y' ? (r as Anchor).head ?? 0 : 0);
  const far = (r: Rect): number => r[k] + r[len] - (k === 'y' ? (r as Anchor).foot ?? 0 : 0);
  const within = (v: number, r: Rect): boolean => v >= near(r) + LEVEL_CLEAR && v <= far(r) - LEVEL_CLEAR;
  // the end on the larger box moves, so the line runs at the smaller box's middle (a fan keeps its start, whatever the sizes)
  const moveFrom = !keepFrom && !fromFixed && toRect[len] < fromRect[len] && within(to[k], fromRect);
  if (moveFrom) { from[k] = to[k]; return; }
  if (!toFixed && within(from[k], toRect)) { to[k] = from[k]; return; }
  if (keepFrom || fromFixed) return;
  if (within(to[k], fromRect)) { from[k] = to[k]; return; }
  if (toFixed) return;
  const lo = Math.max(near(fromRect), near(toRect)) + LEVEL_CLEAR, hi = Math.min(far(fromRect), far(toRect)) - LEVEL_CLEAR;
  if (hi >= lo) from[k] = to[k] = (lo + hi) / 2;
}

const ANNOT_LEG = 16, ANNOT_GAP = 4, CALLOUT_LEN = 28;
/** bracket(): ⊔ (below) / ⊓ (above) from one anchor's x to the other's, label outside it. callout(): a leader line to the target, the text in a pill at its far end. */
function resolveAnnotation(band: ConnectBand, annot: NonNullable<ConnectBand['annot']>, anchors: Map<string, Rect>, widthOf: WidthOf, roles: Roles, scopes?: ScopeTable): LaidOutConnect {
  const {kind, side} = annot, size = roles.connectLabel ?? CONNECT_LABEL_SIZE;
  const fromRef = resolveRef(band.from, anchors, scopes), toRef = resolveRef(band.to, anchors, scopes);
  const fromRect = anchors.get(fromRef.id), toRect = anchors.get(toRef.id);
  if (!fromRect) throw new Error(`${kind}(): unknown anchor id "${fromRef.id}" (give the box an id)${scopes ? unknownHint(scopes, fromRef.id) : ''}`);
  if (!toRect) throw new Error(`${kind}(): unknown anchor id "${toRef.id}" (give the box an id)${scopes ? unknownHint(scopes, toRef.id) : ''}`);
  const from = anchorPoint(fromRect, fromRef.side, fromRef.at), to = anchorPoint(toRect, toRef.side, toRef.at);
  const lw = band.label ? textWidth(widthOf, band.label, size, 400) : 0;
  let points: Point[], labelX: number | undefined, labelY: number | undefined, labelBox: Rect | undefined, chipBox: Rect | undefined;
  if (kind === 'bracket') {
    const below = side === 'below';
    const edge = below ? Math.max(fromRect.y + fromRect.h, toRect.y + toRect.h) : Math.min(fromRect.y, toRect.y), y = edge + (below ? ANNOT_LEG : -ANNOT_LEG);
    const e0 = edge + (below ? ANNOT_GAP : -ANNOT_GAP); // a hair off the boxes, so the line does not touch them
    points = [{x: from.x, y: e0}, {x: from.x, y}, {x: to.x, y}, {x: to.x, y: e0}];
    if (band.label) {
      labelX = Math.round((from.x + to.x) / 2);
      labelY = Math.round(below ? y + 6 + size : y - 6);
      labelBox = {x: labelX - lw / 2, y: labelY - size, w: lw, h: size + 4};
    }
  } else {
    // `to` is the target; the bubble sits `side` of it. A leader of CALLOUT_LEN px runs from the pill to a point ANNOT_GAP short of the target's edge.
    const pw = lw + 16, ph = must(labelRects(lw, roles, true).chipBox).h, vertical = side === 'above' || side === 'below', dir = side === 'above' || side === 'left' ? -1 : 1;
    const edge: Point = vertical
      ? (toRef.side === 'top' || toRef.side === 'bottom' ? to : {x: to.x, y: side === 'above' ? toRect.y : toRect.y + toRect.h})
      : (toRef.side === 'left' || toRef.side === 'right' ? to : {x: side === 'left' ? toRect.x : toRect.x + toRect.w, y: to.y});
    const end: Point = vertical ? {x: edge.x, y: edge.y + dir * ANNOT_GAP} : {x: edge.x + dir * ANNOT_GAP, y: edge.y};
    const reach = CALLOUT_LEN + (vertical ? ph : pw) / 2;
    const c: Point = vertical ? {x: end.x, y: end.y + dir * reach} : {x: end.x + dir * reach, y: end.y};
    const start: Point = vertical ? {x: c.x, y: c.y - dir * ph / 2} : {x: c.x - dir * pw / 2, y: c.y};
    points = [start, end];
    labelX = Math.round(c.x);
    labelY = Math.round(c.y + 5);
    ({labelBox, chipBox} = labelRects(lw, roles, true, labelX, labelY));
  }
  return {...band, from: must(points[0]), to: must(points[points.length - 1]), fromId: fromRef.id, toId: toRef.id, fromLabel: band.from, toLabel: band.to, points, pathSegments: pathSegments(points), labelX, labelY, labelBox, chipBox};
}

/** A framed group's rectangle (and its id), as connect({via}) reads them off the laid-out bands. */
export type Frame = Rect & {id?: string};
const SIDES = ['left', 'right', 'top', 'bottom'];

/**
 * connect({via}) (ADR 0069 D2): the rectangle each end is joined at. An end with via stops on the frame of the outermost framed group that
 * holds its box but not the other end, on the side its ref names: the rectangle is that edge of the frame across the box's span, so `@t`,
 * plumb and levelSides read the box's range as before. Also the frames themselves (fromVia / toVia).
 */
function viaEnds(band: ConnectBand, fromRef: ConnectRef, toRef: ConnectRef, fromRect: Rect, toRect: Rect, frames: readonly Frame[]): {fromEnd: Rect; toEnd: Rect; fromVia?: Rect; toVia?: Rect} {
  const who = `connect(${band.from} -> ${band.to})`, via = band.via;
  if (!via) return {fromEnd: fromRect, toEnd: toRect};
  if (band.route !== 'straight' && band.route !== 'elbow') throw new Error(`${who}: via works with route 'straight' or 'elbow' (a ${band.route} runs round the boxes, not up to a frame)`);
  const holds = (f: Rect, r: Rect): boolean => r.x >= f.x - 0.5 && r.y >= f.y - 0.5 && r.x + r.w <= f.x + f.w + 0.5 && r.y + r.h <= f.y + f.h + 0.5;
  const out: {fromEnd: Rect; toEnd: Rect; fromVia?: Rect; toVia?: Rect} = {fromEnd: fromRect, toEnd: toRect};
  let moved = false;
  for (const end of ['from', 'to'] as const) {
    if (via !== 'group' && via[end] !== 'group') continue;
    const [ref, rect, other, written] = end === 'from' ? [fromRef, fromRect, toRect, band.from] : [toRef, toRect, fromRect, band.to];
    const own = frames.find(f => f.id !== undefined && f.id === ref.id); // the end is a framed group (ids are unique)
    if (own && via !== 'group') throw new Error(`${who}: "${ref.id}" is a group, so "${written}" already ends on its frame: drop via ${end}`);
    // the frames round the box (not its own, when the end is a group) that do not hold the other end; nested or apart, never crossing,
    // so the largest is the outermost (stopping on an inner one would cross the outer frame)
    const around = frames.filter(f => f !== own && holds(f, rect) && !holds(f, other)).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (!around) {
      if (via !== 'group') throw new Error(`${who}: via ${end}: "${ref.id}" is not inside a framed group that leaves out the other end — drop via, or put the box in a group`);
      continue;
    }
    if (!SIDES.includes(ref.side)) throw new Error(`${who}: via needs a side on "${written}" (left / right / top / bottom): the side says which edge of the frame the line stops on`);
    const F = {x: around.x, y: around.y, w: around.w, h: around.h};
    const edge = ref.side === 'left' ? {x: F.x, y: rect.y, w: 0, h: rect.h} : ref.side === 'right' ? {x: F.x + F.w, y: rect.y, w: 0, h: rect.h}
      : ref.side === 'top' ? {x: rect.x, y: F.y, w: rect.w, h: 0} : {x: rect.x, y: F.y + F.h, w: rect.w, h: 0};
    if (end === 'from') { out.fromEnd = edge; out.fromVia = F; } else { out.toEnd = edge; out.toVia = F; }
    moved = true;
  }
  if (!moved) throw new Error(`${who}: via 'group', but neither end is inside a framed group that leaves out the other end — drop via, or put a box in a group`);
  return out;
}

/** An end stopped on a frame must face the other end: a left edge has it to the left, a top edge above ... (else the line crosses its own frame). */
function assertFacing(band: ConnectBand, side: string, p: Point, other: Point, written: string): void {
  const ok = side === 'left' ? other.x < p.x : side === 'right' ? other.x > p.x : side === 'top' ? other.y < p.y : other.y > p.y;
  if (!ok) throw new Error(`connect(${band.from} -> ${band.to}): via stops "${written}" on the ${side} edge of its frame, but the other end is not on that side — the line would cross the frame: use the side that faces the other end`);
}

/**
 * The leg at an end stopped on a frame must leave the frame, not run along it: an elbow that reaches a top / bottom edge horizontally (or a
 * left / right one vertically) would draw its last leg on the frame line itself, where no check sees it (a frame is not a check rectangle).
 */
function assertOffEdge(band: ConnectBand, side: string, end: Point, next: Point, written: string): void {
  const along = side === 'top' || side === 'bottom' ? Math.abs(next.y - end.y) < 0.5 && Math.abs(next.x - end.x) > 0.5 : Math.abs(next.x - end.x) < 0.5 && Math.abs(next.y - end.y) > 0.5;
  if (along) throw new Error(`connect(${band.from} -> ${band.to}): the elbow runs along the ${side} edge of the frame at "${written}" (its leg there lies on the frame line) — give the other end a side that leaves the same way (a ${side === 'top' || side === 'bottom' ? 'top / bottom' : 'left / right'} side, so the elbow starts that way), or use route 'straight'`);
}

export function resolveConnect(band: ConnectBand, anchors: Map<string, Rect>, areaIds: Set<string>, widthOf: WidthOf, roles: Roles, nodeBottoms: Map<string, number> = new Map(), scopes?: ScopeTable, frames: readonly Frame[] = []): LaidOutConnect {
  if (band.annot && band.via) throw new Error(`connect(${band.from} -> ${band.to}): a ${band.annot.kind}() takes no via`);
  if (band.annot) return resolveAnnotation(band, band.annot, anchors, widthOf, roles, scopes);
  const fromRef = resolveRef(band.from, anchors, scopes), toRef = resolveRef(band.to, anchors, scopes);
  const fromRect = anchors.get(fromRef.id);
  const toRect = anchors.get(toRef.id);
  if (!fromRect) throw new Error(`connect(): unknown anchor id "${fromRef.id}" (give the source box an id: '${fromRef.id}')${scopes ? unknownHint(scopes, fromRef.id) : ''}`);
  if (!toRect) throw new Error(`connect(): unknown anchor id "${toRef.id}" (give the target box an id: '${toRef.id}')${scopes ? unknownHint(scopes, toRef.id) : ''}`);
  if (band.route === 'loop-side' && (fromRef.side !== toRef.side || !['left', 'right', 'top'].includes(fromRef.side))) throw new Error(`connect(${band.from} -> ${band.to}): route 'loop-side' joins two anchors on the same left / right / top side (got ${fromRef.side} and ${toRef.side}); for the bottom side use 'loop-under'`);
  const {fromEnd, toEnd, fromVia, toVia} = viaEnds(band, fromRef, toRef, fromRect, toRect, frames);
  const from = anchorPoint(fromEnd, fromRef.side, fromRef.at);
  const to = anchorPoint(toEnd, toRef.side, toRef.at);
  if (fromVia) assertFacing(band, fromRef.side, from, to, band.from);
  if (toVia) assertFacing(band, toRef.side, to, from, band.to);
  // a node: left / right / top meet its icon, but bottom is under its label (not an end on a frame: it would be pulled back inside)
  if (!fromVia && fromRef.side === 'bottom' && nodeBottoms.has(fromRef.id)) from.y = must(nodeBottoms.get(fromRef.id));
  if (!toVia && toRef.side === 'bottom' && nodeBottoms.has(toRef.id)) to.y = must(nodeBottoms.get(toRef.id));
  if (band.plumb && (toRef.side === 'top' || toRef.side === 'bottom')) to.x = Math.min(toEnd.x + toEnd.w, Math.max(toEnd.x, from.x));
  levelSides(band, fromRef.side, toRef.side, fromEnd, toEnd, from, to);
  if (band.under) { // a swimlane's way back: its layout says how deep it runs (an absolute y) and where its label sits
    const k = `~${fromRef.id}~${band.under}`;
    band = {...band, dip: must(nodeBottoms.get(k), `${band.from}: swimlane() way back without its swimlane`) - Math.max(from.y, to.y), labelAt: nodeBottoms.get(`${k}@`) ?? band.labelAt};
  }
  let points = routePoints(band, from, to, fromRef.side);
  if (band.route === 'elbow' && band.bend === 'auto') {
    // Pick the first bend whose path stays clear of every box except the two it joins.
    const inside = (r: Rect, a?: Rect) => !!a && Math.min(r.x + r.w, a.x + a.w) - Math.max(r.x, a.x) > 0.5 && Math.min(r.y + r.h, a.y + a.h) - Math.max(r.y, a.y) > 0.5;
    const fromArea = areaIds.has(fromRef.id) ? fromRect : undefined, toArea = areaIds.has(toRef.id) ? toRect : undefined; // the boxes inside a row / column end belong to that end
    // (and the boxes in a frame an end stops on: the line comes from outside up to the frame)
    const others = [...anchors.entries()].filter(([id, r]) => id !== fromRef.id && id !== toRef.id && !areaIds.has(id) && !inside(r, fromArea) && !inside(r, toArea) && !inside(r, fromVia) && !inside(r, toVia)).map(([, r]) => r);
    const clear = (pts: Point[]) => pathSegments(pts).every(seg => others.every(r => {
      const ox = Math.min(seg.x + seg.w, r.x + r.w) - Math.max(seg.x, r.x);
      const oy = Math.min(seg.y + seg.h, r.y + r.h) - Math.max(seg.y, r.y);
      return ox <= 0.5 || oy <= 0.5;
    }));
    const cands = (['end', 'start', 0.5, 0.25, 0.75] as Bend[]).map(b => routePoints({...band, bend: b}, from, to, fromRef.side));
    points = cands.find(clear) ?? must(cands[0]);
  }
  if (fromVia) assertOffEdge(band, fromRef.side, must(points[0]), must(points[1]), band.from);
  if (toVia) assertOffEdge(band, toRef.side, must(points[points.length - 1]), must(points[points.length - 2]), band.to);
  const segments = pathSegments(points);

  let labelX: number | undefined, labelY: number | undefined, labelBox: Rect | undefined, chipBox: Rect | undefined;
  if (band.label) {
    const labelWidth = connectLabelWidth(band.label, roles, widthOf);
    const dy = band.chip ? 5 : -6; // a chip sits ON the line; a plain label sits above it
    if (band.route === 'elbow' && (points.length === 4 || points.length === 3)) {
      if (band.written?.labelAt && band.labelAt !== undefined && points.length === 4) {
        // a written labelAt on a 4-point elbow is a share of the path length (ADR 0088 U5); a 3-point L keeps ADR 0089 D4-6
        const at = elbowLabelAt(points, band.labelAt, !!band.chip, labelWidth, roles);
        labelX = at.labelX; labelY = at.labelY;
      } else {
        const placed = placeElbowLabel(band.chip, points, labelWidth, {from: fromVia ?? fromRect, to: toVia ?? toRect}, band.labelAt, roles.connectLabel ?? CONNECT_LABEL_SIZE);
        labelX = placed.labelX; labelY = placed.labelY;
      }
    } else if (band.route === 'straight') {
      const at = straightLabelPoint(from, to, band.labelAt ?? 0.5, !!band.chip, labelWidth, roles);
      labelX = at.labelX; labelY = at.labelY;
    } else {
      const t = band.labelAt ?? 0.5;
      labelX = Math.round(from.x + (to.x - from.x) * t);
      labelY = Math.round((band.route === 'loop-under' ? Math.max(from.y, to.y) + band.dip : from.y + (to.y - from.y) * t) + dy);
      if (band.route === 'loop-side') {
        // the label rides the outer leg: beside it (outside) for a plain label, on it for a chip; on a top loop it sits above the line
        const outer = fromRef.side === 'top' ? undefined : must(points[1]).x;
        if (outer === undefined) { labelX = Math.round((from.x + to.x) / 2); labelY = Math.round(must(points[1]).y + dy); }
        else { labelX = Math.round(band.chip ? outer : outer + (fromRef.side === 'left' ? -1 : 1) * (labelWidth / 2 + 8)); labelY = Math.round((from.y + to.y) / 2 + (band.chip ? 5 : (roles.connectLabel ?? CONNECT_LABEL_SIZE) / 2 - 2)); }
      }
    }
    ({labelBox, chipBox} = labelRects(labelWidth, roles, !!band.chip, labelX, labelY));
  }

  // fromLabel/toLabel preserve the original "id:side" strings for error
  // messages — `from`/`to` themselves get overwritten by the spread below
  // with the resolved {x,y} points emit.ts's renderConnectPath needs.
  return {...band, from, to, fromId: fromRef.id, toId: toRef.id, fromArea: areaIds.has(fromRef.id) ? fromRect : undefined, toArea: areaIds.has(toRef.id) ? toRect : undefined, ...(fromVia ? {fromVia} : {}), ...(toVia ? {toVia} : {}), fromLabel: band.from, toLabel: band.to, points, pathSegments: segments, labelX, labelY, labelBox, chipBox};
}

export function layoutConnect(band: ConnectBand, ctx: LayoutCtx): void {
  const {roles, widthOf} = ctx;
  // Resolved immediately (not deferred) so a loop-under route can
  // reserve real vertical space for its dip + label — a zero-height
  // overlay resolved only after the whole stack is laid out would let
  // the return path silently collide with whatever comes next (this
  // was caught by lint-svg.ts's container-overflow check on the first
  // real test: a loop-under label overlapped the following banner).
  // When an anchor is not laid out yet (connect() declared before a box it
  // names) resolution waits until the whole stack is placed; such a
  // connector reserves no loop-under space.
  // A bare id that a scoped item also answers to waits too (ADR 0012): whether it is ambiguous is known only when every band is placed.
  const waits = (id: string): boolean => !ctx.anchors.has(id) || ctx.scopes.byBare.has(id);
  // a connect({via}) stops on a group's frame, read off the final laid-out groups (ADR 0069 D2): kept out of the layout state that
  // snapshotCtx / restoreCtx take back, so a frame a row or an areas() lays out again is never read in its first, discarded size
  if (band.via || waits(parseRef(band.from).id) || waits(parseRef(band.to).id)) { ctx.deferred.push(band); return; }
  const resolved = resolveConnect(band, ctx.anchors, ctx.areaIds, widthOf, roles, ctx.nodeBottoms, ctx.scopes);
  ctx.connects.push(resolved);
  // a bracket / callout under its boxes needs room for its line and label, as a loop-under does
  if (band.annot?.side === 'below') ctx.y = Math.max(ctx.y, ...resolved.pathSegments.map(r => r.y + r.h), resolved.labelBox ? resolved.labelBox.y + resolved.labelBox.h : 0) + 8;
  if (band.route === 'loop-under' && !band.under) { // a swimlane's ways back have their room inside the lane already
    const labelClearance = band.label ? 24 : 8;
    ctx.y = Math.max(resolved.from.y, resolved.to.y, ctx.y) + band.dip + labelClearance;
  }
}
