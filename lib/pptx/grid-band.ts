import type {LaidOutOf} from '../band-table.ts';
import {visibleAt} from '../reveal-visibility.ts';
import {boxIconDrawable, boxPptx} from './box-band.ts';
import {groupXml} from './shapes.ts';
import type {PptxAdapter} from './adapter.ts';
import type {Rect} from './xml.ts';

const verticalExtent = (children: Rect[]): {y: number; h: number} => {
  const y = Math.min(...children.map(c => c.y));
  return {y, h: Math.max(...children.map(c => c.y + c.h)) - y};
};

export const gridPptx: PptxAdapter<LaidOutOf<'grid'>> = (band, ctx) => {
  const shown = band.children.filter(c => visibleAt(c, ctx.stage));
  if (!shown.every(c => boxIconDrawable(c, ctx))) return undefined; // a picture (ADR 0096 D2)
  const gid = ctx.next();
  const inner = shown.map(c => boxPptx(c, ctx)).join('');
  return groupXml(gid, 'grid', {...verticalExtent(band.children), x: band.x, w: band.w}, inner);
};
