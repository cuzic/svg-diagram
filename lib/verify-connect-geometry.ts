import {ceil4, connectRoom} from './connect-rules.ts';
import {across, connectSegmentHits, endCells, isOwnConnectEnd, labelOffCanvas} from './connect-geometry.ts';
import {sourceOf} from './source-ref.ts';
import {issueAt, labelOf, rectOverlap} from './verify-base.ts';
import type {LaidOutConnect} from './types/containers.ts';
import type {Rect} from './types/core.ts';
import type {LaidOutDiagram} from './types/index.ts';
import type {LaidOutCaption} from './types/text-bands.ts';
import type {CheckRect, Issue} from './types/verdicts.ts';

// A connect()'s path/label are allowed to touch or start from their own
// endpoint boxes (that's the whole point) — only flag collision with
// anything ELSE.
function checkConnects(connects: LaidOutConnect[], allConnects: LaidOutConnect[], rects: CheckRect[]): Issue[] {
  const issues: Issue[] = [];
  const autoNote = (c: LaidOutConnect): string => c.autoRoute === 'elbow' ? ' （見出しを避けるため自動で折れ線にした）' : '';
  for (const c of connects) {
    const who = connectName(c);
    const loc = sourceOf(c);
    for (const r of rects) {
      if (isOwnConnectEnd(c, r)) {
        // The path starts on its own boxes, but the label/chip must not sit on top of their text:
        // a chip wider than the gap between two boxes lands on both bodies.
        const own = c.labelBox && rectOverlap(c.labelBox, r);
        if (own) issues.push(issueAt(`${who} label "${c.approval?.label ?? c.label}" overlaps its own end "${r.label}" by ${Math.round(own.dx)}x${Math.round(own.dy)}px (${labelHint(c, rects)})${autoNote(c)}`, loc, r.loc));
        continue;
      }
      for (const i of c.pathSegments.keys()) {
        const pathHit = connectSegmentHits(c, i, r);
        if (pathHit) issues.push(issueAt(`${who} path overlaps "${r.label}" by ${Math.round(pathHit.dx)}x${Math.round(pathHit.dy)}px${pathHint(c, r, rects)}`, loc, r.loc));
      }
      if (c.labelBox) {
        const labelHit = rectOverlap(c.labelBox, r);
        if (labelHit) issues.push(issueAt(`${who} label "${c.approval?.label ?? c.label}" overlaps "${r.label}" by ${Math.round(labelHit.dx)}x${Math.round(labelHit.dy)}px${autoNote(c)}`, loc, r.loc));
      }
    }
    // a swimlane's way back and the other flows keep their chips off each other's lines (the layout slides the way back's chip along its line); what is left is reported, from both sides
    if (c.labelBox) for (const o of allConnects) {
      if (o === c || !(c.under || o.under)) continue;
      const hit = [c.under ? o.labelBox : undefined, ...o.pathSegments].map(r => r && rectOverlap(c.labelBox as Rect, r)).find(Boolean);
      if (hit) issues.push(issueAt(`${who} label "${c.approval?.label ?? c.label}" overlaps ${connectName(o)} by ${Math.round(hit.dx)}x${Math.round(hit.dy)}px (write labelAt on the flow, or shorten the label)`, loc, sourceOf(o)));
    }
  }
  return issues;
}

/** "widen the gap between the boxes", with the room the label needs on a straight connect (labelRoom(), ADR 0069 D1). */
const widenHint = (c: LaidOutConnect): string => { const need = connectRoom(c); return need !== undefined && Number.isFinite(need) ? `widen the gap between the boxes to ${ceil4(need)}px or more` : 'widen the gap between the boxes'; };

/**
 * The gap between the two end cells of a left/right connect (ADR 0088 m1): what widening the row gap grows.
 * Undefined when an end has no cell among the check rects (a group id, a figure anchor), faces another way
 * or is not apart in x (backward, same x, overlap), or stops on a frame (via: the line spans to the frame,
 * not between the cells). Top/bottom ends are left out on purpose: a label shifted along a vertical line
 * cannot clear its end cells once the gap leaves the room (the room always exceeds twice the label's reach),
 * so they keep the widen advice.
 */
export function endGap(c: LaidOutConnect, rects: CheckRect[]): number | undefined {
  if (c.fromVia ?? c.toVia) return undefined;
  const cells = endCells(c, rects);
  if (!cells || !across(c, ...cells)) return undefined;
  const [from, to] = cells;
  // Separated in x (across()): the gap is whichever side the to cell is on.
  if (from.x + from.w <= to.x) return to.x - (from.x + from.w);
  return from.x - (to.x + to.w);
}

/** What to do about a label on its own end: when the boxes are already further apart than the room the label needs (ADR 0088 U1), widening changes nothing — the label sits off the cells' middle (a node joins at its icon), so it moves along the line instead. */
function labelHint(c: LaidOutConnect, rects: CheckRect[]): string {
  const need = connectRoom(c);
  if (need !== undefined && Number.isFinite(need)) {
    const gap = endGap(c, rects);
    if (gap !== undefined && gap >= need) {
      // an unwritten label on a straight line or a plain elbow was already slid along the line (ADR 0088 U5) and found no free spot, so labelAt cannot help
      const slid = !c.written?.labelAt && !c.annot && (c.route === 'straight' || (c.route === 'elbow' && !c.chip));
      if (slid) return `the boxes are already ${Math.round(gap)}px apart and the label was already tried along the whole line, with no free spot: shorten the label or move whatever it runs into`;
      return `the boxes are already ${Math.round(gap)}px apart: move the label along the line with labelAt, or shorten the label`;
    }
  }
  return `${widenHint(c)}, shorten the label, or label a longer leg with route: 'elbow'`;
}

/** What to do about a line through something: a straight left/right connect across a group title goes round it as an elbow (ADR 0088 U1; U4 draws that automatically), anything else keeps the loop guidance. */
function pathHint(c: LaidOutConnect, r: CheckRect, rects: CheckRect[]): string {
  const cells = endCells(c, rects);
  if (r.title === true && c.route === 'straight' && !c.annot && cells && across(c, ...cells)) {
    // an eligible line that did not switch already tried every elbow bend (the retouch pass runs before verify),
    // so elbow + auto is proven futile: point at the remaining way round. A written route, or a line the pass
    // never touches (under / fan / plumb / via), keeps the U1 text: the suggestion is still fresh for it.
    if (!c.written?.route && c.under === undefined && !c.fan && !c.plumb && !c.via) return ` (the line crosses a group title: no elbow bend clears it, so route: 'loop-under' runs it under the boxes)`;
    return ` (the line crosses a group title: route: 'elbow' with bend: 'auto' routes it around the title; if it still crosses a title, route: 'loop-under')`;
  }
  if (r.title === true && c.route === 'elbow' && c.bend !== 'auto' && !c.annot && !c.fan && cells && across(c, ...cells)) return ` (the line crosses a group title: bend: 'auto' routes it around the title; if it still crosses a title, route: 'loop-under')`;
  if (c.route === 'loop-under' || c.route === 'loop-side') return '';
  return ` (a line back to an earlier box, or past a box in a row of steps / chevrons: route: 'loop-under' runs it under the boxes; between two anchors on the same left / right side of a column, route: 'loop-side' runs it outside)`;
}

const connectName = (c: LaidOutConnect): string =>
  c.annot?.kind === 'callout' ? `callout(${c.toLabel})` : c.annot?.kind === 'bracket' ? `bracket(${c.fromLabel}, ${c.toLabel})` : `connect(${c.fromLabel} -> ${c.toLabel})`;

// bracket() / callout() reserve no room above, left or right of their boxes (only 'below' pushes what follows down), so their line
// and label can leave the canvas or land on a caption, which the other checks do not cover (captions are not obstacles for connect()).
function checkAnnotations(d: LaidOutDiagram): Issue[] {
  const issues: Issue[] = [];
  const captions = d.laidOut.filter((b): b is LaidOutCaption => b.type === 'caption' && !b.inkBox);
  for (const c of d.connects) {
    if (!c.annot) continue;
    const who = connectName(c);
    const loc = sourceOf(c);
    const parts: [string, Rect][] = [...c.pathSegments.map((r): [string, Rect] => ['line', r]), ...(c.labelBox ? [[`label "${c.approval?.label ?? c.label}"`, c.labelBox] as [string, Rect]] : [])];
    const fix = c.annot.kind === 'callout' ? "put the bubble on another side, or leave room with spacer()" : "use side: 'below', or leave room with spacer()";
    for (const [what, r] of parts) {
      if (r.x < -0.5 || r.y < -0.5 || r.x + r.w > d.width + 0.5 || r.y + r.h > d.canvasHeight + 0.5) issues.push(issueAt(`${who} ${what} runs outside the ${d.width}x${d.canvasHeight} canvas (${fix})`, loc));
      for (const cap of captions) {
        const o = rectOverlap(r, cap);
        if (o) issues.push(issueAt(`${who} ${what} overlaps the caption "${labelOf(cap)}" by ${Math.round(o.dx)}x${Math.round(o.dy)}px (${fix})`, loc, sourceOf(cap)));
      }
    }
  }
  return issues;
}

// A 'loop-side' line runs out past the boxes' side, into the margin; boxes that fill the canvas width leave none, and the line is cut off.
function checkLoopSide(d: LaidOutDiagram, connects: LaidOutConnect[]): Issue[] {
  const issues: Issue[] = [];
  for (const c of connects) {
    if (c.route !== 'loop-side') continue;
    const loc = sourceOf(c);
    const out = (r: Rect) => r.x < -0.5 || r.y < -0.5 || r.x + r.w > d.width + 0.5 || r.y + r.h > d.canvasHeight + 0.5;
    if (c.pathSegments.some(out)) issues.push(issueAt(`${connectName(c)} runs outside the ${d.width}x${d.canvasHeight} canvas: the boxes leave no room beside them for route: 'loop-side' (narrow them: row([box({id, width: 700})], {justify: 'center'}) per step, or give dip a smaller value)`, loc));
    else if (c.labelBox && out(c.labelBox)) issues.push(issueAt(`${connectName(c)} label "${c.approval?.label ?? c.label}" runs outside the ${d.width}x${d.canvasHeight} canvas: leave more room beside the boxes, or use chip: true (the label then sits on the line)`, loc));
  }
  return issues;
}

// Any other connect: the label is placed beside / above its line with no room reserved past the boxes, so it can run off the canvas,
// where the SVG clips it. (annotations and loop-side lines report their own, with their own advice.)
function checkLabelBounds(d: LaidOutDiagram, connects: LaidOutConnect[]): Issue[] {
  const issues: Issue[] = [];
  for (const c of connects) {
    if (!c.labelBox || c.annot || c.route === 'loop-side') continue;
    if (labelOffCanvas(c.labelBox, d.width, d.canvasHeight)) issues.push(issueAt(`${connectName(c)} label "${c.approval?.label ?? c.label}" runs outside the ${d.width}x${d.canvasHeight} canvas and would be cut off: shorten the label, use chip: true (the label then sits on the line), or leave more room beside the line`, sourceOf(c)));
  }
  return issues;
}

export function checkConnectionGeometry(diagram: LaidOutDiagram, rects: CheckRect[]): Issue[] {
  const allConnects = diagram.connects;
  const verifyBoardLinks = allConnects.find(c => c.boardLink?.verify)?.boardLink?.verify;
  // Board loops have their own geometry checks. Swimlane labels still see all connector paths.
  const connects = allConnects.filter(c => !c.boardLink?.loop);
  return [...checkConnects(connects, allConnects, rects), ...checkAnnotations(diagram), ...checkLoopSide(diagram, connects), ...checkLabelBounds(diagram, connects), ...verifyBoardLinks?.(diagram, rects) ?? []];
}
