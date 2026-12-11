// An approval chip (ADR 0096 D4) as native shapes, laid over its arrow: a rounded rectangle in the chip's tone holding its label, and the
// icon as freeform shapes, grouped as one part. A chip whose icon cannot be written as shapes (a project icon with colours of its own)
// makes the caller keep the figure a picture (approvalDrawable is asked first, before a shape id is taken).
import {approvalParts, type LaidOutApproval} from '../approval.ts';
import {resolveBoxStyle} from '../box-style.ts';
import {PALETTE, colorOf, toneStyle} from '../tokens.ts';
import type {Ctx} from './adapter.ts';
import {iconPaths, iconShapesXml} from './icon-shape.ts';
import {boxTextFits, boxTextXml, geomShapeXml, namedAs, prstGeomXml, textLineXml} from './prims.ts';
import {groupXml} from './shapes.ts';

/** Whether the chip's icon can be drawn as shapes. */
export const approvalDrawable = (c: LaidOutApproval, ctx: Pick<Ctx, 'ld'>): boolean => {
  const {icon} = approvalParts(c, ctx.ld.roles);
  return iconPaths(c.glyph, icon.x, icon.y, icon.size) !== null;
};

/** The chip: its frame holding the label, and its icon, as one group. */
export function approvalXml(c: LaidOutApproval, ctx: Pick<Ctx, 'ld' | 'tones' | 'fonts' | 'next'>, dim = false): string {
  const day = ctx.ld.day, style = resolveBoxStyle(ctx.tones, c.tone, day);
  const ink = dim ? PALETTE.muted : colorOf(toneStyle(ctx.tones, c.tone).text, day);
  const {icon, text} = approvalParts(c, ctx.ld.roles);
  const line = {text: c.label, x: text.x, y: text.y, anchor: 'start' as const, size: text.size, bold: true, color: ink};
  const paint = {fill: dim ? PALETTE.bg : style.fill, stroke: dim ? PALETTE.muted : style.stroke, widthPx: 2, ...(style.dashed && !dim ? {dashed: true} : {})};
  const geom = prstGeomXml('roundRect', Math.min(8, c.h / 2) / Math.min(c.w, c.h) * 100000);
  const frame = boxTextFits(c, [line])
    ? geomShapeXml(ctx.next(), namedAs('approval', c.label), c, geom, paint, boxTextXml(c, [line], ctx.fonts, {noWrap: true}))
    : geomShapeXml(ctx.next(), 'approval chip', c, geom, paint) + textLineXml(ctx.next(), namedAs('approval', c.label), line, ctx.fonts);
  const glyph = iconShapesXml(ctx.next, c.icon, c.glyph, icon.x, icon.y, icon.size, ink) ?? '';
  return groupXml(ctx.next(), namedAs('approval', c.label), c, frame + glyph);
}
