// Read deck files and resolve figure paths before choosing a spec validator.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {autoRowIssues, MAX_FIGURE_CELLS, withCalloutObjects, type DeckSlide, type DeckSpec} from './deck-spec-core.ts';
import {withoutSchemaField, type Json, type SpecIssue} from './spec-kit.ts';
import {prepareDeck} from './deck-prepare.ts';
import {IMAGE_MAX_BYTES, sniffImage} from './image-sniff.ts';
import {isVideoFigure, POSTER_EXT, VIDEO_EXT, VIDEO_KEYS, VIDEO_TITLE_MAX, videoMagicOk, type DeckVideo} from './deck-video.ts';

export interface LoadedDeck {
  deck: DeckSpec;
  /** The deck as written, before prepareDeck (ADR 0095: a finding names the field the writer wrote, such as a question slide's `question`). Set by finishDeckFile. */
  written?: DeckSpec;
  /** The .ts figures: `figureKey(i)` (slide i's figure) or `figureKey(i, j)` (its column j) → the absolute path (the deck's `figure` is left out for these). */
  sources: Map<string, string>;
  /** Every file this read: the deck and the .json figures (the .ts figures are in `sources`). */
  files: string[];
  /** ADR 0124: the video figures, by `figureKey` (each is in `sources` too, as its video file, and drawn as `videoDiagram`). */
  videos?: Map<string, DeckVideo>;
  /** ADR 0148 D3: the named export each .ts figure draws (`plan.ts#overview`), by `figureKey`; a figure that draws the default export is not here. */
  exports?: Map<string, string>;
}

type DeckFileError = {ok: false; errors: string[]};
export type LoadDeckResult = {ok: true; loaded: LoadedDeck} | DeckFileError;

/** The key of a figure in `sources`: slide i's own figure, or the figure of its column j (ADR 0058). */
export const figureKey = (i: number, j?: number): string => j === undefined ? String(i) : `${i}:${j}`;
/** Whether slide i has any .ts figure (its own or a column's). */
export const hasSource = (sources: ReadonlyMap<string, string>, i: number): boolean => sources.has(figureKey(i)) || [...sources.keys()].some(k => k.startsWith(`${i}:`));

/** ADR 0148 D1: an export's name after `.ts#` is a JavaScript identifier. */
const EXPORT_NAME = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u;

const message = (e: unknown): string => e instanceof Error ? e.message : String(e);

/** Resolve figure paths and retain the input used for validation. */
/** `json`: the deck as read already (and changed: `site --keep-going`, ADR 0134), its paths still taken from `deckFile`'s folder. */
export function readDeckFile(deckFile: string, json?: unknown): DeckFileError | {ok: true; loaded: LoadedDeck; checked: unknown} {
  const abs = path.resolve(deckFile), dir = path.dirname(abs), rel = path.relative(process.cwd(), abs), shown = rel && !rel.startsWith('..') ? rel : abs;
  const files = [abs];
  let raw: unknown;
  try { raw = withoutSchemaField(json ?? JSON.parse(fs.readFileSync(abs, 'utf8'))); } catch (e) { return {ok: false, errors: [`${shown}: ${message(e)}`]}; }
  const slides = (raw as {slides?: unknown} | null)?.slides;
  // a figure given as a path: a .json spec is read in place; a .ts source is drawn as it is (and left out of the deck). Returns what the
  // figure becomes: the spec, or undefined for a .ts (or a path that failed); `keep` is false when the field is to be dropped
  const sources = new Map<string, string>(), errors: string[] = [], videos = new Map<string, DeckVideo>(), exports = new Map<string, string>();
  const resolve = (f: unknown, where: string, key: string): {keep: boolean; value?: unknown} => {
    if (isVideoFigure(f)) {
      const v = readVideo(f, dir, where, errors);
      if (v) {
        const same = [...videos.values()].find(o => o.src === v.src);
        if (same && (same.poster !== v.poster || same.title !== v.title)) errors.push(`${where}.video: the same video is used with another poster or title elsewhere in the deck: write the same poster and title in both places`);
        else { videos.set(key, v); sources.set(key, v.src); if (v.poster) files.push(v.poster); }
      }
      return {keep: false};
    }
    if (typeof f !== 'string') return {keep: true, value: f};
    const at = path.resolve(dir, f);
    // ADR 0148 D1: a path that ends in .ts or .json is a path as it is; otherwise the last `.ts#` parts it from an export's name
    const cut = f.endsWith('.ts') || f.endsWith('.json') ? -1 : f.lastIndexOf('.ts#');
    if (cut >= 0) {
      const file = f.slice(0, cut + 3), name = f.slice(cut + 4), there = path.resolve(dir, file);
      if (!EXPORT_NAME.test(name)) errors.push(`${where}: "${f}" の # の後ろは export の名前（関数の名前）を書く`);
      else if (!fs.existsSync(there)) errors.push(`${where}: ${file} does not exist`);
      else { sources.set(key, there); if (name !== 'default') exports.set(key, name); }
      return {keep: false};
    }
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
      ...(Array.isArray(s.columns) ? {columns: s.columns.map((c, j) => sources.has(figureKey(i, j)) && c.list === undefined ? {...c, text: '-'} : c)} : {}),
      ...(Array.isArray(s.cells) ? {cells: s.cells.map((c, k) => sources.has(figureKey(i, k)) && c.list === undefined ? {...c, text: '-'} : c)} : {}),
    }))} : resolved0;
  return {ok: true, loaded: {deck: resolved as DeckSpec, sources, files, ...(videos.size ? {videos} : {}), ...(exports.size ? {exports} : {})}, checked};
}

/** ADR 0124 D2: a path that stays in the deck's folder (`dir`, real), with an allowed extension, of a plain file; its real path, or null with the error said. */
function mediaPath(p: unknown, dir: string, where: string, ext: RegExp, kinds: string, errors: string[]): string | null {
  if (typeof p !== 'string' || !p) { errors.push(`${where}: needs the file's path (relative to the deck)`); return null; }
  if (p.includes('\\') || p.includes('\0') || p.startsWith('/') || /^[A-Za-z]:/.test(p)) { errors.push(`${where}: "${p}" must be a relative path with / between folders`); return null; }
  if (!ext.test(p)) { errors.push(`${where}: "${p}" must end in ${kinds}${ext === VIDEO_EXT ? ' (convert it, e.g. ffmpeg -i in.mov -c:v libx264 -pix_fmt yuv420p -movflags +faststart out.mp4)' : ''}`); return null; }
  let real: string;
  try { real = fs.realpathSync(path.resolve(dir, p)); } catch { errors.push(`${where}: ${p} does not exist`); return null; }
  const rel = path.relative(fs.realpathSync(dir), real);
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) { errors.push(`${where}: ${p} is outside the deck's folder: put the file in the deck's folder or below it`); return null; }
  if (!fs.statSync(real).isFile()) { errors.push(`${where}: ${p} is not a file`); return null; }
  return real;
}

/** A video figure {video, poster?, title?} (ADR 0124 D1, D2) with its files checked, or null with the errors said. */
function readVideo(f: Record<string, unknown>, dir: string, where: string, errors: string[]): DeckVideo | null {
  const before = errors.length;
  for (const k of Object.keys(f)) if (!(VIDEO_KEYS as readonly string[]).includes(k)) errors.push(`${where}.${k}: a video figure has only video, poster and title: take it out (a figure is a video or a spec, not both)`);
  const title = f['title'];
  if (title !== undefined && (typeof title !== 'string' || !title.trim() || title.length > VIDEO_TITLE_MAX || [...title].some(c => c.charCodeAt(0) < 0x20))) errors.push(`${where}.title: needs one line of text, up to ${VIDEO_TITLE_MAX} characters`);
  const src = mediaPath(f['video'], dir, `${where}.video`, VIDEO_EXT, '.mp4 or .webm', errors);
  const poster = f['poster'] === undefined ? undefined : mediaPath(f['poster'], dir, `${where}.poster`, POSTER_EXT, '.png, .jpg or .jpeg', errors);
  if (src) {
    const head = new Uint8Array(8), fd = fs.openSync(src, 'r');
    try { fs.readSync(fd, head, 0, 8, 0); } finally { fs.closeSync(fd); }
    if (!videoMagicOk(src, head)) errors.push(`${where}.video: ${String(f['video'])} is not ${/\.webm$/i.test(src) ? 'a WebM' : 'an MP4'} file inside: give it the extension of what it is, or convert it`);
  }
  if (poster) {
    if (fs.statSync(poster).size > IMAGE_MAX_BYTES) errors.push(`${where}.poster: ${String(f['poster'])} is over ${IMAGE_MAX_BYTES / 1024 / 1024} MB: make it smaller`);
    else {
      const kind = sniffImage(fs.readFileSync(poster))?.mime;
      if (kind !== 'image/png' && kind !== 'image/jpeg') errors.push(`${where}.poster: ${String(f['poster'])} is not a PNG or JPEG picture: save it as PNG or JPEG`);
    }
  }
  if (errors.length > before || !src) return null;
  return {src, ...(poster ? {poster} : {}), title: typeof title === 'string' ? title : path.basename(src)};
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
  // ADR 0124 D1: a figure taken out (.ts or video) was checked as a text: a text written beside it, and the figure cells it adds, are said here
  const taken = slides.flatMap((s, i): SpecIssue[] => {
    if (typeof s !== 'object' || s === null) return [];
    const out: SpecIssue[] = [];
    if (loaded.sources.has(figureKey(i))) for (const k of ['columns', 'areas'] as const) if ((s as Json)[k] !== undefined && !found.some(x => x.path === `slides[${i}]`)) out.push({path: `slides[${i}]`, message: k === 'columns' ? 'has both figure and columns: write one of them (put the figure in a column)' : 'has both areas and figure: write one of them (put the figure in a cell)'});
    for (const k of ['columns', 'cells'] as const) {
      const list = (s as Json)[k];
      if (!Array.isArray(list)) continue;
      // ADR 0127: a list beside it is said the same way (its column was checked with the list, not a stand-in text)
      list.forEach((c, j) => { if (!loaded.sources.has(figureKey(i, j)) || typeof c !== 'object' || c === null) return; const other = (['text', 'list'] as const).find(f => (c as Json)[f] !== undefined); if (other) out.push({path: `slides[${i}].${k}[${j}]`, message: `has both figure and ${other}: write one of them`}); });
      if (k === 'cells') {
        const figures = list.filter((c, j) => loaded.sources.has(figureKey(i, j)) || (typeof c === 'object' && c !== null && (c as Json)['figure'] !== undefined)).length;
        if (figures > MAX_FIGURE_CELLS && !found.some(x => x.path === `slides[${i}].cells`)) out.push({path: `slides[${i}].cells`, message: `has ${figures} figure cells (at most ${MAX_FIGURE_CELLS}): split the slide, or make some cells text`});
      }
    }
    return out;
  });
  const issues = [...found, ...more.filter(x => !said.has(`${x.path}\n${x.message}`)), ...taken];
  return issues.length ? {ok: false, errors: issues.map(x => `${x.path || '(deck)'}: ${x.message}`)} : {ok: true, loaded: {...loaded, deck: prepareDeck(loaded.deck), written: loaded.deck}};
}

/** The SHA-256 (hex) of a file, read a piece at a time (ADR 0124 D5: a video is not held in memory whole). */
export function hashFile(file: string): string {
  const h = createHash('sha256'), buf = Buffer.alloc(1 << 20), fd = fs.openSync(file, 'r');
  try { let n = 0; while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest('hex');
}
