// A deck's parts and chapters (ADR 0097): `sections` (a tree of up to three levels), each slide's `section`, and the breadcrumb
// ("第 4 部 › コマ 6 › 問 4") and progress bar that come of them. The schema, the checks, and each slide's trail. Pure: no disk, no fonts
// (the breadcrumb is measured and placed by lib/deck-layout.ts, so `serve`, `site` and `pptx-deck` draw it alike).
import {list, object, text, type Json, type JsonSchema, type SpecIssue} from './spec-kit.ts';

/** How deep sections nest: a part, its chapters, their questions. */
export const MAX_SECTION_DEPTH = 3;
/** Sections in one deck, every level counted. */
export const MAX_SECTIONS = 200;

export interface DeckSection {id: string; title: string; short?: string; sections?: DeckSection[]}
export interface DeckBreadcrumb {show?: boolean; levels?: number[]; progress?: boolean}
/** What a slide shows of where it is: the breadcrumb's names (outermost first), and its place among the slides of its outermost section. */
export interface SlideTrail {crumb: string[]; progress?: {at: number; of: number}}

const sectionShape = (depth: number): JsonSchema => object({
  id: text('A name for the section, unique in the deck: a slide\'s "section" names it.', 64),
  title: text('The section\'s name, such as 「第 4 部 テストで縛る」.', 80),
  short: text('A shorter name for the breadcrumb, such as 「第 4 部」 (the title when left out).', 30),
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
