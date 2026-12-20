import type {Glue} from './connector-geometry-xml.ts';
// A state diagram or flowchart (the `states` band) as native shapes: each node a shape holding its own text (a rounded rectangle, or a
// diamond, ellipse or pill whose text area is the whole box), each transition an arrow connector glued to the two nodes, a transition's
// label a text box on a white chip (a ladder's: no chip), the start dot an ellipse. Moving a node drags its arrows along. A dimmed band, or one whose nodes
// carry icons (not drawn as shapes yet), stays a picture.
import {INK_MID, badgeTextKey} from '../badge.ts';
import {PALETTE, colorOf, isSolidTone, toneStyle, type ToneEnv} from '../tokens.ts';
import type {LaidOutDiagram} from '../types/index.ts';
import type {LaidOutStates} from '../types/diagrams.ts';
import {fitConnector, siteIndex, type Pt} from './geom.ts';
import {boxXml, groupXml, type TextBox} from './shapes.ts';
import {connectorShapeXml, freeformPathXml} from './line-shapes.ts';
import {boxTextFits, boxTextXml, geomShapeXml, linesText, namedAs, presetXml, prstGeomXml, roundGeomXml, textLineXml} from './prims.ts';
import {NODE_TEXT_PAD_Y as PAD_Y, nodeRunsOf} from './node-runs.ts';
import {iconShapesXml} from './icon-shape.ts';
import {approvalXml} from './approval.ts';
import type {Fonts, Rect} from './xml.ts';

/** The tree's padding, which states lays its text out with (lib/tree.ts nodeRuns). */
const PAD_X = 14;

type Node = LaidOutStates['nodes'][number];

/** The geometry of a node that is not a rounded rectangle. */
const geomOf = (n: Node): string | undefined => n.circle ? roundGeomXml('ellipse', n.w, n.h) : n.shape === 'diamond' ? roundGeomXml('diamond', n.w, n.h) : n.shape === 'pill' ? roundGeomXml('pill', n.w, n.h) : undefined;

/** The node a route end touches: its box, or for a diamond or circle the box around it (the ends lie on the outline, inside the box). */
function nodeAt(nodes: readonly {rect: Rect; id: number}[], p: Pt): {rect: Rect; id: number} | undefined {
  return nodes.find(({rect: r}) => p.x >= r.x - 2 && p.x <= r.x + r.w + 2 && p.y >= r.y - 2 && p.y <= r.y + r.h + 2);
}

export interface StatesShapes {xml: string; glue: {dslId: string; id: number; rect: Rect}[]}

export function statesXml(b: LaidOutStates, ld: LaidOutDiagram, tones: ToneEnv, fonts: Fonts, next: () => number): StatesShapes {
  const day = ld.day;
  const nodes = b.nodes.map((n, i) => ({n, id: next(), rect: {x: n.x, y: n.y, w: n.w, h: n.h}, dslId: b.anchors[i]?.id}));
  const textOf = (dslId: string): string => { const x = nodes.find(m => m.dslId === dslId); return x ? linesText(nodeRunsOf(x.n, b.texts, tones).flatMap(r => r.lines)) : dslId; };
  const out: string[] = [];
  // the start dot, glueable like a node (a custGeom ellipse with the four sites)
  const dot = b.initial && {id: next(), rect: {x: b.initial.x - b.initial.r, y: b.initial.y - b.initial.r, w: 2 * b.initial.r, h: 2 * b.initial.r}};
  const ends = dot ? [...nodes, dot] : nodes;
  const inkOf = (tone: 'danger' | 'accent' | 'muted' | undefined): string => tone === undefined ? PALETTE.text : tone === 'muted' ? PALETTE.muted : colorOf(tone, day);
  for (const e of b.edges) {
    const a = e.points[0], z = e.points[e.points.length - 1];
    if (!a || !z) continue;
    const from = nodeAt(ends, a), to = nodeAt(ends, z);
    const start: Glue | undefined = from && {id: from.id, idx: siteIndex(from.rect, a, '')};
    const end: Glue | undefined = to && {id: to.id, idx: siteIndex(to.rect, z, '')};
    const opts = {dashed: e.line === 'dashed', dotted: e.line === 'dotted', arrow: true};
    const fit = fitConnector(e.points);
    const id = next(), name = namedAs('arrow', `${textOf(e.from)} → ${textOf(e.to)}`);
    out.push(fit.ok
      ? connectorShapeXml(id, name, fit.x, inkOf(e.tone), e.strong ? 4 : 2, start, end, opts)
      : freeformPathXml(id, name, e.points.map((p, i) => ({op: i ? 'L' as const : 'M' as const, pts: [p]})), inkOf(e.tone), e.strong ? 4 : 2, opts));
  }
  if (dot) out.push(geomShapeXml(dot.id, 'start', dot.rect, roundGeomXml('ellipse', dot.rect.w, dot.rect.h), {fill: PALETTE.text}));
  nodes.forEach(({n, id, rect, dslId}, i) => {
    // the step badge of a numbered decisionLadder() question: a circle in the accent with the number in white, as box({step}) draws it, grouped with its question
    const k = (b.badges ?? []).find(m => m.cx > n.x && m.cx < n.x + n.w && m.cy > n.y && m.cy < n.y + n.h);
    // its text is centred in what is right of the badge, as the svg wraps and centres it (lib/ladder.ts: x + lead, w - lead); marL counts from
    // inside lIns, so the centres agree while lIns = rIns
    const lead = k ? k.cx + k.r - n.x : 0;
    const runs = nodeRunsOf(n, b.texts, tones).map(r => lead ? {...r, indent: lead} : r), text = linesText(runs.flatMap(r => r.lines));
    const box: TextBox = {...rect, tone: n.tone, padX: PAD_X, padY: PAD_Y, align: 'center', wrappedRuns: runs};
    const shape = boxXml(id, namedAs('box', text, dslId), box, day, tones, fonts, geomOf(n));
    const badge = k ? (() => {
      const r = {x: k.cx - k.r, y: k.cy - k.r, w: 2 * k.r, h: 2 * k.r}, fill = PALETTE[day].accent;
      const line = {text: k.label, x: k.cx, y: k.cy + k.size * INK_MID, anchor: 'middle' as const, size: k.size, bold: true, color: PALETTE[badgeTextKey(fill)]};
      return geomShapeXml(next(), namedAs('step', k.label), r, roundGeomXml('ellipse', r.w, r.h), {fill}, boxTextXml(r, [line], fonts));
    })() : '';
    // the node's icon (ADR 0096 D2) as freeform shapes in the node's text colour, grouped with its node (statesPptx keeps a figure whose icon cannot be written so as a picture)
    const icons = b.icons.filter(ic => ic.node === i).map(ic => iconShapesXml(next, ic.name, ic.glyph, ic.x, ic.y, ic.size, colorOf(toneStyle(tones, n.tone).text, day)) ?? '').join('');
    if (badge || (icons && !n.final)) out.push(groupXml(next(), namedAs('node', text, dslId), rect, shape + badge + icons));
    else if (!n.final) out.push(shape);
    else {
      // the inner outline of an end state; on a solid fill it is drawn in the text colour (white), as the svg draws it
      const inner = {x: n.x + 4, y: n.y + 4, w: n.w - 8, h: n.h - 8};
      const ts = toneStyle(tones, n.tone);
      const stroke = isSolidTone(n.tone) ? colorOf(ts.text, day) : ts.stroke === null ? colorOf(ts.fill, day) : colorOf(ts.stroke, day);
      const frame = presetXml(next(), 'inner frame', 'roundRect', inner, {stroke, widthPx: 2.5}, Math.min(inner.w, inner.h) > 0 ? 5 / Math.min(inner.w, inner.h) * 100000 : 0);
      // an end state: its box and inner frame are one part (ADR 0054)
      out.push(groupXml(next(), namedAs('state', text, dslId), rect, shape + frame + icons));
    }
  });
  // a label: its white chip holds its text, one shape (ADR 0054)
  // (a word the measure says does not fit the chip stays a text box over it, as before, so it is never lost)
  // a ladder's words sit beside their arrows: no chip fill, as the svg draws them
  const chip = b.arrange === 'ladder' ? {} : {fill: PALETTE.bg};
  for (const l of b.labels) {
    if (l.approval) { out.push(approvalXml({...l.approval, x: l.x, y: l.y, w: l.w, h: l.h, size: l.size}, {ld, tones, fonts, next})); continue; } // ADR 0096 D4
    const line = {text: l.text, x: l.tx, y: l.ty, anchor: 'middle' as const, size: l.size, bold: false, color: PALETTE.text};
    if (boxTextFits(l, [line])) out.push(geomShapeXml(next(), namedAs('label', l.text), l, prstGeomXml('rect'), chip, boxTextXml(l, [line], fonts, {noWrap: true})));
    else out.push(...b.arrange === 'ladder' ? [] : [presetXml(next(), 'chip', 'rect', l, chip)], textLineXml(next(), namedAs('label', l.text), line, fonts));
  }
  const glue = nodes.flatMap(({dslId, id, rect}) => dslId ? [{dslId, id, rect}] : []);
  return {xml: groupXml(next(), namedAs(b.flavor === 'flowchart' ? 'flowchart' : 'states', '', b.id), b, out.join('')), glue};
}
