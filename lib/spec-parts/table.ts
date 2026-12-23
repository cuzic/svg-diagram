import {BOX_TONE, CELL_NUMBER, items, list, object, text, withoutType} from '../spec-kit.ts';
import {BADGE_MAX_CHARS} from '../table-badge.ts';
import {codeProblem, em} from '../rich.ts';
import type {PartDef, Json, JsonSchema} from '../spec-kit.ts';

export function defineTablePart<Result>(builder: (columns: never, rows: never, opts: never) => Result): PartDef<Result> {
  // a table cell: text, a number, or a status badge in a box tone (ADR 0114); journeyMap's cells stay CELL
  // "" is a blank cell (ADR 0128): drawn empty, like the DSL's ''
  // a cell's text with inline code (ADR 0138): strings and {code} parts
  const CELL_TEXT: JsonSchema = {oneOf: [text('The text.', 120), {type: 'array', minItems: 1, maxItems: 12, description: 'Text with inline code: strings and {"code": "acme --version"} parts, drawn monospace on a light ground.', items: {oneOf: [{type: 'string', minLength: 0, maxLength: 120}, object({code: text('A command, file name or other code: one line, single spaces.', 80)}, ['code'])]}}]};
  const TABLE_CELL: JsonSchema = {oneOf: [{type: 'string', minLength: 0, maxLength: 120, description: 'A cell; "" leaves it blank.'}, CELL_NUMBER, {...object({badge: text('A short status, such as 承認済: drawn as a small rounded box of the tone.', BADGE_MAX_CHARS), tone: BOX_TONE}, ['badge']), description: 'A status badge, alone in its cell.'},
    {...object({text: CELL_TEXT, mono: {type: 'boolean', description: 'true: the whole cell is monospace.'}}, ['text']), description: 'A cell as an object: text with inline code, or monospace text.'}]};
  return {
    type: 'table',
    description: 'A table: columns with headings and rows of text or numbers, such as a comparison of options. A row can be an object with a tone to stand out, or a note across all the columns {note}; a cell can be a status badge {badge, tone}, or {text, mono} where text may mix strings and {code} parts (inline code).',
    schema: object({
      type: {const: 'table'},
      columns: list(object({label: {type: 'string', minLength: 0, maxLength: 30, description: 'The heading. Only the first may be "" (a blank top-left corner), with rowHeader: true.'}, flex: {type: 'integer', minimum: 1, maximum: 12, description: 'The share of the width (1 to 12; default 1).'}, mono: {type: 'boolean', description: 'true: the column\'s cells are monospace (commands, codes).'}}, ['label']), 8, 1),
      rows: list({oneOf: [
        {type: 'array', items: TABLE_CELL, minItems: 1, maxItems: 8, description: 'The cells, one per column.'},
        object({cells: {type: 'array', items: TABLE_CELL, minItems: 1, maxItems: 8}, tone: BOX_TONE}, ['cells']),
        {...object({note: CELL_TEXT, tone: BOX_TONE}, ['note']), description: 'A note across all the columns, such as a step to take before the next rows: muted text on a light ground (or the tone).'},
      ]}, 30, 1),
      title: text('A title bar over the table.', 40),
      rowHeader: {type: 'boolean', description: 'true: the first column is a heading for its row.'},
      dense: {type: 'boolean', description: 'true: tighter rows.'},
    }, ['type', 'columns', 'rows']),
    example: {type: 'table', title: 'プランの比較', rowHeader: true, columns: [{label: '項目'}, {label: 'ライト'}, {label: 'スタンダード'}, {label: 'プロ'}], rows: [['月額', '980 円', '2,980 円', '9,800 円'], ['利用人数', '1 人', '10 人', '無制限'], {cells: ['サポート', 'メール', 'メール・チャット', '専任担当'], tone: 'accent'}]},
    check(part, at, issues) {
      const n = items(part, 'columns').length;
      // a blank heading is only the corner over the row headings (ADR 0128)
      items(part, 'columns').forEach((c, i) => { const l = (c as Json)['label']; if (typeof l === 'string' && !l.trim() && !(i === 0 && part['rowHeader'] === true)) issues.push({path: `${at}.columns[${i}].label`, message: i === 0 ? 'must not be empty (a blank top-left heading needs rowHeader: true)' : 'must not be empty (only the top-left heading can be blank, with rowHeader: true)'}); });
      const rows = part['rows'] as unknown[];
      // inline code (ADR 0138): one line, single spaces (what em.code() checks)
      const codeAt = (t: unknown, path: string): void => { if (Array.isArray(t)) t.forEach((x, k) => { const c = typeof x === 'object' && x !== null ? (x as Json)['code'] : undefined; const bad = c === undefined ? undefined : codeProblem(c); if (bad) issues.push({path: `${path}[${k}].code`, message: bad}); }); };
      if (rows.length && rows.every(r => typeof r === 'object' && r !== null && 'note' in r)) issues.push({path: `${at}.rows`, message: 'are all notes: a table needs at least one row of cells (write the notes as a caption or a list)'});
      rows.forEach((r, i) => {
        if (typeof r === 'object' && r !== null && !Array.isArray(r) && 'note' in r) {
          const note = (r as Json)['note'];
          codeAt(note, `${at}.rows[${i}].note`);
          if (Array.isArray(note) && !note.some(x => typeof x !== 'string' || x.trim())) issues.push({path: `${at}.rows[${i}].note`, message: 'is empty: write the note'});
          return;
        }
        const cells = Array.isArray(r) ? r : (r as Json)['cells'];
        if (Array.isArray(cells)) cells.forEach((c, j) => {
          if (typeof c !== 'object' || c === null || !('text' in c)) return;
          const t = (c as Json)['text'], path = `${at}.rows[${i}]${Array.isArray(r) ? '' : '.cells'}[${j}].text`;
          codeAt(t, path);
          const mono = (c as Json)['mono'] ?? (items(part, 'columns')[j] as Json | undefined)?.['mono'];
          if (mono === true && Array.isArray(t) && t.some(x => typeof x === 'object' && x !== null)) issues.push({path, message: 'has {code} in a monospace cell (mono): it would not show — drop mono or write plain text'});
        });
        if (Array.isArray(cells) && cells.length !== n) issues.push({path: `${at}.rows[${i}]`, message: `has ${cells.length} cells; the table has ${n} columns`});
        // a row heading is not a status (ADR 0114)
        const first: unknown = Array.isArray(cells) ? cells[0] : undefined;
        if (part['rowHeader'] === true && typeof first === 'object' && first !== null && 'badge' in first) issues.push({path: `${at}.rows[${i}]${Array.isArray(r) ? '' : '.cells'}[0]`, message: 'is a badge in the row-heading column (rowHeader: true): put the badge in another column'});
      });
    },
    build(part) {
      const {columns, rows, ...opts} = withoutType(part);
      // {code} parts become em.code() (ADR 0138): table() flattens them as the DSL's
      const textOf = (t: unknown): unknown => Array.isArray(t) ? t.map(x => typeof x === 'object' && x !== null ? em.code(String((x as Json)['code'])) : x) : t;
      const cellOf = (c: unknown): unknown => typeof c === 'object' && c !== null && 'text' in c ? {...c, text: textOf((c as Json)['text'])} : c;
      const built = (rows as unknown[]).map(r => Array.isArray(r) ? r.map(cellOf) : typeof r === 'object' && r !== null && 'note' in r ? {...r, note: textOf((r as Json)['note'])} : {...(r as Json), cells: ((r as Json)['cells'] as unknown[]).map(cellOf)});
      return builder(columns as never, built as never, opts as never);
    },
  };
}
