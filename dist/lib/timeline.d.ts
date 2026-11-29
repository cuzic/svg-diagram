import type { FontFamily, Roles, WidthOf } from './types/core.ts';
import type { LaidOutTimeline, NumericTimelineBand, TimelineBand } from './types/timeline.ts';
export { ticksOf, timelineDay } from './calendar-axis.ts';
/** "あと 1 年 3 か月" / "あと 45 日"; past the deadline: "期限を 2 か月 過ぎた". Whole months by calendar, days only under a month. */
export declare function remainingText(from: string, to: string): string;
/** Places flags one by one (in the given order), each at the first (left, level) that `fits` the flags placed so far: lefts outer, levels inner, as a greedy pass would.
 *  When a flag fits nowhere, it backtracks into the flags placed before it (an earlier flag may take a higher level, so a later one finds room: the staggering).
 *  Iterative (no call-stack depth); the step limit grows with the flag count, so a lane that fits greedily is always drawn. A greedy pass that succeeds gives the same result.
 *  Returns undefined on success, else the flag it got stuck on deepest and whether the search gave up (limit) rather than finished (every level reset to -1). */
export declare function stagger<F extends {
    left: number;
    level: number;
}>(order: F[], lefts: (f: F) => number[], fits: (f: F, k: number) => boolean, budget?: number): {
    flag: F;
    gaveUp: boolean;
} | undefined;
/** Every string a timeline draws, registered before its geometry is calculated. */
export declare function timelineTexts(band: TimelineBand | NumericTimelineBand, roles: Roles): [string, number, number, FontFamily][];
/** The axis in days. A missing `from` / `to` is the earliest / latest item (now, deadline, marks), padded by 8% of the items' span (at least 3 days) so the end flags do not sit on the axis ends. */
export declare function axisOf(band: TimelineBand): {
    from: number;
    to: number;
    label: string;
};
export declare function layoutTimeline(band: TimelineBand | NumericTimelineBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles): LaidOutTimeline;
/** Tick values: `step` (or 1, 2, 5 x a power of ten with at most `max` ticks) from the first multiple of it at or after `from`. */
export declare function numericTicks(from: number, to: number, step: number | undefined, max: number): number[];
