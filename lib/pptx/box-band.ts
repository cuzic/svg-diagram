import type {LaidOutOf} from '../band-table.ts';
import {PALETTE} from '../tokens.ts';
import {boxIconAt, ringed, stepBadgeAt} from '../box-step-geometry.ts';
import {badgeTextKey} from '../badge.ts';
import {boxTextXml, geomShapeXml, namedAs, outlineGeomXml, roundGeomXml} from './prims.ts';
import {svgPathSteps} from './svg-path.ts';
import {quoteGeometry, quoteOutline} from '../emit-box-frame.ts';
import {resolveBoxStyle} from '../box-style.ts';
import {QUOTE_PAD_X, QUOTE_TAIL} from '../layout-util.ts';
import {must} from '../must.ts';
import {boxXml, groupXml} from './shapes.ts';
import type {TextBox} from './shapes.ts';
import {register} from './adapter.ts';
import type {Ctx} from './adapter.ts';
import {boxBadge, stampBadge, textOf} from './box-decoration.ts';
import {iconPaths, iconShapesXml} from './icon-shape.ts';
import type {LaidOutBox} from '../types/text-bands.ts';
import type {IconGlyph} from '../icon-store.ts';

/** A box or banner, with the parts a box may carry beside its frame. */
type BoxLike = TextBox & Pick<LaidOutOf<'box'>, 'id' | 'tag' | 'tagBox' | 'stamp' | 'stampW' | 'stampH' | 'stampLines' | 'step' | 'icon' | 'quoteBoxes' | 'quotesH' | 'quoteSize' | 'dim'>;

/**
 * Whether a box's icon (if any) can be drawn as shapes. One that cannot (shapes other than paths, colours of its own) makes the band a
 * picture (ADR 0096 D2): checked before a shape id is taken, so nothing half-drawn is left behind.
 */
export const boxIconDrawable = (b: BoxLike, ctx: Ctx): boolean => {
  if (!b.icon || !('iconGlyph' in b) || !b.iconGlyph) return true;
  const at = boxIconAt(b as LaidOutBox, ctx.ld.day, ctx.tones);
  return iconPaths(b.iconGlyph as IconGlyph, at.x, at.y, at.size) !== null;
};

/** `slot`: the row's name for this box (`row#2`, `row#2-3`), so a connect to that slot is glued to the box. Apart from boxPptx, the band adapter, whose third argument is the band's index. */
export const boxPptxIn = (b: BoxLike, ctx: Ctx, slot?: string): string | undefined => {
  if (!boxIconDrawable(b, ctx)) return undefined;
  const id = ctx.next();
  register(ctx, b.id, id, b);
  register(ctx, slot, id, b, true);
  const text = textOf(b), main = boxXml(id, namedAs('box', text, b.id), b, ctx.ld.day, ctx.tones, ctx.fonts);
  if (!b.tag && !b.stamp && b.step === undefined && !b.icon && !b.quoteBoxes) return main;
  const extra: string[] = [];
  if (b.tag && b.tagBox) extra.push(boxBadge(ctx, b.tone, b.tag, b.tagBox, namedAs('tag', b.tag)));
  if (b.stamp) extra.push(stampBadge(ctx, b, b.stamp, b.stampLines));
  if (b.quoteBoxes) extra.push(...quoteShapes(b, ctx));
  // the icon as freeform shapes (ADR 0096 D2; boxIconDrawable said it can be)
  if (b.icon && 'iconGlyph' in b && b.iconGlyph) {
    const at = boxIconAt(b as LaidOutBox, ctx.ld.day, ctx.tones), icon = iconShapesXml(ctx.next, b.icon, b.iconGlyph as IconGlyph, at.x, at.y, at.size, at.color);
    if (icon) extra.push(icon);
  }
  if (b.step !== undefined && 'wrappedRuns' in b) {
    // as the SVG draws it: a circle in the accent with the number in white on the title's baseline
    const g = stepBadgeAt(b, ctx.ld.roles), r = {x: g.cx - g.r, y: g.cy - g.r, w: 2 * g.r, h: 2 * g.r}, fill = PALETTE[ctx.ld.day].accent;
    const line = {text: String(b.step), x: g.cx, y: g.baseline, anchor: 'middle' as const, size: g.size, bold: true, color: PALETTE[badgeTextKey(fill)]};
    extra.push(geomShapeXml(ctx.next(), namedAs('step', String(b.step)), r, roundGeomXml('ellipse', r.w, r.h), {fill, ...(ringed(b) ? {stroke: PALETTE.bg, widthPx: 2} : {})}, boxTextXml(r, [line], ctx.fonts)));
  } else if (b.step !== undefined) extra.push(boxBadge(ctx, b.tone, String(b.step), {x: b.x + 8 + (b.icon ? 34 : 0), y: b.y + 8, w: 24, h: 24}, namedAs('step', String(b.step))));
  const minY = Math.min(b.y, b.tagBox?.y ?? b.y), maxY = Math.max(b.y + b.h, (b.tagBox?.y ?? b.y) + (b.tagBox?.h ?? 0));
  return groupXml(ctx.next(), namedAs('node', text, b.id), {x: b.x, y: minY, w: b.w, h: maxY - minY}, main + extra.join(''));
};
/** ADR 0149 D3 (owner's decision 5 (a)): each quote balloon as a freeform of the SVG's outline, its lines as laid out (not rewrapped). */
function quoteShapes(b: BoxLike, ctx: Ctx): string[] {
  const stroke = b.dim ? PALETTE.muted : resolveBoxStyle(ctx.tones, b.tone ?? 'plain', ctx.ld.day).stroke, color = b.dim ? PALETTE.muted : PALETTE.text;
  return quoteGeometry(b).boxes.map(q => {
    const r = {x: q.x, y: q.y - QUOTE_TAIL, w: q.w, h: q.h + QUOTE_TAIL}, text = q.lines.join('');
    const lines = q.lines.map((t, i) => ({text: t, x: q.x + QUOTE_PAD_X, y: must(q.baselines[i]), anchor: 'start' as const, size: b.quoteSize ?? 14, bold: false, color}));
    return geomShapeXml(ctx.next(), namedAs('quote', text), r, outlineGeomXml(svgPathSteps(quoteOutline(q).d).steps, r), {fill: PALETTE.bg, stroke, widthPx: 1.5}, boxTextXml(r, lines, ctx.fonts, {noWrap: true}));
  });
}
export const boxPptx = (b: BoxLike, ctx: Ctx): string | undefined => boxPptxIn(b, ctx);
