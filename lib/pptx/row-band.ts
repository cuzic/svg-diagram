import {boxIconDrawable, boxPptxIn} from './box-band.ts';
import type {LaidOutOf} from '../band-table.ts';
import {visibleAt} from '../reveal-visibility.ts';
import {must} from '../must.ts';
import {colSlots} from '../layout-util.ts';
import {fitConnector, siteIndex} from './geom.ts';
import {namedAs} from './prims.ts';
import {groupXml} from './shapes.ts';
import {rowArrowXml} from './row-arrow.ts';
import {approvalDrawable, approvalXml} from './approval.ts';
import type {Glue} from './connector-geometry-xml.ts';
import type {PptxAdapter} from './adapter.ts';

export const rowPptx: PptxAdapter<LaidOutOf<'row'>> = (band, ctx) => {
  const shown = band.children.filter(c => visibleAt(c, ctx.stage));
  if (!shown.every(c => boxIconDrawable(c, ctx)) || !(band.approvals ?? []).every(a => approvalDrawable(a))) return undefined; // a picture (ADR 0096 D2)
  const gid = ctx.next();
  // a row({id}) names its slots (`id#2`, `id#2-3`, layout-row.ts): its box answers to that name too (slide-core.ts glues a connect to it only where the end is on the box's edge)
  const slots = colSlots(band.children); // a child with no `col` takes the next column: the n-th child on a row without `cols`
  // a row with no id still keys its boxes for its own arrows, under a name no connect can write (it starts with a NUL)
  const slotOf = (c: (typeof band.children)[number]): string | undefined => {
    const s = slots[band.children.indexOf(c)];
    return s ? `${band.id ?? `\0row${gid}`}#${s.span > 1 ? `${s.col}-${s.col + s.span - 1}` : s.col}` : undefined;
  };
  const inner = shown.map(c => boxPptxIn(c, ctx, slotOf(c))).join('');
  const group = groupXml(gid, namedAs('row', '', band.id), band, inner);
  const nearest = (x: number, y: number) => band.children.map(c => ({c, d: Math.min(Math.abs(x - c.x), Math.abs(x - c.x - c.w), Math.abs(y - c.y), Math.abs(y - c.y - c.h))})).sort((u, v) => u.d - v.d)[0];
  const rowGlue = (x: number, y: number): Glue | undefined => {
    const n = nearest(x, y), name = n && (n.c.id ?? slotOf(n.c)), shape = name ? ctx.glue.get(name) : undefined;
    return n && shape && n.d <= 2 ? {id: shape.id, idx: siteIndex(n.c, {x, y}, '')} : undefined;
  };
  const arrows = band.arrows.flatMap((a, i) => {
    if (ctx.stage !== undefined && (!visibleAt(must(band.children[i]), ctx.stage) || !visibleAt(must(band.children[i + 1]), ctx.stage))) return [];
    const fit = fitConnector([{x: a.x1, y: a.y1}, {x: a.x2, y: a.y2}]);
    return fit.ok ? [rowArrowXml(ctx.next(), `row-arrow-${i}`, fit.x, rowGlue(a.x1, a.y1), rowGlue(a.x2, a.y2))] : [];
  });
  // the approval chips (ADR 0096 D4) over their arrows, shown with them
  const chips = (band.approvals ?? []).filter(a => ctx.stage === undefined || (visibleAt(must(band.children[a.after - 1]), ctx.stage) && visibleAt(must(band.children[a.after]), ctx.stage))).map(a => approvalXml(a, ctx, band.dim || (!!band.children[a.after - 1]?.dim && !!band.children[a.after]?.dim))); // dimmed when both steps beside it are
  return group + arrows.join('') + chips.join('');
};
