import type {LaidOutOf} from '../band-table.ts';
import type {PptxAdapter} from './adapter.ts';
import {bandName} from './band-fallback.ts';
import {ganttMarks, ganttTable} from './frame-tables.ts';
import {bandAnchor, overXml} from './table-overlay.ts';
import {chartTableXml} from './table.ts';

/**
 * A Gantt chart's frame (row names, header, ticks, sections) as a PowerPoint table (./frame-tables.ts), its bars and arrows as shapes over it.
 * A plan-and-actual gantt (`legend` is set, ADR 0090) has rows of two heights and a legend under the chart, which the table's equal rows do not
 * fit: it gives no table (undefined) and goes the way of any band without one, the shapes of its svg (ADR 0090 D6).
 */
export const ganttPptx: PptxAdapter<LaidOutOf<'gantt'>> = (band, ctx, index) => {
  if (band.dim || !ctx.overlay || band.legend) return undefined;
  const table = chartTableXml(ctx.next(), bandName(ctx, 'gantt', band.id), ganttTable(band, ctx.ld.roles), ctx.ld.day, ctx.fonts);
  return table + (overXml(ganttMarks(band), ctx, index, 'gantt bars') ?? '') + bandAnchor(band, ctx);
};
