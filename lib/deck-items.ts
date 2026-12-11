// A deck's agenda items (ADR 0110): the kinds (`itemKinds`), the items (`items`), each slide's `item`, and the table of items a slide's
// `map: {items}` draws. The labels (「K1」) are numbered per kind in the order of the slides; a slide's title is headed by its item's label; the
// table lists the items with the page of each one's first slide. Pure: the deck is rewritten into fields the layout already draws (a title,
// a JSON figure), so `serve`, `site` and `pptx-deck` draw it alike.
import {list, object, text, type Json, type JsonSchema, type SpecIssue} from './spec-kit.ts';
import {slidePages} from './deck-pages.ts';

/** Kinds of item in one deck, and items. */
export const MAX_ITEM_KINDS = 10, MAX_ITEMS = 100;
/** The rows a table part holds (lib/spec-parts/table.ts). */
const TABLE_ROWS = 30;
/** The items of one kind: one table holds them all (D2). */
export const MAX_ITEMS_PER_KIND = TABLE_ROWS;
/** The longest heading (lib/deck-spec-core.ts): a title with its label must fit. */
const TITLE_MAX = 120;

export interface DeckItemKind {id: string; title: string; prefix?: string}
export interface DeckItem {id: string; kind: string; title: string; label?: string; owner?: string; due?: string}

/** The deck's own fields (D1, D2). */
export const deckItemFields = (): Record<string, JsonSchema> => ({
  itemKinds: {...list(object({
    id: text('A name for the kind, such as "discussion": an item\'s "kind" and a map\'s "items" name it.', 32),
    title: text('The kind\'s name, such as 「協議事項」: the title of its table of items.', 40),
    prefix: text('The head of the labels of its items, such as "K": an item without a label of its own is labelled K1, K2, … in the order of the slides. Each kind its own.', 7),
  }, ['id', 'title'], 'A kind of agenda item.'), MAX_ITEM_KINDS, 1), description: 'The kinds of agenda item, in the order a table of several kinds lists them.'},
  items: {...list(object({
    id: text('A name for the item, unique in the deck: a slide\'s "item" names it.', 64),
    kind: text('The id of its kind (one of "itemKinds").', 32),
    title: text('The item\'s name: the title of its slides (after the label) and its row of the table.', 80),
    label: text('Its label written by hand, such as "K2" (otherwise the kind\'s prefix and the next number in the order of the slides that no label of the kind has taken).', 10),
    owner: text('Who owns it: a column of the table.', 40),
    due: text('When it is due, drawn as written: a column of the table.', 30),
  }, ['id', 'kind', 'title'], 'An agenda item.'), MAX_ITEMS, 1), description: `The agenda items (up to ${MAX_ITEMS_PER_KIND} of a kind), each defined once: a slide names one with "item" (its title is headed by the label), and a slide's "map": {"items": "<kind>"} draws them as a table with the page of each.`},
});
/** A slide's own field (D4). */
export const slideItemFields = (): Record<string, JsonSchema> => ({
  item: text('The id of the agenda item this slide is about (one of the deck\'s "items"): its label heads the title (the item\'s title when the slide has none). Each slide of the item names it; it is not passed on to the slides after.', 64),
});
/** The `items` of a slide's map (D5): a kind, or kinds. */
export const mapItemsField = (): JsonSchema => ({oneOf: [text('A kind (one of the deck\'s "itemKinds").', 32), list(text('A kind.', 32), MAX_ITEM_KINDS, 1)], description: 'A table of the deck\'s items of this kind (or these kinds) in place of the map of sections: label, item, (kind), (owner), (due) and the page of its first slide. Not with current or detail.'});

type Slide = {item?: unknown; title?: unknown; layout?: unknown; question?: unknown; map?: unknown};
interface ItemDeck {itemKinds?: readonly DeckItemKind[]; items?: readonly DeckItem[]; slides: readonly Slide[]}

const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
/** The kinds a map's `items` names, or undefined when it names none. */
export const mapKinds = (map: unknown): string[] | undefined => {
  const v = isObj(map) ? map['items'] : undefined;
  return typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : undefined;
};

/** The index of the first slide of each item. */
function firstSlides(deck: ItemDeck): Map<string, number> {
  const out = new Map<string, number>();
  deck.slides.forEach((s, i) => { if (typeof s.item === 'string' && !out.has(s.item)) out.set(s.item, i); });
  return out;
}

/** The items of `kind` in their order (D3): by their first slide, then the ones on no slide as written. */
function ordered(deck: ItemDeck, kind: string, first: Map<string, number>): DeckItem[] {
  const all = (deck.items ?? []).map((it, k) => ({it, k})).filter(x => x.it.kind === kind);
  return all.sort((a, b) => (first.get(a.it.id) ?? Infinity) - (first.get(b.it.id) ?? Infinity) || a.k - b.k).map(x => x.it);
}

/**
 * Each item's label (D3): its own, else its kind's prefix and the next number, in the order of the slides, that no label of the kind has
 * taken (a labelled item takes no number); undefined when it has neither.
 */
export function itemLabels(deck: ItemDeck): Map<string, string | undefined> {
  const first = firstSlides(deck), out = new Map<string, string | undefined>();
  // every label of the deck, written or given: a number is skipped when any item has its label already (of any kind)
  const taken = new Set((deck.items ?? []).map(it => it.label));
  for (const it of deck.items ?? []) out.set(it.id, it.label);
  for (const kind of deck.itemKinds ?? []) {
    let n = 0;
    for (const it of ordered(deck, kind.id, first)) {
      if (it.label !== undefined || !kind.prefix) continue;
      do n++; while (taken.has(`${kind.prefix}${n}`));
      taken.add(`${kind.prefix}${n}`);
      out.set(it.id, `${kind.prefix}${n}`);
    }
  }
  return out;
}

/** `t` cut to `n` UTF-16 units with an "…" (as a spec counts text), never between the halves of a character. */
const clip = (t: string, n: number): string => {
  if (t.length <= n) return t;
  let out = '';
  for (const ch of t) { if (out.length + ch.length > n - 1) break; out += ch; }
  return `${out}…`;
};
/** The text of a table, kept well under a spec's 6000 characters with its headings. */
const TABLE_TEXT = 5000;
/** How long each text column is written for `rows` rows (D5): what is left of a row's share after the label and the page, shared by the columns' own limits. */
function columnMax(rows: number, limits: readonly number[]): number[] {
  const left = Math.floor(TABLE_TEXT / Math.max(1, rows)) - 10 - 3, all = limits.reduce((a, b) => a + b, 0);
  return limits.map(l => Math.max(4, Math.min(l, Math.floor(left * l / all))));
}
const NONE = '—';
/** The title of a table of several kinds. */
export const ITEM_TABLE_TITLE = '議題の一覧';

/** The table of the items of `kinds` (D5) as a JSON spec; null when none of the kinds is the deck's. */
export function itemTableFigure(deck: ItemDeck, kinds: readonly string[]): Json | null {
  const known = kinds.map(k => (deck.itemKinds ?? []).find(x => x.id === k)).filter((x): x is DeckItemKind => !!x);
  if (!known.length) return null;
  const first = firstSlides(deck), labels = itemLabels(deck), pages = slidePages(deck.slides);
  const rows = known.flatMap(kind => ordered(deck, kind.id, first).map(it => ({it, kind}))).slice(0, TABLE_ROWS);
  const several = known.length > 1, owner = rows.some(r => r.it.owner), due = rows.some(r => r.it.due);
  const [titleMax = 80, kindMax = 40, ownerMax = 40, dueMax = 30] = columnMax(rows.length, [80, several ? 40 : 0, owner ? 40 : 0, due ? 30 : 0]);
  const title = several ? ITEM_TABLE_TITLE : (known[0] as DeckItemKind).title;
  const columns = [{label: '番号', flex: 1}, {label: '項目', flex: 5}, ...(several ? [{label: '区分', flex: 2}] : []), ...(owner ? [{label: '担当', flex: 2}] : []), ...(due ? [{label: '期限', flex: 2}] : []), {label: 'ページ', flex: 1}];
  const page = (id: string) => { const i = first.get(id); return i === undefined ? NONE : String(pages[i]); };
  return {version: 1, title, parts: [{type: 'table', title: clip(title, 40), columns, rows: rows.map(({it, kind}) => [
    labels.get(it.id) ?? NONE, clip(it.title, titleMax), ...(several ? [clip(kind.title, kindMax)] : []), ...(owner ? [clip(it.owner ?? NONE, ownerMax)] : []), ...(due ? [clip(it.due ?? NONE, dueMax)] : []), page(it.id)])}]};
}

/** A title (or a question) that already starts with the label: the label would be written twice. */
const headedBy = (title: string, label: string): boolean => title.startsWith(label) && !/^[0-9A-Za-z]/.test(title.slice(label.length));

/** The deck's items and kinds as far as they are well formed (unchecked input: what is not is left out), for a table to be drawn and checked. */
export function itemDeckOf(input: unknown): ItemDeck {
  const deck = isObj(input) ? input : {}, str = (v: unknown) => typeof v === 'string' ? v : undefined;
  const kinds = (Array.isArray(deck['itemKinds']) ? deck['itemKinds'] : []).filter(isObj).flatMap(k => {
    const id = str(k['id']), title = str(k['title']), prefix = str(k['prefix']);
    return id && title ? [{id, title, ...(prefix ? {prefix} : {})}] : [];
  });
  const items = (Array.isArray(deck['items']) ? deck['items'] : []).filter(isObj).flatMap(x => {
    const id = str(x['id']), kind = str(x['kind']), title = str(x['title']), more = Object.fromEntries((['label', 'owner', 'due'] as const).flatMap(k => str(x[k]) ? [[k, str(x[k])]] : []));
    return id && kind && title ? [{id, kind, title, ...more}] : [];
  });
  return {itemKinds: kinds, items, slides: (Array.isArray(deck['slides']) ? deck['slides'] : []).map(s => isObj(s) ? s as Slide : {})};
}

/** What the schema cannot say (D8): the ids are unique and named, every item is shown somewhere, the labels differ, a table lists known kinds. */
export function itemIssues(input: unknown): SpecIssue[] {
  if (!isObj(input)) return [];
  const issues: SpecIssue[] = [];
  const kindsIn = Array.isArray(input['itemKinds']) ? input['itemKinds'] : undefined, itemsIn = Array.isArray(input['items']) ? input['items'] : undefined;
  const slides = Array.isArray(input['slides']) ? (input['slides'] as unknown[]).map(s => isObj(s) ? s as Slide : {}) : [];
  const unique = (v: unknown[] | undefined, at: string, what: string): Map<string, number> => {
    const seen = new Map<string, number>();
    v?.forEach((x, i) => {
      const id = isObj(x) ? x['id'] : undefined;
      if (typeof id !== 'string') return;
      const before = seen.get(id);
      if (before !== undefined) issues.push({path: `${at}[${i}].id`, message: `"${id}" is ${at}[${before}]'s id too: give each ${what} its own`});
      else seen.set(id, i);
    });
    return seen;
  };
  const kindIds = unique(kindsIn, 'itemKinds', 'kind'), itemIds = unique(itemsIn, 'items', 'item');
  const prefixes = new Map<string, number>();
  kindsIn?.forEach((k, i) => {
    const prefix = isObj(k) ? k['prefix'] : undefined;
    if (typeof prefix !== 'string') return;
    const before = prefixes.get(prefix);
    if (/[0-9]$/.test(prefix)) issues.push({path: `itemKinds[${i}].prefix`, message: `"${prefix}" ends in a digit: its labels would run into the number ("${prefix}1" reads as another prefix's 11): end it with a letter or a sign`});
    if (before !== undefined) issues.push({path: `itemKinds[${i}].prefix`, message: `"${prefix}" is itemKinds[${before}]'s prefix too: their labels would be the same (give each kind its own)`});
    else prefixes.set(prefix, i);
  });
  const perKind = new Map<string, number>();
  itemsIn?.forEach((x, i) => {
    const kind = isObj(x) ? x['kind'] : undefined;
    if (typeof kind !== 'string') return;
    const n = (perKind.get(kind) ?? 0) + 1;
    perKind.set(kind, n);
    if (n === MAX_ITEMS_PER_KIND + 1) issues.push({path: `items[${i}]`, message: `is item ${n} of the kind "${kind}": a kind holds ${MAX_ITEMS_PER_KIND} (as many as one table shows): split it into two kinds`});
  });
  const some = (ids: Map<string, number>) => `${[...ids.keys()].slice(0, 8).join(', ')}${ids.size > 8 ? ', …' : ''}`;
  if (itemsIn && !kindsIn) issues.push({path: 'items', message: 'needs "itemKinds": list the kinds of item there (such as {"id": "discussion", "title": "協議事項", "prefix": "K"})'});
  else itemsIn?.forEach((x, i) => {
    const kind = isObj(x) ? x['kind'] : undefined;
    if (typeof kind === 'string' && !kindIds.has(kind)) issues.push({path: `items[${i}].kind`, message: `"${kind}" is not one of the deck's itemKinds (${some(kindIds)})`});
  });
  // a slide's item
  slides.forEach((s, i) => {
    if (s.item === undefined) return;
    if (typeof s.item !== 'string') return;
    if (!itemsIn) issues.push({path: `slides[${i}].item`, message: 'names an item, but the deck has no "items": define the items there'});
    else if (!itemIds.has(s.item)) issues.push({path: `slides[${i}].item`, message: `"${s.item}" is not an item of the deck (${some(itemIds)})`});
    if (s.layout === 'cover' || s.layout === 'here') issues.push({path: `slides[${i}].item`, message: `is not drawn on ${s.layout === 'cover' ? 'a cover' : 'a "here" slide'}: its title is not the item's (put the item on a slide of its own)`});
  });
  // a map of items
  const tabled = new Set<string>();
  slides.forEach((s, i) => {
    const kinds = mapKinds(s.map);
    if (!kinds) return;
    const map = s.map as Json;
    for (const k of ['current', 'detail']) if (map[k] !== undefined) issues.push({path: `slides[${i}].map.${k}`, message: 'is for the map of sections: a map with "items" is a table of items (write one or the other)'});
    if (s.layout === 'here') issues.push({path: `slides[${i}].map.items`, message: 'is not drawn on a "here" slide: its figure is the map of its section (put the table on a slide of its own)'});
    kinds.forEach((k, j) => {
      const at = typeof map['items'] === 'string' ? `slides[${i}].map.items` : `slides[${i}].map.items[${j}]`;
      if (kinds.indexOf(k) !== j) issues.push({path: at, message: `names "${k}" a second time: write each kind once`});
      else if (!kindIds.has(k)) issues.push({path: at, message: kindsIn ? `"${k}" is not one of the deck's itemKinds (${some(kindIds)})` : 'names a kind, but the deck has no "itemKinds": list the kinds there'});
      else if (!perKind.has(k)) issues.push({path: at, message: `the kind "${k}" has no items: a table needs one (add items of the kind, or take the kind out)`});
      else tabled.add(k);
    });
    const rows = (itemsIn ?? []).filter(x => isObj(x) && kinds.includes(x['kind'] as string)).length;
    if (rows > TABLE_ROWS) issues.push({path: `slides[${i}].map.items`, message: `lists ${rows} items; a table holds ${TABLE_ROWS}: draw the kinds on tables of their own`});
  });
  // what needs the items to be well formed: their labels, the slides' titles, and whether each is shown
  const items = (itemsIn ?? []).filter((x): x is DeckItem => isObj(x) && typeof x['id'] === 'string' && typeof x['kind'] === 'string');
  const kinds = (kindsIn ?? []).filter((x): x is DeckItemKind => isObj(x) && typeof x['id'] === 'string');
  if (!items.length) return issues;
  const labels = itemLabels({itemKinds: kinds, items, slides}), byLabel = new Map<string, number>();
  const onSlide = new Set(slides.map(s => s.item).filter((x): x is string => typeof x === 'string'));
  (itemsIn ?? []).forEach((x, i) => {
    if (!isObj(x) || typeof x['id'] !== 'string' || itemIds.get(x['id']) !== i) return;
    const label = labels.get(x['id']);
    if (label !== undefined) {
      const before = byLabel.get(label);
      if (before !== undefined) issues.push({path: x['label'] !== undefined ? `items[${i}].label` : `items[${i}]`, message: `its label "${label}" is items[${before}]'s too: give each item a label of its own`});
      else byLabel.set(label, i);
    }
    if (!onSlide.has(x['id']) && !tabled.has(x['kind'] as string) && kindIds.has(x['kind'] as string)) issues.push({path: `items[${i}]`, message: 'is on no slide and in no table of items: give a slide "item": "' + x['id'] + '", list its kind in a slide\'s "map": {"items": …}, or take it out'});
  });
  slides.forEach((s, i) => {
    if (typeof s.item !== 'string') return;
    const label = labels.get(s.item), head = s.layout === 'question' ? s.question : s.title;
    const field = s.layout === 'question' ? 'question' : 'title';
    if (label !== undefined && typeof head === 'string' && headedBy(head, label)) issues.push({path: `slides[${i}].${field}`, message: `starts with the item's label "${label}", which is put there by itself: take it out of the ${field}`});
    else if (label !== undefined && typeof head === 'string' && [...`${label} ${head}`].length > TITLE_MAX) issues.push({path: `slides[${i}].${field}`, message: `is ${[...head].length} characters: with the item's label "${label}" it is longer than a heading's ${TITLE_MAX} (make it shorter)`});
  });
  return issues;
}

/**
 * The deck with its items drawn (D4, D5, D7): a slide's title (a question slide's question) headed by its item's label, the item's title
 * where the slide has none, and `item` taken out; a slide's `map: {items}` becomes the table as its figure. A deck with neither comes back
 * as it is.
 */
export function withItems<D extends ItemDeck>(deck: D): D {
  if (!deck.slides.some(s => typeof s.item === 'string' || mapKinds(s.map))) return deck;
  const labels = itemLabels(deck), byId = new Map((deck.items ?? []).map(it => [it.id, it]));
  return {...deck, slides: deck.slides.map(s => {
    let out: Slide & {figure?: unknown} = s;
    const kinds = mapKinds(s.map);
    if (kinds) {
      const {map: _m, ...rest} = out, figure = itemTableFigure(deck, kinds);
      out = figure ? {...rest, figure} : rest;
    }
    if (typeof s.item === 'string') {
      const {item: _i, ...rest} = out, it = byId.get(s.item), label = labels.get(s.item);
      const field = s.layout === 'question' ? 'question' : 'title';
      const own = typeof rest[field] === 'string' ? rest[field] as string : it?.title;
      out = own === undefined ? rest : {...rest, [field]: label === undefined ? own : `${label} ${own}`};
    }
    return out;
  })} as D;
}
