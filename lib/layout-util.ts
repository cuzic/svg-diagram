// Geometry constants and structural helpers shared by the layout passes (measure, layout handlers, connector resolution, emit):
// box padding, icon / step-badge sizes, the row() / grid() width distribution and the group title caption. No text metrics, no state.

import {textWidth} from './atoms.ts';
import {INK_MID} from './badge.ts';
import {wrapAtoms, wrapText} from './wrap.ts';
import type {GroupBand, RowBand, GridBand} from './types/containers.ts';
import type {Align, Roles, TextTone, WidthOf, Rect} from './types/core.ts';
import type {CaptionBand, QuoteBox} from './types/text-bands.ts';
import {must} from './must.ts';

/** The chip that names a swimlane boundary: one line of `note` text, 3px above and below. */
export const boundaryChipH = (note: number): number => Math.ceil(note * 1.4) + 6;
export const LINE_HEIGHT_EM = 1.4;   // vertical spacing between wrapped lines within one text block
export const BOX_PAD_X = 20;
export const BOX_PAD_Y = 16;
export const BOX_INNER_GAP = 8;      // vertical gap between title/body/note runs within one box

// box({step}) badge geometry — a solid-fill numbered circle whose number sits on the title's own baseline; the circle is centred on the
// number's ink (cy = titleBaselineY - size * INK_MID: 6 for the 16px number, ADR 0118 D3).
export const STEP_BADGE_R = 15;
export const STEP_BADGE_GAP = 10;
export const STEP_INDENT = 2 * STEP_BADGE_R + STEP_BADGE_GAP; // how far the title's first line is pushed right to clear the badge
/** How much a canvas diagram, or a document figure with textScale (ADR 0144 D1), scales the step badge with its text (both set `roles.tag`; any other figure: 1, so its output is unchanged). */
export const stepBadgeScale = (roles: Roles): number => (roles.tag ?? STEP_TAG_BASE) / STEP_TAG_BASE;
const STEP_TAG_BASE = 14; // TAG_SIZE (tokens.ts): the tag text a canvas or a text scale scales from
/** The step badge at the diagram's scale. A document figure keeps the fixed geometry above. A canvas grows it with the title, but no
 *  further than its line: the box's gaps do not scale, so a badge scaled whole would reach into the body line under the title. */
export function stepBadgeGeom(roles: Roles): {r: number; offset: number; indent: number; size: number} {
  const k = stepBadgeScale(roles);
  if (k === 1) return {r: STEP_BADGE_R, offset: 16 * INK_MID, indent: STEP_INDENT, size: 16};
  // never below the document badge (a canvas with a small minText keeps it, so no text drops under the floor and nothing jumps at k = 1);
  // the number is the canvas's tag size (its text floor) when the circle holds it
  const round1 = (v: number) => Math.round(v * 10) / 10;
  const r = round1(Math.max(STEP_BADGE_R, Math.min(STEP_BADGE_R * k, 0.75 * roles.title)));
  const size = round1(Math.max(16, Math.min(roles.tag ?? 16, 1.3 * r)));
  return {r, offset: size * INK_MID, indent: round1(Math.max(STEP_INDENT, 2 * r + STEP_BADGE_GAP * k)), size};
}
/** The title indent that clears the badge, at the diagram's scale. */
export const stepIndent = (roles: Roles): number => stepBadgeGeom(roles).indent;

// box({icon}): an SVG icon drawn ICON_SIZE px square at the box's top-left; every text run is pushed right to clear it.
// group({icon}): a title-sized square left of the title's first line, TITLE_ICON_GAP from the text.
export const TITLE_ICON_GAP = 6;
export const ICON_SIZE = 32;
export const ICON_INDENT = ICON_SIZE + 12;
export const ICON_H = ICON_SIZE; // the icon is at least this tall, so a one-line box still holds it
// box({icon, iconAt: 'top'}): the icon is centred above the text (node()); the text starts below it
export const TOP_ICON_SIZE = 48;
export const TOP_ICON_GAP = 8;
export const topIcon = (band: {icon?: string; iconAt?: string}): boolean => band.icon !== undefined && band.iconAt === 'top';
/** A frameless box with its icon on top (node()): connect() joins it at the icon. A framed one is joined at its frame, like any box. Only boxes take iconAt. */
export const iconAnchored = (band: {icon?: string; iconAt?: string; frame?: false}): boolean => band.frame === false && topIcon(band);
/** What connect() joins to: the box — but for a frameless node (icon above its text) the icon, so an arrow meets the picture, not its label. */
export function anchorRect(c: Rect & {type?: string; icon?: string; iconAt?: string; iconSize?: number; padY?: number; frame?: false}, h: number = c.h): Rect {
  if (!iconAnchored(c)) return {x: c.x, y: c.y, w: c.w, h};
  const size = c.iconSize ?? TOP_ICON_SIZE;
  return {x: c.x + c.w / 2 - size / 2 - 4, y: c.y + (c.padY ?? BOX_PAD_Y), w: size + 8, h: size};
}

export const TAG_H = 24;
export const TAG_PAD_X = 8;
/** The narrowest a canvas() region may be (px): below it a title breaks a character or two per line. */
export const CANVAS_MIN_REGION_W = 96;
export const STAMP_H = 24, STAMP_GAP = 6;
const STAMP_PAD_X = 6; // the stamp chip and the strip reserved for it under the content
export const stampChipW = (widthOf: WidthOf, text: string, roles: Roles): number => textWidth(widthOf, text, roles.note, 400) + 2 * STAMP_PAD_X;
/** The line pitch of a two-line stamp chip (the same 1.4 em as any wrapped text). */
export const stampLineH = (roles: Roles): number => Math.round(roles.note * LINE_HEIGHT_EM);
/** What a laid-out stamp carries beyond `stamp` / `stampW`, only when it is not the plain one-line chip (so a fitting stamp is unchanged). */
export interface StampFit {w: number; h: number; lines?: string[]; over?: {width: number; avail: number; lines: number}}
/**
 * The chip for `text` in `avail` px (the frame's width less its 8px margins): one line when it fits (24px high, as ever); else wrapped into as many
 * lines as it takes, the chip growing one line at a time (`note` is already the smallest text, so it is never shrunk). `over` is set (stamp-too-wide) when
 * that is more than two lines, or when one unbreakable word is still wider than the chip. The figure is always drawn, every line kept.
 */
export function fitStamp(widthOf: WidthOf, text: string, roles: Roles, avail: number): StampFit {
  const one = stampChipW(widthOf, text, roles);
  if (one <= avail) return {w: one, h: STAMP_H};
  const maxWidth = avail - 2 * STAMP_PAD_X;
  const atomWidth = (a: string) => widthOf(a, roles.note, 400, 'sans');
  let lines = wrapText(text, {maxWidth, atomWidth, mode: 'phrase'});
  const lineW = (l: string) => textWidth(widthOf, l, roles.note, 400);
  let widest = Math.max(...lines.map(lineW)); // measured per wrapped line: the atoms are the text's own
  if (widest > maxWidth) { // one word wider than the chip (a URL): break it per character, as the wrapper does for a long CJK run
    lines = wrapAtoms([...text], {maxWidth, atomWidth, mode: 'char'});
    widest = Math.max(...lines.map(l => [...l].reduce((sum, ch) => sum + atomWidth(ch), 0)));
  }
  const h = STAMP_H + (lines.length - 1) * stampLineH(roles);
  const wide = widest > maxWidth; // a single character wider than the chip: nothing left to break
  return {w: wide ? avail : widest + 2 * STAMP_PAD_X, h, lines, ...(wide || lines.length > 2 ? {over: {width: widest, avail: maxWidth, lines: lines.length}} : {})};
}
/** The verify message for a stamp that needs more than two lines (or has a character wider than its chip). */
export const stampTooWideMessage = (text: string, avail: number, over: {width: number; avail: number; lines: number}): string =>
  over.width > over.avail
    ? `stamp「${text}」の 1 文字が ${Math.ceil(over.width)}px あり、枠(幅 ${Math.round(avail + 16)}px)のチップ(${Math.floor(over.avail)}px)に入らない。stamp を短くするか、枠を広げる(span / flex / width)`
    : `stamp「${text}」が 2 行に収まらない(折り返すと ${over.lines} 行になる。枠の幅は ${Math.round(avail + 16)}px)。stamp を短くするか、枠を広げる(span / flex / width)`;

// box({quotes}) (ADR 0149 D2): balloons of `note` text, 10px / 6px inside, 8px apart, flowed left to right under the box's text.
// Each row has 12px over it: the 6px tail and 6px clear of what is above (the text, or the row above), so a tip never touches a balloon.
export const QUOTE_PAD_X = 10, QUOTE_PAD_Y = 6, QUOTE_TAIL = 6;
const QUOTE_GAP_X = 8, QUOTE_ROW_LEAD = 12;
const floor4 = (v: number): number => Math.floor(v / 4) * 4, ceil4 = (v: number): number => Math.ceil(v / 4 - 1e-9) * 4;
/** Where the strip starts from the frame's left edge: padX up to the grid, so the balloons sit on the grid of the drawn frame. */
export const quoteLeft = (padX: number): number => ceil4(padX);
/** From the strip's bottom to the frame's bottom: padY (at least 4px, clear of the frame's line) and the stamp's strip, up to the grid. */
export const quoteFoot = (padY: number, stampStrip: number): number => ceil4(Math.max(padY, 4) + stampStrip);
/** A quote's lines as drawn: split at \n, each without the white space SVG would collapse, and no empty line before a leading or after a trailing \n. */
const quoteLines = (text: string): string[] => text.trim().split('\n').map(l => l.trim());
/** The width of a quote's balloon drawn unwrapped (the widest of its \n lines, plus the padding), on the grid. */
export const quoteBalloonW = (widthOf: WidthOf, text: string, roles: Roles): number =>
  ceil4(Math.max(...quoteLines(text).map(l => textWidth(widthOf, l, roles.note, 400))) + 2 * QUOTE_PAD_X);
export interface QuoteFit {boxes: QuoteBox[]; h: number; over?: {text: string; width: number; inner: number}[]}
/**
 * The balloons for `quotes` in `inner` px (the box less its padding): each as wide as its text, or wrapped at the inside (by phrase,
 * a word too wide broken per character); placed on the grid, top-aligned in rows that `align` moves. `over`: a character wider than its
 * balloon (that balloon is marked `over`).
 */
export function fitQuotes(widthOf: WidthOf, quotes: readonly string[], roles: Roles, inner: number, align: Align): QuoteFit {
  const room = Math.max(4, floor4(inner)), maxWidth = room - 2 * QUOTE_PAD_X, lineH = stampLineH(roles);
  const atomWidth = (a: string) => widthOf(a, roles.note, 400, 'sans');
  const over: NonNullable<QuoteFit['over']> = [];
  const sized = quotes.map(text => {
    const w = quoteBalloonW(widthOf, text, roles);
    if (w <= room) return {w, lines: quoteLines(text)};
    // by phrase; the wrapper itself breaks a word wider than the balloon per character, so what is still too wide is one character
    const lines = wrapText(quoteLines(text).join('\n'), {maxWidth, atomWidth, mode: 'phrase'});
    const widest = Math.max(...lines.map(l => textWidth(widthOf, l, roles.note, 400)));
    if (widest <= maxWidth) return {w: room, lines};
    over.push({text, width: widest, inner});
    return {w: room, lines, over: true as const};
  });
  const rows: (typeof sized)[] = [];
  let x = Infinity;
  for (const q of sized) {
    if (x + q.w > room) { rows.push([]); x = 0; }
    must(rows.at(-1)).push(q);
    x += q.w + QUOTE_GAP_X;
  }
  const boxes: QuoteBox[] = [];
  let y = 0;
  for (const r of rows) {
    y += QUOTE_ROW_LEAD;
    const rowW = r.reduce((s, q) => s + q.w, 0) + QUOTE_GAP_X * (r.length - 1);
    let left = align === 'center' ? floor4((room - rowW) / 2) : align === 'right' ? room - rowW : 0, tallest = 0;
    for (const q of r) {
      const h = ceil4(q.lines.length * lineH + 2 * QUOTE_PAD_Y);
      boxes.push({x: left, y, w: q.w, h, lines: q.lines, ...('over' in q ? {over: true} : {})});
      left += q.w + QUOTE_GAP_X;
      tallest = Math.max(tallest, h);
    }
    y += tallest;
  }
  return {boxes, h: y, ...(over.length ? {over} : {})};
}
/** The verify message for a quote with a character wider than its balloon. */
export const quoteTooWideMessage = (o: {text: string; width: number; inner: number}): string =>
  `quotes「${o.text}」の 1 文字(${Math.ceil(o.width)}px)が、箱の内側(${Math.max(0, Math.floor(o.inner))}px)に左右 ${QUOTE_PAD_X}px の余白を取った吹き出しに入らない。箱を広げる(span / flex / width)か、padX を小さくする`;
export const LEGEND_SWATCH_W = 36, LEGEND_ITEM_GAP = 28, LEGEND_ROW_H = 24;

/** The ink a group title (and its icon) is drawn in: the written titleTone, else accent for an accent frame, else the text colour. */
const groupTitleTone = (band: Pick<GroupBand, 'tone' | 'titleTone'>): TextTone => band.titleTone ?? (band.tone === 'accent' ? 'accent' : 'text');
// group() title is laid out as a left-aligned bold caption inside the frame.
export function groupTitleBand(band: GroupBand): CaptionBand {
  return {type: 'caption', text: band.title as string, ...(band.spans?.title ? {spans: {text: band.spans.title}} : {}), align: band.titleAlign ?? 'left', role: 'title', bold: true, tone: groupTitleTone(band), mono: false};
}

type SlotSizing = {span?: number; col?: number};
/** 1-based column and span of each row child on an N-column grid: `col` defaults to the column after the previous child. */
export function colSlots(children: SlotSizing[]): {col: number; span: number}[] {
  let next = 1;
  return children.map(c => { const span = c.span ?? 1, col = c.col ?? next; next = col + span; return {col, span}; });
}

// Structural width distribution for row()/grid() — pure arithmetic, no text
// metrics needed, so this can run in the same pass that registers measure
// requests (a child's wrap width must be known before we know what to wrap).
/** swimlane({fit: 'shrink'}) leaves the lane label / gap sizes alone while every column is at least this wide. */
export const SWIMLANE_COMFY_COL = 112;

/** The grid the emitter snaps box and group edges to (snap4 in emit-common.ts). */
export const GRID = 4;
const ceilGrid = (n: number): number => Math.ceil(n / GRID - 1e-9) * GRID;
const roundGrid = (n: number): number => Math.round(n / GRID) * GRID;
/** The nearest 4px grid line: where a band / box top is placed (ADR 0014 D1, U1b), so the emitter's snap never moves it. */
export const snapGrid = roundGrid;

/**
 * Column edges for `n` equal columns across `contentWidth`, decided ONCE per (width, n, gap) and shared by every row that uses it (ADR 0014 D1).
 * Every edge is a multiple of 4 from the left edge, so the emitter's snap never moves one. The gap is raised to the next multiple of 4 (a
 * label-driven gap is never lowered; `fixedGap` keeps it as given: a crosshair has none). Left over are `extra` grid steps (< n), that cannot
 * be shared out evenly:
 *  - exactly one step per gutter (and the gap is at least 16, so a step is a quarter at most): the gutters take it and the columns come out equal (900 wide, gap 16, 2 columns: 440 + 20 + 440, not 444 + 16 + 440);
 *  - otherwise the columns differ by at most one step, wider ones spread evenly and mirrored (the odd step goes to the middle column, or, with
 *    `centerGutter` (the 12-column grid only) and an even number of columns, to the middle gutter, so the two halves are equal).
 * `anyGap`: the gap may be widened by a step whatever its size (a figure's own, undeclared gutter, as the quadrant's).
 * `null` when the width is too small to give every column a grid step: the caller keeps the plain split.
 */
// add `by` to a[i]; NaN where the index is outside the array, as `a[i] += by` on a number array was
const bump = (a: number[], i: number, by = 1): void => { a[i] = (a[i] ?? NaN) + by; };

export function gridColumns(contentWidth: number, n: number, gap: number, opts: {fixedGap?: boolean; centerGutter?: boolean; anyGap?: boolean} = {}): {x: number[]; w: number[]} | null {
  const g0 = n > 1 ? (opts.fixedGap ? gap : ceilGrid(Math.max(gap, 0))) : 0;
  const units = Math.floor((contentWidth - (n - 1) * g0) / GRID + 1e-9);
  if (units < n) return null;
  const base = Math.floor(units / n);
  let extra = units - base * n; // columns that get one more grid step
  const gutter = new Array<number>(Math.max(n - 1, 0)).fill(g0);
  const add = new Array<number>(n).fill(0);
  if (n > 1 && extra === n - 1 && !opts.fixedGap && (opts.anyGap || GRID <= 0.25 * g0)) { for (let k = 0; k < n - 1; k++) bump(gutter, k, GRID); extra = 0; }
  const odd = extra % 2 === 1;
  extra -= odd ? 1 : 0;
  // the rest in mirrored pairs, spread evenly over the left half
  const pairs = extra / 2, half = Math.floor(n / 2);
  for (let j = 0; j < pairs; j++) { const i = Math.min(half - 1, Math.floor((j + 0.5) * half / pairs)); bump(add, i); bump(add, n - 1 - i); }
  if (odd) { // the odd step: the middle column, else (with centerGutter) the middle gutter, else the first column that has no step yet
    const mid = (n - 1) / 2;
    if (n % 2 === 1 && add[mid] === 0) bump(add, mid);
    else if (n % 2 === 0 && opts.centerGutter && !opts.fixedGap && (opts.anyGap || GRID <= 0.25 * g0)) bump(gutter, n / 2 - 1, GRID);
    else bump(add, add.findIndex(v => v === 0));
  }
  const w = add.map(v => (base + v) * GRID);
  const x: number[] = [];
  let at = 0;
  w.forEach((v, k) => { x.push(at); at += v + (k < n - 1 ? gutter[k] ?? NaN : 0); });
  // (a width that is not a multiple of 4 leaves under one step unused at the right: the columns stay equal and symmetric)
  return {x, w};
}

/** A row the layout splits into equal columns through gridColumns (#746): cols with one column a child, or stretch with equal flex and no fixed widths. */
export const evenSplit = (band: {cols?: number; justify?: string; children: {span?: number; col?: number; flex?: number; width?: number}[]}): boolean =>
  band.cols ? band.children.every(c => (c.span ?? 1) === 1 && c.col === undefined) && band.children.length === band.cols
    : band.justify === 'stretch' && band.children.every(c => (c.flex ?? 1) === (band.children[0]?.flex ?? 1) && c.width === undefined && !('fit' in c && c.fit));

/** `fitWidth`: a box({fit: 'content'}) child's own width (withFitWidths, ADR 0144 D3). */
export function rowChildGeometry(band: Pick<RowBand, 'cols' | 'gap' | 'justify' | 'itemWidth'> & {children: {span?: number; col?: number; flex?: number; width?: number; fitWidth?: number; title?: string; id?: string}[]}, contentWidth: number) {
  const n = band.children.length;
  const gap = band.gap;
  if (band.cols) {
    // Shared column grid: every row declaring the same `cols` + `gap` gets
    // identical column edges, so a box spanning columns 1-2 sits exactly
    // above two boxes in columns 1 and 2 of the next row.
    const grid = gridColumns(contentWidth, band.cols, gap, {centerGutter: band.cols === 12});
    const cw = (contentWidth - (band.cols - 1) * gap) / band.cols;
    const colX = (c: number): number => grid ? grid.x[c] ?? NaN : c * (cw + gap);
    const colW = (c: number): number => grid ? grid.w[c] ?? NaN : cw;
    let next = 1;
    const widths: number[] = [], xOffsets: number[] = [];
    for (const c of band.children) {
      const span = c.span ?? 1;
      const col = c.col ?? next;
      if (col < 1 || col + span - 1 > band.cols) throw new Error(`row({cols: ${band.cols}}): child "${c.title ?? c.id ?? '(box)'}" at col ${col} span ${span} falls outside the ${band.cols} columns`);
      const first = col - 1, last = col + span - 2;
      widths.push(colX(last) + colW(last) - colX(first));
      xOffsets.push(colX(first));
      next = col + span;
    }
    return {widths, xOffsets};
  }
  if (band.justify === 'stretch' && band.children.some(c => c.fitWidth !== undefined)) return fitStretch(band.children, contentWidth, gap);
  if (band.justify === 'stretch') {
    const flex0 = band.children[0]?.flex ?? 1;
    const equal = band.children.every(c => (c.flex ?? 1) === flex0);
    if (equal && n > 0) {
      const grid = gridColumns(contentWidth, n, gap);
      if (grid) return {widths: grid.w, xOffsets: grid.x};
    } else if (n > 0) {
      // unequal flex: split by the ratio, then round every boundary to the grid from the left (the gutter is a multiple of 4)
      const g = n > 1 ? ceilGrid(Math.max(gap, 0)) : 0;
      const avail = contentWidth - (n - 1) * g;
      const flexSum = band.children.reduce((s, c) => s + (c.flex ?? 1), 0);
      const widths: number[] = [], xOffsets: number[] = [];
      let x = 0, ok = avail > 0, cum = 0;
      band.children.forEach((c, i) => {
        cum += c.flex ?? 1;
        // every boundary is rounded from its own cumulative position, so the rounding never builds up on the last child
        const right = i === n - 1 ? Math.floor(contentWidth / GRID + 1e-9) * GRID : roundGrid(avail * cum / flexSum + i * g);
        if (right - x < GRID) ok = false;
        xOffsets.push(x); widths.push(right - x);
        x = right + g;
      });
      if (ok) return {widths, xOffsets};
    }
    const avail = contentWidth - (n - 1) * gap;
    const flexSum = band.children.reduce((s, c) => s + (c.flex ?? 1), 0);
    const widths = band.children.map(c => avail * (c.flex ?? 1) / flexSum);
    const xOffsets: number[] = [];
    let x = 0;
    for (const w of widths) { xOffsets.push(x); x += w + gap; }
    return {widths, xOffsets};
  }
  // fixed-width children, block start- or center-aligned
  // a fit child (ADR 0144 D3, owner's decision): at most an equal part of what the gaps and the fixed children leave, so its text wraps in the row
  // (no room left at all: the fixed children already overflow, which verify reports; the fit width stays)
  const fits = band.children.filter(c => c.width === undefined && c.fitWidth !== undefined).length;
  const fixedSum = band.children.reduce((s, c) => s + (c.width !== undefined || c.fitWidth === undefined ? c.width ?? band.itemWidth ?? 160 : 0), 0);
  const fitCap = Math.floor((contentWidth - (n - 1) * gap - fixedSum) / Math.max(fits, 1) / GRID + 1e-9) * GRID;
  const widths = band.children.map(c => c.width ?? (c.fitWidth === undefined ? undefined : fitCap > 0 ? Math.min(c.fitWidth, fitCap) : c.fitWidth) ?? band.itemWidth ?? 160);
  const blockWidth = widths.reduce((s, w) => s + w, 0) + (n - 1) * gap;
  const start = band.justify === 'center' ? (contentWidth - blockWidth) / 2 : 0;
  const xOffsets: number[] = [];
  let x = start;
  for (const w of widths) { xOffsets.push(x); x += w + gap; }
  return {widths, xOffsets};
}

/**
 * A stretch row with box({fit: 'content'}) children (ADR 0144 D3): each fit child is its fit width, at most the equal share of the row; the
 * other children share what is left by flex. A row of fit children only is centred as a block. Every edge is on the 4px grid.
 */
function fitStretch(children: {flex?: number; fitWidth?: number}[], contentWidth: number, gap: number): {widths: number[]; xOffsets: number[]} {
  const n = children.length, g = n > 1 ? ceilGrid(Math.max(gap, 0)) : 0, room = Math.floor(contentWidth / GRID + 1e-9) * GRID;
  const cap = Math.floor((room - (n - 1) * g) / n / GRID + 1e-9) * GRID;
  const fixed = children.map(c => c.fitWidth === undefined ? undefined : Math.min(c.fitWidth, cap));
  const rest = room - (n - 1) * g - fixed.reduce<number>((s, w) => s + (w ?? 0), 0);
  const flexSum = children.reduce((s, c, i) => s + (fixed[i] === undefined ? c.flex ?? 1 : 0), 0);
  // the edges from the unrounded positions, each rounded to the grid: a fit width (a grid multiple) stays exact
  let at = flexSum ? 0 : rest / 2;
  const widths: number[] = [], xOffsets: number[] = [];
  children.forEach((c, i) => {
    const w = fixed[i] ?? rest * (c.flex ?? 1) / flexSum, left = roundGrid(at);
    xOffsets.push(left); widths.push(roundGrid(at + w) - left);
    at += w + g;
  });
  return {widths, xOffsets};
}

export function gridChildGeometry(band: GridBand, contentWidth: number) {
  const cols = band.cols;
  const gap = band.gap;
  const grid = gridColumns(contentWidth, cols, gap);
  const cellWidth = (contentWidth - (cols - 1) * gap) / cols; // (the plain split, when the width cannot give every column a grid step)
  return {xs: grid ? grid.x : Array.from({length: cols}, (_, j) => j * (cellWidth + gap)), ws: grid ? grid.w : new Array<number>(cols).fill(cellWidth)};
}

/** decisionLadder() (ADR 0083 U4): the figure room of a 16:9 slide is about 0.47 to 0.5 of its width, so a figure whose diagram (the band and its 40px margins) is taller than that is drawn by its height:
 *  a wider figure does not give larger text. The ladder packs its row gaps toward a floor until it is not, and the `ladder-height-bound` finding names what is left. */
export const LADDER_SLIDE_ASPECT = 0.47;
/** `margins`: the diagram's left + right (x, 2 * padX) and top + bottom (y, 2 * padY) margins around the band; 40 each for the default pad. */
export const tooTall = (bandH: number, bandW: number, margins = {x: 40, y: 40}): boolean => bandH + margins.y > LADDER_SLIDE_ASPECT * (bandW + margins.x);

