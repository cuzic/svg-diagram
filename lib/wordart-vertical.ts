// wordart(): vertical text (縦書き) — splits a column of text into units and sets them in columns, right to left (docs/adr/0009). Pure.
import {must} from './must.ts';
import {graphemes, textWidth} from './atoms.ts';
import {MIN_FONT_SIZE} from './tokens.ts';
import type {FontFamily, WidthOf} from './types/core.ts';

// ---------------------------------------------------------------------------------------------------------------------------
// vertical text
// ---------------------------------------------------------------------------------------------------------------------------

/** A column advances by this many sizes (the gap between columns is 0.4 of a size). */
export const COLUMN_PITCH = 1.4;
export const BASELINE = 0.36; // a glyph box centred on y has its baseline this many sizes below y

const ROTATED: ReadonlySet<string> = new Set(Array.from('ー―—‐－…‥⋯〜～（）［］｛｝「」『』【】〔〕〈〉《》〝〟'));
/** Marks that may not start a column (they take the cell before them along, ADR 0120 D2; they hang only when nothing can go with them). */
const HANG: ReadonlySet<string> = new Set(Array.from('、。，．'));
/** How many cells a run of marks that may not start a column takes along to the next column: the mark and the cell it follows (a longer run only hangs on). */
const MAX_CARRY = 2;
/** Characters that may not start a column: the cell before them goes with them to the next one. */
const NO_START: ReadonlySet<string> = new Set(Array.from('）］｝」』】〕〉》！？ー〜～…‥ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ・：；'));
const NOT_LAST: ReadonlySet<string> = new Set(Array.from('（［｛「『【〔〈《〝'));
const PUNCT: ReadonlySet<string> = new Set(Array.from('、。，．'));
const SMALL: ReadonlySet<string> = new Set(Array.from('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ'));

export {graphemes};

/** A unit of a vertical column, before any width is known. */
export type VToken =
  | {kind: 'glyph'; ch: string; dx: number; dy: number; turn: boolean}
  /** A run of 1-2 digits set upright in one cell. */
  | {kind: 'tcy'; text: string}
  /** A Latin word / number set on its side, along the column. */
  | {kind: 'side'; text: string}
  | {kind: 'blank'};

const ASCII_RUN = /^[\x21-\x7e]+(?: +[\x21-\x7e]+)*(?!\p{M})/u; // words (and the single spaces between them) of half-width characters

/** Splits one column of text (no newline) into tokens. Pure; independent of any width. */
export function tokenizeColumn(text: string): VToken[] {
  const out: VToken[] = [];
  let rest = text;
  while (rest) {
    const m = ASCII_RUN.exec(rest);
    if (m) {
      out.push(/^\d{1,2}$/.test(m[0]) ? {kind: 'tcy', text: m[0]} : {kind: 'side', text: m[0]});
      rest = rest.slice(m[0].length);
      continue;
    }
    const ch = must(graphemes(rest)[0]); // rest is not empty
    rest = rest.slice(ch.length);
    if (ch === ' ' || ch === '\u3000') out.push({kind: 'blank'});
    else if (ROTATED.has(ch)) out.push({kind: 'glyph', ch, dx: 0, dy: 0, turn: true});
    else if (PUNCT.has(ch)) out.push({kind: 'glyph', ch, dx: 0.5, dy: -0.5, turn: false});
    else if (SMALL.has(ch)) out.push({kind: 'glyph', ch, dx: 0.1, dy: -0.1, turn: false});
    else out.push({kind: 'glyph', ch, dx: 0, dy: 0, turn: false});
  }
  return out;
}

/** The size a 1-2 digit run is set at (it must fit one cell). */
export const tcySize = (size: number): number => Math.min(size, Math.max(MIN_FONT_SIZE, Math.round(size * 0.8)));

export interface VCell {token: VToken; /** px from the column's top. */ top: number; /** px along the column. */ len: number}
export interface VColumn {cells: VCell[]; len: number}

/**
 * Sets text in vertical columns (right to left on the page, so `columns[0]` is the rightmost). A newline starts a column; with `limit`
 * (px), a column that would grow past it breaks first — a character that must not start a column (、。）」ー small kana ...) stays on the
 * previous one, an opening bracket never ends one. `spacing` is added after every cell.
 */
export function verticalColumns(text: string, size: number, weight: number, widthOf: WidthOf, opts: {limit?: number; spacing?: number; font?: FontFamily} = {}): VColumn[] {
  const spacing = opts.spacing ?? 0, limit = opts.limit, font = opts.font ?? 'sans';
  // a cell's final token and its length along the column; a 1-2 digit run that does not fit one cell is turned on its side like any word
  const settle = (t: VToken): {token: VToken; len: number} => {
    if (t.kind === 'side') return {token: t, len: textWidth(widthOf, t.text, size, weight, font)};
    if (t.kind === 'tcy') return textWidth(widthOf, t.text, tcySize(size), weight, font) <= size + 0.5 ? {token: t, len: size} : settle({kind: 'side', text: t.text});
    return {token: t, len: size};
  };
  const nameOf = (t: VToken): string => t.kind === 'glyph' ? t.ch : t.kind === 'blank' ? ' ' : t.text;
  const columns: VColumn[] = [];
  const end = (cells: VCell[]): number => { const last = cells[cells.length - 1]; return last ? last.top + last.len : 0; };
  const stacked = (tokens: {token: VToken; len: number}[]): VCell[] => { const cells: VCell[] = []; for (const t of tokens) cells.push({token: t.token, top: cells.length ? end(cells) + spacing : 0, len: t.len}); return cells; };
  for (const para of text.split('\n')) {
    let cells: VCell[] = [], hung = false;
    const fits = (l: number): boolean => limit === undefined || (cells.length ? end(cells) + spacing : 0) + l <= limit + 0.5;
    const isGlyph = (t: VToken, set: ReadonlySet<string>): boolean => t.kind === 'glyph' && set.has(t.ch);
    const noStart = (t: VToken): boolean => isGlyph(t, NO_START) || isGlyph(t, HANG);
    for (const raw of tokenizeColumn(para)) {
      const {token, len: l} = settle(raw);
      let hangs = false;
      if (cells.length && !fits(l)) {
        // a mark that may not start a column does not hang below it: the cell before goes with it (ADR 0120 D2); only within a run of
        // marks (the cell before is one too) does it hang, one cell at most, so that the run is not split over columns
        const last = cells[cells.length - 1];
        // within a run of marks: the run and the cell before it go to the next column when they fit in one; else the mark hangs (one cell)
        let k = cells.length;
        while (k > 0 && noStart(must(cells[k - 1]).token)) k--;
        while (k > 1 && isGlyph(must(cells[k - 2]).token, NOT_LAST)) k--; // (an opening bracket before goes too: it may not end a column)
        const run = cells.slice(Math.max(0, k - 1)), runLen = run.reduce((n, c) => n + c.len + spacing, 0) + l;
        if (noStart(token) && last && noStart(last.token) && k >= 2 && (limit === undefined || runLen <= limit + 0.5)) {
          columns.push({cells: cells.slice(0, k - 1), len: end(cells.slice(0, k - 1))});
          cells = stacked(run.map(c => ({token: c.token, len: c.len}))); hung = false;
        } else if (noStart(token) && last && noStart(last.token) && !hung) hung = hangs = true;
        else {
          // break before the token; cells that may not end a column (an opening bracket) or whose follower may not start one (a closing mark)
          // go with it, as many as it takes. A column that would be only opening brackets keeps them (nothing to carry them with).
          const carry: VCell[] = [];
          while (cells.length > 1 && ((carry.length < MAX_CARRY && noStart(carry[0]?.token ?? token)) || isGlyph(must(cells[cells.length - 1]).token, NOT_LAST))) carry.unshift(must(cells.pop()));
          if (cells.every(c => isGlyph(c.token, NOT_LAST))) { cells.push(...carry); carry.length = 0; }
          // nothing can go with a mark that may not start a column (the column is one cell, or brackets and one word): it hangs, as it cannot be helped
          if (!carry.length && noStart(token) && !hung) hung = hangs = true;
          else {
            columns.push({cells, len: end(cells)});
            cells = stacked(carry.map(c => ({token: c.token, len: c.len}))); hung = false;
          }
        }
      }
      // (the carried cells and the token may not fit together: a closing mark hangs, anything else is too long for a column)
      if (!hangs && !fits(l)) {
        if (cells.length && noStart(token) && !hung) hung = true;
        else if (limit !== undefined && l <= limit + 0.5 && cells.length) { /* a carried bracket and a word that fits only alone: the column runs past the limit by the bracket */ }
        else throw new Error(`wordart(): "${nameOf(token)}" is ${Math.round(l)}px long but a column may be ${Math.round(must(limit))}px${cells.length ? ` (with what goes before it, ${Math.round(end(cells) + spacing + l)}px)` : ''}: raise limit or shorten the word`);
      }
      cells.push({token, top: cells.length ? end(cells) + spacing : 0, len: l});
    }
    columns.push({cells, len: end(cells)});
  }
  return columns;
}

