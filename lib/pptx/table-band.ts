import type {LaidOutOf} from '../band-table.ts';
import {register} from './adapter.ts';
import type {PptxAdapter, Ctx} from './adapter.ts';
import {PALETTE} from '../tokens.ts';
import {boxTextXml, geomShapeXml, lineXml, namedAs, presetXml, prstGeomXml, roundGeomXml} from './prims.ts';
import {LINE_HEIGHT_EM} from '../layout-util.ts';
import {inkBaseline} from '../badge.ts';
import {tableBadgeColors, tableBadgeRect} from '../table-badge.ts';
import {groupXml} from './shapes.ts';
import {freeformPathXml} from './line-shapes.ts';
import {tableXml} from './table.ts';

export const tablePptx: PptxAdapter<LaidOutOf<'table'>> = (band, ctx) => {
  const id = ctx.next();
  register(ctx, band.id, id, band);
  return tableXml(id, band, ctx.ld, ctx.tones, ctx.fonts) + rowCurveXml(band, ctx) + badgesXml(band, ctx);
};

/**
 * The cells' badges (ADR 0114), as shapes over the table (PowerPoint cannot put a shape in a table cell, nor group a table with shapes):
 * each a pill (a rounded box when its word wraps) of its tone holding its word. The cell under it is empty. Resizing the table's rows
 * or columns in PowerPoint does not move them.
 */
function badgesXml(band: LaidOutOf<'table'>, ctx: Ctx): string {
  const day = ctx.ld.day, out: string[] = [];
  for (const c of band.rows.flatMap(r => r.cells)) {
    const b = c.badge;
    if (!b) continue;
    const k = tableBadgeColors(b.tone, day, ctx.tones), r = tableBadgeRect(b);
    const geom = b.lines.length === 1 ? roundGeomXml('pill', r.w, r.h) : prstGeomXml('roundRect', 10 / Math.min(r.w, r.h) * 100000);
    // one line: the word centred on the box by its ink, as the SVG's pill (ADR 0118 D4); wrapped: on the row's baselines
    const lines = b.lines.map((text, i) => ({text, x: r.x + r.w / 2, y: b.lines.length === 1 ? inkBaseline(r.y + r.h / 2, b.size) : c.top + b.size + i * b.size * LINE_HEIGHT_EM, anchor: 'middle' as const, size: b.size, bold: true, color: k.text}));
    out.push(geomShapeXml(ctx.next(), namedAs('badge', c.text), r, geom, {fill: k.fill, ...(k.stroke ? {stroke: k.stroke, widthPx: 2, dashed: k.dashed} : {})}, boxTextXml(r, lines, ctx.fonts, {noWrap: b.lines.length === 1})));
  }
  return out.join('');
}

/** A journey map's emotion curve over its table, as the svg draws it: the neutral line dashed, the curve, a hollow dot at each point. */
function rowCurveXml(band: LaidOutOf<'table'>, ctx: Ctx): string {
  const c = band.rowCurve;
  if (!c?.points.length) return '';
  const accent = PALETTE[ctx.ld.day].accent, out: string[] = [];
  out.push(lineXml(ctx.next(), 'emotion-neutral', {x: (band.colX[1] ?? band.x) + 8, y: c.midY}, {x: band.x + band.w - 8, y: c.midY}, PALETTE.muted, 1.5, {dashed: true}));
  if (c.points.length > 1) { const id = ctx.next(); out.push(freeformPathXml(id, 'emotion-curve', c.points.map((p, i) => ({op: i ? 'L' as const : 'M' as const, pts: [p]})), accent, 2.5)); }
  for (const p of c.points) out.push(presetXml(ctx.next(), 'emotion', 'ellipse', {x: p.x - 4, y: p.y - 4, w: 8, h: 8}, {fill: PALETTE.bg, stroke: accent, widthPx: 2.5}));
  return groupXml(ctx.next(), 'emotion-curve', {x: band.x, y: c.top, w: band.w, h: c.bottom - c.top}, out.join(''));
}
