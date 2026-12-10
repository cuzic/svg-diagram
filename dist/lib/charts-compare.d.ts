import type { ChartGeom, ChartOpts, LaidOutChartPart } from './charts-base.ts';
import type { MatrixMark } from './qc-table.ts';
import type { CellMark } from './types/sequence-table-swimlane.ts';
/** One cell: the rating and why, `['-', note]` for a note with no rating (ADR 0088 D4), or null for a cell that is not rated (drawn as a dash). */
export type CompareCell = readonly [mark: Exclude<MatrixMark, '' | undefined>, note: string] | readonly ['-', string] | null;
export interface CompareOpts extends ChartOpts {
    /** The text in the top left corner (what the rows are: 比較軸). */
    corner?: string;
    /** Recommended columns, by name: they get harvey's tint and frame plus a badge (ADR 0088 D5). */
    highlight?: readonly string[];
    /** The badge under a recommended column head (default 推奨, 6 characters or fewer). Needs highlight. */
    highlightLabel?: string;
}
export interface CompareSpec {
    rows: string[];
    cols: string[];
    cells: ({
        mark: CellMark | null;
        note: string;
    } | null)[][];
    corner: string;
    highlight: string[];
    badge?: string;
}
export declare function resolveCompare(rows: readonly string[], cols: readonly string[], cells: readonly (readonly CompareCell[])[], opts?: CompareOpts): CompareSpec;
export declare function compareAlt(s: CompareSpec): string;
export declare function compareTexts(s: CompareSpec): [string, number][];
export declare function layoutCompare(s: CompareSpec, g: ChartGeom): LaidOutChartPart;
