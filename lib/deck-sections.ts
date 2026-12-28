// A deck's parts and chapters (ADR 0097): `sections` (a tree of up to three levels), each slide's `section`, and the breadcrumb
// ("第 4 部 › コマ 6 › 問 4") and progress bar that come of them. The schema, the checks, and each slide's trail. Pure: no disk, no fonts
// (the breadcrumb is measured and placed by lib/deck-layout.ts, so `serve`, `site` and `pptx-deck` draw it alike).
import {list, object, text, type Json, type JsonSchema, type SpecIssue} from './spec-kit.ts';
import {mapItemsField} from './deck-items.ts';

/** How deep sections nest: a part, its chapters, their questions. */
export const MAX_SECTION_DEPTH = 3;
/** Sections in one deck, every level counted. */
export const MAX_SECTIONS = 200;

export interface DeckSection {id: string; title: string; short?: string; /** ADR 0098: what the section answers, what it takes from before, what it hands on. */ question?: string; receives?: string; passes?: string; /** ADR 0095 D33: an appendix, its slides left out of deck-table-heavy. */ appendix?: boolean; sections?: DeckSection[]}
/** A slide's map (ADR 0098): which section it is drawn for (the slide's own when left out), and what it shows under the parts. */
export interface DeckMap {current?: string; detail?: 'parts' | 'chapters' | 'questions'; /** ADR 0110 D5: a table of the deck's items of these kinds instead (gone after withItems). */ items?: string | string[]}
export interface DeckBreadcrumb {show?: boolean; levels?: number[]; progress?: boolean}
/** What a slide shows of where it is: the breadcrumb's names (outermost first), and its place among the slides of its outermost section. */
export interface SlideTrail {crumb: string[]; progress?: {at: number; of: number}}

const sectionShape = (depth: number): JsonSchema => object({
  id: text('A name for the section, unique in the deck: a slide\'s "section" names it.', 64),
  title: text('The section\'s name, such as 「第 4 部 テストで縛る」.', 80),
  short: text('A shorter name for the breadcrumb, such as 「第 4 部」 (the title when left out).', 30),
  question: text('The question the section answers: the lead of its "here" slide, and a column of the map.', 120),
  receives: text('What the section takes from the ones before it: a callout of its "here" slide.', 120),
  passes: text('What the section hands on to the ones after it: a callout of its "here" slide.', 120),
  appendix: {type: 'boolean', description: 'true: an appendix (its sections too). Its slides are not counted when the deck says it has too many tables.'},
  ...(depth < MAX_SECTION_DEPTH ? {sections: {...list(sectionShape(depth + 1), MAX_SECTIONS, 1), description: `The sections inside this one (up to ${MAX_SECTION_DEPTH} levels in all).`}} : {}),
}, ['id', 'title'], depth === 1 ? 'A part of the deck.' : 'A section inside the one above.');

/** The deck's own fields for sections and the breadcrumb (ADR 0097 D1, D3). */
export const deckSectionFields = (): Record<string, JsonSchema> => ({
  sections: {...list(sectionShape(1), MAX_SECTIONS, 1), description: `The deck's parts and what is inside them (up to ${MAX_SECTION_DEPTH} levels): each slide names the one it belongs to with "section", and the slide shows the way to it (a breadcrumb) at its top right.`},
  breadcrumb: object({
    show: {type: 'boolean', description: 'false: draw no breadcrumb (the sections are still the deck\'s). Default true.'},
    levels: {...list({type: 'integer', minimum: 1, maximum: MAX_SECTION_DEPTH}, MAX_SECTION_DEPTH, 1), description: 'Which levels the breadcrumb shows, 1 being the outermost, such as [1, 2]. Default: every level.'},
    progress: {type: 'boolean', description: 'true: a thin bar along the top edge of each slide shows how far it is through its outermost section. Default false.'},
  }, [], 'How the breadcrumb is drawn.'),
});
/** A slide's own fields (ADR 0097 D2). */
export const slideSectionFields = (): Record<string, JsonSchema> => ({
  section: text('The id of the section this slide is in (one of the deck\'s "sections", at any level). The slides after it are in it too, until one names another.', 64),
  breadcrumb: {type: 'boolean', description: 'false: no breadcrumb (and no progress bar) on this slide. A cover never has one.'},
  map: object({
    current: text('The id of the section the map is drawn for (the slide\'s own section when left out): its part is marked, the parts before it are plain, the ones after muted.', 64),
    detail: {type: 'string', enum: ['parts', 'chapters', 'questions'], description: '"parts": the parts only; "chapters" (default when the part has sections): the parts, and a table of the part\'s sections, each 済 / いまここ / これから; "questions": the parts, and a table of the questions (third level) of the current section, each answered (all its slides are before this one), being answered, or not yet.'},
    items: mapItemsField(),
  }, [], 'A map of the deck in place of the figure, drawn from its sections (or, with items, a table of its agenda items, ADR 0110): the parts in a row, the current one marked. Not with figure, columns or areas.'),
});

/** Every section of the tree with its path of sections from the outermost (itself last), in the order written. */
export function flattenSections(sections: readonly DeckSection[] | undefined): Map<string, DeckSection[]> {
  const out = new Map<string, DeckSection[]>();
  const walk = (list: readonly DeckSection[] | undefined, above: DeckSection[]) => {
    for (const s of list ?? []) {
      if (!out.has(s.id)) out.set(s.id, [...above, s]);
      walk(s.sections, [...above, s]);
    }
  };
  walk(sections, []);
  return out;
}

/** What the schema cannot say (D4): ids are unique, a slide's section is one of them, the levels are not repeated. */
export function sectionIssues(input: unknown): SpecIssue[] {
  if (typeof input !== 'object' || input === null) return [];
  const deck = input as Json, issues: SpecIssue[] = [], seen = new Map<string, string>();
  const walk = (v: unknown, at: string) => {
    if (!Array.isArray(v)) return;
    v.forEach((s: unknown, i) => {
      if (typeof s !== 'object' || s === null) return;
      const here = `${at}[${i}]`, id = (s as Json)['id'];
      if (typeof id === 'string') {
        const before = seen.get(id);
        if (before) issues.push({path: `${here}.id`, message: `"${id}" is ${before}'s id too: give each section its own`});
        else seen.set(id, here);
      }
      walk((s as Json)['sections'], `${here}.sections`);
    });
  };
  walk(deck['sections'], 'sections');
  const levels = (deck['breadcrumb'] as Json | undefined)?.['levels'];
  if (Array.isArray(levels) && new Set(levels).size !== levels.length) issues.push({path: 'breadcrumb.levels', message: 'names a level twice: write each once'});
  const slides = deck['slides'];
  if (Array.isArray(slides)) slides.forEach((s: unknown, i) => {
    const section = typeof s === 'object' && s !== null ? (s as Json)['section'] : undefined;
    if (typeof section !== 'string') return;
    if (deck['sections'] === undefined) issues.push({path: `slides[${i}].section`, message: 'names a section, but the deck has no "sections": list the parts there'});
    else if (!seen.has(section)) issues.push({path: `slides[${i}].section`, message: `"${section}" is not a section of the deck (${[...seen.keys()].slice(0, 8).join(', ')}${seen.size > 8 ? ', …' : ''})`});
  });
  // a map and a "here" slide (ADR 0098 D5): the map is the figure, and it needs a part to mark
  const trail = Array.isArray(slides) ? slidePaths({sections: deck['sections'] as DeckSection[] | undefined, slides: slides.map(s => typeof s === 'object' && s !== null ? s as {section?: string} : {})}) : [];
  if (Array.isArray(slides)) slides.forEach((s: unknown, i) => {
    if (typeof s !== 'object' || s === null) return;
    const slide = s as Json, here = slide['layout'] === 'here', map = slide['map'] as Json | undefined;
    if (!here && map === undefined) return;
    for (const k of ['figure', 'columns', 'areas', 'cols', 'rows', 'cells'] as const) if (slide[k] !== undefined) issues.push({path: `slides[${i}].${k}`, message: `is not drawn on a slide with ${here ? 'layout "here"' : 'a map'}: the map is its figure (put the ${k} on a slide of its own)`});
    const current = map?.['current'];
    if (typeof current === 'string') return; // checked as a section id below
    if (map?.['items'] !== undefined) return; // a table of items (ADR 0110) needs no section: lib/deck-items.ts checks it
    if (!trail[i]) issues.push({path: here ? `slides[${i}].layout` : `slides[${i}].map`, message: 'has no section to draw the map for: give the slide a "section" (or one before it), or the map a "current"'});
  });
  if (Array.isArray(slides)) slides.forEach((s: unknown, i) => {
    const current = typeof s === 'object' && s !== null ? ((s as Json)['map'] as Json | undefined)?.['current'] : undefined;
    if (typeof current === 'string' && !seen.has(current)) issues.push({path: `slides[${i}].map.current`, message: `"${current}" is not a section of the deck`});
  });
  return issues;
}

interface SectionDeck {sections?: DeckSection[]; breadcrumb?: DeckBreadcrumb; slides: readonly {title?: string; section?: string; breadcrumb?: boolean; layout?: string}[]}

/**
 * Each slide's trail (D2, D3, D5): the section it is in (its own `section`, else the last one named before it), shown at the levels asked;
 * undefined for a slide before any section, a cover, a slide with `breadcrumb: false`, or a deck with none to show. `progress` counts the
 * slides (covers left out) of the same outermost section.
 */
export function slideTrails(deck: SectionDeck): (SlideTrail | undefined)[] {
  const paths = flattenSections(deck.sections), show = deck.breadcrumb?.show !== false, levels = deck.breadcrumb?.levels;
  let current: DeckSection[] | undefined;
  const at = deck.slides.map(s => {
    if (s.section !== undefined) current = paths.get(s.section);
    return current;
  });
  // the slides of each outermost section, in order (a cover is not counted: it shows no bar)
  const members = new Map<string, number[]>();
  at.forEach((p, i) => { const top = p?.[0]; if (top && deck.slides[i]?.layout !== 'cover') members.set(top.id, [...members.get(top.id) ?? [], i]); });
  return deck.slides.map((s, i) => {
    const p = at[i];
    if (!show || !p || s.layout === 'cover' || s.breadcrumb === false) return undefined;
    const crumb = p.filter((_, k) => !levels || levels.includes(k + 1)).map(x => x.short ?? x.title);
    const all = members.get((p[0] as DeckSection).id) ?? [];
    const progress = deck.breadcrumb?.progress ? {at: all.indexOf(i) + 1, of: all.length} : undefined;
    if (!crumb.length && !progress) return undefined;
    return {crumb, ...(progress ? {progress} : {})};
  });
}

/** The deck with each slide's `trail` set (where it has one), for the layout to draw. A deck without sections comes back as it is. */
export function withTrails<D extends SectionDeck>(deck: D): D {
  if (!deck.sections?.length) return deck;
  const trails = slideTrails(deck);
  return {...deck, slides: deck.slides.map((s, i) => trails[i] ? {...s, trail: trails[i]} : s)};
}

/** The longest label a chevron step takes (lib/spec-parts/chevron.ts). */
const STEP_MAX = 40;
const clip = (t: string, n: number): string => [...t].length <= n ? t : `${[...t].slice(0, n - 1).join('')}…`;
const nameOf = (s: DeckSection): string => s.short ?? s.title;
type Status = 'done' | 'current' | 'next';
const STATUS_WORD: Record<Status, string> = {done: '済', current: 'いまここ', next: 'これから'};
const ANSWER_WORD: Record<Status, string> = {done: '答えた', current: 'いまここ', next: 'まだ'};

/** Each slide's path of sections (the section it names, else the one named before it). */
export function slidePaths(deck: SectionDeck): (DeckSection[] | undefined)[] {
  const paths = flattenSections(deck.sections);
  let current: DeckSection[] | undefined;
  return deck.slides.map(s => { if (s.section !== undefined) current = paths.get(s.section); return current; });
}

/** The longest a table cell of the map is written, for `n` cells of text: the table stays well under a spec's 6000 characters (ADR 0098 D7). */
const cellMax = (n: number): number => Math.min(120, Math.floor(4500 / Math.max(1, n)));

/**
 * The map of slide i (ADR 0098 D3) as a JSON spec: the parts as a chevron, the current part marked (current), the ones before plain, the
 * ones after muted; under it, by `detail`, a table of the part's sections or of the current section's questions. null when there is no part
 * to mark (a slide before any section, and no `current`).
 */
export function mapFigure(deck: SectionDeck, i: number, map: DeckMap = {}): Json | null {
  const parts = deck.sections ?? [], all = flattenSections(deck.sections), paths = slidePaths(deck);
  const ref = map.current !== undefined ? all.get(map.current) : paths[i];
  const top = ref?.[0];
  if (!top || parts.length === 0) return null;
  const at = parts.indexOf(top);
  const byOrder = (k: number, here: number): Status => k < here ? 'done' : k === here ? 'current' : 'next';
  const chevron: Json = {type: 'chevron', steps: parts.map((p, k) => ({label: clip(nameOf(p), STEP_MAX), ...(k > at ? {tone: 'muted'} : {})})), current: at + 1, ...(parts.length > 8 ? {rows: 'auto'} : {})};
  const tone = (st: Status) => st === 'current' ? {tone: 'accent'} : st === 'next' ? {tone: 'muted'} : {};
  const detail = map.detail ?? (top.sections?.length ? 'chapters' : 'parts');
  // a chevron needs two steps: a deck of one part shows only its table (and no map, when there is nothing under the part)
  const spec = (more: Json[]): Json | null => parts.length < 2 && !more.length ? null : {version: 1, title: `全体の地図: ${clip(top.title, 100)}`, parts: [...(parts.length < 2 ? [] : [chevron]), ...more]};
  if (detail === 'parts' || parts.length < 2 && !top.sections?.length) return spec([]);
  if (detail === 'chapters') {
    const chapters = (top.sections ?? []).slice(0, 30), here = ref?.[1] ? chapters.indexOf(ref[1]) : -1;
    if (!chapters.length) return spec([]);
    const ask = chapters.some(c => c.question), cell = cellMax(chapters.length * (ask ? 2 : 1));
    return spec([{type: 'table', title: clip(top.title, 40), columns: [{label: '節', flex: 3}, ...(ask ? [{label: '答える問い', flex: 5}] : []), {label: '状態', flex: 2}],
      rows: chapters.map((c, k) => { const st = here < 0 ? 'next' : byOrder(k, here); return {cells: [clip(c.title, cell), ...(ask ? [clip(c.question ?? '—', cell)] : []), STATUS_WORD[st]], ...tone(st)}; })}]);
  }
  // questions: the third level under the current section (or the second, when the part's sections have none), each by its slides
  const holder = ref && ref.length >= 2 && (ref[1] as DeckSection).sections?.length ? ref[1] as DeckSection : top;
  const questions = (holder.sections ?? []).slice(0, 30);
  if (!questions.length) return spec([]);
  const inside = (q: DeckSection) => paths.map((p, k) => p?.includes(q) ? k : -1).filter(k => k >= 0);
  const status = (q: DeckSection): Status => {
    if (paths[i]?.includes(q)) return 'current';
    const ks = inside(q);
    return ks.length && ks.every(k => k < i) ? 'done' : 'next';
  };
  return spec([{type: 'table', title: clip(holder.title, 40), columns: [{label: '問い', flex: 5}, {label: '状態', flex: 2}],
    rows: questions.map(q => { const st = status(q); return {cells: [clip(q.question ?? q.title, cellMax(questions.length)), ANSWER_WORD[st]], ...tone(st)}; })}]);
}

/** Labels of the "here" slide's callouts (ADR 0098 D4). */
export const HERE_LABELS = {receives: '前から受け取るもの：', passes: '次へ渡すもの：'} as const;

/**
 * The deck with every map drawn (ADR 0098): a slide's `map` becomes its figure; a "here" slide (`layout: "here"`) becomes an ordinary slide
 * of its section's title, its question as the lead, the map, and what it receives and passes as callouts (each where the slide does not
 * write its own). A deck without maps comes back as it is.
 */
export function withMaps<D extends SectionDeck>(deck: D): D {
  type S = Omit<D['slides'][number], 'layout'> & {layout?: string; map?: DeckMap; title?: string; lead?: string; callouts?: unknown[]; figure?: unknown};
  const slides = deck.slides as readonly S[];
  if (!slides.some(s => s.map !== undefined || s.layout === 'here')) return deck;
  const paths = slidePaths(deck), all = flattenSections(deck.sections);
  return {...deck, slides: slides.map((s, i) => {
    if (s.map === undefined && s.layout !== 'here') return s;
    const {map, layout, ...rest} = s;
    const figure = mapFigure(deck, i, map ?? {});
    const out: S = {...rest, ...(figure ? {figure} : {})} as S;
    // any other layout stays (a question slide may show the map as its figure, ADR 0099)
    if (layout !== 'here') return (layout === undefined ? out : {...out, layout}) as S;
    const own = (map?.current !== undefined ? all.get(map.current) : paths[i])?.at(-1);
    if (!own) return out;
    const callouts = [
      ...(own.receives ? [{label: HERE_LABELS.receives, text: own.receives}] : []),
      ...(own.passes ? [{label: HERE_LABELS.passes, text: own.passes}] : []),
    ];
    const lead = s.lead ?? own.question;
    return {...out, title: s.title ?? own.title, ...(lead ? {lead} : {}), ...(s.callouts === undefined && callouts.length ? {callouts} : {})} as S;
  })};
}
