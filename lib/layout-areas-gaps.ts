import {areasColumns} from './areas.ts';
import {canvasSpan} from './canvas.ts';
import {ceil4, fanRoom, labelRoom} from './connect-rules.ts';
import type {LabelAxis} from './connect-rules.ts';
import {CANVAS_MIN_REGION_W, iconAnchored} from './layout-util.ts';
import {must} from './must.ts';
import type {AreasBand, ConnectBand} from './types/containers.ts';
import type {Roles, WidthOf} from './types/core.ts';
import type {Band} from './types/index.ts';
import type {BoxBand} from './types/text-bands.ts';

interface AreaGapContext {
  labelled: readonly ConnectBand[];
  /** labelled branch() fans from a bottom to a top: one between boxes of two rows one after the other widens `rowGap` (fanRoom()). */
  fans?: readonly {c: ConnectBand; from: string; to: string}[];
  idsIn(band: Band): Set<string>;
  /** parseRef with `row#2` read as the row (a step by number). */
  refOf(ref: string): {id: string; side: string; at: number};
  nodeDrop(band: Band, end: {id: string; side: string}, at: number | undefined, down: boolean, framed: boolean): number;
  onFrame(connect: ConnectBand, end: 'from' | 'to'): boolean;
  roles: Roles;
  widthOf: WidthOf;
}

/** Widen gaps between areas when an unobstructed connector needs label room. */
function areasLabelGaps(band: AreasBand, cw: number, {labelled, fans = [], idsIn, refOf, nodeDrop, onFrame, roles, widthOf}: AreaGapContext) {
  let gap = band.gap, rowGap = band.rowGap;
  const pairs: {lo: number; hi: number; need: number}[] = []; // the side-by-side pairs, checked again at the final gap
  const isBox = (i: number, id: string): boolean => { const c = band.children[i]; return c?.type === 'box' && c.id === id; };
  if (labelled.length) {
    const ids = band.children.map(c => idsIn(c)), place = band.place;
    const cellAt = new Map<string, number>(); // `${row}/${col}` -> the area there (missing: an empty cell)
    place.forEach((p, i) => { for (let r = p.row; r < p.row + p.rs; r++) for (let c = p.col; c < p.col + p.cs; c++) cellAt.set(`${r}/${c}`, i); });
    const empty = (rows: [number, number], cols: [number, number]): boolean => {
      for (let r = rows[0]; r < rows[1]; r++) for (let c = cols[0]; c < cols[1]; c++) if (cellAt.has(`${r}/${c}`)) return false;
      return true;
    };
    const overlap = (a0: number, an: number, b0: number, bn: number): [number, number] => [Math.max(a0, b0), Math.min(a0 + an, b0 + bn)];
    const span = (g: number, i: number): {x: number; w: number} => canvasSpan(areasColumns(band.colW, 0, cw, g), must(place[i]));
    // the distance between area `lo` (left) and `hi` (right) at gap g, spacer columns included
    const distance = (g: number, lo: number, hi: number): number => { const a = span(g, lo), b = span(g, hi); return b.x - (a.x + a.w); };
    for (const c of labelled) {
      const f = refOf(c.from), t = refOf(c.to);
      const i = ids.findIndex(k => k.has(f.id)), j = ids.findIndex(k => k.has(t.id));
      if (i < 0 || j < 0 || i === j) continue;
      const a = must(place[i]), b = must(place[j]);
      const rows = overlap(a.row, a.rs, b.row, b.rs), cols = overlap(a.col, a.cs, b.col, b.cs);
      const across = rows[0] < rows[1] && ((f.side === 'right' && t.side === 'left' && a.col + a.cs <= b.col) || (f.side === 'left' && t.side === 'right' && b.col + b.cs <= a.col));
      const down = cols[0] < cols[1] && ((f.side === 'bottom' && t.side === 'top' && a.row + a.rs <= b.row) || (f.side === 'top' && t.side === 'bottom' && b.row + b.rs <= a.row));
      if (across) {
        const [lo, hi] = a.col < b.col ? [i, j] : [j, i], L = must(place[lo]), H = must(place[hi]);
        if (!empty(rows, [L.col + L.cs, H.col])) continue;
        const need = labelRoom(c.label as string, c.chip, 'horizontal', c.labelAt, roles, widthOf);
        if (!Number.isFinite(need)) continue;
        pairs.push({lo, hi, need});
        if (distance(band.gap, lo, hi) >= need) continue; // a figure that leaves the room keeps its gap
        // the distance is linear in the gap: (k + 1) gaps and the spacer columns' share of what the gaps leave
        const k = H.col - L.col - L.cs, n = band.colW.length, total = band.colW.reduce((x, y) => x + y, 0);
        const share = band.colW.slice(L.col + L.cs, H.col).reduce((x, y) => x + y, 0) / total, per = k + 1 - share * (n - 1);
        let g = per > 0 ? Math.max(band.gap, ceil4((need - share * cw) / per)) : band.gap;
        while (g < cw && distance(g, lo, hi) < need) g += 4; // the columns are whole 4px steps: add a step until the real distance is enough
        gap = Math.max(gap, g);
      } else if (down) {
        const [hiI, loI] = a.row < b.row ? [i, j] : [j, i], U = must(place[hiI]), D = must(place[loI]);
        if (!empty([U.row + U.rs, D.row], cols)) continue;
        const [top, bottom] = a.row < b.row ? [f, t] : [t, f];
        // two boxes placed directly in areas of the same columns, joined at the same `@t`, are joined by a vertical line; a node (icon
        // above its text) only at its middle. Anything else is 'slanted' (the safe side), as in D1's stacks.
        const vertical = isBox(hiI, top.id) && isBox(loI, bottom.id) && U.col === D.col && U.cs === D.cs && top.at === bottom.at
          && (top.at === 0.5 || (!iconAnchored(band.children[hiI] as BoxBand) && !iconAnchored(band.children[loI] as BoxBand)));
        const axis: LabelAxis = vertical ? 'vertical' : 'slanted';
        // rows between the two (filled in other columns): their heights add to the route but are not known before layout, so such a
        // pair is not widened (the checks report it if it is still short)
        if (D.row > U.row + U.rs) continue;
        const drop = nodeDrop(band.children[loI] as Band, a.row < b.row ? t : f, c.labelAt, a.row < b.row, onFrame(c, a.row < b.row ? 'to' : 'from'));
        const need = labelRoom(c.label as string, c.chip, axis, c.labelAt, roles, widthOf) + drop, fails = labelRoom(c.label as string, c.chip, axis, c.labelAt, roles, widthOf, 0) + drop;
        // the rows are on the 4px grid, so the route is the row gap (plus how deep the ends sit in their areas). A gap the checks already
        // pass stays as it is; one that does not grows to the room with its margin.
        if (Number.isFinite(need) && band.rowGap < fails) rowGap = Math.max(rowGap, ceil4(need));
      }
    }
    // growing the column gap must not squeeze an area: each keeps >= 70% of its width (and the 96px every area needs), or the gap stays as
    // declared (the checks report the label, with the gap it needs)
    // a wider gap can take a step off a spacer column (areasColumns cuts every column to whole steps): every pair must fit at the final gap
    if (gap !== band.gap) while (gap < cw && pairs.some(q => distance(gap, q.lo, q.hi) < q.need)) gap += 4;
    if (gap !== band.gap) {
      const fits = place.every((_p, i) => { const before = span(band.gap, i).w, after = span(gap, i).w; return after >= Math.max(0.7 * before, Math.min(before, CANVAS_MIN_REGION_W)); });
      if (!fits) gap = band.gap;
    }
  }
  for (const q of fans) {
    const i = band.children.findIndex((_c, k) => isBox(k, q.from)), j = band.children.findIndex((_c, k) => isBox(k, q.to));
    const a = band.place[i], b = band.place[j];
    // only the line to the area right below (the same columns: a straight line) counts; the bent lines' labels slide off the source's
    // column. Boxes deeper in a group, or rows further apart, are left to the checks; the route can be 2px longer than the gap
    if (!a || !b || a.row + a.rs !== b.row || a.col !== b.col || a.cs !== b.cs) continue;
    const {need, fails} = fanRoom(q.c, roles, widthOf, true, false);
    if (band.rowGap + 2 < fails) rowGap = Math.max(rowGap, ceil4(need));
  }
  return {gap, rowGap};
}

function areasGroupWidths(band: AreasBand, width: number, gap: number) {
  const columns = areasColumns(band.colW, 0, width, gap);
  return band.children.flatMap((child, i) => child.type === 'group'
    ? [{children: child.children, width: canvasSpan(columns, must(band.place[i])).w - 2 * (child.pad ?? 16)}]
    : []);
}

export const areasPrelayout = {labelGaps: areasLabelGaps, groupWidths: areasGroupWidths};
