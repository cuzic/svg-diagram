import type {LaidOutOf} from '../band-table.ts';
import {register} from './adapter.ts';
import type {PptxAdapter} from './adapter.ts';
import {statesXml} from './states.ts';
import {iconPaths} from './icon-shape.ts';
import {approvalDrawable} from './approval.ts';

/** A state diagram or flowchart as shapes (./states.ts); a dimmed one, or one with an icon that cannot be written as shapes (ADR 0096 D2), stays a picture. */
export const statesPptx: PptxAdapter<LaidOutOf<'states'>> = (band, ctx) => {
  if (band.dim || band.icons.some(ic => iconPaths(ic.glyph, ic.x, ic.y, ic.size) === null) || band.labels.some(l => l.approval && !approvalDrawable({...l.approval, ...l}))) return undefined;
  const {xml, glue} = statesXml(band, ctx.ld, ctx.tones, ctx.fonts, ctx.next);
  for (const g of glue) register(ctx, g.dslId, g.id, g.rect);
  return xml;
};
