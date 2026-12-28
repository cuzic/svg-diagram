// An image band on a slide: its picture alone, and what is drawn over it (labels, marks, callouts) as editable shapes (ADR 0145).
import type {LaidOutImage} from '../types/image.ts';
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
export function imagePptx(band: LaidOutImage, ctx: Ctx, index: number): string | undefined {
  const o = ctx.overlay;
  // a cover over pixels that could not be baked (WebP) must stay in the picture, not become a shape one can delete
  if (!o?.shapes || band.redact.length && !band.baked) return undefined;
  // shortcut: a band that falls back draws its svg twice (here and in drawBandFallback); pass the picture on if that shows up in timings
  const {picture, rect} = o.picture(band, index);
  const split = splitAtPicture(picture.svg);
  // a throwaway counter first, so a band that falls back takes no shape ids; '' (nothing over the picture) falls back too
  if (!split || !o.shapes(split.over, ctx.fonts, () => 0)) return undefined;
  // a note's leader ends at a mark's corner, not at a connection site: glued, it would jump to the site when a shape moves
  const shapes = (o.shapes(split.over, ctx.fonts, ctx.next) as string).replace(/<a:(?:stCxn|endCxn) [^>]*\/>/g, '');
  const pic = drawBandFallback(band, ctx, index, () => ({picture: {svg: split.picture, pngSvg: split.picture}, rect}));
  return pic + groupXml(ctx.next(), namedAs(`${band.type}-${index} labels`, '', band.id), rect, shapes);
}
