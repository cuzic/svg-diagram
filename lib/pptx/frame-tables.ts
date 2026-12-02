// The frame of a Gantt chart as a PowerPoint table, drawn as the svg draws it (emit-gantt.ts renderGantt). What sits in the frame (bars,
// milestones, today's line, the axis labels) stays shapes drawn over the table (gantt-band.ts), from the band's own svg with the frame
// left out (ganttMarks).
import {LINE_HEIGHT_EM} from '../layout-util.ts';
import type {ChartTable, TableCell, TableRule} from './chart-table.ts';
import type {Roles} from '../types/core.ts';
import type {LaidOutGantt} from '../types/timeline.ts';

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1;
const edgesOf = (xs: number[]): number[] => xs.toSorted((p, q) => p - q).filter((x, i, s) => i === 0 || !near(x, s[i - 1] as number));
const widths = (edges: number[]): number[] => edges.slice(1).map((x, i) => x - (edges[i] as number));

/** A row label of a Gantt chart: written left of the plot (the axis labels and today's are centred on their x). */
const isRowLabel = (b: LaidOutGantt, t: LaidOutGantt['texts'][number]): boolean => t.anchor === 'start' && t.x < b.plot.x1;

/**
 * The table of a Gantt chart's frame: a column for the row names, one per stretch between two ticks (a tick is the rule between two
 * columns), and the margin right of the plot; a header row (its plot cells ruled below, as the axis), one row per task or section (a
 * section's cells grey) and the padding under the plot.
 */
export function ganttTable(b: LaidOutGantt, roles: Roles): ChartTable {
  const {x1, x2, y1, y2} = b.plot, X = b.x + b.w;
  const edges = edgesOf([b.x, x1, x2, X, ...b.ticks.map(t => t.x).filter(x => x > x1 - 1 && x < x2 + 1)]);
  const n = edges.length - 1, nRows = b.sections.length + b.bars.length, rowH = nRows ? (y2 - y1) / nRows : 0, PAD = b.y + b.h - y2;
  const AXIS: TableRule = {stroke: 'muted', sw: 2}, TICK: TableRule = {stroke: 'border', sw: 1};
  const inPlot = (j: number): boolean => (edges[j] as number) >= x1 - 1 && (edges[j + 1] as number) <= x2 + 1;
  const tickAt = (x: number): boolean => b.ticks.some(t => near(t.x, x));
  const size = b.texts[0]?.size ?? roles.body, pitch = size * LINE_HEIGHT_EM;
  const cells: (TableCell | null)[][] = [], heights: number[] = [];
  const blank = (extra: Partial<TableCell> = {}): TableCell => ({lines: [], align: 'start', valign: 'top', ink: 'text', ...extra});
  cells.push(Array.from({length: n}, (_, j) => blank(inPlot(j) ? {b: AXIS} : {}))); heights.push(y1 - b.y);
  for (let i = 0; i < nRows; i++) {
    const ry = y1 + i * rowH, section = b.sections.some(s => near(s.y, ry));
    const label = b.texts.find(t => isRowLabel(b, t) && t.y > ry && t.y <= ry + rowH);
    const fill = section ? {fill: {key: 'code' as const}} : {};
    cells.push(Array.from({length: n}, (_, j): TableCell => {
      const l = j > 0 && tickAt(edges[j] as number) ? TICK : undefined, r = j < n - 1 && tickAt(edges[j + 1] as number) ? TICK : undefined;
      const rules = {...(l ? {l} : {}), ...(r ? {r} : {}), ...(i === 0 && inPlot(j) ? {t: AXIS} : {})};
      if (j > 0 || !label) return blank({...fill, ...rules});
      // the label's baseline where the svg puts it: PowerPoint puts a line's baseline 0.8 of its pitch below its top
      return {lines: [label.text], align: 'start', valign: 'top', ink: 'text', bold: label.bold, size: label.size, pitch: label.size * LINE_HEIGHT_EM,
        padX: label.x - b.x, padY: Math.max(0, label.y - label.size * LINE_HEIGHT_EM * 0.8 - ry), ...fill, ...rules};
    }));
    heights.push(rowH);
  }
  if (PAD > 0.5) { cells.push(Array.from({length: n}, () => blank())); heights.push(PAD); }
  return {x: b.x, y: b.y, colW: widths(edges), rowH: heights, cells, size, pitch};
}

/** The Gantt chart as drawn over its table: no section strips, tick lines, axis line or row names. */
export const ganttMarks = (b: LaidOutGantt): LaidOutGantt => ({...b, frame: false, sections: [], ticks: [], texts: b.texts.filter(t => !isRowLabel(b, t))});
