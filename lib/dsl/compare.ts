import type {CompareCell, CompareOpts} from '../charts-compare.ts';
import type {ChartBand} from '../charts.ts';
import type {Declares, HandleOf} from '../strict.ts';
import {withHandle} from './shared.ts';
import {chartBandOptions} from '../chart-band-options.ts';
import {compareAlt, resolveCompare} from '../charts-compare.ts';

export function compareBand(rows: readonly string[], cols: readonly string[], cells: readonly (readonly CompareCell[])[], opts: CompareOpts): ChartBand {
  const spec = resolveCompare(rows, cols, cells, opts);
  return {type: 'chart', kind: 'compare', spec, alt: opts.alt ?? compareAlt(spec), ids: [], ...chartBandOptions('compare', opts)};
}

/**
 * A comparison table (比較表): rows are criteria, columns are options, and each cell is a rating and its reason, split by a dashed line with the rating centred.
 * A cell is [mark, note] (mark: ◎ ○ △ × or best / ok / mid / ng), ['-', note] for a note with no rating (the note spans the cell), or null when it is not rated.
 * highlight names recommended columns (max 3 in specs); they get harvey's tint and frame plus a badge (highlightLabel, default 推奨, 6 characters or fewer).
 * transpose: true draws the options down the side and the criteria across the top (cells are still written one row per criterion; at most 6 criteria, 20 options; not with highlight).
 *   compare(['コスト', '拡張性'], ['案A', '案B'], [[['○', '既存設備を流用'], ['×', '初期投資が大きい']], [['△', '一部のみ'], ['○', '自由に拡張']]], {corner: '比較軸'})
 */
export function compare<const Id extends string = never>(rows: readonly string[], cols: readonly string[], cells: readonly (readonly CompareCell[])[], opts?: CompareOpts & {id?: Id}): ChartBand & Declares<Id> & HandleOf<Id>;
export function compare(rows: readonly string[], cols: readonly string[], cells: readonly (readonly CompareCell[])[], opts: CompareOpts = {}): ChartBand {
  return withHandle(compareBand(rows, cols, cells, opts), opts.id);
}
