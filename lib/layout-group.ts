import {markPlacedSource} from './layout-ctx.ts';
import {sourceOf} from './source-ref.ts';
import type {LayoutCtx} from './layout-ctx.ts';
import {groupTitleBand, fitStamp, snapGrid, STAMP_GAP, TITLE_ICON_GAP} from './layout-util.ts';
import {lineWidth} from './layout-text.ts';
import {must} from './must.ts';
import {resolveBoxStyle} from './box-style.ts';
import {isDarkAppearance, paintOf, PALETTE, textColorOf, wcagRatio} from './tokens.ts';
import type {GroupBand, LaidOutGroup} from './types/containers.ts';
import type {Band} from './types/index.ts';
import type {CaptionBand, CaptionTitleIcon} from './types/text-bands.ts';

/** header: 'band' (ADR 0143 D1): the room above and below the title inside its band. */
const BAND_PAD = 8;
const bandHOf = (titleH: number): number => Math.ceil((titleH + 2 * BAND_PAD) / 4) * 4;

/** A banded group's band height at width `cw` (0 without a band): the title wraps at the frame's inner width less the icon. */
function groupBandH(band: GroupBand, ctx: LayoutCtx, cw: number): number {
  if (band.header !== 'band' || !band.title) return 0;
  const icon = band.icon === undefined ? 0 : ctx.roles.title + TITLE_ICON_GAP;
  return bandHOf(ctx.placeBoxLike(groupTitleBand(band), 0, 0, cw - 2 * (band.pad ?? 16) - icon, false).h);
}

/**
 * Banded groups side by side take the tallest band of their row (ADR 0143 D1), measured before the row is laid out. A group that needs
 * a taller band than its own is passed on as a copy carrying it (`bandH`); the rest are passed as they are. `rowOf(i)`: child i's row.
 */
export function withRowBands<B extends Band>(children: readonly B[], ctx: LayoutCtx, widthOf: (i: number) => number, rowOf: (i: number) => number = () => 0): B[] {
  const hs = children.map((c, i) => 'header' in c && c.header === 'band' ? groupBandH(c as GroupBand, ctx, widthOf(i)) : 0);
  const tallest = new Map<number, number>();
  hs.forEach((h, i) => { if (h) tallest.set(rowOf(i), Math.max(tallest.get(rowOf(i)) ?? 0, h)); });
  return children.map((c, i) => { const h = must(hs[i]), top = tallest.get(rowOf(i)) ?? 0; return h && h < top ? {...c, bandH: top} : c; });
}

/**
 * The band's fill (the frame's outline colour) and the title's ink (ADR 0143 D1): a written titleTone, else the page or the body colour,
 * whichever contrasts more with the fill as painted on the side drawn ('auto': the one whose worse side is better).
 */
function bandColours(band: GroupBand, ctx: LayoutCtx): {fill: string; ink: string; inkWritten?: true} {
  const {d, tones} = ctx;
  const fill = band.stroke ?? resolveBoxStyle(tones, band.tone ?? 'muted', d.day).stroke;
  if (band.titleTone !== undefined) return {fill, ink: textColorOf(tones, band.titleTone, d.day), inkWritten: true};
  const sides = d.appearance === 'auto' ? ['light', 'dark'] as const : [d.appearance];
  const worst = (ink: string): number => Math.min(...sides.map(a => {
    const p = paintOf(tones, a);
    return wcagRatio(p(ink), isDarkAppearance(a) && band.strokeDark !== undefined ? band.strokeDark : p(fill));
  }));
  return {fill, ink: worst(PALETTE.text) > worst(PALETTE.bg) ? PALETTE.text : PALETTE.bg};
}

/** A group stretched taller than its content by a row (ADR 0014 D2): the room to hand to the content, and where it goes. */
export interface GroupFill { slack: number; valign: 'center' | 'stretch' }

/** Least room (px) a row's stretch must leave a group's content before the content is moved: under it, the content stays at the top. */
export const GROUP_FILL_MIN = 16;
const GROUP_FILL_GRID = 4;
const GROUP_GAP_GROW_MAX = 16;

/**
 * How `slack` px are shared inside a group of `n` children: each of the n-1 gaps grows by up to 16px (in 4px steps), and what is
 * still left is split above and below, the top part on the grid.
 */
export function groupFillPlan(n: number, slack: number): {top: number; gap: number} {
  const floor4 = (v: number): number => Math.floor(v / GROUP_FILL_GRID) * GROUP_FILL_GRID;
  const gap = n > 1 ? Math.min(GROUP_GAP_GROW_MAX, floor4(slack / (n - 1))) : 0;
  return {gap, top: floor4((slack - gap * (n - 1)) / 2)};
}

export function layoutGroup(band: GroupBand, ctx: LayoutCtx, padX: number, cw: number): void {
  layoutGroupAt(band, ctx, padX, cw);
}

export function layoutGroupAt(band: GroupBand, ctx: LayoutCtx, padX: number, cw: number, fill?: GroupFill): void {
  const {d, roles, widthOf} = ctx;
  const gp = band.pad ?? 16;
  const top0 = ctx.y, startY = snapGrid(top0); // the frame sits on the grid; the cursor moves on from where it was (no drift)
  const frame: LaidOutGroup = {type: 'group', x: padX, y: startY, w: cw, h: 0, tone: band.tone ?? 'muted', dashed: band.dashed, frame: band.frame, ...(band.stroke === undefined ? {} : {stroke: band.stroke}), id: band.id, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), ...(band.valign === undefined ? {} : {valign: band.valign})};
  const at = ctx.laidOut.length;
  ctx.laidOut.push(frame); // pushed first so the frame is drawn under its children
  ctx.y += gp;
  const iconSize = band.icon === undefined ? 0 : roles.title; // a title-sized square left of the first line
  const iconGap = band.icon === undefined ? 0 : TITLE_ICON_GAP;
  const banded = band.header === 'band';
  if (banded) ctx.y = startY + BAND_PAD; // the band hangs from the frame's snapped top, the title 8px down in it
  if (band.title) {
    const t = ctx.placeBoxLike({...groupTitleBand(band), reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until})} as CaptionBand, padX + gp + iconSize + iconGap, ctx.y, cw - 2 * gp - iconSize - iconGap, false);
    const inkW = Math.max(0, ...t.wrappedRuns.flatMap(r => r.lines.map((_, i) => lineWidth(widthOf, r, i))));
    // no per-alignment move: in the narrowed box the text aligns as ever, and the icon glues to the widest line's
    // start, so the icon + text block starts/centres/ends with the content for left/centre/right on its own
    const inkX = t.align === 'center' ? t.x + (t.w - inkW) / 2 : t.align === 'right' ? t.x + t.w - inkW : t.x;
    t.inkBox = {x: inkX, y: t.y, w: inkW, h: t.h};
    if (band.icon !== undefined) {
      const run = must(t.wrappedRuns[0]);
      const ix = inkX - iconGap - iconSize, iy = t.y + run.size * 0.7 - iconSize / 2; // level with the first line's middle
      const titleIcon: CaptionTitleIcon = {name: band.icon, glyph: must(band.iconGlyph), x: ix, y: iy, size: iconSize, tone: t.tone};
      Object.assign(t, {titleIcon});
      frame.titleIcon = titleIcon; // the group draws it (renderGroup); the caption keeps it for HTML fallback detection
      // the icon is title-sized inside a 1.4em first line, so it never leaves the title's band: the ink only grows left
      t.inkBox = {x: ix, y: t.y, w: inkX + inkW - ix, h: t.h};
    }
    frame.title = t.text;
    ctx.laidOut.push(t);
    if (banded) {
      const h = Math.max(bandHOf(t.h), band.bandH ?? 0), c = bandColours(band, ctx);
      frame.band = {y: startY, h, fill: c.fill};
      Object.assign(t, {ink: c.ink, bandFill: c.fill, ...(c.inkWritten ? {inkWritten: true} : {})});
      if (frame.titleIcon) frame.titleIcon.ink = c.ink; // the same object the caption carries
      ctx.y = startY + h + gp; // the content 16px under the band
    } else ctx.y += t.h + d.gap / 2;
  }
  const only = band.children.length === 1 ? band.children[0] : undefined;
  const stretchOnly = fill?.valign === 'stretch' && only?.type === 'box';
  const plan = fill && !stretchOnly ? groupFillPlan(band.children.length, fill.slack) : {top: 0, gap: 0};
  ctx.y += plan.top;
  band.children.forEach((c, i) => {
    ctx.stack([c], padX + gp, cw - 2 * gp);
    if (i < band.children.length - 1) ctx.y += plan.gap;
  });
  if (fill && stretchOnly) { // the single box takes the whole room
    const box = ctx.laidOut[ctx.laidOut.length - 1] as unknown as {id?: string; h: number};
    box.h += fill.slack; ctx.y += fill.slack;
    if (box.id) ctx.setBox(box.id, box as never, box.h);
  }
  ctx.y = ctx.y - d.gap + gp;
  if (band.stamp) {
    frame.stamp = band.stamp;
    const fit = fitStamp(widthOf, band.stamp, roles, cw - 16);
    frame.stampW = fit.w;
    if (fit.lines) { frame.stampLines = fit.lines; frame.stampH = fit.h; if (fit.over) frame.stampOver = fit.over; }
    ctx.y += fit.h + STAMP_GAP;
  }
  frame.h = ctx.y - top0;
  frame.span = ctx.laidOut.length - at - 1; // its title and contents, nested groups and their contents included (ADR 0054 D5)
  if (fill) frame.h += fill.slack - (stretchOnly ? fill.slack : plan.top + plan.gap * (band.children.length - 1)); // what is left goes under the content
  ctx.y = top0 + frame.h; // (the contents were laid out from the cursor itself, not from the snapped top: only the frame is placed on the grid)
  if (band.id) {
    if (ctx.anchors.has(band.id)) ctx.claimed(band.id, 'a group takes an id that another box, group or row already has');
    ctx.anchors.set(band.id, {x: frame.x, y: frame.y, w: frame.w, h: frame.h});
  }
  ctx.y += d.gap;
  // A container may call layoutGroupAt directly to stretch this group.
  if (fill) markPlacedSource(ctx.laidOut, at, sourceOf(band));
}
