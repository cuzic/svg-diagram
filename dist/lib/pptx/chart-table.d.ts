import type { ColorKey } from '../types/core.ts';
import type { ChartTableSource } from '../chart-table-source.ts';
/** A line along a side of a table cell, as the svg draws it there. */
export interface TableRule {
    stroke: ColorKey;
    sw: number;
    dash?: string;
}
/** One cell of a chart drawn as a table. */
export interface TableCell {
    lines: string[];
    align: 'start' | 'middle' | 'end';
    valign: 'top' | 'middle' | 'bottom';
    ink: ColorKey;
    bold?: boolean;
    fill?: {
        key: ColorKey;
        op?: number;
    };
    /** How far (px) the text sits from the cell's left or right side (start / end) and from its top or bottom (top / bottom). */
    padX?: number;
    padY?: number;
    /** Columns this cell covers (default 1); the cells it covers are null. */
    span?: number;
    /** Its own text size and line pitch (px), when not the table's. */
    size?: number;
    pitch?: number;
    l?: TableRule;
    r?: TableRule;
    t?: TableRule;
    b?: TableRule;
}
/** A table: its grid and cells (null where a cell to the left spans over it). */
export interface ChartTable {
    x: number;
    y: number;
    colW: number[];
    rowH: number[];
    cells: (TableCell | null)[][]; /** Text size and line pitch (px). */
    size: number;
    pitch: number;
}
export declare function chartTableOf(src: ChartTableSource): ChartTable;
