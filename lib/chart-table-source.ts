// What a chart that is a table (harvey, compare, heatmap) leaves in its layout for the PowerPoint export to build its table from
// (lib/pptx/chart-table.ts). Types only. The layout stores the values it computed anyway, as tuples (no property names to carry in the
// `./browser` bundle: ADR 0080 D6, the table itself is built on the PowerPoint side). The rest (the columns' width, the badge's line,
// the text size and pitch) the export works out from these as the layout did.
import type {HeatmapSpec} from './charts-heatmap.ts';
import type {RatingTable} from './charts-rating-table.ts';
import type {ShadeInk} from './shade-ink.ts';

/** Where a table is (x, y), how wide (w) and its text size (px). */
export type Where = [x: number, y: number, w: number, size: number];

/** A rating table (harvey, compare): the table, where it is, the room of a rating (a ruled table), whether a rating is a cell mark (compare), the first column's width, the head row's height (without the badge's line), each row's height, and the wrapped corner, column heads, row names and notes. */
export type RatingTableSource = [
  kind: 'rating', table: RatingTable<unknown>, at: Where, ratingW: number, marks: boolean, rowW: number, headH: number, rowH: number[],
  corner: string[], heads: string[][], names: string[][], notes: string[][][],
];

export type HeatmapShade = [opacity: number, ink: ShadeInk];

/** A heatmap: its spec and dimensions, wrapped labels and cell texts, and the shade and ink of each cell (null for an empty cell). */
export type HeatmapSource = [
  kind: 'heatmap', spec: HeatmapSpec, at: Where, rowW: number, cellH: number, headH: number,
  corner: string[], heads: string[][], rowLs: string[][], texts: string[][], shades: (HeatmapShade | null)[][],
];

export type ChartTableSource = RatingTableSource | HeatmapSource;
