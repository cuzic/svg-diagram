// What a band drawn as a native PowerPoint table needs besides the table: the shapes over (or under) it, and an anchor for connectors.
import {recolor} from '../tokens.ts';
import type {LaidOutBand} from '../types/index.ts';
import {register, type Ctx} from './adapter.ts';
import {imageRids} from './package.ts';
import {namedAs} from './prims.ts';
import {anchorXml, groupXml, picXml} from './shapes.ts';

/** What is drawn over (or under) a band's table: shapes from its svg, else a picture. Undefined when the slide cannot draw a band alone. */
export function overXml(band: LaidOutBand, ctx: Ctx, index: number, which: string): string | undefined {
  const o = ctx.overlay;
  if (!o) return undefined;
  const {picture, rect} = o.picture(band, index);
  const xml = o.shapes?.(picture.svg, ctx.fonts, ctx.next) ?? null;
  if (xml !== null) return groupXml(ctx.next(), namedAs(which, '', undefined), rect, xml);
  const rids = imageRids(ctx.pictures.length);
  ctx.pictures.push({svg: recolor(ctx.tones, picture.svg, ctx.ld.appearance), pngSvg: recolor(ctx.tones, picture.pngSvg, ctx.ld.appearance)});
  return picXml(ctx.next(), `${band.type}-${index}-${which}`, rect, rids.png, rids.svg);
}

/** A connector glues to a shape, not to a table: an invisible rectangle over a band with an id stands in for it, as for a picture. */
export function bandAnchor(band: LaidOutBand & {id?: string; h: number}, ctx: Ctx): string {
  if (!band.id) return '';
  const anchor = {x: band.x, y: band.y, w: band.w, h: band.h}, anchorId = ctx.next();
  register(ctx, band.id, anchorId, anchor);
  return anchorXml(anchorId, `anchor-${band.id}`, anchor);
}
