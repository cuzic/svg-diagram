import {items, list, object, oneOf, text, withoutType} from '../spec-kit.ts';
import type {Json} from '../spec-kit.ts';
import type {PartDef} from '../spec-kit.ts';
import {lengthIs, uniqueTexts} from './r5-common.ts';

export function defineComparePart<Result>(builder: (rows: never, cols: never, cells: never, opts: never) => Result): PartDef<Result> {
  return {
    type: 'compare',
    description: 'A comparison table (比較表): options (columns) rated on criteria (rows; transpose swaps them as drawn), each cell a mark (◎ best, ○ good, △ fair, × poor) and the reason for it, set side by side so the marks read down a column and every rating says why. A cell that is not rated has the mark - alone (a dash). A cell with a reason but no rating has the mark - with a note (the reason spans the cell). Use it to compare plans, products or vendors with reasons; for marks alone use matrix, for filled circles harvey.',
    schema: object({
      type: {const: 'compare'},
      rows: list(text('A criterion.', 30), 20, 1),
      cols: {...list(text('An option.', 20), 20, 1), description: 'The options, at most 6 (at most 20 with transpose). With more than 6, set transpose (when there are at most 6 criteria), or split into two figures.'},
      cells: list({type: 'array', items: object({
        mark: {...oneOf('◎', '○', '△', '×', '-'), description: "◎ best, ○ good, △ fair, × poor; '-' with a note is a reason without a rating (the note spans the cell), '-' alone is not rated (a dash)."},
        note: text('Why: the reason for the mark, in a phrase.', 40),
      }, ['mark']), minItems: 1, maxItems: 20, description: 'One per column, in the order of cols.'}, 20, 1),
      corner: text('The top-left heading: what the rows are (such as 比較軸), or with transpose what the options are (such as 案).', 20),
      highlight: list(text('A column name.', 20), 3),
      highlightLabel: text('The badge under a recommended column head (6 characters or fewer). Needs highlight.', 6),
      transpose: {type: 'boolean', description: 'Swap the axes as drawn: options down the side, criteria across the top. cells stay one row per criterion. Then at most 6 criteria; not with highlight.'},
    }, ['type', 'rows', 'cols', 'cells']),
    example: {type: 'compare', corner: '比較軸', rows: ['コスト', '拡張性', '導入の早さ'], cols: ['クラウド', '自社運用'], cells: [[{mark: '○', note: '初期費用がない'}, {mark: '×', note: '機器の購入が要る'}], [{mark: '◎', note: '負荷に合わせて増やせる'}, {mark: '△', note: '増設に数週間'}], [{mark: '○', note: '契約後すぐ'}, {mark: '-'}]]},
    check(part, at, issues) {
      const rows = part['rows'] as unknown[], cols = part['cols'] as unknown[], cells = part['cells'] as unknown[];
      uniqueTexts(rows, `${at}.rows`, 'row', issues);
      uniqueTexts(cols, `${at}.cols`, 'column', issues);
      if (cells.length !== rows.length) issues.push({path: `${at}.cells`, message: `has ${cells.length} rows; there are ${rows.length} rows`});
      cells.forEach((r, i) => lengthIs(r, cols.length, `${at}.cells[${i}]`, 'columns', issues));
      // every rating says why; a table of marks alone is matrix, so with no reason anywhere say that once (ADR 0128)
      const bare = cells.flatMap((r, i) => (r as Json[]).flatMap((c, j) => c['mark'] !== '-' && !c['note'] ? [[i, j]] : []));
      if (bare.length > 1 && !cells.some(r => (r as Json[]).some(c => c['note']))) issues.push({path: `${at}.cells`, message: "has no reasons: every rating in compare says why (note). For marks alone use matrix: cells as plain marks ('◎', '○', '△', '×'; '' for '-'), no highlight or transpose, at most 12 rows and 8 columns"});
      else for (const [i, j] of bare) issues.push({path: `${at}.cells[${i}][${j}].note`, message: 'is required: every rating says why (for marks alone, use matrix)'});
      items(part, 'highlight').forEach((h, i) => { if (!cols.includes(h)) issues.push({path: `${at}.highlight[${i}]`, message: `${JSON.stringify(h)} is not a column (known: ${cols.join(', ')})`}); });
      if (part['transpose'] === true) {
        if (rows.length > 6) issues.push({path: `${at}.rows`, message: `has ${rows.length} criteria; transposed they are the columns, at most 6: ${cols.length <= 6 ? 'drop transpose, or ' : ''}split into two figures`});
        if (items(part, 'highlight').length) issues.push({path: `${at}.highlight`, message: 'marks a column, so it cannot be used with transpose'});
      } else if (cols.length > 6) issues.push({path: `${at}.cols`, message: `has ${cols.length} options; at most 6: ${rows.length <= 6 ? 'set transpose (the options as rows), or ' : ''}split into two figures`});
      if (part['highlightLabel'] !== undefined && items(part, 'highlight').length === 0) issues.push({path: `${at}.highlightLabel`, message: part['transpose'] === true ? 'needs highlight, which cannot be used with transpose (drop highlightLabel)' : 'needs highlight (name a recommended column)'});
    },
    build(part) {
      const {rows, cols, cells, ...opts} = withoutType(part);
      const tuples = (cells as {mark: string; note?: string}[][]).map(r => r.map(c => c.mark === '-' ? (c.note === undefined ? null : (['-', c.note] as const)) : ([c.mark, c.note ?? ''] as const)));
      return builder(rows as never, cols as never, tuples as never, opts as never);
    },
  };
}
