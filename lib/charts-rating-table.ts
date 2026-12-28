// The table harvey() and compare() both draw: criteria as rows, options as columns, a rating in every cell and, when the table is `ruled`,
// a note beside it behind a dashed line. A band says what a rating looks like (`RatingLook`); everything else is here.
import {partStep} from './parts.ts';
import {must} from './must.ts';
import {Canvas, fail, putAt} from './charts-base.ts';
import type {ChartGeom, LaidOutChartPart} from './charts-base.ts';

/** A rated cell (the note is drawn only in a ruled table), or null for a cell that is not rated (drawn as a dash). A null rating (compare() only) is a note with no mark: no rating, no dashed line, the note across the whole cell. */
export type RatedCell<T> = {rating: T; note?: string} | null;
export interface RatingTable<T> {
  rows: string[];
  rowIds?: (string | undefined)[];
  cols: string[];
  cells: RatedCell<T>[][];
  corner: string;
  highlight?: string[];
  /** A badge under highlighted column heads (compare() only): one more header line with a pill per highlighted column. */
  badge?: string;
  /** How to make room when the columns do not fit (default: fewer columns). A transposed compare() says to drop criteria or transpose. */
  fewer?: string;
  /** Tinted header, lines between the columns, and each cell split into its rating and its note. */
  ruled: boolean;
}
export interface RatingLook<T> {
  who: string;
  /** The room a rating takes: its column in a ruled table, and the narrowest a column may be in the others. */
  ratingW: number;
  ratingH: number;
  draw(c: Canvas, cx: number, cy: number, rating: T, of: string): void;
  /** The rating is a cell mark (CELL_MARKS): the PowerPoint export writes it as the cell's text. Else it is drawn over the table. */
  marks?: true;
  /** What goes under the table (a legend). */
  foot?: {h: number; draw(c: Canvas, tableBottom: number): void};
}

export function layoutRatingTable<T>(t: RatingTable<T>, look: RatingLook<T>, g: ChartGeom): LaidOutChartPart {
  const S = g.size, c = new Canvas(g.x, g.y, g.w, 100, S, g.widthOf, g.wrap), lh = c.lineH(), r1 = (v: number) => Math.round(v * 10) / 10, {who, ratingW} = look;
  const highlight = t.highlight ?? [], inset = t.ruled ? 8 : 4, boldHead = (k: string) => t.ruled || highlight.includes(k);
  // Kinsoku can leave a line one character past the width asked for (a small kana that may not start a line), so narrow the wrap until every line fits.
  const tryFit = (s: string, wrapW: number, limit: number, bold: boolean, breakLong?: boolean): string[] | null => {
    for (let w = wrapW; w > 0; w -= S / 2) { const ls = c.wrap(s, w, bold, breakLong); if (ls.every(l => c.tw(l, bold) <= limit + 0.5)) return ls; }
    return null;
  };
  const fit = (s: string, wrapW: number, limit: number, bold: boolean, what: string, breakLong?: boolean): string[] => {
    return tryFit(s, wrapW, limit, bold, breakLong) ?? fail(who, `${what} is too long for ${Math.round(limit)}px (shorten it, or raise width)`);
  };
  // The header column may not be narrower than the widest unbreakable piece of a name (plus the 8px padding each side), even above the cap.
  const atomW = (v: string, bold: boolean) => Math.max(...c.wrap(v, 1, bold).map(l => c.tw(l, bold)));
  const floorW = Math.max(...t.rows.map(r => atomW(r, true)), t.corner ? atomW(t.corner, false) : 0) + 16;
  const rowW = Math.max(floorW, Math.min(Math.max(...t.rows.map(r => c.tw(r, true)), t.corner ? c.tw(t.corner) : 0) + 16, g.w * (t.ruled ? 0.24 : 0.38)));
  const colW = (g.w - rowW) / t.cols.length, noteW = colW - ratingW - 16;
  if (t.ruled ? noteW < S * 4 : colW < ratingW) fail(who, `${t.cols.length} columns do not fit in ${Math.round(g.w)}px (raise width, or use ${t.fewer ?? 'fewer columns'})`);
  // #639: a column name or a note longer than its cell breaks inside the word, only when it does not fit whole (a column name even with
  // the narrower padding); row names keep words whole (the header column widens to its widest word)
  const heads = t.cols.map(k => (t.ruled ? tryFit(k, colW - 16, colW - 16, true) : null) ?? tryFit(k, colW - 8, colW - 4, boldHead(k)) ?? fit(k, t.ruled ? colW - 16 : colW - 8, colW - 4, boldHead(k), `the column name "${k}"`, true));
  const names = t.rows.map(r => fit(r, rowW - 16, rowW - 16, true, `the row name "${r}"`));
  const corner = t.corner ? fit(t.corner, rowW - 16, rowW - 16, false, 'the corner text') : [];
  const notes = t.cells.map(r => r.map(cell => {
    if (!t.ruled || !cell?.note) return [];
    const w = cell.rating === null ? colW - 16 : noteW;
    return tryFit(cell.note, w, w, false) ?? fit(cell.note, w, w, false, `the note "${cell.note}"`, true);
  }));
  const badge = t.badge;
  const headH0 = Math.max(corner.length, ...heads.map(l => l.length)) * lh + 12;
  const headH = headH0 + (badge === undefined ? 0 : lh + 4);
  const rowH = t.rows.map((_r, i) => Math.max(look.ratingH, Math.max(must(names[i]).length, ...must(notes[i]).map(l => l.length)) * lh + (t.ruled ? 16 : 10)));
  const bodyT = g.y + headH, bodyB = bodyT + rowH.reduce((a, b) => a + b, 0), footH = look.foot?.h ?? 0;
  c.h = g.height ?? headH + (bodyB - bodyT) + (look.foot ? footH + 8 : 0);
  if (g.height !== undefined && g.height < bodyB - g.y + footH) fail(who, `height ${g.height} is too small for ${t.rows.length} rows (need at least ${Math.ceil(bodyB - g.y + footH)})`);
  const left = g.x + rowW, centred = (cy: number, n: number) => cy - (n - 1) * lh / 2 + S * 0.36;
  const headBase = (n: number) => t.ruled ? centred(g.y + headH0 / 2, n) : g.y + headH0 - 8 - (n - 1) * lh;

  if (t.ruled) c.rect(g.x, g.y, g.w, headH, {fill: 'accent', op: 0.1});
  // highlighted columns are boxed under everything else
  putAt(c, 'under', () => t.cols.forEach((k, j) => { if (highlight.includes(k)) c.rect(r1(left + j * colW + 2), g.y, r1(colW - 4), r1(bodyB - g.y), {fill: 'accent', op: 0.08, stroke: 'accent', sw: 2}); }));
  // ADR 0054: the column heads are a part, a row (its name, its ratings, notes and the rule under it) another
  c.withPart(partStep('columns', 0, ''), () => {
    if (corner.length) c.lines(corner, g.x + inset, headBase(corner.length), 'start', 'muted');
    t.cols.forEach((k, j) => { const hd = must(heads[j]); c.lines(hd, left + (j + 0.5) * colW, headBase(hd.length), 'middle', 'text', {bold: boldHead(k)}); });
    if (badge !== undefined) putAt(c, 'over', () => t.cols.forEach((k, j) => {
      if (!highlight.includes(k)) return;
      const w = c.tw(badge, true) + 16;
      if (w > colW - 16) fail(who, 'highlightLabel が列の幅に入らない。短くする');
      const h = lh, x = left + (j + 0.5) * colW - w / 2, y = g.y + headH0 + 2, r = h / 2;
      c.path(`M${r1(x + r)},${r1(y)}H${r1(x + w - r)}A${r1(r)},${r1(r)} 0 0 1 ${r1(x + w)},${r1(y + r)}A${r1(r)},${r1(r)} 0 0 1 ${r1(x + w - r)},${r1(y + h)}H${r1(x + r)}A${r1(r)},${r1(r)} 0 0 1 ${r1(x)},${r1(y + h - r)}A${r1(r)},${r1(r)} 0 0 1 ${r1(x + r)},${r1(y)}Z`, {fill: 'accent'});
      c.text(badge, left + (j + 0.5) * colW, c.mid(y + h / 2), 'middle', 'bg', {bold: true});
    }));
    c.line(g.x, bodyT, g.x + g.w, bodyT, {stroke: 'text'});
  });
  let y = bodyT;
  t.rows.forEach((r, i) => c.withPart(partStep('row', t.rowIds?.[i] ?? i, r), () => {
    const rh = must(rowH[i]), name = must(names[i]), rid = t.rowIds?.[i], cy = y + rh / 2, key = rid ?? `#${i}`;
    c.lines(name, g.x + inset, centred(cy, name.length), 'start', 'text', {bold: true, of: key});
    if (rid) c.anchors.push({id: rid, x: g.x, y: r1(y), w: g.w, h: rh});
    must(t.cells[i]).forEach((cell, j) => {
      const cx = left + (j + 0.5) * colW;
      if (cell === null) { c.text('—', cx, c.mid(cy), 'middle', 'muted', {of: key}); return; }
      const rating = (rated: T, x: number) => look.marks ? look.draw(c, x, cy, rated, key) : putAt(c, 'over', () => look.draw(c, x, cy, rated, key));
      if (!t.ruled) { rating(cell.rating, cx); return; }
      const x = left + j * colW, note = must(must(notes[i])[j]);
      if (cell.rating === null) { c.lines(note, x + 8, centred(cy, note.length), 'start', 'text', {of: key}); return; }
      rating(cell.rating, x + ratingW / 2);
      c.line(x + ratingW, y + 6, x + ratingW, y + rh - 6, {stroke: 'muted', dash: '4,3', sw: 1, of: key});
      c.lines(note, x + ratingW + 8, centred(cy, note.length), 'start', 'text', {of: key});
    });
    y += rh;
    c.line(g.x, y, g.x + g.w, y, {stroke: i === t.rows.length - 1 ? 'text' : 'border'});
  }));
  if (t.ruled) t.cols.forEach((_k, j) => c.line(left + j * colW, g.y, left + j * colW, bodyB, {stroke: 'border'}));
  if (look.foot) putAt(c, 'over', () => look.foot?.draw(c, bodyB));
  return {...c.done(), tableSrc: ['rating', t as RatingTable<unknown>, [g.x, g.y, g.w, S], ratingW, !!look.marks, rowW, headH0, rowH, corner, heads, names, notes]};
}
