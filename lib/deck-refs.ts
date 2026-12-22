// References between the slides of a deck (ADR 0111): a slide's `id`, and `{ref:<id>}` written in any text of the deck, replaced by the
// page of that slide (「p.23」, the deck's `refFormat`); and the page number drawn on each slide (`pageNumbers`). Pure: the deck is rewritten
// into text and a field the layout draws (`page`), so `serve`, `site` and `pptx-deck` draw the same numbers.
import {text, type Json, type JsonSchema, type SpecIssue} from './spec-kit.ts';
import {slidePages} from './deck-pages.ts';

/** How a reference is written by default (D3). */
export const REF_FORMAT = 'p.{page}';
const PAGE = '{page}';
/** A reference: `{ref:` and the id up to the next `}`, spaces around it allowed (D2). */
const REF = /\{ref:\s*([^{}]*?)\s*\}/g;
const OPEN = '{ref:';
/** What a slide id is made of (D1). */
const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/** The deck's own fields (D3, D6). */
export const deckRefFields = (): Record<string, JsonSchema> => ({
  refFormat: text('How {ref:<slide id>} is written in the text: {page} is the page of the slide (default "p.{page}"), such as "{page} ページ".', 20),
  pageNumbers: {type: 'boolean', description: 'Whether each slide but a cover shows its page number at its bottom right (the page that {ref:…} and the table of items name). Default: true in a deck with a {ref:…} or a table of items ("map": {"items": …}), else false.'},
});
/** A slide's own field (D1). */
export const slideRefFields = (): Record<string, JsonSchema> => ({
  id: text('A name for the slide, unique in the deck, of ASCII letters, digits, _, - and . (starting with a letter or digit): {ref:<id>} in any text of the deck is replaced by its page (such as 「p.23」). Not drawn.', 64),
});

const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
type Walk = (s: string, at: string) => string;
/** Every string in `v` with its place, `f` giving what it becomes (a copy only where something changes). */
function mapStrings(v: unknown, at: string, f: Walk): unknown {
  if (typeof v === 'string') return f(v, at);
  if (Array.isArray(v)) { let changed = false; const out = v.map((x, i) => { const y = mapStrings(x, `${at}[${i}]`, f); if (y !== x) changed = true; return y; }); return changed ? out : v; }
  if (isObj(v)) {
    let changed = false;
    const out: Json = {};
    for (const [k, x] of Object.entries(v)) { const y = mapStrings(x, at ? `${at}.${k}` : k, f); if (y !== x) changed = true; out[k] = y; }
    return changed ? out : v;
  }
  return v;
}

/** The deck without its `refFormat` (D2: the one text that is not replaced), and a function putting it back. */
const apart = (deck: Json): [Json, (d: Json) => Json] => {
  if (deck['refFormat'] === undefined) return [deck, d => d];
  const {refFormat, ...rest} = deck;
  return [rest, d => ({...d, refFormat})];
};
const hasRef = (deck: Json): boolean => JSON.stringify(apart(deck)[0]).includes(OPEN);

/** The page of each slide id (D5). */
export function slideIdPages(slides: readonly unknown[]): Map<string, number> {
  const pages = slidePages(slides), out = new Map<string, number>();
  slides.forEach((s, i) => { const id = isObj(s) ? s['id'] : undefined; if (typeof id === 'string' && !out.has(id)) out.set(id, pages[i] as number); });
  return out;
}

/** What the schema cannot say (D4): the references name slides of the deck, each is closed, the ids are unique, the format has its page. */
export function refIssues(input: unknown): SpecIssue[] {
  if (!isObj(input) || !Array.isArray(input['slides'])) return []; // no slides to name: the schema says so
  const issues: SpecIssue[] = [], slides = input['slides'] as unknown[];
  const seen = new Map<string, number>();
  slides.forEach((s, i) => {
    const id = isObj(s) ? s['id'] : undefined;
    if (typeof id !== 'string') return;
    if (!ID.test(id)) issues.push({path: `slides[${i}].id`, message: `"${id}" is not a slide id: use ASCII letters, digits, _, - and ., starting with a letter or digit`});
    const before = seen.get(id);
    if (before !== undefined) issues.push({path: `slides[${i}].id`, message: `"${id}" is slides[${before}]'s id too: give each slide its own`});
    else seen.set(id, i);
  });
  const format = input['refFormat'];
  if (typeof format === 'string' && (format.split(PAGE).length !== 2 || /[{}]/.test(format.replace(PAGE, '')))) issues.push({path: 'refFormat', message: `needs ${PAGE} once, where the page goes, and no other { or } (such as "p.${PAGE}")`});
  const some = `${[...seen.keys()].slice(0, 8).join(', ')}${seen.size > 8 ? ', …' : ''}`;
  mapStrings(apart(input)[0], '', (s, at) => {
    if (!s.includes(OPEN)) return s;
    let closed = 0;
    const said = new Set<string>();
    for (const m of s.matchAll(REF)) {
      closed++;
      const id = m[1] as string;
      if (said.has(id)) continue; // once per text (a renamed id written many times hides no other issue)
      said.add(id);
      if (!id) issues.push({path: at, message: 'has {ref:} with no slide id in it: write {ref:<the id of a slide>}'});
      else if (!seen.has(id)) issues.push({path: at, message: seen.size ? `{ref:${id}}: "${id}" is not the id of a slide (${some})` : `{ref:${id}}: no slide has an id (a text): give the slide it names "id": "${id}"`});
    }
    if (s.split(OPEN).length - 1 > closed) issues.push({path: at, message: 'has a {ref: that is not closed: write {ref:<the id of a slide>}'});
    return s;
  });
  return issues;
}

/** `s` with each reference as the page it names, in `format`; a reference to no slide is left as written (refIssues refuses it first). */
const replaced = (s: string, pages: ReadonlyMap<string, number>, format: string): string =>
  s.includes(OPEN) ? s.replace(REF, (all, id: string) => { const p = pages.get(id); return p === undefined ? all : format.replace(PAGE, String(p)); }) : s;

/**
 * The deck (unchecked input, as `deckIssues` holds it, or a checked one) with every `{ref:…}` as its page (D2), the ids kept: what is
 * checked past the references themselves (D4), and drawn. A reference to no slide is left as written. A deck with none comes back as it is.
 */
export function replaceRefs<T>(input: T): T {
  if (!isObj(input) || !Array.isArray(input['slides']) || !hasRef(input)) return input;
  const [rest, back] = apart(input), format = typeof input['refFormat'] === 'string' ? input['refFormat'] : REF_FORMAT, pages = slideIdPages(input['slides'] as unknown[]);
  return back(mapStrings(rest, '', s => replaced(s, pages, format)) as Json) as T;
}

/** The deck as it is drawn (D7): every `{ref:…}` as its page, the slides' ids taken out. A deck with neither comes back as it is. */
export function withRefs<D extends {slides: readonly object[]; refFormat?: string}>(deck: D): D {
  const out = replaceRefs(deck), slides = out.slides as readonly Json[];
  if (!slides.some(s => s['id'] !== undefined)) return out;
  return {...out, slides: slides.map(s => { if (s['id'] === undefined) return s; const {id: _id, ...rest} = s; return rest; })};
}

/** Whether the deck's slides show their page numbers (D6): as it says, else when it has a reference or a table of items. */
export function pageNumbersOn(deck: {slides: readonly object[]; pageNumbers?: boolean; refFormat?: string}): boolean {
  if (deck.pageNumbers !== undefined) return deck.pageNumbers;
  return hasRef(deck as unknown as Json) || deck.slides.some(s => { const map = (s as {map?: unknown}).map; return isObj(map) && map['items'] !== undefined; });
}

/** The deck with each slide but a cover given the page number it shows (D6). */
export function withPageNumbers<D extends {slides: readonly object[]}>(deck: D): D {
  const pages = slidePages(deck.slides);
  return {...deck, slides: deck.slides.map((s, i) => (s as {layout?: string}).layout === 'cover' ? s : {...s, page: String(pages[i])})};
}
