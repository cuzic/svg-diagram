import type {LaidOutOf} from '../band-table.ts';
import type {PptxAdapter} from './adapter.ts';
import {bandName} from './band-fallback.ts';
import {chartTableOf} from './chart-table.ts';
import {bandAnchor, overXml} from './table-overlay.ts';
import {chartTableXml} from './table.ts';

/**
 * A chart that is a table (harvey, compare, heatmap) as a PowerPoint table, with what the table does not hold (a Harvey ball, a legend,
 * a recommended column's badge and frame) drawn as shapes: a highlighted column's frame under it, the rest (marked `over`) over it. Every other item is the table's own. A dimmed chart, or one with dimmed elements, stays as the other charts are (the table has no dimmed look).
 * Without a table in the band, or a slide that cannot draw it alone: undefined (ADR 0054 D9.4).
 */
export const chartPptx: PptxAdapter<LaidOutOf<'chart'>> = (band, ctx, index) => {
  const src = band.tableSrc;
  if (!src || band.dim || band.dimIds?.length || !ctx.overlay) return undefined;
  const under = band.items.filter(it => it.at === 'under'), over = band.items.filter(it => it.at === 'over');
  const below = under.length ? overXml({...band, items: under}, ctx, index, 'under') : '';
  const table = chartTableXml(ctx.next(), bandName(ctx, band.kind, band.id), chartTableOf(src), ctx.ld.day, ctx.fonts);
  const marks = over.length ? overXml({...band, items: over}, ctx, index, 'marks') : '';
  return (below ?? '') + table + (marks ?? '') + bandAnchor(band, ctx);
};
