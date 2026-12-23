
import {resolveIcon} from '../icon-registry.ts';
import {RICH, cellTextOf} from '../rich.ts';
import type {TableBand, TableCell, TableCellIn, TableCellSpec, TableCellSpecIn, TableColumn, TableOpts, TableRow, TableRowIn} from '../types/sequence-table-swimlane.ts';
import type {CellText} from '../types/text-bands.ts';
import type {Declares, HandleOf} from '../strict.ts';
import {assertBoxTone, revealOf, withHandle} from './shared.ts';

// Table with a header row. columns: [{label, flex?, mono?, bold?, align?: 'left'|'center'|'right'}].
// rows: [cell, ...] or {cells: [...], tone?: BoxTone (accent, new, changed, removed, muted, danger, c1..c6)};
// a cell is a string or {text, tone?: 'accent'|'muted'|'danger', bold?, mono?, align?}, or a status badge {badge, tone?: BoxTone, align?} (ADR 0114).
// A cell's text may be an array of strings and em.code('acme --version') parts (inline code, ADR 0138); a row may be {note, tone?}: one
// line across every column (default tone muted).
// title adds an accent bar on top (an ER entity name, a table caption); header: false hides
// the column-label row; width narrows the table (centered); cellH fixes every row's height (text centred; throws if a cell needs more),
// a row's own `h` and headerH override it for that row / the header; dense trims the row padding to 4px;
// rowHeader: true makes the left column a row heading (bold, soft fill, heavy rule on its right; top-aligned unless the row has a fixed height).
export function table<const Id extends string = never>(columns: TableColumn[], rows: readonly TableRowIn[], opts?: TableOpts & {id?: Id}): TableBand & Declares<Id> & HandleOf<Id>;
export function table(columns: TableColumn[], rowsIn: readonly TableRowIn[], opts: TableOpts = {}): TableBand {
  assertBoxTone(opts.tone, 'table()');
  rowsIn.forEach((r, i) => { if (!Array.isArray(r)) assertBoxTone((r as {tone?: string}).tone, `table() row ${i}`); });
  const rows = rowsIn.map((r, i) => rowOf(r, i, columns));
  if (rows.length && rows.every(r => 'note' in r)) throw new Error('table(): every row is a note: a table needs at least one row of cells (write the notes as a caption or a list)');
  if (opts.rowHeader !== undefined && typeof opts.rowHeader !== 'boolean') throw new Error(`table(): rowHeader must be true or false, got ${JSON.stringify(opts.rowHeader)}`);
  if (opts.rowHeader && columns.length < 2) throw new Error('table(): rowHeader needs at least 2 columns (the first is the row heading, the rest are the body)');
  // a row heading is a heading, not a status (ADR 0114): no badge in the rowHeader column
  if (opts.rowHeader) rows.forEach((r, i) => { if ('note' in r) return; const first = (Array.isArray(r) ? r : (r as {cells: readonly TableCell[]}).cells)[0]; if (typeof first === 'object' && first !== null && 'badge' in first) throw new Error(`table(): row ${i} has a badge in its row-heading column (rowHeader: true): put the badge in another column`); });
  // an icon is resolved here (the shell) and carried on the cell, so layout and emit stay free of I/O
  const withGlyph = (c: TableCell): TableCell => typeof c === 'object' && !('badge' in c) && c.icon !== undefined ? {...c, iconGlyph: resolveIcon(c.icon, 'table() cell icon')} : c;
  const placedRows = rows.map(r => Array.isArray(r) ? r.map(withGlyph) : 'note' in r ? r : {...(r as {cells: readonly TableCell[]}), cells: (r as {cells: readonly TableCell[]}).cells.map(withGlyph)}) as TableRow[];
  return withHandle({type: 'table', columns, rows: placedRows, title: opts.title, header: opts.header, width: opts.width, tone: opts.tone, cellH: opts.cellH, headerH: opts.headerH, dense: opts.dense, rowHeader: opts.rowHeader, id: opts.id, ...revealOf(opts)}, opts.id);
}
// A table cell with a status symbol: `cell('通る', {mark: 'ok'})` draws "○ 通る" in the accent tone; mark: 'ok' ○ | 'mid' △ | 'ng' × | 'best' ◎.
// `cell('', {mark: 'ng'})` is the symbol alone. The symbol says it, the colour only reinforces it (never colour alone).
//
// A table cell whose tone stays a literal when the cell is built apart from the table() call
// (`const c = {text: '通る', tone: 'accent'}` widens tone to string; `cell('通る', {tone: 'accent'})` does not).
export function cell(text: string | number, opts?: Omit<TableCellSpec, 'text' | 'spans'>): TableCellSpec;
export function cell(text: CellText, opts?: Omit<TableCellSpec, 'text' | 'spans'>): TableCellSpecIn;
export function cell(text: CellText | number, opts: Omit<TableCellSpec, 'text' | 'spans'> = {}): TableCellSpecIn {
  return {text: typeof text === 'number' ? String(text) : text, ...opts};
}

// A row as the band keeps it: a cell's text with em.code() parts becomes its plain text and spans (ADR 0138), a note row likewise.
function rowOf(r: TableRowIn, i: number, columns: readonly TableColumn[]): TableRow {
  if (!Array.isArray(r) && 'note' in r) {
    const {note, ...rest} = r;
    if ('cells' in r) throw new Error(`table() row ${i}: a row has cells or a note, not both`);
    const t = cellTextOf(note, `table() row ${i} note`);
    if (!t.text.trim()) throw new Error(`table() row ${i}: the note is empty`);
    return {...rest, note: t.text, ...(t.spans ? {spans: t.spans} : {})};
  }
  const cellIn = (c: TableCellIn, j: number): TableCell => {
    if (typeof c === 'object' && c !== null && RICH in c) throw new Error(`table() row ${i} cell ${j}: an em.* part is not a cell — write {text: [em.code('…'), ' …']}`);
    if (typeof c !== 'object' || c === null || 'badge' in c || typeof c.text === 'string' || c.text === undefined) return c as TableCell;
    const t = cellTextOf(c.text, `table() row ${i} cell ${j}`, c.mono ?? columns[j]?.mono ?? false);
    return {...c, text: t.text, ...(t.spans ? {spans: t.spans} : {})};
  };
  return Array.isArray(r) ? r.map(cellIn) : {...r, cells: (r as {cells: readonly TableCellIn[]}).cells.map(cellIn)};
}
