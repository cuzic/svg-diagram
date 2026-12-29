// A deck: slides of 16:9, each with a heading, a lead, a figure (a JSON spec, lib/spec.ts), callouts, a source line and speaker notes
// (ADR 0055), or a cover (ADR 0066). The input, its JSON Schema and its checks, with places such as `slides[2].figure.parts[0].nodes[1]`. Like lib/spec.ts, nothing
// here touches the disk or a process.
import {capped, validateAgainst} from './spec-validation.ts';
import {acceptField, count, DECK_ACCEPT_MAX, list, object, oneOf, SPEC_WIDTH, text, withoutSchemaField, type Json, type JsonSchema, type SpecIssue} from './spec-kit.ts';
import {AREAS_MAX_TRACKS, parseAreaTemplate, type AreaTemplate} from './areas.ts';
import {must} from './must.ts';
import type {TrackPlace} from './types/containers.ts';
import {columnLayoutWidth, searchesWidth, SOURCE_MAX_CHARS, SOURCE_MAX_LINES, type FigureFit} from './deck-layout.ts';
import {questionFields, questionIssues} from './deck-question.ts';
import {deckItemFields, itemDeckOf, itemIssues, itemTableFigure, mapKinds, slideItemFields} from './deck-items.ts';
import {deckRefFields, refIssues, replaceRefs, slideRefFields} from './deck-refs.ts';
import type {DeckItem, DeckItemKind} from './deck-items.ts';
import {bare, KIND_FIELDS, type ListItem} from './deck-lists.ts';
import {deckSectionFields, sectionIssues, slideSectionFields, type DeckBreadcrumb, type DeckMap, type DeckSection, type SlideTrail} from './deck-sections.ts';

/** Slides in one deck (ADR 0055 D1, raised from 30 to 300 on 2026-11-15: see the ADR for what the number rests on). */
export const MAX_SLIDES = 300;
export const MAX_CALLOUTS = 3;
/** The longest callout label: a string whose label part would be longer is kept whole as the text. */
const CALLOUT_LABEL_MAX = 60;
export const STRING_CALLOUT_HINT = 'it is written as a string: a "label: text" is read as label and text, split at its first ": " (or "：")';
/** Columns of a slide (ADR 0058). */
export const MIN_COLUMNS = 2, MAX_COLUMNS = 3;
/** Cells of a slide's areas (ADR 0096 D1), and how many of them may hold a figure (each figure cell is fitted on its own: the work of one slide stays bounded, ADR 0094). */
export const MAX_CELLS = 8, MAX_FIGURE_CELLS = 4;

export interface DeckCallout {label?: string; text: string}
/** What a slide's `callouts` may hold on input: an object, or a string written as `"label: text"` (see `calloutOf`). A DeckSpec holds the objects: the deck is read as `unknown`, and `withCalloutObjects` turns the strings into them first. */
export type DeckCalloutInput = DeckCallout | string;
/** One column of a slide (ADR 0058): a figure or short text, under an optional caption, `width` its share of the row. */
export interface DeckColumn {caption?: string; figure?: unknown; text?: string; /** ADR 0127: a list in place of the text, its rows numbered when `numbered`. */ list?: ListItem[]; numbered?: boolean; /** Its share of the row (1 to 3), or 'auto' (ADR 0061; leaving it out is 'auto' too). */ width?: number | 'auto'; /** A cell of the slide's areas (ADR 0096 D1): where it sits in the grid. Set by `withAreaColumns`, never written. */ cell?: TrackPlace}
/** One cell of a slide's areas (ADR 0096 D1): the area it fills, and a figure or text as a column holds. */
export interface DeckCell {area: string; caption?: string; figure?: unknown; text?: string; /** ADR 0127. */ list?: ListItem[]; numbered?: boolean}
/** The tracks of a slide's areas: the column shares, and each row's share or 'auto' (as tall as its text). Set by `withAreaColumns`. */
export interface DeckGrid {cols: number[]; rows: (number | 'auto')[]}
export interface DeckSlide {title?: string; lead?: string; figure?: unknown; columns?: DeckColumn[]; /** ADR 0096 D1: named areas, their tracks and their cells. */ areas?: string[]; cols?: number[]; rows?: (number | 'auto')[]; cells?: DeckCell[]; /** Set by `withAreaColumns` (the cells as columns with their places). */ grid?: DeckGrid; columnScale?: 'each' | 'same'; fit?: FigureFit; callouts?: DeckCallout[]; source?: string; notes?: string; /** ADR 0066: a cover, and the fields only a cover has. ("here", ADR 0098, is read as `unknown` and gone after withMaps.) */ layout?: 'cover'; event?: string; date?: string; presenter?: string; /** ADR 0097: the section it is in, and false for no breadcrumb. */ section?: string; breadcrumb?: boolean; /** ADR 0098: a map of the deck as the figure (gone after withMaps). */ map?: DeckMap; /** ADR 0099: a question slide's answer (its question becomes the title in withQuestions). */ answer?: string; /** ADR 0110: the agenda item it is about (gone after withItems). */ item?: string; /** Set by withTrails (lib/deck-sections.ts), not written. */ trail?: SlideTrail; /** ADR 0111: its name for {ref:…} (gone after withRefs), and the page number it shows (set by withPageNumbers, not written). */ id?: string; page?: string}

/** The fields a cover does not draw (ADR 0066 D2), and the ones only a cover draws. */
export const NOT_ON_COVER = ['figure', 'columns', 'areas', 'cols', 'rows', 'cells', 'columnScale', 'fit', 'callouts', 'map'] as const;
export const COVER_ONLY = ['event', 'date', 'presenter'] as const;
/** The message for a field a cover does not draw. */
export const notOnCover = (field: string): string => `is not drawn on a cover (layout "cover"): put the ${field} on a slide of its own, or take "layout" out`;

/**
 * A callout written as a string, as the object it means. A callout has a `label` field, so the string is split at its first ": " (colon and
 * space) or full-width "：" into label (the colon kept, as 「足す一文：」 is written) and text; a string with neither, or with nothing on one side
 * of it, is the text alone. Anything else is left as written (the schema check then says what is wrong with it).
 */
export function calloutOf(c: unknown): unknown {
  if (typeof c !== 'string') return c;
  // a full-width colon between digits is a time or a ratio (１２：３０), not a separator
  const digit = /[0-9０-９]/;
  // nor is a colon inside a reference to a slide ({ref: x}, ADR 0111 D2)
  const inRef = (at: number) => /\{ref:[^{}]*$/.test(c.slice(0, at + 1));
  const cut = [...c.matchAll(/: |：/g)].find(m => !inRef(m.index) && (m[0] === ': ' || !(digit.test(c[m.index - 1] ?? '') && digit.test(c[m.index + 1] ?? ''))));
  if (cut) {
    const label = c.slice(0, cut.index + cut[0].length).trimStart(), text = c.slice(cut.index + cut[0].length).trim();
    if (c.slice(0, cut.index).trim() && text && label.length <= CALLOUT_LABEL_MAX) return {label, text};
  }
  return {text: c};
}
/** The deck with every slide's string callouts as objects (a copy only where something changes). */
export function withCalloutObjects<T>(input: T): T {
  const slides = (input as Json | null)?.['slides'];
  const has = (s: unknown): boolean => typeof s === 'object' && s !== null && Array.isArray((s as Json)['callouts']) && ((s as Json)['callouts'] as unknown[]).some(c => typeof c === 'string');
  if (!Array.isArray(slides) || !slides.some(has)) return input;
  return {...(input as object), slides: slides.map((s: unknown) => has(s) ? {...(s as Json), callouts: ((s as Json)['callouts'] as unknown[]).map(calloutOf)} : s)} as T;
}
export interface DeckSpec {title?: string; /** ADR 0095 C6. */ accept?: Readonly<Record<string, string>>; fit?: FigureFit; /** ADR 0097. */ sections?: DeckSection[]; breadcrumb?: DeckBreadcrumb; /** ADR 0110. */ itemKinds?: DeckItemKind[]; items?: DeckItem[]; /** ADR 0111. */ refFormat?: string; pageNumbers?: boolean; /** ADR 0095 D33. */ tableHeavy?: {run?: number; share?: number}; slides: DeckSlide[]}

/** ADR 0147 D2: a figure spec with no margin left and right (its top and bottom as written): `pad: {x: 0}` whatever it gives. */
export const padless = (spec: unknown): unknown => {
  const pad = (spec as {pad?: unknown}).pad;
  return {...spec as object, pad: typeof pad === 'number' ? {x: 0, y: pad} : {...(typeof pad === 'object' && pad !== null ? pad : {}), x: 0}};
};

/** How slide i's figures take its room (ADR 0060): the slide's `fit`, else the deck's, else 'fill'. */
export const fitOf = (deck: DeckSpec, slide: DeckSlide): FigureFit => slide.fit ?? deck.fit ?? 'fill';

/** The most items of a list, and of a row's sub-items (ADR 0127 D2: the schema stops a slip; the deck's checks ask for less). */
export const LIST_MAX = 16, SUB_MAX = 6;
/** A column's or cell's list (ADR 0127 D1, D2). */
const listFields = (): Record<string, JsonSchema> => ({
  // the kinds with a field of their own first: the check takes the first form whose required fields are there, and a row requires none
  list: {...list({oneOf: [
    object({
      stat: text('A number, drawn large (40px) in the accent colour, such as "120" or "+15%". Numbers written one after another stand side by side, up to 4 in a row.', 10),
      unit: text('Its unit, beside it on the same baseline, smaller (19px), such as 「社」.', 8),
      text: text('A small text under the number.', 30),
    }, ['stat'], 'A large number.'),
    object({
      when: text('A year, a date or a time, such as "2020" or "10:00", drawn in a column on the left (as wide as the widest of the events written one after another).', 12),
      head: text('What happened, bold.', 40),
      text: text('A text under the head, smaller (or the event itself, without a head).', 120),
    }, ['when'], 'A dated event (write a head or a text).'),
    object({
      flow: {...list(text('A step.', 20), 8, 2), description: 'The steps, joined by arrows, in rounded frames; onto the next line after an arrow where the column ends.'},
      head: text('A small bold head over the flow.', 40),
    }, ['flow'], 'A flow of 2 to 8 steps.'),
    object({
      chips: {...list(text('A short word.', 24), 16, 1), description: 'Short words side by side in rounded frames (such as qualifications), onto the next line where the column ends.'},
      head: text('A small bold head over the chips.', 40),
    }, ['chips'], 'Chips.'),
    text('A row of plain text, drawn as a ・ line of text is (a ・ or "- " at its start is taken off).', 120),
    object({
      head: text('The row\'s head, bold.', 40),
      text: text('The text under the head, smaller (or the row itself, without a head).', 120),
      emphasis: {type: 'boolean', description: 'true: the row is the one line to remember, drawn bold in a tinted band as wide as its text, with no bullet or number. One per slide.'},
      sub: {...list(text('A sub-item.', 60), SUB_MAX, 1), description: 'Sub-items under the row, one level, drawn smaller and indented.'},
    }, [], 'A row: a bold head and a small text under it (write at least one).'),
  ]}, LIST_MAX, 1), description: 'A list in place of a figure or text: each item a string (a plain row), a row {head, text, emphasis, sub}, a number {stat, unit, text}, a dated event {when, head, text}, a flow {flow, head} or chips {chips, head}: one kind per item. Keep it short: up to 6 items, heads up to 16 characters, texts up to 50. render_deck draws only the figures of the slides: see a list in export_deck_pptx.'},
  numbered: {type: 'boolean', description: 'With list: number the rows 1, 2, … in place of the bullets (the emphasised row, numbers, events, flows and chips are not counted).'},
});

const slideShape = (figure: JsonSchema): JsonSchema => object({
  layout: {...oneOf('cover', 'here', 'question'), description: '"question": a question and its answer (ADR 0099): the question where the heading is, the answer under it, larger and in the accent colour, the notes headed by the question; write question and answer, not title or lead. "cover": a cover (title slide): the event, title, lead (as the subtitle), date and presenter, large and centred. A cover needs a title and has no figure, columns, columnScale, fit or callouts. "here": where the deck is now, made from the slide\'s section (ADR 0098): its title, its question as the lead, the map of the deck as the figure, what it receives and passes as callouts (each where the slide does not write its own). Leave it out for an ordinary slide.'},
  title: text('The slide heading, drawn large at the top (on a cover: the title, large and centred).', 120),
  lead: text('One or two sentences under the heading: what the slide says (on a cover: the subtitle).', 300),
  event: text('Cover only: the event or series, such as 「第2回 AI開発の進め方 勉強会」, above the title.', 80),
  date: text('Cover only: the date, drawn as written (any form, such as 「2026年11月27日」 or "2026-11-27").', 60),
  presenter: text('Cover only: who presents, drawn as written (an affiliation or several names in this one text).', 120),
  figure,
  columns: {...list(object({
    caption: text('A small bold heading over the column, one line.', 60),
    figure: {...figure, description: 'The column\'s figure (a JSON spec). Write one of figure, text or list.'},
    text: text('Short text for the column: lines separated by "\\n"; a line starting with ・ or "- " is a bullet. Write one of figure, text or list.', 600),
    ...listFields(),
    width: {oneOf: [count('The column\'s share of the row (1 to 3).', 3), {type: 'string', const: 'auto'}], description: 'The column\'s share of the row: 1 to 3, or "auto" (the default): when every column is auto, the shares are chosen to leave the least empty room on the slide with every text at 9pt or more (fit "width": equal shares).'},
  }, [], 'One column: a figure or short text.'), MAX_COLUMNS, MIN_COLUMNS), description: 'Two or three columns side by side, in place of the figure. Not on a cover.'},
  areas: {...list({type: 'string', minLength: 1, maxLength: 200}, AREAS_MAX_TRACKS, 1), description: `Named areas, in place of the figure or columns (as CSS grid-template-areas): one string per row, one name or '.' (empty) per cell, the same number of cells in every row. A name written in several cells covers them, and they must form a rectangle, so an area can span columns or rows (e.g. ["main side", "strip strip"]). Names are ASCII letters, digits, _ and -, starting with a letter. At most ${AREAS_MAX_TRACKS} columns and ${AREAS_MAX_TRACKS} rows. Each name needs one entry in cells. Not on a cover.`},
  cols: {...list({type: 'number', minimum: 0.1, maximum: 100}, AREAS_MAX_TRACKS, 1), description: 'With areas: the width share of each column of the template (default: equal), one per column, such as [7, 3].'},
  rows: {...list({oneOf: [{type: 'number', minimum: 0.1, maximum: 100}, {type: 'string', const: 'auto'}]}, AREAS_MAX_TRACKS, 1), description: 'With areas: the height share of each row of the template, or "auto" (as tall as the text of the cells that sit in that row alone), one per row, such as [3, "auto"]. Default: "auto" for a row whose cells are all text cells that sit in that row alone, equal shares of the rest for the others.'},
  cells: {...list(object({
    area: {type: 'string', minLength: 1, maxLength: 64, description: 'The name of the area (in areas) this cell fills.'},
    caption: text('A small bold heading over the cell, one line.', 60),
    figure: {...figure, description: 'The cell\'s figure (a JSON spec). Write one of figure, text or list.'},
    text: text('Short text for the cell: lines separated by "\\n"; a line starting with ・ or "- " is a bullet. Write one of figure, text or list.', 600),
    ...listFields(),
  }, ['area'], 'One cell: the area it fills, and a figure or short text.'), MAX_CELLS, 1), description: `With areas: one entry per area name, in the order they are read out (at most ${MAX_CELLS} cells, at most ${MAX_FIGURE_CELLS} of them figures).`},
  columnScale: {...oneOf('each', 'same'), description: '"each" (default): each column\'s (or cell\'s) figure as large as it fits; "same": every figure at one scale (to compare a before and an after). Not on a cover.'},
  fit: {...oneOf('fill', 'width', 'full'), description: 'How the figures take the room the slide leaves: "fill" (default) lays out each figure that gives no width of its own at the width that draws it largest (up to 1.5 times), so little room is left empty; "width" keeps each at its own width (or its column\'s) and scales it up to 1.25 times. "full" (ADR 0147) does what "fill" does, then lays each figure (also one that gives its own width) out again as wide as its room (the slide\'s, or its column\'s or cell\'s; under columnScale "same" at the common scale) at the same scale, with no margin left and right, so a table\'s lines run from its room\'s left edge to its right (on a slide with one figure, from the heading\'s left edge to the callouts\' right edge); a figure that would come out too tall, raise a new check or not lay out is kept as found (warning deck-full-width where the slide itself says "full"). Not on a cover.'},
  callouts: {...list({oneOf: [
    object({
      label: text('Plain words before the emphasised text, such as 「足す一文：」.', CALLOUT_LABEL_MAX),
      text: text('The emphasised text, drawn bold in a tinted box near the bottom of the slide.', 300),
    }, ['text']),
    text('Shorthand for an object: "label: text" is split at its first ": " (or full-width "：") into a label (the colon kept) and a text; a string with neither is the text alone (up to 300 characters; the limits of label and text apply after the split).', 300),
  ]}, MAX_CALLOUTS), description: 'Up to three emphasised lines near the bottom of the slide. Each is an object {label?, text} or a string. Not on a cover.'},
  source: text(`Where the facts come from, drawn small at the bottom (up to ${SOURCE_MAX_CHARS} characters). It wraps to more lines, and the figure gets less room; more than ${SOURCE_MAX_LINES} lines is an error.`, SOURCE_MAX_CHARS),
  notes: text('Speaker notes. Lines are separated by "\\n".', 5000),
  ...slideSectionFields(),
  ...questionFields(),
  ...slideItemFields(),
  ...slideRefFields(),
}, [], 'One 16:9 slide. Every field is optional, but a slide needs a title, a figure, columns or areas. figure, columns and areas do not go together. With "layout": "cover" it is a cover: title (required), lead, event, date, presenter, source and notes only.');

export const deckSchemaFor = (figure: JsonSchema): JsonSchema => object({
  title: text('The file\'s title (the presentation\'s properties).', 200),
  fit: {...oneOf('fill', 'width', 'full'), description: 'How the figures take the room the slide leaves: "fill" (default) lays out each figure that gives no width of its own at the width that draws it largest (up to 1.5 times), so little room is left empty; "width" keeps each at its own width (or its column\'s) and scales it up to 1.25 times. "full" (ADR 0147) does what "fill" does, then lays each figure (also one that gives its own width) out again as wide as its room (the slide\'s, or its column\'s or cell\'s; under columnScale "same" at the common scale) at the same scale, with no margin left and right, so a table\'s lines run from its room\'s left edge to its right (on a slide with one figure, from the heading\'s left edge to the callouts\' right edge); a figure that would come out too tall, raise a new check or not lay out is kept as found (warning deck-full-width where the slide itself says "full").'},
  ...deckSectionFields(),
  ...deckItemFields(),
  ...deckRefFields(),
  tableHeavy: object({
    run: {type: 'integer', minimum: 2, maximum: 50, description: 'This many slides of tables alone in a row are too many (default 3).'},
    share: {type: 'number', minimum: 0.05, maximum: 1, description: 'This share of the slides with figures being tables alone is too much (default 0.4).'},
  }, [], 'When the deck says it has too many tables (deck-table-heavy). Slides in an appendix section ("appendix": true) are not counted.'),
  accept: acceptField('Findings you keep on purpose, for the whole deck: a rule id and why. A deck rule (deck-…) is accepted here; any other id is handed to every figure (a figure\'s own accept wins). The finding stays, as information with your reason.', DECK_ACCEPT_MAX),
  slides: list(slideShape(figure), MAX_SLIDES, 1),
}, ['slides'], 'A PowerPoint deck of 16:9 slides. A cover is a slide with "layout": "cover".');

// Figure validation uses its own schema, so deck checks report its issues only once.
const SHAPE = /* @__PURE__ */ deckSchemaFor({description: 'figure'});
// notes is the one field with line breaks (and tabs, for indented points): the schema's check forbids control characters, so it is checked with them taken out
const NOTES_BREAKS = /\r\n|\r|\n/g;

/** ADR 0148 D3: how a .ts figure is named in an error's head: its path, or `<path>#<name>` for a named export (the head drawing writes and `site --keep-going` looks for). */
export const sourceLabel = (path: string, name?: string): string => name ? `${path}#${name}` : path;
/** Where a figure's issue is in the deck: `slides[i].figure` and then the spec's own path ('' is the whole figure). */
export const figurePath = (i: number, path: string | null): string => `slides[${i}].figure${path ? `.${path}` : ''}`;

/**
 * A figure's problems (its verdict's `problems`: what `build` and `check` stop at) as a deck's messages (ADR 0056): one summary line, then each problem's own message
 * (a problem may name its rule `[rule-id]`; not all do). `accept` does not reach problems (ADR 0024), here as in `check`.
 */
export const figureProblemMessages = (problems: readonly string[]): string[] => problems.length === 0 ? [] :
  [`${problems.length} 個の問題があるので、このスライドを描かない(図を直す。\`svg-diagram check\` で同じ問題が見える)`, ...problems];
export const figureProblemErrors = (place: string, problems: readonly string[]): string[] => figureProblemMessages(problems).map(m => `${place}: ${m}`);

/** Where a column figure's issue is: `slides[i].columns[j].figure` and then the spec's own path. */
export const columnFigurePath = (i: number, j: number, path: string | null): string => `slides[${i}].columns[${j}].figure${path ? `.${path}` : ''}`;

/** Every problem with `input`, each with its place; empty when it can be drawn. At most MAX_ISSUES (the last says how many more). */
export function validateDeckWith(input: unknown, validateFigure: (figure: unknown) => SpecIssue[]): SpecIssue[] {
  return capped(deckIssues(input, (figure, at) => validateFigure(figure).map(f => ({path: at(f.path), message: f.message}))).flat());
}

/** Use asynchronously loaded figure validators while retaining the deck's issue order. */
export async function validateDeckWithAsync(input: unknown, validateFigure: (figure: unknown) => Promise<SpecIssue[]>): Promise<SpecIssue[]> {
  const issues = deckIssues(input, async (figure, at) => (await validateFigure(figure)).map(f => ({path: at(f.path), message: f.message})));
  return capped((await Promise.all(issues)).flat());
}

/** An issue inside a callout that was written as a string is placed on the string (`callouts[j]`), with how it was read. */
function stringCalloutIssues(input: unknown, found: SpecIssue[]): SpecIssue[] {
  const slides = (withoutSchemaField(input) as Json | null)?.['slides'];
  if (!Array.isArray(slides)) return found;
  return found.map(f => {
    const m = /^(slides\[(\d+)\]\.callouts\[(\d+)\])\.(?:label|text)$/.exec(f.path);
    const callout = m ? ((slides[Number(m[2])] as Json | null)?.['callouts'] as unknown[] | undefined)?.[Number(m[3])] : undefined;
    return m && typeof callout === 'string' ? {path: m[1] as string, message: `${f.message} (${STRING_CALLOUT_HINT})`} : f;
  });
}

type FigureLocation = (path: string | null) => string;

function deckIssues<T>(input: unknown, validateFigure: (figure: unknown, at: FigureLocation) => T): (SpecIssue | T)[] {
  const written = withoutBreaks(withCalloutObjects(withoutSchemaField(input))); // a deck file names its schema for the editor (ADR 0071)
  // ADR 0111 D4: the references are checked as written, the rest as drawn (each {ref:…} as its page; the places do not change)
  const flat = replaceRefs(written);
  // a string callout is two texts when checked (label and text) but one where its issues are placed: each issue said there once
  const once = (found: SpecIssue[]) => found.filter((x, k) => found.findIndex(y => y.path === x.path && y.message === x.message) === k);
  const issues: (SpecIssue | T)[] = [...once(stringCalloutIssues(input, [...refIssues(written), ...validateAgainst(SHAPE, flat)])), ...sectionIssues(flat), ...questionIssues(flat), ...itemIssues(flat)];
  const slides = (flat as Json | null)?.['slides'];
  if (Array.isArray(slides)) slides.forEach((s: unknown, i) => {
    if (typeof s !== 'object' || s === null) return;
    const slide = s as Json;
    if (slide['layout'] === 'cover') {
      // a cover (ADR 0066 D2): its title is required, and what it does not draw is a mistake where it is written
      if (slide['title'] === undefined) issues.push({path: `slides[${i}].title`, message: 'a cover needs a title'});
      for (const k of NOT_ON_COVER) if (slide[k] !== undefined) issues.push({path: `slides[${i}].${k}`, message: notOnCover(k)});
      return;
    }
    if (slide['layout'] === undefined || slide['layout'] === 'here' || slide['layout'] === 'question') for (const k of COVER_ONLY) if (slide[k] !== undefined) issues.push({path: `slides[${i}].${k}`, message: 'is drawn only on a cover: add "layout": "cover" to the slide, or take it out'});
    // a "here" slide takes its title from its section, and a map is a figure (ADR 0098): lib/deck-sections.ts checks them
    // a table of items (ADR 0110 D5) is checked as the spec it becomes, its issues placed on the map's items (the deck checks no more after)
    const kinds = mapKinds(slide['map']), said = (x: unknown) => typeof x === 'object' && x !== null && typeof (x as SpecIssue).path === 'string' && (x as SpecIssue).path.startsWith(`slides[${i}].map`);
    if (kinds && slide['layout'] !== 'here' && !issues.some(said)) {
      const table = itemTableFigure(itemDeckOf(flat), kinds);
      if (table) checkFigure(table, () => `slides[${i}].map.items`, issues, validateFigure);
    }
    if (slide['layout'] === 'here' || slide['map'] !== undefined) return;
    // a question slide's heading is its question (ADR 0099, lib/deck-question.ts says when it is missing)
    if (slide['title'] === undefined && slide['item'] === undefined && slide['layout'] !== 'question' && slide['figure'] === undefined && slide['columns'] === undefined && slide['areas'] === undefined) issues.push({path: `slides[${i}]`, message: 'needs a title, a figure, columns or areas'});
    if (slide['figure'] !== undefined && slide['columns'] !== undefined) issues.push({path: `slides[${i}]`, message: 'has both figure and columns: write one of them (put the figure in a column)'});
    areaIssues(slide, i, issues, validateFigure);
    if (slide['figure'] !== undefined) checkFigure(slide['figure'], path => figurePath(i, path), issues, validateFigure);
    const columns = slide['columns'];
    if (Array.isArray(columns)) columns.forEach((c: unknown, j) => {
      if (typeof c !== 'object' || c === null) return;
      const col = c as Json, has = (k: string) => col[k] !== undefined;
      issues.push(...contentIssues(col, `slides[${i}].columns[${j}]`));
      if (has('figure')) checkFigure(col['figure'], path => columnFigurePath(i, j, path), issues, validateFigure);
    });
  });
  // an item with two kinds was checked as the first form it matched: its other kind's fields are not that form's, which says nothing more
  const mixed = issues.flatMap(x => isIssue(x) && x.message.endsWith('write one kind per item (split it into two items)') ? [`${x.path}.`] : []);
  return mixed.length ? issues.filter(x => !(isIssue(x) && mixed.some(p => x.path.startsWith(p)))) : issues;
}
const isIssue = (x: unknown): x is SpecIssue => typeof x === 'object' && x !== null && typeof (x as SpecIssue).path === 'string' && typeof (x as SpecIssue).message === 'string';

/**
 * What is wrong with what a column or cell holds (ADR 0127 D2): it holds exactly one of figure, text and list; `numbered` goes with a list;
 * each item of the list is of one kind, and a row or an event has a head or a text.
 */
function contentIssues(c: Json, at: string): SpecIssue[] {
  const kinds = (['figure', 'text', 'list'] as const).filter(k => c[k] !== undefined), out: SpecIssue[] = [];
  if (kinds.length === 0) out.push({path: at, message: 'needs a figure, text or list'});
  else if (kinds.length > 1) out.push({path: at, message: `has both ${kinds[0]} and ${kinds[1]}: write one of them`});
  if (c['numbered'] !== undefined && c['list'] === undefined) out.push({path: `${at}.numbered`, message: 'is for a list: write list, or leave numbered out'});
  const items = c['list'];
  if (Array.isArray(items)) items.forEach((x: unknown, k) => {
    // a string that is only its bullet would draw a bullet with nothing after it
    if (typeof x === 'string' && x.trim() !== '' && bare(x).trim() === '') out.push({path: `${at}.list[${k}]`, message: 'is only a bullet: write the row\'s text'});
    if (typeof x !== 'object' || x === null || Array.isArray(x)) return;
    const item = x as Json, kinds = KIND_FIELDS.filter(f => item[f] !== undefined), here = `${at}.list[${k}]`;
    if (kinds.length > 1) out.push({path: here, message: `has both ${kinds[0]} and ${kinds[1]}: write one kind per item (split it into two items)`});
    else if ((kinds.length === 0 || kinds[0] === 'when') && item['head'] === undefined && item['text'] === undefined) out.push({path: here, message: 'has neither head nor text: write one of them'});
    const sub = Array.isArray(item['sub']) ? item['sub'] as unknown[] : [];
    sub.forEach((t, m) => { if (typeof t === 'string' && t.trim() !== '' && bare(t).trim() === '') out.push({path: `${here}.sub[${m}]`, message: 'is only a bullet: write the row\'s text'}); });
  });
  return out;
}

/** Where a cell's figure issue is: `slides[i].cells[k].figure` and then the spec's own path (ADR 0096 D1). */
export const cellFigurePath = (i: number, k: number, path: string | null): string => `slides[${i}].cells[${k}].figure${path ? `.${path}` : ''}`;

/** The template of a slide's areas, or the message of what is wrong with it (without areas()'s own prefix; the deck has no rowGap). */
export function slideTemplate(areas: unknown): AreaTemplate | string {
  try { return parseAreaTemplate(areas as string[]); }
  catch (e) { return (e instanceof Error ? e.message : String(e)).replace(/^areas\(template\): /, '').replace(/line (\d+)/g, (_m, n: string) => `row ${n} (areas[${Number(n) - 1}])`).replace(/ — a row is as tall as its content.*$/, ' — drop the row'); }
}

/** The cell `place` sits in row r alone (not spanning). */
const inRow = (p: TrackPlace, r: number): boolean => p.row === r && p.rs === 1;

/**
 * Each row's share or 'auto' (ADR 0096 D1): as written, or by default 'auto' for a row whose cells are all text cells that sit in that row
 * alone (and it has one), 1 for the others. `text(k)`: whether cell k is a text cell.
 */
export function rowShares(t: AreaTemplate, places: readonly TrackPlace[], text: (k: number) => boolean, written?: readonly (number | 'auto')[]): (number | 'auto')[] {
  if (written) return [...written];
  return Array.from({length: t.rows}, (_, r) => {
    const touching = places.flatMap((p, k) => p.row <= r && r < p.row + p.rs ? [k] : []);
    return touching.length && touching.every(k => text(k) && inRow(must(places[k]), r)) ? 'auto' : 1;
  });
}

/** A slide's areas, cols, rows and cells (ADR 0096 D1): what is wrong with them, each where it is written. */
function areaIssues<T>(slide: Json, i: number, issues: (SpecIssue | T)[], validateFigure: (figure: unknown, at: FigureLocation) => T): void {
  const at = (k: string) => `slides[${i}].${k}`;
  if (slide['areas'] === undefined) {
    for (const k of ['cols', 'rows', 'cells']) if (slide[k] !== undefined) issues.push({path: at(k), message: 'is for areas: write areas too (or take it out)'});
    return;
  }
  if (slide['figure'] !== undefined || slide['columns'] !== undefined) issues.push({path: `slides[${i}]`, message: `has both areas and ${slide['figure'] !== undefined ? 'figure' : 'columns'}: write one of them (put the figure in a cell)`});
  const cells = Array.isArray(slide['cells']) ? slide['cells'] as unknown[] : undefined;
  if (!cells) { issues.push({path: at('cells'), message: 'areas needs cells: one entry {area, figure | text | list} per area name'}); return; }
  const t = Array.isArray(slide['areas']) ? slideTemplate(slide['areas']) : null;
  if (typeof t === 'string') issues.push({path: at('areas'), message: t});
  const tpl = t && typeof t !== 'string' ? t : null;
  if (tpl && Array.isArray(slide['cols']) && slide['cols'].length !== tpl.cols) issues.push({path: at('cols'), message: `has ${slide['cols'].length} shares but areas has ${tpl.cols} columns: write one share per column`});
  if (tpl && Array.isArray(slide['rows']) && slide['rows'].length !== tpl.rows) issues.push({path: at('rows'), message: `has ${slide['rows'].length} entries but areas has ${tpl.rows} rows: write one per row`});
  const seen = new Map<string, number>(), places: (TrackPlace | null)[] = [];
  let figures = 0;
  cells.forEach((c: unknown, k) => {
    if (typeof c !== 'object' || c === null) { places.push(null); return; }
    const cell = c as Json, has = (key: string) => cell[key] !== undefined, here = at(`cells[${k}]`);
    issues.push(...contentIssues(cell, here));
    if (has('figure')) { figures++; checkFigure(cell['figure'], path => cellFigurePath(i, k, path), issues, validateFigure); }
    const area = cell['area'];
    if (typeof area !== 'string' || !tpl) { places.push(null); return; }
    const place = tpl.place.get(area);
    if (!place) issues.push({path: `${here}.area`, message: `"${area}" is not a name in areas (${tpl.names.join(', ')})`});
    else if (seen.has(area)) issues.push({path: `${here}.area`, message: `"${area}" has a cell already (cells[${seen.get(area)}]): write one cell per area`});
    else seen.set(area, k);
    places.push(place && seen.get(area) === k ? place : null);
  });
  if (figures > MAX_FIGURE_CELLS) issues.push({path: at('cells'), message: `has ${figures} figure cells (at most ${MAX_FIGURE_CELLS}): split the slide, or make some cells text`});
  if (!tpl) return;
  const missing = tpl.names.filter(n => !seen.has(n));
  if (missing.length) issues.push({path: at('cells'), message: `has no cell for ${missing.map(n => `"${n}"`).join(', ')}: write one cell {area, figure | text | list} per area name`});
  issues.push(...autoRowIssues(slide, i, k => (cells[k] as Json | undefined)?.['figure'] !== undefined));
}

/**
 * What is wrong with a slide's written "auto" rows (ADR 0096 D1): a figure cell sits in one alone, or no text cell does. `figure(k)`: cell k
 * holds a figure (a deck file asks this of its .ts figures too, which its check stands in for with a text). None if the areas are not valid.
 */
export function autoRowIssues(slide: Json, i: number, figure: (k: number) => boolean): SpecIssue[] {
  const t = Array.isArray(slide['areas']) ? slideTemplate(slide['areas']) : null, cells = slide['cells'];
  if (!t || typeof t === 'string' || !Array.isArray(cells) || !Array.isArray(slide['rows']) || slide['rows'].length !== t.rows) return [];
  const seen = new Set<string>();
  const places = cells.map((c: unknown) => {
    const area = typeof c === 'object' && c !== null ? (c as Json)['area'] : undefined;
    if (typeof area !== 'string' || seen.has(area)) return null;
    seen.add(area);
    return t.place.get(area) ?? null;
  });
  return (slide['rows'] as unknown[]).flatMap((r, row) => {
    if (r !== 'auto') return [];
    const alone = places.flatMap((p, k) => p && inRow(p, row) ? [k] : []), path = `slides[${i}].rows[${row}]`;
    if (alone.some(figure)) return [{path, message: 'is "auto" (as tall as its text), but a figure cell sits in this row alone: give the row a share (a number)'}];
    return alone.length ? [] : [{path, message: 'is "auto" (as tall as its text), but no text cell sits in this row alone: give the row a share (a number)'}];
  });
}

/**
 * A slide's or a column's figure, its issues placed by `at`. A deck slide sizes its figure to the room it leaves (a column's figure to its
 * column, ADR 0059); a canvas is a whole slide of its own, so the two cannot both decide. Said once, not with the canvas's own mistakes,
 * and the rest of the figure is checked without it, so a bad canvas does not hide its other mistakes.
 */
function checkFigure<T>(figure: unknown, at: FigureLocation, issues: (SpecIssue | T)[], validateFigure: (figure: unknown, at: FigureLocation) => T): void {
  // ADR 0124: a deck file's reader takes video figures out before the check; one left here was given where there are no files (the Worker, MCP)
  if (typeof figure === 'object' && figure !== null && !Array.isArray(figure) && Object.hasOwn(figure, 'video')) { issues.push({path: at('video'), message: 'a video is read from a file next to the deck: show the deck with `serve` or `site`, or draw it with `pptx-deck`, from a deck file'}); return; }
  const canvas = typeof figure === 'object' && figure !== null && !Array.isArray(figure) && Object.hasOwn(figure, 'canvas');
  if (canvas) issues.push({path: at('canvas'), message: 'is for a figure drawn alone: a deck slide sizes its figure to the room left on the slide (leave canvas out)'});
  const {canvas: _refused, ...rest} = canvas ? figure as Json : {};
  issues.push(validateFigure(canvas ? rest : figure, at));
}

/** The input with the line breaks of every slide's notes and column texts replaced by spaces (only for checking). */
function withoutBreaks(input: unknown): unknown {
  const slides = (input as Json | null)?.['slides'];
  if (!Array.isArray(slides)) return input;
  const flat = (v: unknown): unknown => typeof v === 'string' ? v.replace(NOTES_BREAKS, ' ').replace(/\t/g, ' ') : v;
  return {...(input as Json), slides: slides.map((s: unknown) => {
    if (typeof s !== 'object' || s === null) return s;
    const slide = s as Json, out: Json = {...slide};
    if (typeof slide['notes'] === 'string') out['notes'] = flat(slide['notes']);
    for (const k of ['columns', 'cells']) if (Array.isArray(slide[k])) out[k] = (slide[k] as unknown[]).map((c: unknown) => typeof c === 'object' && c !== null && typeof (c as Json)['text'] === 'string' ? {...(c as Json), text: flat((c as Json)['text'])} : c);
    return out;
  })};
}

/**
 * The spec a column's figure is laid out from (ADR 0059): one that gives no `width` of its own is laid out at the column's width (so its
 * boxes and tables wrap their text instead of the whole figure being shrunk); `auto` is that width, or null when the spec keeps its own.
 */
export function columnSpec(spec: unknown, columnPx: number): {spec: unknown; auto: number | null} {
  if (typeof spec !== 'object' || spec === null || Array.isArray(spec) || (spec as Json)['width'] !== undefined) return {spec, auto: null};
  const auto = columnLayoutWidth(columnPx, SPEC_WIDTH);
  return auto >= SPEC_WIDTH.max ? {spec, auto: null} : {spec: {...(spec as Json), width: auto}, auto};
}

/** The warning when a column's figure did not fit its column's width and was drawn at the document's width and shrunk instead (ADR 0059). */
export const columnFallbackWarning = (auto: number, why: string): string =>
  `does not fit the column's ${auto}px (${why.split('\n')[0]?.split(', the width inside')[0]?.slice(0, 160)}); drawn at ${SPEC_WIDTH.max}px and shrunk instead: give the column a larger width, fewer words, or a layout that fits, or write the figure's own width`;

/** What a column holds, as slideIssues names it (ADR 0127 D5). For a prepared deck (a list's column has its text too). */
export const columnKind = (c: DeckColumn): 'figure' | 'text' | 'list' => c.list ? 'list' : c.text === undefined ? 'figure' : 'text';
/** A column's list and numbering, as a layout's column takes them (none for a column without a list). */
export const listOf = (c: DeckColumn): {list?: ListItem[]; numbered?: boolean} => c.list ? {list: c.list, ...(c.numbered === undefined ? {} : {numbered: c.numbered})} : {};

/** The columns' shares as written: a number where one is given, null where it is left to choice ('auto' or left out). */
export const writtenShares = (columns: readonly DeckColumn[]): (number | null)[] => columns.map(c => typeof c.width === 'number' ? c.width : null);
/** Whether slide's columns are chosen (ADR 0061): every column 'auto' and the slide fills. Otherwise an 'auto' column takes 1. */
export const autoColumns = (deck: DeckSpec, slide: DeckSlide): boolean => !!slide.columns?.length && searchesWidth(fitOf(deck, slide)) && writtenShares(slide.columns).every(w => w === null);
/** The columns with the shares to lay them out by: chosen ones where given, else the written ones ('auto' as 1). */
export const sharedColumns = <C extends DeckColumn>(columns: readonly C[], chosen?: readonly number[]): (Omit<C, 'width'> & {width: number})[] =>
  columns.map((c, j) => ({...c, width: chosen?.[j] ?? (typeof c.width === 'number' ? c.width : 1)}));

/**
 * The deck with every slide of areas (ADR 0096 D1) as a slide of columns that know their place: each cell, in the order written, becomes a
 * column with its `cell` (where it sits in the grid), and the slide gets its `grid` (the column shares, and each row's share or 'auto').
 * Everything that draws columns then draws the cells (their figures fitted to their rooms, their texts, the PowerPoint shapes); their places
 * are `slides[i].columns[k]`, which `cellPaths` turns back into `slides[i].cells[k]`. For a deck that `validateDeck` passed.
 */
export function withAreaColumns<T extends DeckSpec>(deck: T): T {
  if (!deck.slides.some(s => s.areas !== undefined)) return deck;
  return {...deck, slides: deck.slides.map(s => {
    if (s.areas === undefined || !s.cells) return s;
    const t = slideTemplate(s.areas);
    if (typeof t === 'string') throw new Error(`withAreaColumns: ${t}`);
    const {areas: _a, cols, rows, cells, ...rest} = s;
    const places = cells.map(c => must(t.place.get(c.area)));
    const grid: DeckGrid = {cols: cols ?? Array.from({length: t.cols}, () => 1), rows: rowShares(t, places, k => cells[k]?.text !== undefined || cells[k]?.list !== undefined, rows)};
    return {...rest, grid, columns: cells.map(({area: _area, ...c}, k) => ({...c, width: 1, cell: must(places[k])}))};
  })};
}

/**
 * A message's places on slides of areas put back as written (ADR 0096 D1): `slides[i].columns[k]` → `slides[i].cells[k]`, and "column" →
 * "cell" in what the deck itself says (not in a figure's own messages). `line` takes "place: message"; `issue` a SpecIssue.
 */
export function cellPaths(deck: DeckSpec): {line: (m: string) => string; issue: (x: SpecIssue) => SpecIssue} {
  const areaSlides = new Set(deck.slides.flatMap((s, i) => s.areas !== undefined ? [i] : []));
  const path = (p: string): string => p.replace(/^slides\[(\d+)\]\.columns(?=[[.]|$)/, (all, n: string) => areaSlides.has(Number(n)) ? `slides[${n}].cells` : all);
  const words = (m: string): string => m.replace(/give the column a larger width/g, 'give its area more room (cols / rows)').replace(/\bthe column's\b/g, "the cell's").replace(/\bthe column\b/g, 'the cell');
  // only the deck's own messages (these beginnings) are reworded: a figure's own keep their words, wherever they are placed
  const ownWords = /^(does not fit the column's |the text does not fit the column|the heading, lead, callouts and source leave the column's )/;
  const issue = (x: SpecIssue): SpecIssue => { const p = path(x.path); return p === x.path ? x : {path: p, message: ownWords.test(x.message) ? words(x.message) : x.message}; };
  // a line may come with marks before its place (such as "✗ "): they are kept
  const line = (m: string): string => {
    const lead = /^[^A-Za-z]*(?=slides\[)/.exec(m)?.[0] ?? '', rest = m.slice(lead.length), cut = rest.indexOf(': ');
    if (cut < 0) return m;
    const x = issue({path: rest.slice(0, cut), message: rest.slice(cut + 2)});
    return `${lead}${x.path}: ${x.message}`;
  };
  return areaSlides.size ? {line, issue} : {line: m => m, issue: x => x};
}
