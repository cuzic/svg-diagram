import type { LaidOutOf } from '../band-table.ts';
import type { PptxAdapter } from './adapter.ts';
/**
 * A chart that is a table (harvey, compare, heatmap) as a PowerPoint table, with what the table does not hold (a Harvey ball, a legend,
 * a recommended column's badge and frame) drawn as shapes: a highlighted column's frame under it, the rest (marked `over`) over it. Every other item is the table's own. A dimmed chart, or one with dimmed elements, stays as the other charts are (the table has no dimmed look).
 * Without a table in the band, or a slide that cannot draw it alone: undefined (ADR 0054 D9.4).
 */
export declare const chartPptx: PptxAdapter<LaidOutOf<'chart'>>;
