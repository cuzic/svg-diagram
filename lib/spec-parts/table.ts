import {BOX_TONE, CELL, items, list, object, text, withoutType} from '../spec-kit.ts';
import {BADGE_MAX_CHARS} from '../table-badge.ts';
import type {PartDef, Json, JsonSchema} from '../spec-kit.ts';

export function defineTablePart<Result>(builder: (columns: never, rows: never, opts: never) => Result): PartDef<Result> {
  // a table cell: text, a number, or a status badge in a box tone (ADR 0114); journeyMap's cells stay CELL
  // "" is a blank cell (ADR 0127): drawn empty, like the DSL's ''
  const TABLE_CELL: JsonSchema = {oneOf: [{type: 'string', maxLength: 120, description: 'A cell; "" leaves it blank.'}, ...(CELL.oneOf as readonly JsonSchema[]).filter(s => s.type !== 'string'), {...object({badge: text('A short status, such as 承認済: drawn as a small rounded box of the tone.', BADGE_MAX_CHARS), tone: BOX_TONE}, ['badge']), description: 'A status badge, alone in its cell.'}]};
  return {
    type: 'table',
    description: 'A table: columns with headings and rows of text or numbers, such as a comparison of options. A row can be an object with a tone to stand out; a cell can be a status badge {badge, tone}.',
    schema: object({
      type: {const: 'table'},
      columns: list(object({label: {type: 'string', maxLength: 30, description: 'The heading. Only the first may be "" (a blank top-left corner), with rowHeader: true.'}, flex: {type: 'integer', minimum: 1, maximum: 12, description: 'The share of the width (1 to 12; default 1).'}}, ['label']), 8, 1),
      rows: list({oneOf: [
        {type: 'array', items: TABLE_CELL, minItems: 1, maxItems: 8, description: 'The cells, one per column.'},
        object({cells: {type: 'array', items: TABLE_CELL, minItems: 1, maxItems: 8}, tone: BOX_TONE}, ['cells']),
      ]}, 30, 1),
      title: text('A title bar over the table.', 40),
      rowHeader: {type: 'boolean', description: 'true: the first column is a heading for its row.'},
      dense: {type: 'boolean', description: 'true: tighter rows.'},
    }, ['type', 'columns', 'rows']),
    example: {type: 'table', title: 'プランの比較', rowHeader: true, columns: [{label: '項目'}, {label: 'ライト'}, {label: 'スタンダード'}, {label: 'プロ'}], rows: [['月額', '980 円', '2,980 円', '9,800 円'], ['利用人数', '1 人', '10 人', '無制限'], {cells: ['サポート', 'メール', 'メール・チャット', '専任担当'], tone: 'accent'}]},
    check(part, at, issues) {
      const n = items(part, 'columns').length;
      // a blank heading is only the corner over the row headings (ADR 0127)
      items(part, 'columns').forEach((c, i) => { const l = (c as Json)['label']; if (typeof l === 'string' && !l.trim() && !(i === 0 && part['rowHeader'] === true)) issues.push({path: `${at}.columns[${i}].label`, message: i === 0 ? 'must not be empty (a blank top-left heading needs rowHeader: true)' : 'must not be empty (only the top-left heading can be blank, with rowHeader: true)'}); });
      (part['rows'] as unknown[]).forEach((r, i) => {
        const cells = Array.isArray(r) ? r : (r as Json)['cells'];
        if (Array.isArray(cells) && cells.length !== n) issues.push({path: `${at}.rows[${i}]`, message: `has ${cells.length} cells; the table has ${n} columns`});
        // a row heading is not a status (ADR 0114)
        const first: unknown = Array.isArray(cells) ? cells[0] : undefined;
        if (part['rowHeader'] === true && typeof first === 'object' && first !== null && 'badge' in first) issues.push({path: `${at}.rows[${i}]${Array.isArray(r) ? '' : '.cells'}[0]`, message: 'is a badge in the row-heading column (rowHeader: true): put the badge in another column'});
      });
    },
    build(part) {
      const {columns, rows, ...opts} = withoutType(part);
      return builder(columns as never, rows as never, opts as never);
    },
  };
}
