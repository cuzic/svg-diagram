import { Canvas } from './charts-base.ts';
import type { ChartGeom, LaidOutChartPart } from './charts-base.ts';
/** A rated cell (the note is drawn only in a ruled table), or null for a cell that is not rated (drawn as a dash). A null rating (compare() only) is a note with no mark: no rating, no dashed line, the note across the whole cell. */
export type RatedCell<T> = {
    rating: T;
    note?: string;
} | null;
export interface RatingTable<T> {
    rows: string[];
    rowIds?: (string | undefined)[];
    cols: string[];
    cells: RatedCell<T>[][];
    corner: string;
    highlight?: string[];
    /** A badge under highlighted column heads (compare() only): one more header line with a pill per highlighted column. */
    badge?: string;
    /** Tinted header, lines between the columns, and each cell split into its rating and its note. */
    ruled: boolean;
}
export interface RatingLook<T> {
    who: string;
    /** The room a rating takes: its column in a ruled table, and the narrowest a column may be in the others. */
    ratingW: number;
    ratingH: number;
    draw(c: Canvas, cx: number, cy: number, rating: T, of: string): void;
    /** The rating is a cell mark (CELL_MARKS): the PowerPoint export writes it as the cell's text. Else it is drawn over the table. */
    marks?: true;
    /** What goes under the table (a legend). */
    foot?: {
        h: number;
        draw(c: Canvas, tableBottom: number): void;
    };
}
export declare function layoutRatingTable<T>(t: RatingTable<T>, look: RatingLook<T>, g: ChartGeom): LaidOutChartPart;
