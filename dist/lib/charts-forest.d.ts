import type { ChartGeom, ChartOpts, LaidOutChartPart } from './charts-base.ts';
export interface ForestStudy {
    label: string;
    estimate: number;
    low: number;
    high: number;
    weight?: number;
    id?: string;
    summary?: false;
}
export interface ForestSummary {
    label: string;
    estimate: number;
    low: number;
    high: number;
    summary: true;
    id?: string;
}
export interface ForestHeading {
    heading: string;
}
export type ForestRow = ForestStudy | ForestSummary | ForestHeading;
export interface ForestOpts extends ChartOpts {
    /** 'log' (default: ratios) or 'linear' (differences). A log scale needs every value above 0. */
    scale?: 'linear' | 'log';
    /** The reference line (default 1, or 0 on a linear scale written without `ref`). */
    ref?: number;
    /** Digits of the numbers in the right-hand column (0 to 3, default 2). */
    decimals?: number;
    /** false: no right-hand column of numbers. */
    values?: boolean;
    /** Heading of the right-hand column. */
    valueHeader?: string;
    /** The axis's title under the ticks. */
    axisLabel?: string;
    /** The direction note under the axis: `[left of the reference line, right of it]`. */
    favours?: readonly [left: string, right: string];
    /** The axis's end points `[lo, hi]` (widened to round ticks), so that several figures share one axis. An estimate or the reference line outside it is an error; the end of an interval outside it is cut with an arrowhead. */
    domain?: readonly [number, number];
}
export interface ForestSpec {
    rows: ForestRow[];
    scale: 'linear' | 'log';
    ref: number;
    decimals: number;
    values: boolean;
    comma: boolean;
    valueHeader: string;
    axisLabel: string;
    favours?: [string, string];
    domain?: [number, number];
}
export declare const FOREST_MAX_ROWS = 40;
export declare function resolveForest(rows: readonly ForestRow[], opts?: ForestOpts): ForestSpec;
export interface ForestScale {
    min: number;
    max: number;
    ticks: number[];
    pos: (v: number) => number;
    eps: (v: number) => number;
}
/** The axis: a linear one is niceScale's; a log one has ref × 2^k ticks when the data (and ref) span at most 16×, else 1-2-5 per decade. */
export declare function forestScale(s: ForestSpec): ForestScale;
/** "1.54 (1.22–1.95)"; once any row of the figure is negative (`comma`) every row reads "−4.2 (−7.9, −0.5)" (a dash between two negatives cannot be read). One cell has one number of digits. */
export declare function forestValueText(s: Pick<ForestSpec, 'decimals'> & {
    comma?: boolean;
}, r: {
    estimate: number;
    low: number;
    high: number;
}): string;
/** The side of a study's square: 8 to 18px by the square root of its weight (10px without one). */
export declare function forestSquare(weight: number | undefined, maxWeight: number): number;
export declare function forestAlt(s: ForestSpec): string;
export declare function forestTexts(s: ForestSpec): [string, number][];
export declare function layoutForest(s: ForestSpec, g: ChartGeom): LaidOutChartPart;
