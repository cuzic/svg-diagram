import {textWidth} from './atoms.ts';
import type {LayoutCtx, Placed} from './layout-ctx.ts';
import {layoutBoxContent, lineWidth} from './layout-text.ts';
import {BOX_PAD_X, BOX_PAD_Y, GRID, ICON_H, STAMP_GAP, TAG_H, TAG_PAD_X, TOP_ICON_GAP, TOP_ICON_SIZE, fitQuotes, fitStamp, quoteBalloonW, quoteFoot, quoteLeft, snapGrid, stampChipW, topIcon} from './layout-util.ts';
import {must} from './must.ts';
import {TAG_SIZE} from './tokens.ts';
import type {Roles, WidthOf, WrapMode} from './types/core.ts';
import type {BannerBand, BoxBand, BoxChrome, CaptionBand, LaidOutBox} from './types/text-bands.ts';
import {hangRoom} from './emit-box-text.ts';

/**
 * box({fit: 'content'}) (ADR 0144 D3): the widest line the box draws unwrapped (every text run, the tag, the stamp, an icon on top) plus the
 * padding, up to the next grid step (the emitter snaps the frame to it). The same number for the row passes and for the box itself.
 */
export function fitContentWidth(band: BoxBand, widthOf: WidthOf, roles: Roles): number {
  const padX = 2 * (band.padX ?? BOX_PAD_X);
  const runs = layoutBoxContent(band, Infinity, widthOf, roles, 'phrase').wrappedRuns;
  const text = Math.max(0, ...runs.flatMap(r => r.lines.map((_, i) => (r.indent ?? 0) + lineWidth(widthOf, r, i)))); // the wrapper takes the indent off every line of a run
  const tw = band.tag ? textWidth(widthOf, band.tag, (roles.tag ?? TAG_SIZE), 700) + 2 * TAG_PAD_X : 0, at = band.tagAt;
  // 12px from each end of the top edge; a tag centred at 0 < tagAt < 1 keeps that much to the nearer end (0 and 1 sit on a corner, as ever)
  const tag = !band.tag ? 0 : at !== undefined && at > 0 && at < 1 ? (tw / 2 + 12) / Math.min(at, 1 - at) : tw + 24;
  const stamp = band.stamp ? stampChipW(widthOf, band.stamp, roles) + 16 : 0; // fitStamp's room: the frame less 8px each side
  const icon = topIcon(band) ? (band.iconSize ?? TOP_ICON_SIZE) + padX : 0;
  const qPad = (band.padX ?? BOX_PAD_X) + quoteLeft(band.padX ?? BOX_PAD_X); // the strip starts on the grid (quoteLeft)
  const quotes = Math.max(0, ...(band.quotes ?? []).map(q => quoteBalloonW(widthOf, q, roles) + qPad));
  return Math.ceil(Math.max(text + padX, tag, stamp, icon, quotes) / GRID - 1e-9) * GRID;
}

/** A row's band with the fit width of each box({fit: 'content'}) child in `fitWidth`, for rowChildGeometry (the band itself when it has none). */
export function withFitWidths<R extends {children: object[]}>(band: R, widthOf: WidthOf, roles: Roles): R {
  const fits = (c: object): c is BoxBand => (c as BoxBand).fit === 'content'; // only box() takes fit: 'content'
  if (!band.children.some(fits)) return band;
  return {...band, children: band.children.map(c => fits(c) ? {...c, fitWidth: fitContentWidth(c, widthOf, roles)} : c)};
}

export function layoutBoxLike<B extends CaptionBand | BoxBand | BannerBand>(
  band: B, x0: number, y0: number, w0: number, isBoxLike: boolean, widthOf: WidthOf, roles: Roles, wrap: WrapMode,
): Placed<B> {
  // a fit box: its own width, at most the room it is given, in the middle of that room (a row has given it exactly that width already)
  const w = (band as BoxBand).fit === 'content' && isBoxLike ? Math.min(fitContentWidth(band as BoxBand, widthOf, roles), w0) : w0;
  const x = x0 + snapGrid((w0 - w) / 2);
  const y = snapGrid(y0); // the top sits on the grid, so its text (y + padY + line offset) is always the same distance below the frame the emitter draws
  const chrome = band as BoxChrome; // caption has no padX / padY / tag / id: they read as undefined (its `tone` is a TextTone, unused here)
  const wrapWidth = isBoxLike ? w - 2 * (chrome.padX ?? BOX_PAD_X) : w;
  const content = layoutBoxContent(band, wrapWidth, widthOf, roles, wrap, isBoxLike ? hangRoom(band as BoxBand | BannerBand) : 0);
  // an icon above the text pushes every line down by its own height; a left icon only sets a minimum height
  const topShift = band.type === 'box' && topIcon(band) ? ((band as BoxBand).iconSize ?? TOP_ICON_SIZE) + TOP_ICON_GAP : 0;
  // a left icon is taller than a line or two of text: the text is centred beside it, not hung from the top with the room left below
  const leftIcon = band.type === 'box' && !!band.icon && !topShift;
  const centre = leftIcon && content.textHeight < ICON_H ? Math.round((ICON_H - content.textHeight) / 2) : 0;
  const shift = topShift + centre;
  const wrappedRuns = shift ? content.wrappedRuns.map(r => ({...r, lineYs: r.lineYs.map(y => y + shift)})) : content.wrappedRuns;
  const textHeight = leftIcon ? Math.max(content.textHeight, ICON_H) : content.textHeight + topShift;
  const stamp = isBoxLike ? chrome.stamp : undefined;
  const fit = stamp ? fitStamp(widthOf, stamp, roles, w - 16) : undefined;
  const stampW = fit?.w;
  // ADR 0149: the quote strip goes under the text (emit hangs it from the bottom edge, as the stamp, so a stretched box keeps it there)
  const quoted = (band as BoxBand).quotes; // only box() takes quotes
  const padX = chrome.padX ?? BOX_PAD_X, padY = chrome.padY ?? BOX_PAD_Y, stampStrip = fit ? fit.h + STAMP_GAP : 0;
  const quotes = quoted ? fitQuotes(widthOf, quoted, roles, w - padX - quoteLeft(padX), band.align ?? (topIcon(band as BoxBand) ? 'center' : 'left')) : undefined;
  // with quotes the box is on the grid, so the strip (quoteGeometry: the drawn frame's bottom less quoteFoot) is too, and clears the text
  const h = quotes ? Math.ceil((padY + textHeight + quotes.h) / GRID - 1e-9) * GRID + quoteFoot(padY, stampStrip)
    : (isBoxLike ? textHeight + 2 * padY : textHeight) + stampStrip;
  const placed = {...band, x, y, w, h, wrappedRuns} as unknown as Placed<B>; // spreading a generic loses the intersection
  if (stampW !== undefined) (placed as Placed<B> & {stampW?: number}).stampW = stampW;
  if (quotes) Object.assign(placed, {quoteBoxes: quotes.boxes, quotesH: quotes.h, quoteSize: roles.note}, quotes.over ? {quoteOver: quotes.over} : {});
  if (fit?.lines) Object.assign(placed, {stampLines: fit.lines, stampH: fit.h}, fit.over ? {stampOver: fit.over} : {});
  // a centred / right-aligned title: the step badge sits just before its first line, so emit needs that line's width
  if (band.type === 'box' && band.step != null && band.title && (band.align ?? (topIcon(band) ? 'center' : 'left')) !== 'left') (placed as Placed<B> & {titleW?: number}).titleW = lineWidth(widthOf, must(wrappedRuns[0]), 0);
  if (band.type === 'box') {
    const overflow: NonNullable<LaidOutBox['nowrapOverflow']> = [];
    for (const r of wrappedRuns) {
      if (!r.nowrap) continue;
      const width = textWidth(widthOf, r.text, r.size, r.weight, r.mono ? 'mono' : 'sans'), avail = wrapWidth - (r.indent ?? 0);
      if (width > avail + 0.5) overflow.push({value: r.text, width, avail, min: r.size}); // r.size: a value that may shrink is drawn at its floor by now
    }
    if (overflow.length) (placed as Placed<BoxBand> & {nowrapOverflow?: typeof overflow}).nowrapOverflow = overflow;
    const shrunk = wrappedRuns.filter(r => r.shrunkFrom !== undefined).map(r => ({value: r.text, from: r.shrunkFrom ?? r.size, to: r.size}));
    if (shrunk.length) (placed as Placed<BoxBand> & {statShrunk?: typeof shrunk}).statShrunk = shrunk;
  }
  if (chrome.tag) {
    const tw = textWidth(widthOf, chrome.tag, (roles.tag ?? TAG_SIZE), 700) + 2 * TAG_PAD_X;
    placed.tagBox = {x: chrome.tagAt === undefined ? x + w - tw - 12 : x + w * chrome.tagAt - tw / 2, y: y - TAG_H / 2, w: tw, h: TAG_H};
  }
  return placed;
}

/** caption / box / banner (and, as before, anything a handler does not claim). */
export function layoutBoxLikeBand(band: CaptionBand | BoxBand | BannerBand, ctx: LayoutCtx, padX: number, cw: number): void {
  const isBoxLike = band.type === 'box' || band.type === 'banner';
  const placed = ctx.placeBoxLike(band, padX, ctx.y, cw, isBoxLike);
  ctx.laidOut.push(placed);
  ctx.y += placed.h + ctx.d.gap;
}
