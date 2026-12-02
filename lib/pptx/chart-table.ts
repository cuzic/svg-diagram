// The table of a chart that is a table (harvey, compare, heatmap), built for the PowerPoint export from what the layout left in
// `LaidOutChartPart.tableSrc` (lib/chart-table-source.ts): the same places, colours and rules as the svg draws (ADR 0054 D9.4, ADR 0080 D6).
// The layout does not build it, so the svg, html and MCP output do not carry this code.
import {must} from '../must.ts';
import {inkOnShade} from '../charts-base.ts';
import {CELL_MARKS} from '../tokens.ts';
import type {ColorKey} from '../types/core.ts';
import type {ChartTableSource, HeatmapSource, RatingTableSource} from '../chart-table-source.ts';

/** A line along a side of a table cell, as the svg draws it there. */
export interface TableRule {stroke: ColorKey; sw: number; dash?: string}
/** One cell of a chart drawn as a table. */
export interface TableCell {
  lines: string[];
  align: 'start' | 'middle' | 'end';
  valign: 'top' | 'middle' | 'bottom';
  ink: ColorKey;
  bold?: boolean;
  fill?: {key: ColorKey; op?: number};
  /** How far (px) the text sits from the cell's left or right side (start / end) and from its top or bottom (top / bottom). */
  padX?: number;
  padY?: number;
  /** Columns this cell covers (default 1); the cells it covers are null. */
  span?: number;
  /** Its own text size and line pitch (px), when not the table's. */
  size?: number;
  pitch?: number;
  l?: TableRule; r?: TableRule; t?: TableRule; b?: TableRule;
}
/** A table: its grid and cells (null where a cell to the left spans over it). */
export interface ChartTable {x: number; y: number; colW: number[]; rowH: number[]; cells: (TableCell | null)[][]; /** Text size and line pitch (px). */ size: number; pitch: number}

export function chartTableOf(src: ChartTableSource): ChartTable {
  return src[0] === 'rating' ? ratingGrid(src) : heatGrid(src);
}

/** The table a rating table draws, cell by cell. */
function ratingGrid(src: RatingTableSource): ChartTable {
  const [, t, [x, y, w, size], ratingW, marks, rowW, headH, rowH, corner, heads, names, notes] = src;
  const ruled = t.ruled, last = t.rows.length - 1, highlight = t.highlight ?? [], inset = ruled ? 8 : 4, pitch = Math.round(size * 1.25);
  const badgeH = t.badge === undefined ? 0 : pitch + 4, colW1 = (w - rowW) / t.cols.length;
  const boldHead = (k: string): boolean => ruled || highlight.includes(k);
  const cellText = (rating: unknown): {s: string; ink: ColorKey; bold?: boolean} | undefined => {
    const m = marks ? CELL_MARKS[rating as keyof typeof CELL_MARKS] : undefined;
    return m && {s: m.glyph, ink: m.tone, ...(m.bold ? {bold: true} : {})};
  };
  const m = {ratingW, cellText, x, y, rowW, colW: colW1, headH, badgeH, rowH, inset, size, pitch, corner, heads, names, notes};
  const BORDER: TableRule = {stroke: 'border', sw: 2}, DARK: TableRule = {stroke: 'text', sw: 2}, DASH: TableRule = {stroke: 'muted', sw: 1, dash: '4,3'};
  const colW = [m.rowW, ...t.cols.flatMap(() => ruled ? [m.ratingW, m.colW - m.ratingW] : [m.colW])];
  const head: TableCell = ruled ? {lines: [], align: 'middle', valign: 'middle', ink: 'text', fill: {key: 'accent', op: 0.1}} : {lines: [], align: 'middle', valign: 'bottom', padY: 8, ink: 'text'};
  const spanned = (cell: TableCell): (TableCell | null)[] => ruled ? [{...cell, span: 2}, null] : [cell];
  const badged = m.badgeH > 0, lastHead = badged ? undefined : DARK;
  const header: (TableCell | null)[] = [
    {...head, lines: m.corner, align: 'start', padX: m.inset, ink: 'muted', ...(lastHead ? {b: lastHead} : {}), ...(ruled ? {r: BORDER} : {})},
    ...t.cols.flatMap((k, j) => spanned({...head, lines: must(m.heads[j]), ...(boldHead(k) ? {bold: true} : {}), ...(lastHead ? {b: lastHead} : {}), ...(ruled ? {l: BORDER} : {})})),
  ];
  // the line under the heads where a badge goes (the badges are shapes over this row): the same tint, the same column rules
  const badgeRow: (TableCell | null)[] = [
    {...head, lines: [], b: DARK, ...(ruled ? {r: BORDER} : {})},
    ...t.cols.flatMap(() => spanned({...head, lines: [], b: DARK, ...(ruled ? {l: BORDER} : {})})),
  ];
  const body = t.rows.map((_r, i): (TableCell | null)[] => {
    const sides = {t: i === 0 ? DARK : BORDER, b: i === last ? DARK : BORDER};
    const name: TableCell = {lines: must(m.names[i]), align: 'start', valign: 'middle', padX: m.inset, ink: 'text', bold: true, ...sides, ...(ruled ? {r: BORDER} : {})};
    return [name, ...must(t.cells[i]).flatMap((cell, j): (TableCell | null)[] => {
      const base: TableCell = {lines: [], align: 'middle', valign: 'middle', ink: 'text', ...sides, ...(ruled ? {l: BORDER} : {})};
      if (cell === null) return spanned({...base, lines: ['—'], ink: 'muted'});
      const note = must(must(m.notes[i])[j]);
      // a note with no rating: the note across the whole cell, no dashed line (ADR 0088 D4)
      if (cell.rating === null) return [{...base, lines: note, align: 'start', padX: 8, span: 2}, null];
      const mark = m.cellText?.(cell.rating);
      const rating: TableCell = mark ? {...base, lines: [mark.s], ink: mark.ink, ...(mark.bold ? {bold: true} : {})} : base;
      if (!ruled) return [rating];
      return [{...rating, r: DASH}, {lines: note, align: 'start', valign: 'middle', padX: 8, ink: 'text', ...sides, l: DASH}];
    })];
  });
  return {x: m.x, y: m.y, colW, rowH: [m.headH, ...(badged ? [m.badgeH] : []), ...m.rowH], cells: [header, ...(badged ? [badgeRow] : []), ...body], size: m.size, pitch: m.pitch};
}

/**
 * The table a heatmap draws: the shaded cells with the page colour as the 2px gap between them, an empty cell with a dashed frame, the
 * rule after the row labels.
 */
function heatGrid(src: HeatmapSource): ChartTable {
  const [, spec, [x, y, w, size], rowW, cellH, headH, corner, heads, rowLs, texts, ops] = src;
  const m = {rowHeader: spec.rowHeader, x, y, rowW, cellW: (w - rowW) / spec.cols.length, cellH, headH, size, pitch: Math.round(size * 1.25), corner, heads, rowLs, texts, ops, rows: ops.length, cols: spec.cols.length};
  const GAP: TableRule = {stroke: 'bg', sw: 2}, DASH: TableRule = {stroke: 'border', sw: 2, dash: '3,3'}, RULE: TableRule = {stroke: 'border', sw: 2};
  const empty = (i: number, j: number): boolean => j >= 0 && j < m.cols && i >= 0 && i < m.rows && must(m.ops[i])[j] === null;
  // a side two cells share is dashed when either of them is empty (PowerPoint draws one line there)
  const side = (i: number, j: number, di: number, dj: number): TableRule => empty(i, j) || empty(i + di, j + dj) ? DASH : GAP;
  const header: TableCell[] = [
    {lines: m.corner, align: 'start', valign: 'bottom', padX: 4, padY: 8, ink: 'muted', bold: true},
    ...m.heads.map((h): TableCell => ({lines: h, align: 'middle', valign: 'bottom', padY: 8, ink: 'text', bold: true})),
  ];
  const body = Array.from({length: m.rows}, (_r, i): TableCell[] => [
    {lines: must(m.rowLs[i]), align: 'start', valign: 'middle', padX: 4, ink: 'text', ...(m.rowHeader ? {bold: true, r: RULE} : {})},
    ...must(m.ops[i]).map((op, j): TableCell => {
      const sides = {l: j === 0 && m.rowHeader ? RULE : side(i, j, 0, -1), r: side(i, j, 0, 1), t: side(i, j, -1, 0), b: side(i, j, 1, 0)};
      const text = must(must(m.texts[i])[j]);
      if (op === null) return {lines: [text], align: 'middle', valign: 'middle', ink: 'muted', ...sides};
      return {lines: [text], align: 'middle', valign: 'middle', ink: inkOnShade(op), bold: true, fill: {key: 'accent', op}, ...sides};
    }),
  ]);
  return {x: m.x, y: m.y, colW: [m.rowW, ...Array.from({length: m.cols}, () => m.cellW)], rowH: [m.headH, ...Array.from({length: m.rows}, () => m.cellH)], cells: [header, ...body], size: m.size, pitch: m.pitch};
}
