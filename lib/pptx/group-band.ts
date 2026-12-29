import type {LaidOutOf} from '../band-table.ts';
import {register} from './adapter.ts';
import type {BandXml} from './adapter.ts';
import {geomShapeXml, namedAs} from './prims.ts';
import {anchorXml, groupFrameXml} from './shapes.ts';

export const groupPptx: BandXml<LaidOutOf<'group'>> = (band, ctx) => {
  const id = ctx.next();
  register(ctx, band.id, id, band);
  if (band.frame === false) return anchorXml(id, namedAs('frame', '', band.id), band); // draws nothing, as in the SVG; connectors still glue to it
  const frame = groupFrameXml(id, namedAs('frame', '', band.id), band, band.tone, band.dashed, ctx.ld.day, ctx.tones, band.stroke);
  if (!band.band) return frame;
  // header: 'band' (ADR 0143 D2): as the SVG's, out to the stroke's outer edge, the top corners rounded (8 + 1.25), no outline
  const r = {x: band.x - 1.25, y: band.band.y - 1.25, w: band.w + 2.5, h: band.band.h + 1.25};
  const geom = `<a:prstGeom prst="round2SameRect"><a:avLst><a:gd name="adj1" fmla="val ${Math.round(9.25 / Math.min(r.w, r.h) * 100000)}"/><a:gd name="adj2" fmla="val 0"/></a:avLst></a:prstGeom>`;
  return frame + geomShapeXml(ctx.next(), namedAs('band', band.title ?? '', band.id), r, geom, {fill: band.band.fill});
};
