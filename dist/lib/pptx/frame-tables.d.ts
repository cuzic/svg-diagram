import type { ChartTable } from './chart-table.ts';
import type { Roles } from '../types/core.ts';
import type { LaidOutGantt } from '../types/timeline.ts';
/**
 * The table of a Gantt chart's frame: a column for the row names, one per stretch between two ticks (a tick is the rule between two
 * columns), and the margin right of the plot; a header row (its plot cells ruled below, as the axis), one row per task or section (a
 * section's cells grey) and the padding under the plot.
 */
export declare function ganttTable(b: LaidOutGantt, roles: Roles): ChartTable;
/** The Gantt chart as drawn over its table: no section strips, tick lines, axis line or row names. */
export declare const ganttMarks: (b: LaidOutGantt) => LaidOutGantt;
