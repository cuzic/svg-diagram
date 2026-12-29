import type {LayoutCtx} from './layout-ctx.ts';
import {snapshotCtx, restoreCtx} from './layout-ctx.ts';
import {GROUP_FILL_MIN, layoutGroupAt, withRowBands} from './layout-group.ts';
import type {GroupFill} from './layout-group.ts';
import {evenSplit, rowChildGeometry, snapGrid} from './layout-util.ts';
import {registerRowSlots} from './layout-row.ts';
import {withFitWidths} from './layout-box-like.ts';
import {must} from './must.ts';
import type {GroupRowBand, LaidOutGroup, LaidOutRow} from './types/containers.ts';

export function layoutGroupRow(band: GroupRowBand, ctx: LayoutCtx, padX: number, cw: number): void {
  const {d} = ctx;
  // Each child is laid out as if stacked alone at its own x / width, all starting at the row's top; afterwards every
  // frame / box is stretched to the tallest one. A framed group left GROUP_FILL_MIN px or more of room by that stretch is laid
  // out again with the room handed to its content (centred by default; group({valign}) changes it: ADR 0014 D2).
  const rowGap = ctx.gapForLabels(band, cw);
  const {widths, xOffsets} = rowChildGeometry({...withFitWidths(band, ctx.widthOf, ctx.roles), gap: rowGap}, cw), even = evenSplit(band);
  const top0 = ctx.y, rowTop = snapGrid(top0); // on the grid; the cursor moves on from where it was (no drift)
  const before = snapshotCtx(ctx);
  const children = withRowBands(band.children, ctx, i => must(widths[i]));
  const place = (fills: (GroupFill | undefined)[]) => {
    const stretch: ((h: number) => void)[] = [], natural: number[] = [];
    let rowHeight = 0;
    children.forEach((child, i) => {
      ctx.y = top0;
      const x = padX + must(xOffsets[i]), w = must(widths[i]);
      if (child.type === 'box') {
        const c = ctx.placeBoxLike(child, x, rowTop, w, true);
        const rw: LaidOutRow = {type: 'row', x, y: rowTop, w, h: c.h, children: [c], arrows: [], ...(even ? {evenSplit: true as const} : {})};
        ctx.laidOut.push(rw);
        natural.push(c.h);
        rowHeight = Math.max(rowHeight, c.h);
        stretch.push(h => { c.h = rw.h = h; if (c.id) ctx.setBox(c.id, c as never, h); });
      } else {
        const frame = ctx.laidOut.length, fill = fills[i];
        if (fill) layoutGroupAt(child, ctx, x, w, fill); else ctx.stack([child], x, w);
        const f = ctx.laidOut[frame] as LaidOutGroup; // ctx.stack() pushes a group's frame first
        if (even) f.evenSplit = true;
        natural.push(f.h);
        rowHeight = Math.max(rowHeight, f.h);
        stretch.push(h => { f.h = h; if (child.id) ctx.anchors.set(child.id, {x: f.x, y: f.y, w: f.w, h}); });
      }
    });
    return {rowHeight, natural, stretch};
  };
  let placed = place([]);
  const fills = band.children.map((c, i): GroupFill | undefined => {
    // a frameless group (also what a caption / table in a row is wrapped in) stays at the top unless it asks for a valign
    if (c.type !== 'group' || c.valign === 'top' || (c.frame === false && c.valign === undefined)) return undefined;
    const slack = placed.rowHeight - must(placed.natural[i]);
    return slack >= GROUP_FILL_MIN ? {slack, valign: c.valign ?? 'center'} : undefined;
  });
  if (fills.some(Boolean)) { // start the row over: take back what the first pass registered (ids, connectors), then lay it out with the room
    restoreCtx(ctx, before);
    placed = place(fills);
  }
  const {rowHeight, stretch} = placed;
  stretch.forEach(s => s(rowHeight));
  registerRowSlots(ctx, band.id, band, rowTop, rowHeight, padX, cw, rowGap, widths.map((w, i) => ({x: padX + must(xOffsets[i]), y: rowTop, w, h: rowHeight})));
  ctx.y = top0 + rowHeight + d.gap;
}
