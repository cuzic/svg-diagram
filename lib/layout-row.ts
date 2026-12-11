import type {LayoutCtx, RowLike} from './layout-ctx.ts';
import {layoutBoxContent} from './layout-text.ts';
import {BOX_PAD_X, ICON_SIZE, TOP_ICON_GAP, gridColumns, rowChildGeometry, snapGrid, stepBadgeGeom, topIcon} from './layout-util.ts';
import {must} from './must.ts';
import {approvalAt, approvalSize} from './approval.ts';
import {TooWideError} from './too-wide.ts';
import {narrowRun} from './narrow-wrap-findings.ts';
import type {RowArrow, RowBand} from './types/containers.ts';
import type {Rect} from './types/core.ts';
import type {BoxBand} from './types/text-bands.ts';

// row({id}): the row itself is an anchor, and so is each of its columns (`id#5`, `id#5-6`; the n-th child on a row without `cols`).
export function registerRowSlots(ctx: Pick<LayoutCtx, 'anchors' | 'areaIds' | 'claimed'>, id: string | undefined, band: RowLike, rowTop: number, rowHeight: number, padX: number, cw: number, gap: number, placed: Rect[]): void {
  if (!id) return;
  if (ctx.anchors.has(id)) ctx.claimed(id, 'a row takes an id that another box, group or row already has');
  ctx.anchors.set(id, {x: padX, y: rowTop, w: cw, h: rowHeight});
  ctx.areaIds.add(id);
  if (band.cols) {
    const cols = band.cols, colW = (cw - (cols - 1) * gap) / cols, grid = gridColumns(cw, cols, gap, {centerGutter: cols === 12}); // the same column edges the row's children sit on
    const left = (c: number): number => grid ? must(grid.x[c]) : c * (colW + gap), right = (c: number): number => grid ? must(grid.x[c]) + must(grid.w[c]) : c * (colW + gap) + colW;
    for (let a = 1; a <= cols; a++) for (let b = a; b <= cols; b++) {
      const key = b === a ? `${id}#${a}` : `${id}#${a}-${b}`;
      if (ctx.anchors.has(key)) ctx.claimed(key, 'a row column collides with an existing id');
      ctx.anchors.set(key, {x: padX + left(a - 1), y: rowTop, w: right(b - 1) - left(a - 1), h: rowHeight});
      ctx.areaIds.add(key);
    }
  } else {
    const put = (key: string, r: Rect) => { if (ctx.anchors.has(key)) ctx.claimed(key, 'a row column collides with an existing id'); ctx.anchors.set(key, r); ctx.areaIds.add(key); };
    placed.forEach((r, i) => put(`${id}#${i + 1}`, {x: r.x, y: rowTop, w: r.w, h: rowHeight}));
    for (let a = 0; a < placed.length; a++) for (let b = a + 1; b < placed.length; b++) put(`${id}#${a + 1}-${b + 1}`, {x: must(placed[a]).x, y: rowTop, w: must(placed[b]).x + must(placed[b]).w - must(placed[a]).x, h: rowHeight});
  }
}

/** A step box of a steps() row whose title the badge's indent breaks into a 1-character piece where the title alone wraps into fewer lines
 *  (a title that wraps into whole pieces beside the badge keeps it there; with the icon on top, also one that reads as vertical text). */
function badgeAbove(c: RowBand['children'][number], w: number, ctx: LayoutCtx): boolean {
  const b = c as BoxBand, lines = (x: BoxBand) => layoutBoxContent(x, w - 2 * (b.padX ?? BOX_PAD_X), ctx.widthOf, ctx.roles, ctx.wrap).wrappedRuns[0]?.lines ?? [];
  if (b.step == null || !b.title) return false;
  const beside = lines(b);
  const fewer = lines({...b, step: undefined}).length < beside.length;
  // a steps box with its icon on top (ADR 0112): also where the title beside the badge reads as vertical text (text-narrow-wrap)
  return beside.length > 1 && fewer && (beside.some(l => [...l.trim()].length <= 1) || (topIcon(b) && narrowRun({text: b.title, lines: beside}) !== undefined));
}

type Child = RowBand['children'][number];
/** ADR 0112: a steps() box whose icon goes on top ('top', iconPosition 'top') or is decided here ('auto'). */
const stepIconOf = (c: Child): true | 'auto' | undefined => (c as {stepIcon?: true | 'auto'}).stepIcon;

/**
 * Where the icons of a steps() row go (ADR 0112), once the boxes' widths are known. First a box ('auto' or 'top') whose inside is narrower
 * than the icon cannot hold it anywhere: the icon is left out (`iconDropped`, the steps-icon-dropped warning). Then 'auto', in a row
 * where every step has an icon: on top for every icon box of the row when beside its icon some text run of a box reads as vertical text
 * (narrowRun, as text-narrow-wrap reads it) and on top that run takes fewer lines; else they stay on the left. A row with no steps icon
 * is returned as it is.
 */
export function placeStepIcons(children: readonly Child[], widths: readonly number[], ctx: Pick<LayoutCtx, 'widthOf' | 'roles' | 'wrap'>): readonly Child[] {
  if (!children.some(stepIconOf)) return children;
  const inner = (i: number, c: Child) => must(widths[i]) - 2 * ((c as BoxBand).padX ?? BOX_PAD_X);
  const onTop = (c: Child): BoxBand => ({...(c as BoxBand), iconAt: 'top', iconSize: ICON_SIZE, align: (c as BoxBand).align ?? 'center'});
  const runs = (b: BoxBand, w: number) => layoutBoxContent(b, w, ctx.widthOf, ctx.roles, ctx.wrap).wrappedRuns;
  const fits = (c: Child, i: number) => inner(i, c) >= ICON_SIZE;
  const top = children.every(c => stepIconOf(c) === 'auto') && children.some((c, i) => {
    if (!fits(c, i)) return false;
    const beside = runs(c as BoxBand, inner(i, c)), above = runs(onTop(c), inner(i, c));
    return beside.some((r, k) => narrowRun(r) !== undefined && (above[k]?.lines.length ?? Infinity) < r.lines.length);
  });
  return children.map((c, i) => {
    const how = stepIconOf(c);
    if (how === undefined) return c;
    const {stepIcon: _m, ...box} = c as BoxBand & {stepIcon?: unknown}; // the marker stays out of the laid-out box
    if (fits(c, i)) return how === 'auto' && !top ? box : onTop(box);
    // the icon left out: the box as one without an icon (the centring 'top' wrote with the icon goes with it; steps() writes no align of its own)
    const {icon, iconGlyph: _g, iconAt: _a, iconSize: _s, iconTone: _t, align: _al, ...rest} = box as BoxBand;
    return {...rest, iconDropped: icon} as BoxBand;
  });
}

export function layoutRow(band: RowBand, ctx: LayoutCtx, padX: number, cw: number): void {
  const {d} = ctx, top = snapGrid(ctx.y); // the row sits on the grid; the cursor moves on from where it was
  const rowGap = Math.max(ctx.gapForLabels(band, cw), approvalGap(band, cw, ctx));
  const {widths, xOffsets} = rowChildGeometry({...band, gap: rowGap}, cw);
  const children = placeStepIcons(band.children, widths, ctx);
  // a steps() row: when one numbered box needs its badge above the title, every badge of the row goes above (the titles stay on one baseline).
  // A row with a left icon keeps every badge beside its title: moving the icon down with it is not done, and a mix would put the badges at two
  // heights. An icon on top (ADR 0112) has the badge below it, on a line of its own (stepBadgeAt).
  const above = !children.some(c => (c as BoxBand).icon && !topIcon(c as BoxBand)) && children.some((c, i) => (c as {stepRow?: boolean}).stepRow && badgeAbove(c, must(widths[i]), ctx));
  const placedChildren = children.map((child, i) => {
    if (!above || !(child as {stepRow?: boolean}).stepRow ) return ctx.placeBoxLike(child, padX + must(xOffsets[i]), top, must(widths[i]), true);
    // the badge on a line of its own: the title is laid out without the badge's indent (as a box without a step), then the title and the box move down by the badge's height
    const p = ctx.placeBoxLike({...child, step: undefined}, padX + must(xOffsets[i]), top, must(widths[i]), true), shift = 2 * stepBadgeGeom(ctx.roles).r + TOP_ICON_GAP;
    Object.assign(p, {step: (child as BoxBand).step, stepAbove: true});
    p.h += shift;
    p.wrappedRuns = p.wrappedRuns.map(r => ({...r, lineYs: r.lineYs.map(y => y + shift)}));
    return p;
  });
  const rowHeight = Math.max(...placedChildren.map(c => c.h));
  for (const c of placedChildren) { c.h = rowHeight; if (c.id) ctx.setBox(c.id, c as never, rowHeight); }

  const arrows: RowArrow[] = [];
  if (band.arrows === 'between') {
    for (let i = 0; i < placedChildren.length - 1; i++) {
      const a = must(placedChildren[i]), b = must(placedChildren[i + 1]);
      const y = top + rowHeight / 2;
      arrows.push({x1: a.x + a.w, y1: y, x2: b.x, y2: y});
    }
  }

  // an approval chip sits on its arrow, in the middle of the line the arrowhead leaves (the gap is wide enough: approvalGap)
  const approvals = band.approvals?.map(a => {
    const l = must(placedChildren[a.after - 1]), r = must(placedChildren[a.after]);
    return {...approvalAt(a, (l.x + l.w + APPROVAL_ARM_IN + r.x - APPROVAL_ARM_OUT) / 2, top + rowHeight / 2, ctx.roles, ctx.widthOf), after: a.after};
  });
  registerRowSlots(ctx, band.id, band, top, rowHeight, padX, cw, rowGap, placedChildren);
  ctx.laidOut.push({type: 'row', id: band.id, x: padX, y: top, w: cw, h: rowHeight, children: placedChildren, arrows, ...(approvals?.length ? {approvals} : {})});
  ctx.y += rowHeight + d.gap;
}

/** The room an approval chip leaves on its arrow: the line before it, and the line and the arrowhead (17.5px) after it (px). */
export const APPROVAL_ARM_IN = 12, APPROVAL_ARM_OUT = 24;
/** The smallest width a box of a row keeps when its gaps widen for approval chips. */
const MIN_BOX_W = 80;

/**
 * The gap a row with approval chips needs (ADR 0096 D4): every gap is as wide as the widest chip and an arm of the arrow on each side, so the
 * chips sit alike. A row too narrow for that (its boxes would be under MIN_BOX_W) is an error that says how wide the row must be.
 */
export function approvalGap(band: Pick<RowBand, 'approvals' | 'children' | 'gap'>, cw: number, ctx: Pick<LayoutCtx, 'roles' | 'widthOf'>): number {
  if (!band.approvals?.length) return band.gap;
  const widest = Math.max(...band.approvals.map(a => approvalSize(a.label, ctx.roles, ctx.widthOf).w));
  const gap = Math.max(band.gap, Math.ceil((widest + APPROVAL_ARM_IN + APPROVAL_ARM_OUT) / 4) * 4), n = band.children.length;
  if ((cw - (n - 1) * gap) / n < MIN_BOX_W) {
    throw new TooWideError(`steps(): the approval chips need gaps of ${gap}px between the ${n} steps, which leaves the steps under ${MIN_BOX_W}px in a row ${Math.round(cw)}px wide: the row needs ${n * MIN_BOX_W + (n - 1) * gap}px. Shorten the approval labels, use fewer steps, or give the figure more width`);
  }
  return gap;
}
