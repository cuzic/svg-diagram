import type { FontFamily, Roles, WidthOf } from './types/core.ts';
import type { GanttBand, GanttTask, LaidOutGantt } from './types/timeline.ts';
/** [start, end) of a task in days; a milestone is the one day `start`. `field` names the dates in the messages ('actual.' for an actual). */
export declare function spanOf(t: Pick<GanttTask, 'label' | 'start' | 'end' | 'days' | 'milestone'>, field?: string): [number, number];
/** What a task did (ADR 0090): its days [start, end), and whether it is still running (then it ends after today). */
export interface GanttActual {
    span: [number, number];
    open: boolean;
}
/** A gantt's input, checked, in days: the work the layout (svg, pptx) and the Excel export share (ADR 0090 D2). */
export interface GanttModel {
    tasks: GanttTask[];
    spans: Map<GanttTask, [number, number]>;
    actuals: Map<GanttTask, GanttActual>;
    from: number;
    to: number;
    today?: number;
}
/** Checks a gantt's input and works out its days. Throws the error a gantt() with this input would. */
export declare function ganttModel(band: GanttBand): GanttModel;
export declare function ganttTexts(band: GanttBand, roles: Roles): [string, number, number, FontFamily][];
/** `geom` multiplies the row, bar and header heights and the padding: 1 keeps them at their 14px values; a canvas passes its font scale, so the header holds both the tick dates and today's label. */
export declare function layoutGantt(band: GanttBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, geom?: number): LaidOutGantt;
