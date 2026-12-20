// Read deck files and resolve figure paths before choosing a spec validator.
import fs from 'node:fs';
import path from 'node:path';
import {autoRowIssues, withCalloutObjects, type DeckSlide, type DeckSpec} from './deck-spec-core.ts';
import {withoutSchemaField, type Json, type SpecIssue} from './spec-kit.ts';
import {prepareDeck} from './deck-prepare.ts';

export interface LoadedDeck {
  deck: DeckSpec;
  /** The deck as written, before prepareDeck (ADR 0095: a finding names the field the writer wrote, such as a question slide's `question`). Set by finishDeckFile. */
  written?: DeckSpec;
  /** The .ts figures: `figureKey(i)` (slide i's figure) or `figureKey(i, j)` (its column j) → the absolute path (the deck's `figure` is left out for these). */
  sources: Map<string, string>;
  /** Every file this read: the deck and the .json figures (the .ts figures are in `sources`). */
  files: string[];
}

type DeckFileError = {ok: false; errors: string[]};
export type LoadDeckResult = {ok: true; loaded: LoadedDeck} | DeckFileError;

/** The key of a figure in `sources`: slide i's own figure, or the figure of its column j (ADR 0058). */
export const figureKey = (i: number, j?: number): string => j === undefined ? String(i) : `${i}:${j}`;
/** Whether slide i has any .ts figure (its own or a column's). */
export const hasSource = (sources: ReadonlyMap<string, string>, i: number): boolean => sources.has(figureKey(i)) || [...sources.keys()].some(k => k.startsWith(`${i}:`));

const message = (e: unknown): string => e instanceof Error ? e.message : String(e);

/** Resolve figure paths and retain the input used for validation. */
export function readDeckFile(deckFile: string): DeckFileError | {ok: true; loaded: LoadedDeck; checked: unknown} {
  const abs = path.resolve(deckFile), dir = path.dirname(abs), rel = path.relative(process.cwd(), abs), shown = rel && !rel.startsWith('..') ? rel : abs;
  const files = [abs];
  let raw: unknown;
  try { raw = withoutSchemaField(JSON.parse(fs.readFileSync(abs, 'utf8'))); } catch (e) { return {ok: false, errors: [`${shown}: ${message(e)}`]}; }
  const slides = (raw as {slides?: unknown} | null)?.slides;
  // a figure given as a path: a .json spec is read in place; a .ts source is drawn as it is (and left out of the deck). Returns what the
  // figure becomes: the spec, or undefined for a .ts (or a path that failed); `keep` is false when the field is to be dropped
  const sources = new Map<string, string>(), errors: string[] = [];
  const resolve = (f: unknown, where: string, key: string): {keep: boolean; value?: unknown} => {
    if (typeof f !== 'string') return {keep: true, value: f};
    const at = path.resolve(dir, f);
    if (f.endsWith('.ts')) { if (fs.existsSync(at)) sources.set(key, at); else errors.push(`${where}: ${f} does not exist`); return {keep: false}; }
    if (f.endsWith('.json')) {
      files.push(at);
      try { return {keep: true, value: withoutSchemaField(JSON.parse(fs.readFileSync(at, 'utf8')))}; }
      catch (e) { errors.push(`${where}: ${f}: ${message(e)}`); return {keep: false}; }
    }
    errors.push(`${where}: a path must name a diagram source (.ts) or a spec file (.json); otherwise write the spec itself`);
    return {keep: false};
  };
  const resolved0 = Array.isArray(slides) ? {...(raw as object), slides: slides.map((s: unknown, i) => {
    if (typeof s !== 'object' || s === null) return s;
    const {figure, columns, cells, ...rest} = s as DeckSlide;
    const out: DeckSlide = {...rest};
    // a cover draws no figure (ADR 0066 D2): its figure is left as written, for validateDeck to say so (not read, so a bad path is not said first)
    // a map is the figure of its slide (ADR 0098): a figure or columns written there are left as written too, for validateDeck to say so
    const mapped = (rest as {layout?: string}).layout === 'here' || (rest as {map?: unknown}).map !== undefined;
    if (figure !== undefined && (rest.layout === 'cover' || mapped)) out.figure = figure;
    else if (figure !== undefined) { const r = resolve(figure, `slides[${i}].figure`, figureKey(i)); if (r.keep) out.figure = r.value; }
    if (columns !== undefined && mapped) out.columns = columns;
    else if (columns !== undefined) out.columns = Array.isArray(columns) ? columns.map((c, j) => {
      if (typeof c !== 'object' || c === null || c.figure === undefined) return c;
      const {figure: cf, ...crest} = c, r = resolve(cf, `slides[${i}].columns[${j}].figure`, figureKey(i, j));
      return r.keep ? {...crest, figure: r.value} : crest;
    }) : columns;
    // ADR 0096 D1: a cell's figure is keyed like the column it is drawn as (cell k is column k)
    if (cells !== undefined) out.cells = Array.isArray(cells) ? cells.map((c, k) => {
      if (typeof c !== 'object' || c === null || c.figure === undefined) return c;
      const {figure: cf, ...crest} = c, r = resolve(cf, `slides[${i}].cells[${k}].figure`, figureKey(i, k));
      return r.keep ? {...crest, figure: r.value} : crest;
    }) : cells;
    return out;
  })} : raw;
  const resolved = withCalloutObjects(resolved0);
  if (errors.length) return {ok: false, errors};
  // checked with a stand-in where a .ts figure was left out: a heading for a slide (a figure is enough), a text for a column
  // as the author wrote it (a string callout is converted by the check itself, so its issues are placed on the string)
  const checked = Array.isArray((resolved0 as {slides?: unknown} | null)?.slides)
    ? {...(resolved0 as object), slides: (resolved0 as DeckSpec).slides.map((s, i) => s === null || typeof s !== 'object' ? s : ({
      // a question slide's heading is its question (ADR 0099), an item's slide has the item's (ADR 0110): neither gets a stand-in title
      ...(sources.has(figureKey(i)) && s.title === undefined && s.item === undefined && (s as {layout?: string}).layout !== 'question' ? {...s, title: '-'} : s),
      ...(Array.isArray(s.columns) ? {columns: s.columns.map((c, j) => sources.has(figureKey(i, j)) ? {...c, text: '-'} : c)} : {}),
      ...(Array.isArray(s.cells) ? {cells: s.cells.map((c, k) => sources.has(figureKey(i, k)) ? {...c, text: '-'} : c)} : {}),
    }))} : resolved0;
  return {ok: true, loaded: {deck: resolved as DeckSpec, sources, files}, checked};
}


export function finishDeckFile(loaded: LoadedDeck, found: readonly SpecIssue[]): LoadDeckResult {
  // each slide's breadcrumb, from the deck's sections (ADR 0097): what pptx-deck, serve and site draw
  // ADR 0096 D1: a .ts figure in a cell was checked as a text, so an "auto" row that holds it alone is said here
  const said = new Set(found.map(x => `${x.path}\n${x.message}`));
  const slides: unknown[] = Array.isArray(loaded.deck?.slides) ? loaded.deck.slides : [];
  const more = slides.flatMap((s, i) => {
    const cells = typeof s === 'object' && s !== null ? (s as Json)['cells'] : undefined;
    if (!Array.isArray(cells) || !cells.some((_, k) => loaded.sources.has(figureKey(i, k)))) return [];
    return autoRowIssues(s as Json, i, k => (cells[k] as Json | null)?.['figure'] !== undefined || loaded.sources.has(figureKey(i, k)));
  });
  const issues = [...found, ...more.filter(x => !said.has(`${x.path}\n${x.message}`))];
  return issues.length ? {ok: false, errors: issues.map(x => `${x.path || '(deck)'}: ${x.message}`)} : {ok: true, loaded: {...loaded, deck: prepareDeck(loaded.deck), written: loaded.deck}};
}
