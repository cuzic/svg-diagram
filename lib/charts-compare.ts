// compare(): a comparison table (比較表 / 比較マトリクス) with a rating and its reason in every cell. Each cell is split by a dashed line: the
// rating (◎ ○ △ ×) centred on the left, the reason on the right, so that the ratings read down a column at a glance. matrix() is the same
// table without the reasons (and with scores).
import {must} from './must.ts';
import {checkText, fail} from './charts-base.ts';
import type {ChartGeom, ChartOpts, LaidOutChartPart} from './charts-base.ts';
import {layoutRatingTable} from './charts-rating-table.ts';
import {markOf} from './qc-table.ts';
import type {MatrixMark} from './qc-table.ts';
import {CELL_MARKS} from './tokens.ts';
import type {CellMark} from './types/sequence-table-swimlane.ts';

/** One cell: the rating and why, `['-', note]` for a note with no rating (ADR 0088 D4), or null for a cell that is not rated (drawn as a dash). */
export type CompareCell = readonly [mark: Exclude<MatrixMark, '' | undefined>, note: string] | readonly ['-', string] | null;
export interface CompareOpts extends ChartOpts {
  /** The text in the top left corner: what the rows are (比較軸), or with transpose what the options are (案). */
  corner?: string;
  /** Recommended columns, by name: they get harvey's tint and frame plus a badge (ADR 0088 D5). */
  highlight?: readonly string[];
  /** The badge under a recommended column head (default 推奨, 6 characters or fewer). Needs highlight. */
  highlightLabel?: string;
  /** Draw the table the other way round: the options (cols) down the side and the criteria (rows) across the top. The cells are still
   *  written one row per criterion; only the drawing turns. The column limit of 6 then counts the criteria. Not with highlight. */
  transpose?: boolean;
}
export interface CompareSpec {rows: string[]; cols: string[]; cells: ({mark: CellMark | null; note: string} | null)[][]; corner: string; highlight: string[]; badge?: string; transposed?: true}

export function resolveCompare(rows: readonly string[], cols: readonly string[], cells: readonly (readonly CompareCell[])[], opts: CompareOpts = {}): CompareSpec {
  if (!Array.isArray(rows) || rows.length === 0) fail('compare', 'needs at least one row');
  if (!Array.isArray(cols) || cols.length === 0) fail('compare', 'needs at least one column');
  // The limits count the table as drawn: transposed, the criteria are its columns and the options its rows.
  const tr = !!opts.transpose, across = tr ? rows : cols, down = tr ? cols : rows, as = tr ? ' when transposed' : '';
  if (across.length > 6) fail('compare', `${across.length} ${tr ? 'criteria are over the limit of 6 columns' : 'columns is over the limit of 6'}${as} (every cell holds a sentence): ${down.length <= 6 && across.length <= 20 ? `${tr ? 'drop transpose' : 'transpose: true (the options as rows and the criteria as columns)'}, or ` : ''}split into two figures`);
  if (down.length > 20) fail('compare', `${down.length} ${tr ? 'options are over the limit of 20 rows' : 'rows is over the limit of 20'}${as} (every cell holds a sentence): split into two figures`);
  rows.forEach((r, i) => checkText('compare', `row ${i + 1}`, r));
  cols.forEach((k, j) => checkText('compare', `column ${j + 1}`, k));
  if (new Set(rows).size !== rows.length || new Set(cols).size !== cols.length) fail('compare', 'row names and column names must each be unique');
  if (!Array.isArray(cells) || cells.length !== rows.length) fail('compare', `cells needs ${rows.length} rows (one per row name), got ${Array.isArray(cells) ? cells.length : 'none'}`);
  const grid = cells.map((r, i) => {
    if (!Array.isArray(r) || r.length !== cols.length) fail('compare', `row "${rows[i]}" needs ${cols.length} cells (one per column), got ${Array.isArray(r) ? r.length : 'none'}`);
    return r.map((cell: CompareCell, j: number) => {
      if (cell === null) return null;
      const where = `"${rows[i]}" / "${cols[j]}"`;
      if (!Array.isArray(cell) || cell.length !== 2) fail('compare', `${where} must be [mark, note] or null (a table of marks alone is matrix())`);
      const [m, note] = cell as readonly [MatrixMark | '-' | null, string];
      if (m === '-') {
        if (typeof note === 'string' && !note.trim()) fail('compare', `${where} の説明が空。未評価なら null`);
        return {mark: null, note: checkText('compare', `the note of ${where}`, note)};
      }
      if (typeof note === 'string' && !note.trim()) fail('compare', `the note of ${where} is empty: every rating says why (for marks alone, use matrix())`);
      return {mark: markIn(m, where), note: checkText('compare', `the note of ${where}`, note)};
    });
  });
  const highlight = [...(opts.highlight ?? [])];
  if (tr && highlight.length) fail('compare', 'highlight marks a column, so it cannot be used with transpose (drop one of them)');
  for (const h of highlight) if (!cols.includes(h)) fail('compare', `highlight "${h}" is not a column name`);
  if (opts.highlightLabel !== undefined && highlight.length === 0) fail('compare', `highlightLabel "${opts.highlightLabel}" needs highlight (${tr ? 'which cannot be used with transpose: drop highlightLabel' : 'name a recommended column'})`);
  let badge: string | undefined;
  if (highlight.length) {
    const label = checkText('compare', 'highlightLabel', opts.highlightLabel ?? '推奨');
    const n = [...label].length;
    if (n > 6) fail('compare', `highlightLabel "${label}" is ${n} characters (6 or fewer)`);
    badge = label;
  }
  return {rows: [...down], cols: [...across], cells: tr ? cols.map((_k, j) => grid.map(r => r[j] ?? null)) : grid, corner: opts.corner ?? '', highlight, badge, ...(tr ? {transposed: true as const} : {})};
}
function markIn(m: MatrixMark | null, where: string): CellMark {
  // Marks that mean "no mark" get the note-only form; anything else keeps markOf's message.
  const seen = JSON.stringify(m);
  if (m === null || seen === '"—"' || seen === '"ー"') return fail('compare', `${where} has mark ${seen} (use ◎ ○ △ × or best / ok / mid / ng; ['-', note] for a note with no mark)`);
  const rated: MatrixMark = m;
  const mark = (() => {
    try { return markOf(rated, where); } catch (e) { return fail('compare', (e as Error).message.replace(/^matrix\(\):\s*/, '')); }
  })();
  return mark ?? fail('compare', `${where} has no mark (use ◎ ○ △ × or best / ok / mid / ng; ['-', note] for a note with no mark; null for a cell that is not rated)`);
}

export function compareAlt(s: CompareSpec): string {
  const base = `比較表: ${s.rows.map((r, i) => `${r}: ${s.cols.map((k, j) => { const c = must(s.cells[i])[j]; return `${k} ${c ? (c.mark === null ? c.note : `${CELL_MARKS[c.mark].glyph} ${c.note}`) : '未評価'}`; }).join('、')}`).join(' / ')}`;
  return s.badge === undefined ? base : `${base}（${s.badge}: ${s.cols.filter(k => s.highlight.includes(k)).join('、')}）`;
}
export function compareTexts(s: CompareSpec): [string, number][] {
  const out: [string, number][] = [['—', 400]];
  for (const r of s.rows) out.push([r, 400], [r, 700]);
  for (const k of s.cols) out.push([k, 700]);
  if (s.corner) out.push([s.corner, 400]);
  if (s.badge) out.push([s.badge, 700]);
  for (const c of s.cells.flat()) {
    if (!c) continue;
    if (c.mark !== null) { const m = CELL_MARKS[c.mark]; out.push([m.glyph, m.bold ? 700 : 400]); }
    out.push([c.note, 400]);
  }
  return out;
}

export function layoutCompare(s: CompareSpec, g: ChartGeom): LaidOutChartPart {
  const cells = s.cells.map(r => r.map(c => c ? {rating: c.mark, note: c.note} : null));
  return layoutRatingTable({rows: s.rows, cols: s.cols, cells, corner: s.corner, highlight: s.highlight, badge: s.badge, ruled: true, ...(s.transposed ? {fewer: 'fewer criteria, or drop transpose'} : {})}, {
    who: 'compare', ratingW: Math.max(36, Math.ceil(g.size * 2.6)), ratingH: Math.round(g.size * 1.25) + 16,
    // A cell with no mark never reaches draw (the table writes its note across the whole cell).
    draw: (c, cx, cy, mark, of) => { const m = CELL_MARKS[mark as CellMark]; c.text(m.glyph, cx, c.mid(cy), 'middle', m.tone, {bold: m.bold, of}); },
    marks: true,
  }, g);
}
