import {splitAtoms, textWidth} from './atoms.ts';
import {wrapStyledAtoms} from './wrap.ts';
import {BOX_TONES, CELL_MARKS} from './tokens.ts';
import {must} from './must.ts';
import type {TextRequest, WidthOf, Roles, WrapMode} from './types/core.ts';
import type {TableBadgeBox, TableBadgeCell, TableBand, TableCell, TableCellSpec, TableColumn, ResolvedCell, LaidOutTable, LaidOutTableRow, LaidOutTableCell} from './types/sequence-table-swimlane.ts';
import type {BoxTone, Span} from './types/text-bands.ts';
import {lineH, wrap} from './seq-table-text.ts';
import {BADGE_MAX_CHARS} from './table-badge.ts';
import {INK_MID} from './badge.ts';

export function tableTexts(band: TableBand, roles: Roles): TextRequest[] {
  const out: TextRequest[] = [];
  if (band.title) out.push([band.title, roles.title, 700, 'sans']);
  band.columns.forEach((c) => {
    if (c.label) out.push([c.label, roles.body, 700, 'sans']);
  });
  for (const row of band.rows) {
    if ('note' in row) { for (const sp of row.spans ?? [{text: row.note}]) out.push([sp.text, roles.body, 400, sp.code ? 'mono' : 'sans']); continue; }
    ('cells' in row ? row.cells : row).forEach((cell, i) => {
    const c = cellOf(cell, band.columns[i]);
    const weight = c.bold || (band.rowHeader && i === 0) ? 700 : 400;
    out.push([c.text, roles.body, weight, c.mono ? 'mono' : 'sans']);
    for (const sp of c.spans ?? []) out.push([sp.text, roles.body, weight, sp.code ? 'mono' : 'sans']);
    // and every piece of a badge's word (at most 12 letters): badgeBox checks each letter, and cutToFit measures the pieces it cuts
    // a Latin word into (a Latin word is one atom otherwise)
    const g = c.badge ? [...c.text] : [];
    g.forEach((_, i) => { for (let j = i + 1; j <= g.length; j++) out.push([g.slice(i, j).join(''), roles.body, 700, 'sans']); });
    });
  }
  return out;
}

/** Inline code's ground reaches this far past its glyphs on each side (ADR 0138; not counted in the line's width). */
export const CODE_PAD = 2;

/**
 * A cell's text with inline code (ADR 0138) wrapped: a code piece is one unit (never broken between lines unless it is wider than
 * the cell: then as a long word, #639), measured monospace. Each line's pieces carry their offset from the line's start and width.
 */
function wrapCode(spans: readonly Span[], size: number, weight: number, maxW: number, widthOf: WidthOf, mode: WrapMode): {lines: string[]; lineSpans: (Span & {x: number; w: number})[][]; lineWs: number[]} {
  const width = (a: {text: string; code: boolean}): number => textWidth(widthOf, a.text, size, weight, a.code ? 'mono' : 'sans');
  // a code piece wider than the cell breaks at its spaces (and its long words as any long word): its atoms, each still code
  const atoms = spans.flatMap(sp => !sp.code ? splitAtoms(sp.text).map(text => ({text, code: false}))
    : width({text: sp.text, code: true}) <= maxW ? [{text: sp.text, code: true}] : splitAtoms(sp.text).map(text => ({text, code: true})));
  const atomLines = wrapStyledAtoms(atoms, {maxWidth: Math.max(20, maxW), atomWidth: width, mode});
  const lineSpans = atomLines.map(line => {
    const out: (Span & {x: number; w: number})[] = [];
    let x = 0;
    for (const a of line) {
      const w = width(a), last = out[out.length - 1];
      if (last && !!last.code === a.code) { last.text += a.text; last.w += w; } else out.push({text: a.text, ...(a.code ? {code: true as const} : {}), x, w});
      x += w;
    }
    return out;
  });
  return {lines: lineSpans.map(l => l.map(sp => sp.text).join('')), lineSpans, lineWs: lineSpans.map(l => l.reduce((n, sp) => n + sp.w, 0))};
}

export const TBL = {padX: 12, padY: 8, padYDense: 4, iconSize: 18, iconGap: 6};
const CURVE_MIN = 30;

/** A badge's box (ADR 0114): the room above and below its lines, and each side of its word (narrower when the column is narrow). */
export const TABLE_BADGE = {padY: 3, padX: 10, minPadX: 6};

/** A badge cell `{badge, tone?, align?, vAlign?}` (ADR 0114), checked: a short word alone in its cell, in a box tone. */
function badgeCellOf(c: TableBadgeCell, col: TableColumn): ResolvedCell {
  const word = c.badge;
  if (typeof word !== 'string' || !word.trim()) throw new Error('table cell: a badge needs a word (badge: \'承認済\')');
  if (/\n/.test(word)) throw new Error(`table cell: the badge "${word}" is one line (no line break)`);
  if ([...word].length > BADGE_MAX_CHARS) throw new Error(`table cell: the badge "${word}" is longer than ${BADGE_MAX_CHARS} characters (a badge is a short status; write a sentence as the cell's text)`);
  for (const k of ['text', 'mark', 'icon', 'iconTone', 'bold', 'mono'] as const) if ((c as unknown as Record<string, unknown>)[k] !== undefined) throw new Error(`table cell: the badge "${word}" is alone in its cell (no ${k})`);
  const tone = c.tone ?? 'plain';
  if (!(BOX_TONES as readonly string[]).includes(tone)) throw new Error(`table cell: the badge "${word}" has tone ${String(tone)} (use a box tone: ${BOX_TONES.join(', ')})`);
  return {text: word, bold: true, mono: false, align: c.align ?? col.align ?? 'left', vAlign: c.vAlign, badge: {tone}};
}

// A cell is a string or {text, tone?, bold?, mono?}, or a badge {badge, tone?}; column defaults apply underneath.
export function cellOf(cell: TableCell, col: TableColumn = {}): ResolvedCell {
  if (typeof cell === 'object' && cell !== null && 'badge' in cell) return badgeCellOf(cell, col);
  const c = typeof cell === 'string' || typeof cell === 'number' ? {text: String(cell)} as TableCellSpec : {...cell as TableCellSpec};
  const mark = c.mark ? CELL_MARKS[c.mark] : undefined;
  if (c.mark && !mark) throw new Error(`table cell: unknown mark "${c.mark}" (use ${Object.keys(CELL_MARKS).join(' | ')})`);
  const text = mark ? (c.text ? `${mark.glyph} ${c.text}` : mark.glyph) : c.text ?? '';
  const icon = c.icon !== undefined ? {name: c.icon, glyph: c.iconGlyph as NonNullable<typeof c.iconGlyph>, ...(c.iconTone ? {tone: c.iconTone} : {})} : undefined;
  return {text, ...(c.spans ? {spans: mark ? [{text: `${mark.glyph} `}, ...c.spans] : c.spans} : {}), tone: c.tone ?? mark?.tone, bold: c.bold ?? mark?.bold ?? col.bold ?? false, mono: c.mono ?? col.mono ?? false, align: c.align ?? col.align ?? 'left', vAlign: c.vAlign, ...(icon ? {icon} : {})};
}

/**
 * A badge's box in its cell (ADR 0114), on the cell's alignment, and its word's lines: one line with 10px each side, or 6px in a narrow
 * column; a word wider than that wraps inside a box as wide as the cell's inside (a word that cannot break, such as a Latin word, is cut
 * between letters), so the box never leaves its cell. y is set with the row. Throws when the cell is too narrow for one letter.
 */
function badgeBox(word: string, tone: TableBadgeBox['tone'], align: ResolvedCell['align'], x: number, w: number, size: number, widthOf: WidthOf, mode: WrapMode): TableBadgeBox {
  const inner = w - 2 * TBL.padX, tw = textWidth(widthOf, word, size, 700);
  const pad = tw + 2 * TABLE_BADGE.padX <= inner ? TABLE_BADGE.padX : TABLE_BADGE.minPadX, room = inner - 2 * pad;
  const width = (t: string) => textWidth(widthOf, t, size, 700);
  if ([...word].some(ch => width(ch) > room)) throw new Error(`table(): the badge "${word}" does not fit its column even one letter a line (${Math.floor(inner)}px inside): widen the column (flex)`);
  const lines = tw <= room ? [word] : wrap(word, size, 700, 'sans', room, widthOf, mode).flatMap(l => width(l) <= room ? [l] : cutToFit(l, room, width));
  const bw = lines.length === 1 ? Math.ceil(tw + 2 * pad) : inner;
  const bx = align === 'center' ? x + (w - bw) / 2 : align === 'right' ? x + w - TBL.padX - bw : x + TBL.padX;
  // the box's height on the 4px grid, as the figure's other shapes (28 for one line of 14px text)
  return {x: bx, y: 0, top: 0, minY: 0, w: bw, h: Math.ceil((lines.length * lineH(size) + 2 * TABLE_BADGE.padY) / 4) * 4, tone, lines, size};
}

/** A line cut between letters into pieces no wider than `room` (each letter fits: badgeBox checks). */
function cutToFit(line: string, room: number, width: (t: string) => number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) { if (cur && width(cur + ch) > room) { out.push(cur); cur = ''; } cur += ch; }
  return cur ? [...out, cur] : out;
}

export function layoutTable(band: TableBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, mode: WrapMode): LaidOutTable {
  const cols = band.columns;
  const tw = Math.min(w, band.width ?? w);
  const left = x + (w - tw) / 2;
  const flexSum = cols.reduce((s, c) => s + (c.flex ?? 1), 0);
  const colW = cols.map(c => tw * (c.flex ?? 1) / flexSum);
  const colX: number[] = []; let ax = left;
  for (const cw of colW) { colX.push(ax); ax += cw; }
  const colX0 = colX, colW0 = colW;

  const padY = band.dense ? TBL.padYDense : TBL.padY;
  let cy = y;
  let titleBar: LaidOutTable['titleBar'] = null;
  if (band.title) {
    const lines = wrap(band.title, roles.title, 700, 'sans', tw - 2 * TBL.padX, widthOf, mode);
    const h = lines.length * lineH(roles.title) + 2 * TBL.padY;
    titleBar = {y: cy, h, lines};
    cy += h;
  }
  // note: the row's one cell spans the whole table (ADR 0138), plain (no column's defaults, no row heading)
  const rowOf = (cells: readonly (TableColumn | TableCell)[], header: boolean, tone?: BoxTone, rowH?: number, curve = false, note = false): LaidOutTableRow => {
    const colX = note ? [left] : colX0, colW = note ? [tw] : colW0;
    const rowTone = tone; // (`tone` below is a badge's)
    const placed = cells.map((cell, i): LaidOutTableCell => {
      // header rows pass the column specs themselves (see the call below)
      const c: ResolvedCell = header ? {text: (cell as TableColumn).label ?? '', bold: true, mono: false, align: (cell as TableColumn).align ?? 'left'} : cellOf(cell as TableCell, note ? {} : cols[i]);
      if (band.rowHeader && !header && !note && i === 0) c.bold = true;
      const size = roles.body;
      const {badge: tone, ...rc} = c;
      if (tone) return {...rc, lines: [], x: must(colX[i]), w: must(colW[i]), top: 0, badge: badgeBox(c.text, tone.tone, c.align, must(colX[i]), must(colW[i]), size, widthOf, mode)};
      const maxW = must(colW[i]) - 2 * TBL.padX - (c.icon ? TBL.iconSize + TBL.iconGap : 0);
      if (c.spans) {
        const {spans: _, ...plain} = rc;
        const wrapped = wrapCode(c.spans, size, c.bold ? 700 : 400, maxW, widthOf, mode);
        // the ground only on a plain body cell: on a tone's fill or the soft heading it would hide (a code fill) or break the text's contrast (c5 / c6)
        const ground = !header && !rowTone && !(band.rowHeader && !note && i === 0);
        return {...plain, ...wrapped, ...(ground ? {codeGround: true as const} : {}), x: must(colX[i]), w: must(colW[i]), top: 0, ...(c.icon && c.align !== 'left' && wrapped.lineWs.length ? {lineW: wrapped.lineWs[0]} : {})};
      }
      const lines = c.text === '' ? [] : wrap(c.text, size, c.bold ? 700 : 400, c.mono ? 'mono' : 'sans', maxW, widthOf, mode);
      // an icon beside centred / right-aligned text sits just before its first line (left-aligned: at the cell's left edge)
      const lineW = c.icon && lines.length && c.align !== 'left' ? textWidth(widthOf, must(lines[0]), size, c.bold ? 700 : 400, c.mono ? 'mono' : 'sans') : undefined;
      return {...rc, lines, x: must(colX[i]), w: must(colW[i]), top: 0, ...(lineW !== undefined ? {lineW} : {})};
    });
    // a badge's lines count as the cell's lines; a row with a badge keeps the room the badge's box takes above and below its lines (ADR 0114)
    const linesOf = (c: LaidOutTableCell): number => c.badge ? c.badge.lines.length : c.lines.length;
    const nLines = Math.max(1, ...placed.map(linesOf));
    const lift = Math.max(0, ...placed.map(c => c.badge ? (c.badge.h - c.badge.lines.length * lineH(roles.body)) / 2 : 0));
    const need = nLines * lineH(roles.body) + 2 * lift + 2 * padY;
    const fixed = rowH ?? (header ? band.headerH : undefined) ?? band.cellH;
    if (fixed !== undefined && fixed < need) throw new Error(`table(): ${rowH !== undefined ? 'h' : header && band.headerH !== undefined ? 'headerH' : 'cellH'} ${fixed} is too small for a row that needs ${Math.ceil(need)}px (${nLines} line(s) of ${roles.body}px text). Raise it or shorten the text`);
    // a rowCurve row grows so its curve (at least CURVE_MIN tall) fits under the tallest data value
    const dataLines = Math.max(0, ...placed.slice(1).map(linesOf));
    const h = Math.max(fixed ?? need, curve ? padY + lift + dataLines * lineH(roles.body) + 8 + CURVE_MIN + 10 : 0);
    // fixed-height rows centre their text; content-height rows keep it top-aligned (the output before cellH existed)
    for (const c of placed) {
      c.top = fixed === undefined || c.vAlign === 'top' ? cy + padY + lift : cy + (h - linesOf(c) * lineH(roles.body)) / 2;
      // the badge's lines sit where a cell's text lines sit (the same baselines as the row's text); its box is centred on their ink
      // (the middle of the first and last baselines, INK_MID above: ADR 0118 D4), about 1px above the middle of their line boxes
      // (the 2px rule at the row's top and the box's 2px outline: the box starts at least 3px below the rule's middle, so 1px stays clear)
      if (c.badge) c.badge = {...c.badge, y: c.top + c.badge.size * (1 - INK_MID) + (c.badge.lines.length - 1) * lineH(c.badge.size) / 2 - c.badge.h / 2, top: c.top, minY: cy + 3};
    }
    const row: LaidOutTableRow = {y: cy, h, cells: placed, header, tone, ...(note ? {note: true as const} : {})};
    cy += h;
    return row;
  };
  const rows: LaidOutTableRow[] = [];
  const hasHeader = cols.some(c => c.label) && band.header !== false;
  if (hasHeader) rows.push(rowOf(cols, true));
  for (const [i, r] of band.rows.entries()) {
    if ('note' in r) { rows.push(rowOf([{text: r.note, ...(r.spans ? {spans: r.spans} : {}), ...((r.tone ?? 'muted') === 'muted' ? {tone: 'muted' as const} : {})}], false, r.tone ?? 'muted', undefined, false, true)); continue; }
    const cells = 'cells' in r ? r.cells : r;
    rows.push(rowOf(cells, false, 'cells' in r ? r.tone : undefined, 'cells' in r ? r.h : undefined, band.rowCurve?.row === i));
  }
  let rowCurve: LaidOutTable['rowCurve'];
  if (band.rowCurve) {
    const body = rows.filter(r => !r.header), row = body[band.rowCurve.row];
    if (!row) throw new Error(`table(): rowCurve row ${band.rowCurve.row} does not exist`);
    if (band.rowCurve.values.length !== cols.length - 1) throw new Error(`table(): rowCurve has ${band.rowCurve.values.length} values for ${cols.length - 1} data columns`);
    // below the data cells' own text (a wrapped value would otherwise run into the curve)
    const textBottom = Math.max(row.y, ...row.cells.slice(1).map(c => c.top + (c.badge ? c.badge.lines.length : c.lines.length) * lineH(roles.body)));
    const top = Math.max(row.y + row.h * 0.5, textBottom + 8), bottom = row.y + row.h - 10;
    const span = band.rowCurve.max - band.rowCurve.min;
    const yOf = (v: number) => bottom - (v - must(band.rowCurve).min) / span * (bottom - top);
    rowCurve = {
      points: band.rowCurve.values.map((v, i) => ({x: must(colX[i + 1]) + must(colW[i + 1]) / 2, y: yOf(v)})),
      midY: yOf((band.rowCurve.min + band.rowCurve.max) / 2), top, bottom,
    };
  }
  return {type: 'table', id: band.id, x: left, y, w: tw, h: cy - y, titleBar, rows, colX, colW, tone: band.tone, rowHeader: band.rowHeader || undefined, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), bodySize: roles.body, ...(rowCurve ? {rowCurve} : {})};
}
