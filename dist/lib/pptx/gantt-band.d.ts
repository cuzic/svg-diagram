import type { LaidOutOf } from '../band-table.ts';
import type { PptxAdapter } from './adapter.ts';
/**
 * A Gantt chart's frame (row names, header, ticks, sections) as a PowerPoint table (./frame-tables.ts), its bars and arrows as shapes over it.
 * A plan-and-actual gantt (`legend` is set, ADR 0090) has rows of two heights and a legend under the chart, which the table's equal rows do not
 * fit: it gives no table (undefined) and goes the way of any band without one, the shapes of its svg (ADR 0090 D6).
 */
export declare const ganttPptx: PptxAdapter<LaidOutOf<'gantt'>>;
