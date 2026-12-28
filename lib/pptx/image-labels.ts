// An image band on a slide: its picture alone, and what is drawn over it (labels, marks, callouts) as editable shapes (ADR 0145).
import type {LaidOutBand} from '../types/index.ts';
import type {Ctx} from './adapter.ts';
import {drawBandFallback} from './band-fallback.ts';
import {namedAs} from './prims.ts';
import {groupXml} from './shapes.ts';

/**
 * A band's svg split at its one picture: `picture` ends with it, `over` is the svg without it.
 * Undefined when there is not exactly one picture or something is drawn under it (it would end up over the picture).
 */
export function splitAtPicture(svg: string): {picture: string; over: string} | undefined {
  const tags = svg.match(/<image\b[^>]*\/>/g);
  if (tags?.length !== 1) return undefined;
  const tag = tags[0] as string, at = svg.indexOf(tag), end = at + tag.length;
  const under = svg.slice(0, at).replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<defs\b[\s\S]*?<\/defs>/g, '');
  if (/<(?!\/|title\b|desc\b|style\b|metadata\b)[a-zA-Z]/.test(under)) return undefined;
  return {picture: `${svg.slice(0, end)}\n</svg>`, over: svg.slice(0, at) + svg.slice(end)};
}

/** The picture, then what is over it as one group of shapes; undefined (the whole band as one picture) when that cannot be read. */
export function imagePptx(band: LaidOutBand, ctx: Ctx, index: number): string | undefined {
  const o = ctx.overlay;
  if (!o?.shapes) return undefined;
  const {picture, rect} = o.picture(band, index);
  const split = splitAtPicture(picture.svg);
  // a throwaway counter first, so a band that falls back takes no shape ids
  if (!split || !o.shapes(split.over, ctx.fonts, () => 0)) return undefined;
  const shapes = o.shapes(split.over, ctx.fonts, ctx.next) as string;
  const pic = drawBandFallback(band, ctx, index, () => ({picture: {svg: split.picture, pngSvg: split.picture}, rect}));
  return pic + groupXml(ctx.next(), namedAs('labels', '', undefined), rect, shapes);
}
