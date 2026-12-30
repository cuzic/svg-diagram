// Where everything goes on a 16:9 deck slide (ADR 0055, ADR 0056 D2): the heading and lead from the top, the source and callouts from the
// bottom, the figure scaled into what is left; a cover centred (ADR 0066). One calculation for the PowerPoint writer (lib/pptx/deck.ts) and the slide SVG
// (lib/present/slide-svg.ts), so a slide shown by `serve` and the same slide in the .pptx sit the same. Pure: the widths come in as a function.
import {longestUnitWidth, wrapBalanced, wrapText} from './wrap.ts';
import {splitAtoms} from './atoms.ts';
import {bare, isEmphasis, isNumbered, kindOf, type ListItem, type ListRow, type ListStat, type ListWhen} from './deck-lists.ts';
import type {Verdict} from './types/verdicts.ts';

/** The slide, in px at 96 dpi: 13.333 × 7.5 in, PowerPoint's 16:9. */
export const SLIDE_W = 1280, SLIDE_H = 720;
export const MARGIN_X = 56;
const TOP = 32, BOTTOM = 28, GAP = 16, FIG_PAD = 6;
/** A slide's content area (ADR 0122 D4): inside the side margins, between the breadcrumb's band and the page number's; the same on every slide. */
export const CONTENT = {x: MARGIN_X, y: TOP, w: SLIDE_W - 2 * MARGIN_X, h: SLIDE_H - TOP - BOTTOM} as const;
/** A figure is never drawn larger than this many times its own size: past it the text looks shouted. */
export const MAX_FIGURE_SCALE = 1.25;
/** How a figure takes the room the slide leaves (ADR 0060): 'fill' (default) lays it out at the width that draws it largest, up to FILL_FIGURE_SCALE;
 *  'width' keeps the layout of ADR 0055 / 0059 (the figure's own width, or its column's, scaled up to MAX_FIGURE_SCALE);
 *  'full' (ADR 0147) searches as 'fill', then lays the slide's one figure out again as wide as its room, its lines from edge to edge. */
export type FigureFit = 'fill' | 'width' | 'full';
/** Whether a figure's layout width is searched (ADR 0147 D1): every fit but 'width'. */
export const searchesWidth = (fit: FigureFit): boolean => fit !== 'width';
/** The largest a figure is drawn under 'fill': 14 px text comes out at 21 px (about 16 pt), still well under the heading's 37 px. */
export const FILL_FIGURE_SCALE = 1.5;
export const maxScale = (fit: FigureFit): number => searchesWidth(fit) ? FILL_FIGURE_SCALE : MAX_FIGURE_SCALE;
/** The smallest text (pt) a scaled figure may have before the slide is reported as hard to read. */
export const MIN_TEXT_PT = 9;
/** The least a figure's smallest text may come to on the slide, in px (ADR 0085 D1): 14 px is the size every figure's text is drawn at before it is scaled. */
export const MIN_FIGURE_TEXT_PX = 14;
/** Line pitch as a multiple of the text size. */
export const LINE = 1.3;
/** The longest `source` (footnote), in characters (ADR 0055 D1, raised from 300). It wraps at STYLE.source.size, and the figure's room shrinks by its lines. */
export const SOURCE_MAX_CHARS = 800;
/** The most lines a `source` may take: past it the slide is an error, not a smaller figure. */
export const SOURCE_MAX_LINES = 12;

/** Sizes in px, colours as RRGGBB. */
export const STYLE = {
  title: {size: 37, bold: true, color: '1F2328'},
  lead: {size: 19, bold: false, color: '5B6370'},
  /** A question slide's answer (ADR 0099): in place of the lead, larger, bold and in the accent colour. */
  answer: {size: 24, bold: true, color: '1F5FA8'},
  callout: {size: 16, bold: false, color: '3A4A5A', strong: '1A2A3A', fill: 'EEF4FB', bar: '1F5FA8', padX: 16, padY: 8},
  source: {size: 13, bold: false, color: '6B7280'},
} as const;

/** The width of `text` in px at `size` px, bold or not, in the font the slide is measured with. */
export type TextWidth = (text: string, size: number, bold: boolean) => number;
export interface DeckCalloutIn {label?: string; text: string}
/** Where a cell sits in a slide's areas (ADR 0096 D1): its first column and row, and how many it spans. */
export interface CellPlace {col: number; row: number; cs: number; rs: number}
/** A slide's areas: the column shares, and each row's share or 'auto' (as tall as the text of the cells in that row alone). */
export interface GridIn {cols: readonly number[]; rows: readonly (number | 'auto')[]}
export interface DeckTextIn {title?: string; lead?: string; callouts?: readonly DeckCalloutIn[]; source?: string; /** ADR 0096 D1: the columns are the cells of these areas. */ grid?: GridIn; /** ADR 0066: a cover, with its own fields. */ layout?: 'cover'; event?: string; date?: string; presenter?: string; /** ADR 0097: the breadcrumb and progress bar (lib/deck-sections.ts). */ trail?: TrailIn; /** ADR 0099: a question slide's answer, under its heading. */ answer?: string; /** ADR 0111 D6: the page number it shows at its bottom right (lib/deck-refs.ts). */ page?: string}
/** What a slide shows of where it is in the deck (ADR 0097): the sections' names, outermost first, and its place in its outermost section. */
export interface TrailIn {crumb: readonly string[]; progress?: {at: number; of: number}}
/** A column to place (ADR 0058): a figure (its laid-out size) or text, under an optional caption; `width` its share of the row. */
export interface ColumnIn {caption?: string; figure?: FigureIn; text?: string; /** ADR 0127: drawn in place of the text. */ list?: readonly ListItem[]; numbered?: boolean; width?: number; /** ADR 0096 D1: a cell of the slide's areas. */ cell?: CellPlace}
/** Where a column's parts go: its caption, and its figure or its text (one block per paragraph, or a list's blocks); `noRoom` when its content does not fit. */
export interface ColumnPlace {x: number; width: number; caption: TextBlock | null; figure: FigurePlace | null; text: Block[]; noRoom: boolean; /** ADR 0127 D5: the first item of its list that does not fit. */ noRoomItem?: number; /** The room for the column's content (under the captions). */ box: {w: number; h: number}}

export interface Run {text: string; bold: boolean; color: string}
/** A text box: lines of runs, each line `pitch` px below the last, inside an inset; `align` 'center' puts each line in the middle of the box (ADR 0066). */
export interface TextBlock {kind: 'text'; name: string; x: number; y: number; width: number; size: number; pitch: number; lines: Run[][]; inset: {x: number; y: number}; align?: 'center' | 'right'; /** 'none': the lines are already broken (a cover, the source): the box does not wrap them again. */ wrap?: 'none'; /** ADR 0111 D6: the text is the slide's number (a slide-number field in the .pptx). */ field?: 'slidenum'}
export interface RectBlock {kind: 'rect'; name: string; x: number; y: number; w: number; h: number; fill: string; /** ADR 0127: rounded corners of this radius, and a 1px line of this colour; left out, a plain filled rectangle as before. */ radius?: number; stroke?: string}
export type Block = TextBlock | RectBlock;
export interface FigurePlace {x: number; y: number; w: number; h: number; k: number; /** ADR 0147 D2: the figure's own margin left and right, in slide px (FigureIn's inset × k), outside its lines; only where it has one. */ inset?: number}
/** A figure to place: its laid-out size, and (ADR 0147 D2) the margin left and right inside it that may go into the slide's margin (figure px, before scaling). */
export interface FigureIn {w: number; h: number; inset?: number}

export interface DeckLayout {
  /** The heading and lead, in that order; on a cover (ADR 0066), its texts and its rule from the top. */
  top: Block[];
  /** The source and then each callout from the last up, each as the blocks it is made of (a callout: its box, its bar, its text). */
  bottom: Block[][];
  /** Where the figure goes, when there is one and it has room. */
  figure: FigurePlace | null;
  /** The slide's text leaves the figure no room, or (without a figure) the text from the top runs into the text from the bottom. */
  noRoom: boolean;
  /** The columns, when the slide has them (ADR 0058). */
  columns: ColumnPlace[];
  /** The room the slide's text leaves for its figure (or its columns): what a figure is fitted into. */
  room: {w: number; h: number};
  /** Set when the source wraps to more than SOURCE_MAX_LINES: the error to report (the slide is then `noRoom`). */
  sourceError: string | null;
  /** How many lines the source wraps to (0 without one). */
  sourceLines: number;
  /** ADR 0096 D1: set when the text of a slide's 'auto' rows leaves its other rows too little height, or (every row 'auto') runs past the room: the error to report at `slides[i].rows` (the slide is then `noRoom`). */
  gridError?: string;
}

/** Between two columns, px. */
export const COLUMN_GAP = 24;
const CAPTION = {size: 16, bold: true, color: '1F2328'} as const;
const BULLET = /^(?:・|- )/;

/** `text` wrapped to `width` px. */
function wrapped(text: string, size: number, width: number, w: TextWidth, bold: boolean): string[] {
  return wrapText(text, {maxWidth: width, atomWidth: a => w(a, size, bold), mode: 'phrase'});
}

/** A title wrapped to `width` px with its lines alike in length (no stub on the last line); `\n` forces a break. */
function wrappedTitle(text: string, size: number, width: number, w: TextWidth, bold: boolean): string[] {
  const atomWidth = (a: string) => w(a, size, bold), parts = text.split('\n');
  if (parts.length > 1 && parts.at(-1) === '') parts.pop(); // a trailing \n adds no empty last line (as wrapBalanced)
  const widest = (ls: string[]) => Math.max(0, ...ls.map(l => splitAtoms(l).reduce((n, a) => n + atomWidth(a), 0)));
  // each paragraph between bunsetsu (not 咲き終わってい／る), unless a bunsetsu is wider than a line, or that takes more lines or a
  // line over two characters longer than breaking as before (a long kana bunsetsu: uneven lines, and a cover's title smaller)
  return parts.flatMap(p => {
    const phrase = wrapBalanced(p, {maxWidth: width, atomWidth, mode: 'phrase'});
    if (longestUnitWidth(splitAtoms(p), atomWidth, 'bunsetsu') > width) return phrase;
    const bunsetsu = wrapBalanced(p, {maxWidth: width, atomWidth, mode: 'bunsetsu'});
    return bunsetsu.length <= phrase.length && widest(bunsetsu) <= widest(phrase) + 2 * size ? bunsetsu : phrase;
  });
}

/** A callout's label as drawn: a colon after it (as the string form 「ラベル：本文」 and the "here" labels keep), so it does not run into the text. */
export function calloutLabel(label: string | undefined): string {
  const l = (label ?? '').trimEnd();
  // a label all in ASCII takes ": ", any other 「：」, as the "here" labels; a colon already there is kept, with the space after ":"
  return !l ? '' : l.endsWith('：') ? l : l.endsWith(':') ? `${l} ` : /^[\x20-\x7e]+$/.test(l) ? `${l}: ` : `${l}：`;
}

/** A callout's text split into lines, each line's runs: the label's characters plain, the rest bold. */
function calloutLines(c: DeckCalloutIn, width: number, w: TextWidth): Run[][] {
  const st = STYLE.callout, label = calloutLabel(c.label), all = label + c.text;
  let at = 0;
  return wrapped(all, st.size, width, w, true).map(line => {
    const start = Math.max(at, all.indexOf(line, at));
    at = start + line.length;
    const cut = Math.min(line.length, Math.max(0, label.length - start));
    return [
      ...(cut > 0 ? [{text: line.slice(0, cut), bold: false, color: st.color}] : []),
      ...(cut < line.length ? [{text: line.slice(cut), bold: true, color: st.strong}] : []),
    ];
  });
}

const textBlock = (name: string, x: number, y: number, width: number, size: number, lines: Run[][], inset = {x: 0, y: 0}): TextBlock =>
  ({kind: 'text', name, x, y, width, size, pitch: Math.round(size * LINE), lines, inset});

/**
 * The slide's blocks and the figure's place. `figure` is the figure's laid-out size in px, when the slide has one. `columns` (ADR 0058) share
 * the room the figure would have, side by side; `scale` 'same' puts every column figure at one scale.
 */
export function planDeckLayout(s: DeckTextIn, figure: FigureIn | undefined, w: TextWidth, columns?: readonly ColumnIn[], scale: 'each' | 'same' = 'each', fit: FigureFit = 'width'): DeckLayout {
  const l0 = planDeckLayoutInner(s, figure, w, columns, scale, fit);
  const l1 = s.trail && s.layout !== 'cover' ? {...l0, top: [...l0.top, ...trailBlocks(s.trail, w)]} : l0;
  const l = s.page && s.layout !== 'cover' ? {...l1, top: [...l1.top, pageBlock(s.page)]} : l1;
  const lines = (l.bottom.flat().find(b => b.kind === 'text' && b.name === 'source') as TextBlock | undefined)?.lines.length ?? 0;
  if (lines <= SOURCE_MAX_LINES) return {...l, sourceLines: lines};
  return {...l, sourceLines: lines, noRoom: true, sourceError: sourceMessage((s.source ?? '').length, lines)};
}

/** Why a `source` cannot be drawn: where, how long it came out, and how to fix it. */
export const sourceMessage = (chars: number, lines: number): string =>
  `the source (${chars} characters) wraps to ${lines} lines at ${STYLE.source.size}px, over the limit of ${SOURCE_MAX_LINES}: shorten it to about ${Math.floor(chars * SOURCE_MAX_LINES / lines * 0.95)} characters, or move the detail to the notes`;

function planDeckLayoutInner(s: DeckTextIn, figure: FigureIn | undefined, w: TextWidth, columns?: readonly ColumnIn[], scale: 'each' | 'same' = 'each', fit: FigureFit = 'width'): DeckLayout {
  if (s.layout === 'cover') return planCover(s, w);
  const width = SLIDE_W - 2 * MARGIN_X;
  const top: TextBlock[] = [], bottom: Block[][] = [];
  let y = TOP;
  if (s.title) {
    const st = STYLE.title, lines = wrappedTitle(s.title, st.size, width, w, st.bold);
    top.push(textBlock('title', MARGIN_X, y, width, st.size, lines.map(t => [{text: t, bold: st.bold, color: st.color}])));
    y += lines.length * Math.round(st.size * LINE) + 6;
  }
  if (s.answer) {
    const st = STYLE.answer, lines = wrappedTitle(s.answer, st.size, width, w, st.bold);
    top.push(textBlock('answer', MARGIN_X, y, width, st.size, lines.map(t => [{text: t, bold: st.bold, color: st.color}])));
    y += lines.length * Math.round(st.size * LINE) + 4;
  }
  if (s.lead) {
    const st = STYLE.lead, lines = wrapped(s.lead, st.size, width, w, st.bold);
    top.push(textBlock('lead', MARGIN_X, y, width, st.size, lines.map(t => [{text: t, bold: false, color: st.color}])));
    y += lines.length * Math.round(st.size * LINE);
  }
  let low = sourceBlock(s, w, bottom);
  for (const c of [...(s.callouts ?? [])].reverse()) {
    const st = STYLE.callout, lines = calloutLines(c, width - 4 - 2 * st.padX, w);
    const h = lines.length * Math.round(st.size * LINE) + 2 * st.padY;
    low -= h;
    bottom.push([
      {kind: 'rect', name: 'callout box', x: MARGIN_X, y: low, w: width, h, fill: st.fill},
      {kind: 'rect', name: 'callout bar', x: MARGIN_X, y: low, w: 4, h, fill: st.bar},
      textBlock(c.label ? `callout: ${c.label}` : 'callout', MARGIN_X + 4, low, width - 4, st.size, lines, {x: st.padX, y: st.padY}),
    ]);
    low -= 10;
  }
  let place: FigurePlace | null = null, noRoom = false;
  if (columns?.length) {
    const roomTop = y + (s.title || s.lead || s.answer ? GAP : 0) + FIG_PAD, roomH = low - (bottom.length ? GAP - 10 : 0) - roomTop - FIG_PAD;
    if (s.grid) { const cells = planCells(columns, s.grid, roomTop, roomH, w, scale, maxScale(fit)); return {top, bottom, sourceError: null, sourceLines: 0, figure: null, noRoom: roomH < 48 || cells.short !== null, columns: cells.places, room: {w: width, h: roomH}, ...(roomH >= 48 && cells.short ? {gridError: cells.short} : {})}; }
    return {top, bottom, sourceError: null, sourceLines: 0, figure: null, noRoom: roomH < 48, columns: planColumns(columns, roomTop, roomH, w, scale, maxScale(fit)), room: {w: width, h: roomH}};
  }
  if (figure) {
    // FIG_PAD on each side: a figure's ink may reach a few px past its laid-out size (a shadow, a label's overhang)
    const roomTop = y + (s.title || s.lead || s.answer ? GAP : 0) + FIG_PAD, roomH = low - (bottom.length ? GAP - 10 : 0) - roomTop - FIG_PAD;
    // ADR 0147 D2: the inset (a margin with nothing in it) is left out of the width fitted, so the lines inside reach the room's edges;
    // centring the whole figure centres its lines as well
    const inset = figure.inset ?? 0, k = Math.min(width / contentWidth(figure.w, inset), roomH / figure.h, maxScale(fit));
    if (!(k > 0) || roomH < 48) noRoom = true;
    else {
      const fw = figure.w * k, fh = figure.h * k;
      place = {x: MARGIN_X + (width - fw) / 2, y: roomTop + (roomH - fh) / 2, w: fw, h: fh, k, ...(inset ? {inset: inset * k} : {})};
    }
  } else if (y > low + 10) noRoom = true;
  const roomTop = y + (s.title || s.lead || s.answer ? GAP : 0) + FIG_PAD, roomH = low - (bottom.length ? GAP - 10 : 0) - roomTop - FIG_PAD;
  return {top, bottom, sourceError: null, sourceLines: 0, figure: place, noRoom, columns: [], room: {w: width, h: roomH}};
}

/** The breadcrumb (ADR 0097 D5): small, muted, right-aligned, in the top margin above the heading, so the rest of the slide does not move. */
export const CRUMB = {size: 13, bold: false, color: '6B7280', y: 8, separator: ' › ', elided: '…'} as const;
/** The progress bar (ADR 0097 D6): along the top edge, the track and the part done. */
export const PROGRESS = {h: 4, track: 'E5E7EB', fill: '1F5FA8'} as const;

/** The breadcrumb's text: the names joined, the outer ones left out (an "…" first) until it fits the slide's width. */
export function crumbText(crumb: readonly string[], w: TextWidth, width = SLIDE_W - 2 * MARGIN_X, size: number = CRUMB.size): string {
  const fits = (t: string) => w(t, size, CRUMB.bold) <= width;
  for (let k = 0; k < crumb.length; k++) {
    const t = (k ? [CRUMB.elided, ...crumb.slice(k)] : crumb).join(CRUMB.separator);
    if (fits(t) || k === crumb.length - 1) return t;
  }
  return '';
}

function trailBlocks(trail: TrailIn, w: TextWidth): Block[] {
  const out: Block[] = [];
  const p = trail.progress;
  if (p && p.of > 0) {
    out.push({kind: 'rect', name: 'progress track', x: 0, y: 0, w: SLIDE_W, h: PROGRESS.h, fill: PROGRESS.track});
    out.push({kind: 'rect', name: 'progress', x: 0, y: 0, w: Math.round(SLIDE_W * Math.min(1, p.at / p.of) * 100) / 100, h: PROGRESS.h, fill: PROGRESS.fill});
  }
  const t = crumbText(trail.crumb, w);
  if (t) out.push({...textBlock('breadcrumb', MARGIN_X, CRUMB.y, SLIDE_W - 2 * MARGIN_X, CRUMB.size, [[{text: t, bold: CRUMB.bold, color: CRUMB.color}]]), align: 'right', wrap: 'none'});
  return out;
}

/** The page number (ADR 0111 D6): in the bottom margin, under the source, right-aligned as the breadcrumb is in the top one. */
export const PAGE_NUMBER = {size: 13, bold: false, color: '6B7280', y: SLIDE_H - 20} as const;
const pageBlock = (page: string): TextBlock =>
  ({...textBlock('page number', MARGIN_X, PAGE_NUMBER.y, SLIDE_W - 2 * MARGIN_X, PAGE_NUMBER.size, [[{text: page, bold: PAGE_NUMBER.bold, color: PAGE_NUMBER.color}]]), align: 'right', wrap: 'none', field: 'slidenum'});

/** The source line at the bottom, pushed to `bottom`; the y above it that the rest of the slide may reach. */
function sourceBlock(s: DeckTextIn, w: TextWidth, bottom: Block[][]): number {
  const width = SLIDE_W - 2 * MARGIN_X;
  let low = SLIDE_H - BOTTOM;
  if (s.source) {
    const st = STYLE.source, lines = wrapped(s.source, st.size, width, w, false), h = lines.length * Math.round(st.size * LINE);
    low -= h;
    bottom.push([{...textBlock('source', MARGIN_X, low, width, st.size, lines.map(t => [{text: t, bold: false, color: st.color}])), wrap: 'none'}]);
    low -= 10;
  }
  return low;
}

/**
 * A cover (ADR 0066 D4): the event, the title, the lead (the subtitle), a short rule, the date and the presenter, each centred, stacked and
 * set in the middle of the room above the source. `gap` is the room under each to the next one there is. The title is 56 px, else 48
 * (each when it takes two lines at most and the whole fits), else 40 (D5).
 */
export const COVER = {
  width: 1040,
  event: {size: 22, bold: true, color: '1F5FA8', gap: 16},
  title: {sizes: [56, 48, 40] as const, line: 1.2, bold: true, color: '1F2328', gap: 20},
  lead: {size: 26, bold: false, color: '5B6370', gap: 36},
  rule: {w: 80, h: 3, fill: '1F5FA8', gap: 28},
  date: {size: 20, bold: false, color: '3A4A5A', gap: 8},
  presenter: {size: 24, bold: true, color: '1F2328', gap: 0},
} as const;

function planCover(s: DeckTextIn, w: TextWidth): DeckLayout {
  const bottom: Block[][] = [], low = sourceBlock(s, w, bottom), x = (SLIDE_W - COVER.width) / 2, room = low - TOP;
  type Item = {name: string; h: number; gap: number; text?: {lines: string[]; size: number; pitch: number; bold: boolean; color: string}; rule?: true};
  const text = (name: string, value: string | undefined, st: {size: number; bold: boolean; color: string; gap: number}, pitch = Math.round(st.size * LINE)): Item[] => {
    if (!value) return [];
    const lines = (name === 'title' ? wrappedTitle : wrapped)(value, st.size, COVER.width, w, st.bold);
    return [{name, h: lines.length * pitch, gap: st.gap, text: {lines, size: st.size, pitch, bold: st.bold, color: st.color}}];
  };
  const stack = (size: number): Item[] => [
    ...text('event', s.event, COVER.event),
    ...text('title', s.title, {...COVER.title, size}, Math.round(size * COVER.title.line)),
    ...text('lead', s.lead, COVER.lead),
    ...(s.date || s.presenter ? [{name: 'rule', h: COVER.rule.h, gap: COVER.rule.gap, rule: true as const}] : []),
    ...text('date', s.date, COVER.date),
    ...text('presenter', s.presenter, COVER.presenter),
  ];
  const height = (items: Item[]) => items.reduce((n, it, k) => n + it.h + (k < items.length - 1 ? it.gap : 0), 0);
  const sizes = COVER.title.sizes, last = sizes[sizes.length - 1] ?? 40;
  let items = stack(last);
  for (const size of sizes) {
    const tried = stack(size), title = tried.find(it => it.name === 'title');
    if (size === last || ((title?.text?.lines.length ?? 0) <= 2 && height(tried) <= room)) { items = tried; break; }
  }
  const h = height(items);
  // a run with no place to break (a URL, a long name) stays one line: wider than the column, it would leave the slide (wrap="none" on the .pptx)
  const tooWide = items.some(it => it.text?.lines.some(l => w(l, it.text?.size ?? 0, it.text?.bold ?? false) > COVER.width + 0.5));
  let y = TOP + Math.max(0, (room - h) / 2);
  const top: Block[] = items.map(it => {
    const at = y;
    y += it.h + it.gap;
    if (it.rule || !it.text) return {kind: 'rect', name: 'cover rule', x: (SLIDE_W - COVER.rule.w) / 2, y: at, w: COVER.rule.w, h: COVER.rule.h, fill: COVER.rule.fill};
    const t = it.text;
    return {...textBlock(it.name, x, at, COVER.width, t.size, t.lines.map(l => [{text: l, bold: t.bold, color: t.color}])), pitch: t.pitch, align: 'center'};
  });
  return {top, bottom, sourceError: null, sourceLines: 0, figure: null, noRoom: h > room || tooWide, columns: [], room: {w: SLIDE_W - 2 * MARGIN_X, h: Math.max(0, room - h)}};
}

/** Track sizes: `room` less the gaps between `shares.length` tracks, shared by `shares`. */
const shareOut = (shares: readonly number[], room: number): number[] => {
  const total = shares.reduce((a, b) => a + b, 0), inner = room - COLUMN_GAP * (shares.length - 1);
  return shares.map(v => inner * v / total);
};
/** Where a span of tracks starts and how long it is, given the tracks' sizes. */
const span = (sizes: readonly number[], first: number, count: number): {at: number; size: number} => ({
  at: sizes.slice(0, first).reduce((a, b) => a + b + COLUMN_GAP, 0),
  size: sizes.slice(first, first + count).reduce((a, b) => a + b, 0) + COLUMN_GAP * (count - 1),
});

/** Each column's width in px: the row (the slide less its margins and the gaps) shared by the columns' `width`; with `grid` (ADR 0096 D1), each cell's width. */
export function columnWidths(columns: readonly {width?: number; cell?: CellPlace}[], grid?: GridIn): number[] {
  if (grid) { const cols = shareOut(grid.cols, SLIDE_W - 2 * MARGIN_X); return columns.map(c => c.cell ? span(cols, c.cell.col, c.cell.cs).size : 0); }
  const shares = columns.map(c => c.width ?? 1), total = shares.reduce((a, b) => a + b, 0);
  const inner = SLIDE_W - 2 * MARGIN_X - COLUMN_GAP * (columns.length - 1);
  return shares.map(share => inner * share / total);
}

/** The scale a column figure laid out at its column's width is drawn at: 14 px text comes out at 9 pt (ADR 0059). */
export const COLUMN_FIGURE_SCALE = 0.86;
/** The width a spec figure with no `width` of its own is laid out at in a column `px` wide (ADR 0059), within the spec's range. */
export const columnLayoutWidth = (px: number, range: {min: number; max: number}): number => Math.max(range.min, Math.min(range.max, Math.round(px / COLUMN_FIGURE_SCALE)));

/**
 * The scale of each column's (or cell's) figure in its room (`rooms[j]`): as large as it fits up to `cap`, its inset (ADR 0147 D2) left out
 * of its width; with `same` (columnScale 'same'), every figure at the least of them. Undefined where there is no figure or room. ADR 0147 D7
 * (stretchColumns) picks a 'full' slide's column figures' scales again from their own, and lays them out so these come out as picked.
 */
export function columnScales(figures: readonly (FigureIn | undefined)[], rooms: readonly ({w: number; h: number} | null | undefined)[], cap: number, same: boolean): (number | undefined)[] {
  const ks = figures.map((f, j) => { const r = rooms[j]; return f && r ? Math.min(r.w / contentWidth(f.w, f.inset ?? 0), r.h / f.h, cap) : undefined; });
  const least = Math.min(...ks.filter((k): k is number => k !== undefined));
  return same ? ks.map(k => k === undefined ? k : least) : ks;
}

/** A column's figure at scale `k`, at the top of its content and centred across it (its lines centred too, the inset being on both sides). */
const columnFigure = (f: FigureIn, x: number, width: number, top: number, k: number): FigurePlace => {
  const fw = f.w * k, inset = f.inset ?? 0;
  return {x: x + (width - fw) / 2, y: top, w: fw, h: f.h * k, k, ...(inset ? {inset: inset * k} : {})};
};

/** The columns side by side in the room (top, height) the slide's text leaves. */
function planColumns(columns: readonly ColumnIn[], top: number, height: number, w: TextWidth, scale: 'each' | 'same', cap: number): ColumnPlace[] {
  const widths = columnWidths(columns);
  let x = MARGIN_X;
  const cols = columns.map((c, j) => {
    const width = widths[j] ?? 0, at = x;
    x += width + COLUMN_GAP;
    const lines = c.caption ? wrapped(c.caption, CAPTION.size, width, w, CAPTION.bold) : [];
    return {c, x: at, width, caption: lines.length ? textBlock('column caption', at, top, width, CAPTION.size, lines.map(t => [{text: t, bold: true, color: CAPTION.color}])) : null};
  });
  // the contents start on one line across the columns (under the tallest caption), so a figure is compared with its neighbour from the top
  const captionH = Math.max(0, ...cols.map(k => k.caption ? k.caption.lines.length * k.caption.pitch + 6 : 0));
  const contentTop = top + captionH, contentH = height - captionH;
  const ks = columnScales(cols.map(k => k.c.figure), cols.map(k => ({w: k.width, h: contentH})), cap, scale === 'same');
  return cols.map((k, j): ColumnPlace => {
    if (k.c.figure) {
      const kk = ks[j] ?? 0;
      if (!(kk > 0) || contentH < 48) return {x: k.x, width: k.width, caption: k.caption, figure: null, text: [], noRoom: true, box: {w: k.width, h: contentH}};
      return {x: k.x, width: k.width, caption: k.caption, figure: columnFigure(k.c.figure, k.x, k.width, contentTop, kk), text: [], noRoom: false, box: {w: k.width, h: contentH}};
    }
    const body = columnBody(k.c, k.x, contentTop, k.width, w);
    return {x: k.x, width: k.width, caption: k.caption, figure: null, text: body.blocks, ...roomOf(body, contentTop + contentH), box: {w: k.width, h: contentH}};
  });
}

/** A column's (or cell's) text from `top`: a paragraph a line of the input; a bullet's following lines hang under its text, not under the bullet. `bottom`: where the last line ends. */
function columnText(text: string, x: number, top: number, width: number, w: TextWidth): {blocks: TextBlock[]; bottom: number} {
  const st = STYLE.lead, pitch = Math.round(st.size * LINE), blocks: TextBlock[] = [];
  let yy = top;
  for (const para of text.split(/\r\n|\r|\n/)) {
    if (!para.trim()) { yy += Math.round(pitch / 2); continue; }
    const bullet = BULLET.exec(para), body = bullet ? para.slice(bullet[0].length).trimStart() : para;
    const indent = bullet ? w('・', st.size, false) : 0;
    const lines = wrapped(body, st.size, width - indent, w, false);
    if (bullet) blocks.push(textBlock('column bullet', x, yy, indent, st.size, [[{text: '・', bold: false, color: '1F2328'}]]));
    blocks.push(textBlock('column text', x + indent, yy, width - indent, st.size, lines.map(t => [{text: t, bold: false, color: '1F2328'}])));
    yy += lines.length * pitch + 4;
  }
  return {blocks, bottom: yy - 4};
}

/** A column's text, or its list (ADR 0127) where it has one: its blocks from `top`, where they end, (a list) where each item ends, and its first item with a word wider than the column. */
function columnBody(c: ColumnIn, x: number, top: number, width: number, w: TextWidth): {blocks: Block[]; bottom: number; ends?: number[]; wide?: number} {
  return c.list ? columnList(c.list, c.numbered === true, x, top, width, w) : columnText(c.text ?? '', x, top, width, w);
}

/** Whether a column's body runs past `limit` or has a word wider than the column (ADR 0127 D5), and which item of its list, as the fields of a ColumnPlace. */
const roomOf = (body: {bottom: number; ends?: number[]; wide?: number}, limit: number): {noRoom: boolean; noRoomItem?: number} => {
  const k = body.wide ?? body.ends?.findIndex(e => e > limit) ?? -1;
  return {noRoom: body.bottom > limit || body.wide !== undefined, ...(k >= 0 ? {noRoomItem: k} : {})};
};

/** How a list is drawn (ADR 0127 D3), px and RRGGBB: the sizes of the slide's text, the band of the callouts, and the frames of a flow and of chips. */
export const LIST_STYLE = {
  plain: {size: 19, bold: false, color: '1F2328'},
  head: {size: 19, bold: true, color: '1F2328'},
  text: {size: 16, bold: false, color: '5B6370'},
  number: {size: 19, bold: true, color: '1F5FA8', gap: 10},
  sub: {size: 16, bold: false, color: '1F2328', dash: '5B6370'},
  band: {size: 19, bold: true, color: '1A2A3A', fill: STYLE.callout.fill, bar: STYLE.callout.bar, barW: 4, padX: 16, padY: 8},
  /** A large number, its unit (on the number's baseline: 0.8 of a line down, as lib/pptx/shapes.ts reads a line), tiles side by side. */
  stat: {size: 40, bold: true, color: '1F5FA8', unit: 19, unitGap: 4, baseline: 0.8, tileGap: 16, perRow: 4},
  when: {size: 19, bold: true, color: '1F5FA8', gap: 12},
  /** The head over a flow or chips. */
  label: {size: 16, bold: true, color: '1F2328', gap: 4},
  /** A step of a flow and a chip: a word in a rounded frame. */
  box: {size: 16, bold: false, color: '1F2328', padX: 10, padY: 4, stroke: 'C9D3DF'},
  flow: {fill: 'EEF4FB', radius: 6, arrow: {size: 19, bold: true, color: '1F5FA8'}, arrowGap: 6, lineGap: 6},
  chips: {fill: 'F3F6FA', gap: 8},
  /** Between items; between two string items, as between the paragraphs of a text; where the kind changes (a row, then numbers). */
  gap: 10, stringGap: 4, kindGap: 16,
} as const;

/**
 * A list (ADR 0127 D3) from `top`: each row its bullet (or number), its bold head and its smaller text under it, or a band as wide as its
 * text (the emphasised row); sub-items under a row, indented one character; numbers written one after another as tiles side by side; dated
 * events with their dates in one column; a flow's steps and chips in rounded frames, broken onto more lines where the column ends. Every
 * item is placed, fit or not (deckTexts records them all). `wide`: the first item with a word (a number, a date, a step, a chip) wider than the column.
 */
function columnList(list: readonly ListItem[], numbered: boolean, x: number, top: number, width: number, w: TextWidth): {blocks: Block[]; bottom: number; ends: number[]; wide?: number} {
  const L = LIST_STYLE, blocks: Block[] = [], ends: number[] = [];
  let wide: number | undefined;
  const tooWide = (k: number, need: number, room: number) => { if (need > room + 0.5 && wide === undefined) wide = k; };
  const run = (text: string, st: {bold: boolean; color: string}): Run => ({text, bold: st.bold, color: st.color});
  /** Lines of `text` in a box at (bx, y) `bw` wide in style `st`; the y under it. */
  const put = (name: string, text: string, st: {size: number; bold: boolean; color: string}, bx: number, y: number, bw: number): number => {
    const lines = wrapped(text, st.size, bw, w, st.bold), b = textBlock(name, bx, y, bw, st.size, lines.map(t => [run(t, st)]));
    blocks.push(b);
    return y + lines.length * b.pitch;
  };
  /** One word at (bx, y) in a box as wide as it (wrap "none": a wider font in PowerPoint does not break it onto a second line). */
  const word = (name: string, text: string, st: {size: number; bold: boolean; color: string}, bx: number, y: number, inset = {x: 0, y: 0}): TextBlock =>
    ({...textBlock(name, bx, y, w(text, st.size, st.bold) + 2 * inset.x, st.size, [[run(text, st)]], inset), wrap: 'none'});
  let count = 0;
  const numbers = list.map(it => isNumbered(it) ? ++count : 0);
  const markW = numbered ? Math.max(0, ...numbers.filter(n => n > 0).map(n => w(String(n), L.number.size, L.number.bold))) + L.number.gap : w('・', L.plain.size, false);
  /** A row's sub-items under `y`, one character in from `left`; the y under them. */
  const subs = (items: readonly string[] | undefined, left: number, y: number): number => {
    if (!items?.length) return y;
    const st = L.sub, dash = w('–', st.size, false) + 4, sx = left + st.size;
    let yy = y + 2;
    for (const s of items) {
      blocks.push(textBlock('list sub bullet', sx, yy, dash, st.size, [[{text: '–', bold: false, color: st.dash}]]));
      yy = put('list sub', bare(s), st, sx + dash, yy, x + width - sx - dash);
    }
    return yy;
  };
  /** Words in rounded frames from (x, y), side by side, onto the next line where the column ends; `between` draws what goes between two (a flow's arrow). The y under the last line. */
  // `tail`: the room kept after every word but the last (a flow's arrow, which ends a line and never starts one)
  const frames = (k: number, words: readonly string[], name: string, fill: string, radius: (h: number) => number, y: number, between?: (cx: number, yy: number) => number, tail = 0): number => {
    const st = L.box, h = Math.round(st.size * LINE) + 2 * st.padY, right = x + width;
    let cx = x, yy = y;
    words.forEach((t, i) => {
      const bw = w(t, st.size, st.bold) + 2 * st.padX, need = bw + (i < words.length - 1 ? tail : 0);
      tooWide(k, need, width);
      if (i && between) cx = between(cx, yy);
      else if (i) cx += L.chips.gap;
      if (i && cx + need > right + 0.5) { cx = x; yy += h + (between ? L.flow.lineGap : L.chips.gap); }
      blocks.push({kind: 'rect', name, x: cx, y: yy, w: bw, h, fill, radius: radius(h), stroke: st.stroke}, word(`${name} text`, t, st, cx, yy, {x: st.padX, y: st.padY}));
      cx += bw;
    });
    return yy + h;
  };
  const labelled = (head: string | undefined, y: number): number => head ? put('list head', head, L.label, x, y, width) + L.label.gap : y;
  let y = top;
  list.forEach((it, k) => {
    const kind = kindOf(it), prev = k ? list[k - 1] : undefined;
    if (prev !== undefined) y += kindOf(prev) !== kind ? L.kindGap : typeof it === 'string' && typeof prev === 'string' ? L.stringGap : kind === 'stat' ? 0 : L.gap;
    if (typeof it === 'object' && 'stat' in it) {
      // numbers one after another are tiles of one row (up to perRow), the row as tall as its tallest tile: each is placed with the first of its row
      let first = k;
      while (first > 0 && kindOf(list[first - 1] as ListItem) === 'stat') first--;
      let last = k;
      while (last + 1 < list.length && kindOf(list[last + 1] as ListItem) === 'stat') last++;
      // as many tiles to a row (up to perRow) as let every number of the run and its unit fit its tile
      const st = L.stat, run = list.slice(first, last + 1) as ListStat[];
      const need = Math.max(...run.map(t => w(t.stat, st.size, st.bold) + (t.unit ? st.unitGap + w(t.unit, st.unit, st.bold) : 0)));
      const tilesOf = (n: number) => (width - st.tileGap * (n - 1)) / n;
      let perRow = Math.min(st.perRow, run.length);
      while (perRow > 1 && tilesOf(perRow) < need) perRow--;
      if ((k - first) % perRow !== 0) return;
      const tileW = tilesOf(perRow);
      const row = list.slice(k, Math.min(last + 1, k + perRow)) as ListStat[];
      if (k > first) y += L.gap;
      const bottoms = row.map((t, j) => {
        const tx = x + j * (tileW + st.tileGap), num = word('list stat', t.stat, st, tx, y), numW = num.width;
        blocks.push(num);
        const unitW = t.unit ? w(t.unit, st.unit, st.bold) : 0;
        if (t.unit) blocks.push(word('list unit', t.unit, {size: st.unit, bold: st.bold, color: st.color}, tx + numW + st.unitGap, y + st.baseline * (num.pitch - Math.round(st.unit * LINE))));
        tooWide(k + j, numW + (t.unit ? st.unitGap + unitW : 0), tileW);
        return t.text ? put('list text', t.text, L.text, tx, y + num.pitch, tileW) : y + num.pitch;
      });
      y = Math.max(...bottoms);
      for (const _ of row) ends.push(y);
      return;
    }
    if (typeof it === 'object' && 'when' in it) {
      // the dates of events written one after another in one column, as wide as the widest of them
      let first = k, last = k;
      while (first > 0 && kindOf(list[first - 1] as ListItem) === 'when') first--;
      while (last + 1 < list.length && kindOf(list[last + 1] as ListItem) === 'when') last++;
      const st = L.when, whenW = Math.max(...(list.slice(first, last + 1) as ListWhen[]).map(t => w(t.when, st.size, st.bold)));
      // the date, the gap and at least one character of what is beside it
      tooWide(k, w(it.when, st.size, st.bold) + st.gap + w('あ', L.head.size, L.head.bold), width);
      const when = word('list when', it.when, st, x, y), bx = x + whenW + st.gap, bw = width - whenW - st.gap;
      blocks.push(when);
      let yy = y;
      if (it.head) yy = put('list head', it.head, L.head, bx, yy, bw);
      if (it.text) yy = put('list text', it.text, it.head ? L.text : L.plain, bx, yy, bw);
      y = Math.max(yy, y + when.pitch);
      ends.push(y);
      return;
    }
    if (typeof it === 'object' && 'flow' in it) {
      const a = L.flow.arrow, arrowW = w('→', a.size, a.bold), boxH = Math.round(L.box.size * LINE) + 2 * L.box.padY;
      y = frames(k, it.flow, 'list flow', L.flow.fill, () => L.flow.radius, labelled(it.head, y), (cx, yy) => {
        blocks.push(word('list arrow', '→', a, cx + L.flow.arrowGap, yy + (boxH - Math.round(a.size * LINE)) / 2));
        return cx + 2 * L.flow.arrowGap + arrowW;
      }, L.flow.arrowGap + arrowW);
      ends.push(y);
      return;
    }
    if (typeof it === 'object' && 'chips' in it) {
      y = frames(k, it.chips, 'list chip', L.chips.fill, h => h / 2, labelled(it.head, y));
      ends.push(y);
      return;
    }
    if (isEmphasis(it)) {
      const st = L.band, inner = width - st.barW - 2 * st.padX;
      const lines = [it.head, it.text].flatMap(t => t ? wrapped(t, st.size, inner, w, true) : []);
      // as wide as its text when each part is one line (wrap "none": a wider font in PowerPoint does not break it out of the band)
      const fitted = lines.length === [it.head, it.text].filter(Boolean).length;
      const bandW = fitted ? Math.min(width, st.barW + 2 * st.padX + Math.ceil(Math.max(0, ...lines.map(l => w(l, st.size, true))))) : width;
      const t = textBlock('list text', x + st.barW, y, bandW - st.barW, st.size, lines.map(l => [run(l, st)]), {x: st.padX, y: st.padY});
      const h = lines.length * t.pitch + 2 * st.padY;
      blocks.push({kind: 'rect', name: 'list band', x, y, w: bandW, h, fill: st.fill}, {kind: 'rect', name: 'list bar', x, y, w: st.barW, h, fill: st.bar}, fitted ? {...t, wrap: 'none'} : t);
      y = subs(it.sub, x, y + h);
      ends.push(y);
      return;
    }
    const n = numbers[k] ?? 0;
    blocks.push(numbered
      ? {...textBlock('list number', x, y, markW, L.number.size, [[run(String(n), L.number)]]), wrap: 'none'}
      : textBlock('list bullet', x, y, markW, L.plain.size, [[run('・', L.plain)]]));
    const bx = x + markW, bw = width - markW;
    if (typeof it === 'string') y = put('list text', bare(it), L.plain, bx, y, bw);
    else {
      const r = it as ListRow;
      if (r.head) y = put('list head', r.head, L.head, bx, y, bw);
      if (r.text) y = put('list text', r.text, r.head ? L.text : L.plain, bx, y, bw);
      y = subs(r.sub, bx, y);
    }
    ends.push(y);
  });
  return {blocks, bottom: ends.at(-1) ?? top, ends, ...(wide === undefined ? {} : {wide})};
}

/** A caption over a cell or column `width` wide at (x, top), and the height it takes (with the space under it). */
function captionBlock(caption: string | undefined, x: number, top: number, width: number, w: TextWidth): {block: TextBlock | null; h: number} {
  const lines = caption ? wrapped(caption, CAPTION.size, width, w, CAPTION.bold) : [];
  if (!lines.length) return {block: null, h: 0};
  const block = textBlock('column caption', x, top, width, CAPTION.size, lines.map(t => [{text: t, bold: true, color: CAPTION.color}]));
  return {block, h: lines.length * block.pitch + 6};
}

/**
 * The cells of a slide's areas (ADR 0096 D1) in the room (top, height) the slide's text leaves: the column tracks share the width, an 'auto'
 * row is as tall as the tallest text (with its caption) of the cells in that row alone, and the other rows share what is left. Each cell is a
 * column of its own rectangle: its caption at its top, its figure fitted under it (at the top, centred across), or its text. `short`: what is
 * wrong when the 'auto' rows leave the other rows under 48px, or (every row 'auto') their text runs past the room and no row whose tallest cell
 * is a list can give up the height (then that list says which item does not fit, ADR 0127 D5); null when it fits.
 */
function planCells(columns: readonly ColumnIn[], grid: GridIn, top: number, height: number, w: TextWidth, scale: 'each' | 'same', cap: number): {places: ColumnPlace[]; short: string | null} {
  const colW = shareOut(grid.cols, SLIDE_W - 2 * MARGIN_X);
  const widthOf = (c: ColumnIn) => c.cell ? span(colW, c.cell.col, c.cell.cs).size : 0;
  const textH = (c: ColumnIn) => captionBlock(c.caption, 0, 0, widthOf(c), w).h + Math.max(0, columnBody(c, 0, 0, widthOf(c), w).bottom);
  const autoH = grid.rows.map((r, row) => r !== 'auto' ? 0 : Math.max(0, ...columns.filter(c => (c.text !== undefined || c.list !== undefined) && c.cell?.row === row && c.cell.rs === 1).map(textH)));
  const shares = grid.rows.map(r => r === 'auto' ? 0 : r), total = shares.reduce((a, b) => a + b, 0);
  const left = height - COLUMN_GAP * (grid.rows.length - 1) - autoH.reduce((a, b) => a + b, 0);
  const rowH = grid.rows.map((r, row) => r === 'auto' ? autoH[row] ?? 0 : total > 0 ? Math.max(0, left) * r / total : 0);
  const autoTotal = Math.round(autoH.reduce((a, b) => a + b, 0));
  // every row 'auto' and too tall: when the tallest cell of the last row that can give up the height is a list, that row gives it up, so the
  // list says which of its items does not fit (ADR 0127 D5) in place of the rows the author did not write
  const tallest = (row: number) => columns.filter(c => (c.text !== undefined || c.list !== undefined) && c.cell?.row === row && c.cell.rs === 1).reduce<ColumnIn | undefined>((t, c) => t && textH(t) >= textH(c) ? t : c, undefined);
  const giver = total === 0 && left < -0.5 ? grid.rows.findLastIndex((_, row) => tallest(row)?.list !== undefined && (autoH[row] ?? 0) + left >= 0) : -1;
  if (giver >= 0) rowH[giver] = (rowH[giver] ?? 0) + left;
  const short = total > 0
    ? left < 48 ? `the text of the "auto" rows takes ${autoTotal}px, which leaves the other rows ${Math.max(0, Math.round(left))}px (under 48px): shorten that text, give those rows a share (a number), or split the slide` : null
    : left < -0.5 && giver < 0 ? `the text of the cells needs ${Math.ceil(-left)}px more height than the heading, lead, callouts and source leave: shorten it, or split the slide` : null;
  const cells = columns.map(c => {
    const p = c.cell ?? {col: 0, row: 0, cs: 1, rs: 1}, x = MARGIN_X + span(colW, p.col, p.cs).at, y = top + span(rowH, p.row, p.rs).at;
    const width = span(colW, p.col, p.cs).size, h = span(rowH, p.row, p.rs).size, cap0 = captionBlock(c.caption, x, y, width, w);
    return {c, x, y, width, h, caption: cap0.block, contentTop: y + cap0.h, contentH: h - cap0.h};
  });
  const ks = columnScales(cells.map(k => k.c.figure), cells.map(k => ({w: k.width, h: k.contentH})), cap, scale === 'same');
  const places = cells.map((k, j): ColumnPlace => {
    if (k.c.figure) {
      const kk = ks[j] ?? 0;
      if (!(kk > 0) || k.contentH < 48) return {x: k.x, width: k.width, caption: k.caption, figure: null, text: [], noRoom: true, box: {w: k.width, h: Math.max(0, k.contentH)}};
      return {x: k.x, width: k.width, caption: k.caption, figure: columnFigure(k.c.figure, k.x, k.width, k.contentTop, kk), text: [], noRoom: false, box: {w: k.width, h: k.contentH}};
    }
    const body = columnBody(k.c, k.x, k.contentTop, k.width, w);
    return {x: k.x, width: k.width, caption: k.caption, figure: null, text: body.blocks, ...roomOf(body, k.contentTop + k.contentH + 0.5), box: {w: k.width, h: Math.max(0, k.contentH)}};
  });
  return {places, short};
}

/** Every text of the slide that is measured, at its size and weight: for a shell that measures in a batch first. */
export function deckTexts(s: DeckTextIn & {columns?: readonly {caption?: string; text?: string; list?: readonly ListItem[]; numbered?: boolean}[]}): {text: string; size: number; bold: boolean}[] {
  if (s.layout === 'cover') {
    const C = COVER, at = (t: string | undefined, st: {size: number; bold: boolean}) => t ? [{text: t, size: st.size, bold: st.bold}] : [];
    return [
      ...at(s.event, C.event),
      ...(s.title ? C.title.sizes.map(size => ({text: s.title as string, size, bold: C.title.bold})) : []),
      ...at(s.lead, C.lead), ...at(s.date, C.date), ...at(s.presenter, C.presenter),
      ...(s.source ? [{text: s.source, size: STYLE.source.size, bold: false}] : []),
    ];
  }
  return [
    ...(s.columns ?? []).flatMap(c => [
      ...(c.caption ? [{text: c.caption, size: CAPTION.size, bold: CAPTION.bold}] : []),
      ...(c.list ? listTexts(c.list, c.numbered === true) : c.text ? [{text: c.text.replace(/\r\n|\r|\n/g, ' '), size: STYLE.lead.size, bold: false}, {text: '・', size: STYLE.lead.size, bold: false}] : []),
    ]),
    ...(s.title ? [{text: s.title, size: STYLE.title.size, bold: STYLE.title.bold}] : []),
    ...(s.answer ? [{text: s.answer, size: STYLE.answer.size, bold: STYLE.answer.bold}] : []),
    ...(s.lead ? [{text: s.lead, size: STYLE.lead.size, bold: false}] : []),
    ...(s.source ? [{text: s.source, size: STYLE.source.size, bold: false}] : []),
    ...(s.callouts ?? []).map(c => ({text: calloutLabel(c.label) + c.text, size: STYLE.callout.size, bold: true})),
    // the breadcrumb, whole and with its outer names left out (crumbText), every variant measured (ADR 0097 D5)
    ...(s.trail?.crumb ?? []).map((_, k, crumb) => ({text: (k ? [CRUMB.elided, ...crumb.slice(k)] : crumb).join(CRUMB.separator), size: CRUMB.size, bold: CRUMB.bold})),
    ...(s.page ? [{text: s.page, size: PAGE_NUMBER.size, bold: PAGE_NUMBER.bold}] : []),
  ];
}

/** Every text a list's layout measures (ADR 0127 D4): the list laid out once across the slide, each width it asks for recorded. */
function listTexts(list: readonly ListItem[], numbered: boolean): {text: string; size: number; bold: boolean}[] {
  const asked: {text: string; size: number; bold: boolean}[] = [];
  // each character too: a word wider than a narrow tile or column is broken character by character, at widths this full-width run never asks
  columnList(list, numbered, 0, 0, SLIDE_W - 2 * MARGIN_X, (text, size, bold) => { asked.push({text, size, bold}, ...[...new Set(text)].map(c => ({text: c, size, bold}))); return [...text].length * size; });
  return asked;
}

/** Why a slide could not be made, for a slide with or without a figure, or a cover (ADR 0066). */
export const roomMessage = (hasFigure: boolean, cover = false): string => cover
  ? 'the cover\'s text does not fit the slide (too many lines, or a line too long to break): shorten the title, lead, event, presenter or source'
  : hasFigure
  ? 'the heading, lead, callouts and source leave no room for the figure: shorten them, or put the figure on a slide of its own'
  : 'the heading and lead run into the callouts and source: shorten them, or split the slide';

/** The part types (`parts[].type`) of a deck figure's spec; empty for a file name, a non-spec value or a spec without parts. */
export function figurePartTypes(spec: unknown): string[] {
  const parts = typeof spec === 'object' && spec !== null && !Array.isArray(spec) ? (spec as {parts?: unknown}).parts : undefined;
  if (!Array.isArray(parts)) return [];
  return parts.flatMap((p: unknown) => {
    const kind = typeof p === 'object' && p !== null ? (p as {type?: unknown})['type'] : undefined;
    return typeof kind === 'string' ? [kind] : [];
  });
}

/** Parts whose height is set by their own geometry (circles with a fixed radius): fewer items do not make their text larger (ADR 0085). */
const FIXED_HEIGHT_PARTS: ReadonlySet<string> = new Set(['concentric', 'venn', 'cycle']);

/** What to do about a figure whose text is small, by what makes it small (ADR 0085 D1). */
function smallFigureAdvice(parts: readonly string[], column: boolean): string {
  const fixed = parts.filter(t => FIXED_HEIGHT_PARTS.has(t)), others = parts.length - fixed.length;
  const height = column ? 'give the figure more height (fewer callouts)' : 'give the figure more height (fewer callouts, or put it in a column beside the text)';
  const items = 'cut items, or split the figure over two slides';
  if (!parts.length) return 'give the figure more room, cut items, or split it over two slides';
  if (!others) return height;
  return fixed.length ? `${height}; for the other parts, ${items}` : items;
}

/**
 * A warning for a slide whose figure's smallest text is under MIN_TEXT_PT, or (ADR 0085 D1) under MIN_FIGURE_TEXT_PX on the slide, or null.
 * `parts`: the part types of the figure, to say what helps.
 */
export function smallTextWarning(p: {scale: number | null; minTextPt: number | null; sourceLines?: number; parts?: readonly string[]; /** The figure is in a column of its slide. */ column?: boolean; /** The slide's columnScale is 'same': the column with the least room sets every figure's scale. */ same?: boolean; /** ADR 0102: the smallest text itself, to say where it is. */ minText?: string}): string | null {
  if (p.minTextPt === null || p.scale === null) return null;
  const how = p.scale < 1 ? `scaled to ${Math.round(p.scale * 100)}% to fit the slide, its` : 'its';
  const where = p.minText ? `, in 「${clipText(p.minText, 30)}」` : '';
  // with columnScale 'same' this figure's room may not be what sets its scale: say so, or the fix points at the wrong column
  const same = p.same ? ' (columnScale "same": every column\'s figure is drawn at the scale of the one with the least room, so make that one smaller or give it more room, or use columnScale "each")' : '';
  if (p.minTextPt < MIN_TEXT_PT) {
    const fix = (p.sourceLines ?? 0) > 4 ? 'split the figure, move text off the slide, or move part of the source to the notes' : 'split the figure, or move text off the slide';
    return `${how} smallest text is ${p.minTextPt.toFixed(1)}pt (under ${MIN_TEXT_PT}pt)${where}; ${howMuch(p.minTextPt, MIN_TEXT_PT, 'pt')}${same}: ${fix}`;
  }
  const px = p.minTextPt * 96 / 72;
  if (px >= MIN_FIGURE_TEXT_PX - 0.02) return null;
  const scaled = p.scale < 1 ? `, scaled to ${Math.round(p.scale * 100)}% to fit the slide` : '';
  return `figure text is ~${px.toFixed(1)}px on the slide (under ${MIN_FIGURE_TEXT_PX}px, the figure's text size at scale 1)${scaled}${where}; ${howMuch(px, MIN_FIGURE_TEXT_PX, 'px')}${same}: ${smallFigureAdvice(p.parts ?? [], p.column === true)}`;
}

const clipText = (t: string, n: number): string => [...t].length <= n ? t : `${[...t].slice(0, n - 1).join('')}…`;

/**
 * How much the figure would have to change for its smallest text to reach `goal` (ADR 0102): the text grows with the figure's scale, and the
 * scale with the room over the figure's laid-out size, so the figure has to be drawn goal / now times larger: its laid-out width or height
 * (the one that limits it) that much smaller, or its room that much larger.
 */
export function howMuch(now: number, goal: number, unit: 'pt' | 'px'): string {
  // 1e-9 off: (1 - 8.1 / 9) * 100 is 10.000000000000009 in floating point, which is 10 %, not 11 %
  const larger = Math.ceil((goal / now - 1) * 100 - 1e-9), smaller = Math.ceil((1 - now / goal) * 100 - 1e-9);
  return `to reach ${goal}${unit} it has to be drawn ${larger}% larger (the figure about ${smaller}% narrower or shorter, whichever limits it, or ${larger}% more room for it)`;
}

/** The layout widths 'fill' tries (ADR 0060): the document's 940 and narrower, each about 12 % less, down to the spec's 320. */
export const FILL_WIDTHS: readonly number[] = [827, 728, 640, 563, 496, 436, 384, 338];

/** The widest a spec's own `width` goes (ADR 0059): the document's text column. A wider layout is only the deck's choice (`wideWidths`). */
export const DOC_LAYOUT_WIDTH = 940;
/**
 * The layout widths wider than the document's 940 that 'fill' may try in a room `boxW` wide (B6): the same step (about 12 %) up, and the room's own
 * width, never past it (a layout wider than its room is drawn smaller than 1:1, so its text shrinks). Empty when the room is no wider than 940.
 */
export function wideWidths(boxW: number): number[] {
  const hi = Math.floor(boxW);
  return [Math.round(DOC_LAYOUT_WIDTH / 0.89), hi].filter((w, i, all) => w > DOC_LAYOUT_WIDTH && w <= hi && all.indexOf(w) === i);
}

/** The diagram laid out at `width` (past the spec's own 940: a deck's wide room), its doc-width threshold raised with it; as it is when there is none. */
export function widenDiagram<D extends {width: number; maxWidth?: number}>(d: D, width?: number): D {
  if (width !== undefined) Object.assign(d, {width, maxWidth: Math.max(width, d.maxWidth ?? 0)});
  return d;
}

/** A figure laid out at one width: its size, and the checks it raised (rule ids such as text-mid-word-break), or why it could not be. */
export type Drawn<T> = {ok: true; w: number; h: number; value: T; flags: readonly string[]} | {ok: false; why: string};

/** The rule ids of a verdict's findings (`[rule-id] …`). */
export const ruleIds = (findings: readonly string[]): string[] => [...new Set(findings.map(f => /\[([a-z0-9-]+)\]/.exec(f)?.[1] ?? f))];
/** What a 'fill' search compares (ADR 0060): the rule ids of the warnings and problems, then the flags findings carry (ADR 0137 D7: a terminal's wrapped command, which is info). */
export const fillFlags = (v: Pick<Verdict, 'warnings' | 'problems' | 'findings'>): string[] => [...ruleIds([...v.warnings, ...v.problems]), ...v.findings.flatMap(f => f.data?.flag ?? [])];
export interface FillResult<T> {ok: true; value: T; /** The layout width chosen (past 940 only for a wide room), or null for the figure as it is (940). */ width: number | null; k: number; tried: number; /** Why the first narrower width that failed failed. */ narrower: {width: number; why: string} | null}

type DrawnOk<T> = Extract<Drawn<T>, {ok: true}>;

/**
 * The wider side of 'fill' (B6, ADR 0106 D2): the widths of `wideWidths` past `from` (the figure as it is, when it was drawn), then, when
 * one of them is held back by its height and a wider one by its width, the widths between bisected (at most 4 more, until they are
 * within 1 %), since the figure is largest where it fills both. A width that cannot be laid out, or that raises a check the figure as
 * it is (else the first width drawn) does not, is passed over and the search goes on: a figure's height is a step function of its
 * width, and a check can come at one width only. The width found that draws the figure largest.
 */
async function wideSearch<T>(box: {w: number; h: number}, cap: number, from: DrawnOk<T> | null, draw: (width: number) => Promise<Drawn<T>>, tried: () => void, baseline?: readonly string[], inset = 0): Promise<{width: number; d: DrawnOk<T>; k: number} | null> {
  const scale = (d: {w: number; h: number}) => Math.min(box.w / d.w, box.h / d.h, cap);
  const heightBound = (d: {w: number; h: number}) => box.h / d.h <= box.w / d.w;
  let base: readonly string[] | null = baseline ?? from?.flags ?? null, found: {width: number; d: DrawnOk<T>; k: number} | null = null;
  // the bracket is of wide widths only (D2): the widths between 940 and the first wide one are not tried
  let lo: number | null = null, hi: number | null = null;
  const at = async (width: number): Promise<DrawnOk<T> | null> => {
    const d = await draw(width);
    tried();
    if (!d.ok) return null;
    if (base === null) base = d.flags;
    else if (d.flags.some(f => !base?.includes(f))) return null;
    const k = scale(d);
    // the largest here; whether it is worth taking (1 % larger than the figure as it is) is for the caller to say
    if (!found || k > found.k) found = {width, d, k};
    return d;
  };
  for (const width of wideWidths(box.w)) {
    if (from && width <= from.w + 2 * inset) continue;
    const d = await at(width);
    if (!d) continue;
    if (scale(d) >= cap) return found;
    if (heightBound(d)) lo = width;
    else { hi = width; break; }
  }
  for (let n = 0; lo !== null && hi !== null && n < 4 && (hi - lo) / lo >= 0.01; n++) {
    const mid = Math.round((lo + hi) / 2);
    if (mid <= lo || mid >= hi) break;
    const d = await at(mid);
    if (d && scale(d) >= cap) break;
    // a width passed over says nothing of which side the best is on: go on from the wider side of it
    if (!d || heightBound(d)) lo = mid; else hi = mid;
  }
  return found;
}

/**
 * The layout width that draws a figure largest in `box` (ADR 0060): the figure as it is first, then narrower widths while it is the width
 * that holds it back (a narrower figure is taller, so once the height holds it back, narrower only makes it smaller), or wider ones while
 * its height does (`wideSearch`, ADR 0106 D2). On the narrower side a width that cannot be laid out ends the search, and so does one that
 * raises a check the figure as it is does not (a narrower box breaking a word in the middle, text crowding: a larger figure that reads worse
 * is not wanted). The scale is min(box width / figure width, box height / figure height, cap); another width is taken only when it draws
 * the figure at least 1 % larger. `baseline`: the checks a width may raise without being passed over, in place of the figure as it is
 * (ADR 0106 D5: those of the figure drawn at its own width). In simplified edge layouts (ADR 0094 A3-2),
 * acceptDefault stops after a successful first drawing, still trying wider widths on failure. `inset` (ADR 0147 D2): `draw` gives each
 * figure's width without its inset on either side (`contentWidth`), so it is added back where that is compared with a layout width.
 */
export async function fillSearch<T>(box: {w: number; h: number}, cap: number, draw: (width: number | null) => Promise<Drawn<T>>, baseline?: readonly string[], acceptDefault = false, inset = 0): Promise<FillResult<T> | {ok: false; why: string}> {
  const scale = (d: {w: number; h: number}) => Math.min(box.w / d.w, box.h / d.h, cap);
  const heightBound = (d: {w: number; h: number}) => box.h / d.h <= box.w / d.w;
  const first = await draw(null);
  let tried = 1;
  const count = () => { tried++; };
  // a figure that does not fit the document's 940 (a flowchart in one row) may fit a slide room wider than that (B6)
  if (!first.ok) {
    const found = await wideSearch(box, cap, null, draw, count, baseline, inset);
    return found ? {ok: true, value: found.d.value, width: found.width, k: found.k, tried, narrower: null} : first;
  }
  let best: FillResult<T> = {ok: true, value: first.value, width: null, k: scale(first), tried: 1, narrower: null};
  if (acceptDefault || best.k >= cap) return best;
  if (heightBound(first)) {
    // held back by its height: a wider layout is flatter, and its text (which does not change with the layout width) is drawn larger
    const found = await wideSearch(box, cap, first, draw, count, baseline, inset);
    if (found && found.k > best.k * 1.01) best = {...best, value: found.d.value, width: found.width, k: found.k};
    return {...best, tried};
  }
  for (const width of FILL_WIDTHS) {
    if (width >= first.w + 2 * inset) continue;
    const d = await draw(width);
    best.tried++;
    if (!d.ok) { best.narrower = {width, why: d.why}; break; }
    if (d.flags.some(f => !(baseline ?? first.flags).includes(f))) break;
    const k = scale(d);
    if (k > best.k * 1.01) best = {...best, value: d.value, width, k};
    if (heightBound(d) || k >= cap) break;
  }
  return best;
}

/** The width of a figure laid out `w` wide that is fitted to its room (ADR 0147 D2): without its `inset` (the margin left and right that may go into the slide's). */
export const contentWidth = (w: number, inset: number): number => w - 2 * inset;

/** Why `stretchToRoom` kept the figure as it was (ADR 0147 D8): it came out too tall, it raised these new checks, or it could not be laid out. */
export type StretchMiss = {why: 'height'} | {why: 'flags'; flags: string[]} | {why: 'place'};

/**
 * ADR 0147 D3 (2., 3.): a figure (`from`, its width without its inset, drawn at scale `k` in `box`) laid out again at the width that brings
 * its lines to the room's edges at the same scale: floor(box.w / k) plus the inset on each side, drawn only when that is wider than it is.
 * Taken when it still fits the room's height (0.5px to spare), raises no check `from` does not and can be laid out; else `from` and why.
 * `draw` gives the width without the inset (as fillSearch's does). Then (amendment 2026-12-29), when `cap` is above `k`, the scale is picked
 * again: the narrowest width (so the largest scale, box.w / width, up to `cap`) at which the figure, laid out again, still fits the room's
 * height and raises no new check, so a figure that came out lower fills the height too and its text grows.
 */
export async function stretchToRoom<T>(box: {w: number; h: number}, k: number, from: DrawnOk<T>, draw: (width: number) => Promise<Drawn<T>>, inset: number, cap = k): Promise<{value: T; miss: StretchMiss | null}> {
  const {d, miss} = await stretch(box, k, from, draw, inset, cap);
  return {value: d.value, miss};
}

async function stretch<T>(box: {w: number; h: number}, k: number, from: DrawnOk<T>, draw: (width: number) => Promise<Drawn<T>>, inset: number, cap: number): Promise<{d: DrawnOk<T>; miss: StretchMiss | null}> {
  const target = Math.floor(box.w / k + 1e-9);
  if (!(k > 0) || target <= from.w) return {d: from, miss: null};
  const d = await draw(target + 2 * inset);
  if (!d.ok) return {d: from, miss: {why: 'place'}};
  if (d.h * k > box.h + 0.5) return {d: from, miss: {why: 'height'}};
  const flags = d.flags.filter(f => !from.flags.includes(f));
  if (flags.length) return {d: from, miss: {why: 'flags', flags}};
  // the narrowest width that fits is searched between the cap's width (lo + 1) and the one just drawn (hi), by halving: narrower is drawn
  // larger, and (as drawn at that scale) taller, so past a width that does not fit none does
  let lo = Math.floor(box.w / cap + 1e-9) - 1, hi = target, best = d, guessing = true;
  while (hi - lo > 1) {
    // until a width does not fit, guessed first: the width at which `best`'s height would just fit, then one narrower. A table, whose height
    // does not fall as it narrows, is done there in two drawings; a figure whose height does (a venn beside it) goes on by halving
    const guess = Math.min(Math.ceil(box.w * best.h / box.h - 1e-9), hi - 1);
    const width = guessing && guess > lo ? guess : Math.floor((lo + hi) / 2), x = await draw(width + 2 * inset);
    if (x.ok && x.h * Math.min(box.w / width, cap) <= box.h + 1e-9 && x.flags.every(f => from.flags.includes(f))) { hi = width; best = x; }
    else { lo = width; guessing = false; }
  }
  return {d: best, miss: null};
}

/**
 * ADR 0147 D7: a 'full' slide's column (or cell) figures laid out again as wide as their rooms (`rooms[j]`), as stretchToRoom does with one
 * figure, each at its own scale picked again up to `cap`. With `same` (columnScale 'same'), every figure is then placed at the least scale
 * any came to, so the others are laid out again as wide as their rooms at it. `from[j]`: column j's figure (its width without its `inset`);
 * one with no inset (its width is not the deck's to choose) is kept, but counts towards `same`. One at a time, in column order; `draw(j, width)` as stretchToRoom's.
 */
export async function stretchColumns<T>(rooms: readonly ({w: number; h: number} | null | undefined)[], cap: number, same: boolean, from: readonly ((DrawnOk<T> & {inset: number}) | undefined)[], draw: (j: number, width: number) => Promise<Drawn<T>>): Promise<({value: T; miss: StretchMiss | null} | undefined)[]> {
  const ks = columnScales(from.map(f => f && {w: f.w + 2 * f.inset, h: f.h, inset: f.inset}), rooms, cap, false);
  const out: ({d: DrawnOk<T>; miss: StretchMiss | null} | undefined)[] = [];
  for (const [j, f] of from.entries()) {
    const room = rooms[j], k = ks[j];
    out.push(!f ? undefined : !f.inset || !room || k === undefined ? {d: f, miss: null} : await stretch(room, k, f, width => draw(j, width), f.inset, cap));
  }
  if (same) {
    const scaled = out.map((o, j) => { const r = rooms[j]; return o && r ? Math.min(r.w / o.d.w, r.h / o.d.h, cap) : undefined; });
    const least = Math.min(...scaled.filter((k): k is number => k !== undefined));
    for (const [j, f] of from.entries()) {
      const o = out[j], room = rooms[j], k = scaled[j];
      if (!f?.inset || !o || !room || k === undefined || !(k > least)) continue;
      // from the figure as picked (it fits at least), its new checks still told against the figure as found
      const again = await stretch(room, least, {...o.d, flags: f.flags}, width => draw(j, width), f.inset, least);
      out[j] = {d: again.d, miss: again.miss ?? (again.d.value === o.d.value ? o.miss : null)};
    }
  }
  return out.map(o => o && {value: o.d.value, miss: o.miss});
}

/** The room each figure of a slide is fitted into (ADR 0060): the slide's figure's, and each figure column's (null for a text column). */
export function figureRooms(s: DeckTextIn & {columns?: readonly {caption?: string; text?: string; list?: readonly ListItem[]; numbered?: boolean; width?: number; cell?: CellPlace}[]}, w: TextWidth): {figure: {w: number; h: number}; columns: ({w: number; h: number} | null)[]} {
  // the texts count where they set a row's height ('auto' rows of areas); in columns they do not (each column's room is under its caption)
  const cols = s.columns?.map(c => ({caption: c.caption, text: c.text === undefined ? undefined : s.grid ? c.text : '', ...(s.grid && c.list ? {list: c.list, numbered: c.numbered} : {}), width: c.width, figure: c.text === undefined && !c.list ? {w: 1, h: 1} : undefined, ...(c.cell ? {cell: c.cell} : {})}));
  const l = planDeckLayout(s, cols ? undefined : {w: 1, h: 1}, w, cols);
  return {figure: l.room, columns: l.columns.map((c, j) => s.columns?.[j]?.text === undefined && !s.columns?.[j]?.list ? c.box : null)};
}

/** Why a list does not fit its column (ADR 0127 D5): its beginning is a text's, which cellPaths rewords for a cell. */
export const LIST_NO_ROOM = 'the text does not fit the column: shorten the items or split the list into two slides';
/** How tall a list's blocks stand (ADR 0127 D4): from the top of the highest to the bottom of the lowest, a band's rectangle included. */
const blocksHeight = (blocks: readonly Block[]): number => blocks.length === 0 ? 0
  : Math.max(...blocks.map(b => b.kind === 'text' ? b.y + b.lines.length * b.pitch + 2 * b.inset.y : b.y + b.h)) - Math.min(...blocks.map(b => b.y));

/** The shares tried for columns left to choice (ADR 0061). */
export const COLUMN_SHARES: Readonly<Record<number, readonly (readonly number[])[]>> = {
  2: [[1, 3], [1, 2], [2, 3], [1, 1], [3, 2], [2, 1], [3, 1]],
  3: [[1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 1, 2], [2, 2, 1], [2, 1, 2], [1, 2, 2]],
};
/** The least a figure column's smallest text may come to for its shares to be chosen on the empty room (ADR 0055 D4). */
export const CHOOSE_MIN_PT = 9;

/** A figure laid out at one width, with its smallest text (pt, at scale 1; null without text): what choosing columns compares. */
export type DrawnFigure<T> = Drawn<T> & {minPt?: number | null};
export interface ChosenColumns<T> {
  ok: true;
  shares: number[];
  /** Per column: the figure as fitted (null for a text column). */
  figures: (FillResult<T> | null)[];
  /** The empty room the chosen shares leave (px²), and their smallest text (pt; null without figures). */
  empty: number;
  minPt: number | null;
  /** How many shares were tried, and whether none had every figure at CHOOSE_MIN_PT or more. */
  tried: number;
  small: boolean;
}

/**
 * The shares for a slide's columns (ADR 0061): each candidate of COLUMN_SHARES is laid out (captions, texts), each figure column fitted by
 * fillSearch, and the one that leaves the least empty room with every figure's smallest text at CHOOSE_MIN_PT or more is taken; when none
 * reaches it, the one whose smallest text is largest. A candidate whose text does not fit its column, or whose figure cannot be laid out,
 * is left out. `draw(j, width)` lays out column j's figure (memoised here: the same width is drawn once).
 */
export async function chooseColumns<T>(s: DeckTextIn & {columns: readonly {caption?: string; text?: string; list?: readonly ListItem[]; numbered?: boolean}[]}, w: TextWidth, cap: number,
  draw: (j: number, width: number | null) => Promise<DrawnFigure<T>>, acceptDefault?: (j: number) => boolean): Promise<ChosenColumns<T> | {ok: false; why: string; /** ADR 0127 D5: a list column that fits no shares, and its first item that does not fit at its largest share. */ column?: number; item?: number}> {
  const n = s.columns.length, candidates = COLUMN_SHARES[n] ?? [Array.from({length: n}, () => 1)];
  const memo = new Map<string, Promise<DrawnFigure<T>>>();
  const drawn = (j: number, width: number | null) => { const key = `${j}:${width}`; let p = memo.get(key); if (!p) { p = draw(j, width); memo.set(key, p); } return p; };
  let best: ChosenColumns<T> | null = null, lastWhy = '', laidOut = 0;
  /** Per list column: in how many candidates it did not fit, and its item that did not fit at its largest share. */
  const missed = new Map<number, {n: number; share: number; item?: number}>();
  for (const shares of candidates) {
    const cols = s.columns.map((c, j) => ({caption: c.caption, text: c.text, ...(c.list ? {list: c.list, numbered: c.numbered} : {}), width: shares[j] ?? 1, figure: c.text === undefined && !c.list ? {w: 1, h: 1} : undefined}));
    const layout = planDeckLayout(s, undefined, w, cols);
    if (!layout.noRoom) laidOut++;
    if (!layout.noRoom) layout.columns.forEach((c, j) => {
      if (!s.columns[j]?.list || !c.noRoom) return;
      const m = missed.get(j), share = shares[j] ?? 1;
      missed.set(j, {n: (m?.n ?? 0) + 1, ...(m && m.share >= share ? {share: m.share, item: m.item} : {share, item: c.noRoomItem})});
    });
    if (layout.noRoom || layout.columns.some((c, j) => (s.columns[j]?.text !== undefined || s.columns[j]?.list) && c.noRoom)) continue;
    const figures: (FillResult<T> | null)[] = [];
    let used = 0, minPt: number | null = null, failed = false;
    for (const [j, c] of s.columns.entries()) {
      const place = layout.columns[j];
      if (!place) { failed = true; break; }
      if (c.list) { figures.push(null); used += place.width * blocksHeight(place.text); continue; }
      if (c.text !== undefined) {
        figures.push(null);
        const last = place.text[place.text.length - 1] as TextBlock | undefined;
        used += place.width * (last ? last.y + last.lines.length * last.pitch - (place.text[0]?.y ?? 0) : 0);
        continue;
      }
      let pt: number | null | undefined;
      // a column's room is under 940 (at most 858), so no wide layout is tried here: the callers build `{...spec, width}`, which a width past 940 would break
      const fit = await fillSearch(place.box, cap, async width => {
        if (width !== null && width > DOC_LAYOUT_WIDTH) return {ok: false as const, why: 'a column is narrower than the document width'};
        const d = await drawn(j, width);
        if (d.ok) pt = d.minPt;
        return d;
      }, undefined, acceptDefault?.(j));
      if (!fit.ok) { failed = true; lastWhy = fit.why; break; }
      // the minPt of the width chosen: drawn again from the memo
      const chosen = await drawn(j, fit.width);
      pt = chosen.ok ? chosen.minPt : pt;
      figures.push(fit);
      const d = chosen.ok ? chosen : null;
      if (d) used += d.w * fit.k * d.h * fit.k;
      if (pt !== null && pt !== undefined) minPt = Math.min(minPt ?? Infinity, pt * fit.k);
    }
    if (failed) continue;
    const empty = layout.room.w * layout.room.h - used;
    const cand: ChosenColumns<T> = {ok: true, shares: [...shares], figures, empty, minPt, tried: 0, small: false};
    const ok = (c: ChosenColumns<T>) => c.minPt === null || c.minPt >= CHOOSE_MIN_PT - 1e-9;
    if (!best) best = cand;
    else if (ok(cand) && !ok(best)) best = cand;
    else if (ok(cand) === ok(best)) {
      if (ok(cand) ? cand.empty < best.empty - 1 : (cand.minPt ?? 0) > (best.minPt ?? 0)) best = cand;
    }
  }
  if (!best) {
    const list = [...missed].find(([, m]) => m.n === laidOut);
    if (list) return {ok: false, why: LIST_NO_ROOM, column: list[0], ...(list[1].item === undefined ? {} : {item: list[1].item})};
    return {ok: false, why: lastWhy || 'no shares of the columns fit their text and figures'};
  }
  return {...best, tried: candidates.length, small: !(best.minPt === null || best.minPt >= CHOOSE_MIN_PT - 1e-9)};
}
