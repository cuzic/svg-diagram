// A slide's list (ADR 0127): the third content of a column or cell, beside `figure` and `text`, whose items are rows (a bold head and a
// small text under it, an emphasised band, one level of sub-items). Its types, the plain text it is read out as, and `withLists`, which
// puts that plain text in the column's `text` so that every place deciding "figure or text" by `text` treats a list as text. Pure.
import type {DeckSpec} from './deck-spec-core.ts';

/** A row: a bold head and the small text under it (at least one), drawn as an emphasised band, and its sub-items. */
export interface ListRow {head?: string; text?: string; emphasis?: boolean; sub?: string[]}
/** An item: a string (a row of plain text, as a ・ line of `text`) or a row. */
export type ListItem = string | ListRow;

/** The bullet a line of `text` may start with (as lib/deck-layout.ts reads `text`): taken off a list's strings, which get their own. */
const BULLET = /^(?:・|- )/;
/** A string of a list without the ・ or "- " it was pasted with (D1). */
export const bare = (s: string): string => s.replace(BULLET, '').trimStart();

/** Whether an item is a row with an emphasis band. */
export const isEmphasis = (item: ListItem): boolean => typeof item === 'object' && item.emphasis === true;

/** The item as one line read out (D4): 「・見出し: 説明」, its sub-items each on a line of their own. */
function plainItem(item: ListItem): string[] {
  if (typeof item === 'string') return [`・${bare(item)}`];
  const line = [item.head, item.text].filter(Boolean).join(': ');
  return [item.emphasis ? line : `・${line}`, ...(item.sub ?? []).map(s => `  ・${bare(s)}`)];
}
/** A list as the plain text it is read out as: the alt text of the slide, the deck's spelling check, a "text" column (D4). */
export const plainList = (list: readonly ListItem[]): string => list.flatMap(plainItem).join('\n');

type Holder = {list?: readonly ListItem[]; text?: string};
const listed = (hs: unknown): boolean => Array.isArray(hs) && hs.some(h => (h as Holder | null)?.list !== undefined);
const withText = <H extends Holder>(hs: readonly H[]): H[] => hs.map(h => h.list === undefined ? h : {...h, text: plainList(h.list)});

/**
 * The deck with each column and cell that has a list given its plain text as `text`, the list kept (D4): drawn by the list, read by
 * whatever reads `text`. A deck with no list comes back as it is (===).
 */
export function withLists<D extends DeckSpec>(deck: D): D {
  const has = (s: object) => listed((s as {columns?: unknown}).columns) || listed((s as {cells?: unknown}).cells);
  if (!deck.slides.some(has)) return deck;
  return {...deck, slides: deck.slides.map(s => {
    if (!has(s)) return s;
    const cells = (s as {cells?: Holder[]}).cells;
    return {...s, ...(s.columns ? {columns: withText(s.columns as Holder[])} : {}), ...(cells ? {cells: withText(cells)} : {})};
  })};
}
