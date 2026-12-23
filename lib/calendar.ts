// calendar()'s layout (ADR 0130 D2, D4 to D7): the weeks as rows of seven cells, one table across months; each cell holds the day's
// number, the tiers of the bands passing that week, and the chips of the day. Every shape's x, y, width and height is a multiple of 4
// (D7), so the SVG passes lint-svg's 4px grid check with no exclusion. What does not fit goes to a numbered list under the table (D6).
import {textWidth} from './atoms.ts';
import type {PublicEnv, TextItem} from './band-def.ts';
import {calendarDay, calendarHeading, cellLabel, isFirstOfMonth, listDate, listRange, weekdayName, weekdayOf} from './calendar-axis.ts';
import type {CalendarLang} from './calendar-axis.ts';
import {inkBaseline} from './badge.ts';
import {stampLineH} from './layout-util.ts';
import {must} from './must.ts';
import {partStep} from './parts.ts';
import {tableBadgeColors} from './table-badge.ts';
import {PALETTE} from './tokens.ts';
import type {FontFamily, Roles} from './types/core.ts';
import type {CalendarBand, CalendarOff, CalendarText, CalendarTone, LaidOutCalendar} from './types/calendar.ts';
import {wrapText} from './wrap.ts';

/** Up to the next multiple of 4 (a hair of float error does not round up a whole step). */
export const ceil4 = (v: number): number => Math.ceil(v / 4 - 1e-9) * 4;
const MAX_TIERS = 3;
const OFF_WORD = {ja: '休み', en: 'Off'} as const;
const day = (s: string): number => must(calendarDay(s));
const offRange = (o: CalendarOff): [number, number] => ('on' in o ? [day(o.on), day(o.on)] : [day(o.from), day(o.to)]);
const offLabel = (o: CalendarOff, lang: CalendarLang): string => o.label ?? OFF_WORD[lang];
/** 'ほか 2 件' / '+2 more', or '+2' where that does not fit. */
const moreWords = (n: number, lang: CalendarLang): [string, string] => [lang === 'en' ? `+${n} more` : `ほか ${n} 件`, `+${n}`];

/** Every text the layout measures: [text, size, weight, font]. Numbers are measured as their digits. */
export function calendarTexts(data: CalendarBand, roles: Roles): [string, number, number, FontFamily][] {
  const lang = data.lang ?? 'ja', N = roles.note, out: [string, number, number, FontFamily][] = [];
  const from = day(data.from), to = day(data.to);
  const note = (t: string, weight = 400) => out.push([t, N, weight, 'sans']);
  out.push([calendarHeading(from, to, lang), roles.body, 700, 'sans']);
  for (let wd = 0; wd < 7; wd++) note(weekdayName(wd, lang), 700);
  for (let d = from; d <= to; d++) { note(cellLabel(d, false, lang)); note(cellLabel(d, true, lang)); note(listDate(d, lang)); }
  for (const s of data.spans) { note(s.label); note(listRange(day(s.from), day(s.to), lang)); }
  for (const e of data.events) note(e.label);
  for (const o of data.off) { note(offLabel(o, lang)); note(listRange(...offRange(o), lang)); }
  note(`${moreWords(0, lang)[0]} 0123456789 +()/〜–`);
  return out;
}

interface Item {kind: 0 | 1 | 2; /** off, span, event */ index: number; at: number; numbered: boolean; n?: number; tone: CalendarTone; date: string; label: string; part: string}

export function layoutCalendar(data: CalendarBand, env: PublicEnv): {laid: LaidOutCalendar; h: number; texts: TextItem[]} {
  const {roles, widthOf} = env, gs = env.geometryScale ?? 1, lang = data.lang ?? 'ja', N = roles.note;
  const G = (v: number) => ceil4(v * gs), g4 = G(4), L = ceil4(stampLineH(roles));
  const x0 = ceil4(env.x), y0 = ceil4(env.y), cw = Math.floor((env.w - (x0 - env.x)) / 7 / 4) * 4, inner = cw - 2 * g4;
  const width = (t: string, weight = 400, size = N) => textWidth(widthOf, t, size, weight);
  const from = day(data.from), to = day(data.to), ws = data.weekStart === 'mon' ? 1 : 0, maxPerDay = data.maxPerDay ?? 3, listAll = data.labels === 'list';
  const colOf = (d: number) => (weekdayOf(d) - ws + 7) % 7, first = from - colOf(from), rows = Math.floor((to - colOf(to) - first) / 7) + 1;
  const rowOf = (d: number) => Math.floor((d - first) / 7), inRange = (d: number) => d >= from && d <= to;
  const cellDay = (r: number, c: number) => first + 7 * r + c;
  const colors = (tone: CalendarTone) => tableBadgeColors(tone, env.theme, env.tones);

  // days off (D4): the cell is filled; its name is the first chip tier
  const offOf = new Map<number, number>();
  data.off.forEach((o, i) => { const [a, b] = offRange(o); for (let d = Math.max(a, from); d <= Math.min(b, to); d++) offOf.set(d, i); });
  const offNamed = data.off.map(o => !listAll && width(offLabel(o, lang)) <= inner);

  // bands (D5): cut at each week, tiers per week (start, longer first, written order), at most 3; the rest are hidden and counted
  interface Piece {span: number; a: number; b: number; left: boolean; right: boolean; tier: number}
  const pieces: Piece[] = [], hiddenOn = new Map<number, number>(), hiddenSpan = new Set<number>();
  const byWeek: Piece[][] = Array.from({length: rows}, () => []);
  data.spans.forEach((s, i) => {
    const sa = day(s.from), sb = day(s.to), a = Math.max(sa, from), b = Math.min(sb, to);
    for (let r = rowOf(a); r <= rowOf(b); r++) {
      const pa = Math.max(a, first + 7 * r), pb = Math.min(b, first + 7 * r + 6);
      must(byWeek[r]).push({span: i, a: pa, b: pb, left: pa > sa, right: pb < sb, tier: -1});
    }
  });
  let spanRows = 0;
  for (const week of byWeek) {
    const tiers: Piece[][] = [];
    for (const p of week.toSorted((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a) || x.span - y.span)) {
      let t = tiers.findIndex(list => list.every(q => q.b < p.a || q.a > p.b));
      if (t < 0) t = tiers.length;
      if (t >= MAX_TIERS) {
        hiddenSpan.add(p.span);
        for (let d = p.a; d <= p.b; d++) hiddenOn.set(d, (hiddenOn.get(d) ?? 0) + 1);
        continue;
      }
      (tiers[t] ??= []).push(p);
      p.tier = t;
      pieces.push(p);
    }
    spanRows = Math.max(spanRows, tiers.length);
  }
  const mark = G(10);
  const room = (p: Piece) => (p.b - p.a + 1) * cw - 4 * g4 - (p.left ? mark : 0) - (p.right ? mark : 0);
  const spanNamed = data.spans.map((s, i) => !listAll && pieces.some(p => p.span === i && width(s.label) <= room(p)));

  // the day's events (D6): over maxPerDay, or a hidden band passing, the last tier says 'ほか N 件'
  const eventsOn = new Map<number, number[]>();
  data.events.forEach((e, i) => { const d = day(e.on); eventsOn.set(d, [...(eventsOn.get(d) ?? []), i]); });
  const shown = new Set<number>(), moreOn = new Map<number, number>();
  for (let d = from; d <= to; d++) {
    const evs = eventsOn.get(d) ?? [], hid = hiddenOn.get(d) ?? 0, over = evs.length + hid > maxPerDay;
    const keep = over ? evs.slice(0, maxPerDay - 1) : evs;
    keep.forEach(i => shown.add(i));
    if (over || hid) moreOn.set(d, evs.length - keep.length + hid);
  }
  const chipW = (t: string) => ceil4(width(t) + G(8));
  const eventNamed = data.events.map(e => !listAll && chipW(e.label) <= inner);

  // the list (D6): what is numbered or not drawn, by date, kind (off, band, event) and written order; numbers in that order
  const items: Item[] = [];
  data.off.forEach((o, i) => {
    if (offNamed[i] || ![...offOf.values()].includes(i)) return;
    const [a, b] = offRange(o);
    items.push({kind: 0, index: i, at: a, numbered: true, tone: 'muted', date: listRange(a, b, lang), label: offLabel(o, lang), part: partStep('off', i, offLabel(o, lang))});
  });
  data.spans.forEach((s, i) => {
    const numbered = !spanNamed[i] && pieces.some(p => p.span === i);
    if (!numbered && !hiddenSpan.has(i)) return;
    const a = day(s.from), b = day(s.to);
    items.push({kind: 1, index: i, at: a, numbered, tone: s.tone ?? 'accent', date: listRange(a, b, lang), label: s.label, part: partStep('span', i, s.label)});
  });
  data.events.forEach((e, i) => {
    if (shown.has(i) && eventNamed[i]) return;
    const a = day(e.on);
    items.push({kind: 2, index: i, at: a, numbered: shown.has(i), tone: e.tone ?? 'plain', date: listDate(a, lang), label: e.label, part: partStep('event', i, e.label)});
  });
  items.sort((p, q) => p.at - q.at || p.kind - q.kind || p.index - q.index);
  let next = 1;
  for (const it of items) if (it.numbered) it.n = next++;
  const numberOf = (kind: Item['kind'], i: number) => items.find(it => it.kind === kind && it.index === i)?.n;

  // the chip tiers of each day (D4): the day off's name, the events (names one per tier, numbers packed), 'ほか N 件'
  interface Chip {text: string; tone: CalendarTone | null; part?: string; w: number}
  const tiersOf = new Map<number, Chip[][]>();
  let chipRows = 1;
  for (let d = from; d <= to; d++) {
    const tiers: Chip[][] = [];
    let packing = false;
    const own = (c: Chip) => { tiers.push([c]); packing = false; };
    const pack = (c: Chip) => {
      const last = tiers.at(-1);
      if (packing && last && last.reduce((s, x) => s + x.w + g4, 0) + c.w <= inner) last.push(c);
      else { tiers.push([c]); packing = true; }
    };
    const off = offOf.get(d);
    if (off !== undefined) {
      const o = must(data.off[off]), part = partStep('off', off, offLabel(o, lang));
      if (offNamed[off]) own({text: offLabel(o, lang), tone: null, part, w: width(offLabel(o, lang))});
      else { const t = String(numberOf(0, off)); own({text: t, tone: 'muted', part, w: chipW(t)}); }
    }
    for (const i of eventsOn.get(d) ?? []) {
      if (!shown.has(i)) continue;
      const e = must(data.events[i]), tone = e.tone ?? 'plain', part = partStep('event', i, e.label);
      if (eventNamed[i]) own({text: e.label, tone, part, w: chipW(e.label)});
      else { const t = String(numberOf(2, i)); pack({text: t, tone, part, w: chipW(t)}); }
    }
    const more = moreOn.get(d);
    if (more !== undefined) {
      const [long, short] = moreWords(more, lang), t = width(long) <= inner ? long : short;
      own({text: t, tone: null, w: width(t)});
    }
    tiersOf.set(d, tiers);
    chipRows = Math.max(chipRows, tiers.length);
  }

  // the rows (D2, D4, D7): every week the same height, every length a multiple of 4
  const tierH = L + g4, rowH = g4 + L + g4 + (spanRows + chipRows) * tierH;
  const headH = ceil4(Math.round(roles.body * 1.4)), dowH = L + G(8), gridTop = y0 + headH + dowH;
  const rowTops = Array.from({length: rows}, (_, r) => gridTop + r * rowH), gridBottom = gridTop + rows * rowH;
  const cellX = (c: number) => x0 + c * cw, tierY = (r: number, k: number) => must(rowTops[r]) + 2 * g4 + L + k * tierH;
  const laid: LaidOutCalendar = {type: 'calendar', x: x0, y: y0, w: 7 * cw, h: 0, cw, rowTops, rowH, fills: [], lines: [], months: [], chips: [], marks: [], texts: [], boxes: [], notes: [], scale: gs, ...(data.id ? {id: data.id} : {})};
  const text = (t: string, x: number, top: number, color: string, o: {anchor?: 'start' | 'middle'; weight?: 400 | 700; size?: number; part?: string; w?: number} = {}) => {
    const size = o.size ?? N, weight = o.weight ?? 400, anchor = o.anchor ?? 'start', h = size === N ? L : headH, w = o.w ?? width(t, weight, size);
    laid.texts.push({x, y: inkBaseline(top + h / 2, size), text: t, size, weight, anchor, color, ...(o.part ? {part: o.part} : {})} satisfies CalendarText);
    laid.boxes.push({label: t, x: anchor === 'middle' ? x - w / 2 : x, y: top, w, h});
  };

  text(calendarHeading(from, to, lang), x0, y0, PALETTE.text, {weight: 700, size: roles.body});
  for (let c = 0; c < 7; c++) text(weekdayName((c + ws) % 7, lang), cellX(c) + g4, y0 + headH, PALETTE.text, {weight: 700});

  // cell borders, merged into runs: a horizontal edge where a cell above or below is drawn, a vertical one where one left or right is
  const runs = (n: number, on: (k: number) => boolean, emit: (a: number, b: number) => void) => {
    for (let k = 0; k < n; k++) { if (!on(k)) continue; let e = k; while (e + 1 < n && on(e + 1)) e++; emit(k, e + 1); k = e; }
  };
  const drawn = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < 7 && inRange(cellDay(r, c));
  const rowY = (r: number) => gridTop + r * rowH;
  for (let r = 0; r <= rows; r++) runs(7, c => drawn(r - 1, c) || drawn(r, c), (a, b) => laid.lines.push({x1: cellX(a), y1: rowY(r), x2: cellX(b), y2: rowY(r)}));
  for (let c = 0; c <= 7; c++) runs(rows, r => drawn(r, c - 1) || drawn(r, c), (a, b) => laid.lines.push({x1: cellX(c), y1: rowY(a), x2: cellX(c), y2: rowY(b)}));
  // the month boundaries (D2): a step between the last month's cells and the new one's
  for (let d = from + 1; d <= to; d++) {
    if (!isFirstOfMonth(d)) continue;
    const r = rowOf(d), c = colOf(d);
    runs(7, k => k >= c && drawn(r, k) && drawn(r - 1, k), (a, b) => laid.months.push({x1: cellX(a), y1: rowY(r), x2: cellX(b), y2: rowY(r)}));
    runs(7, k => k < c && drawn(r, k) && drawn(r + 1, k), (a, b) => laid.months.push({x1: cellX(a), y1: rowY(r + 1), x2: cellX(b), y2: rowY(r + 1)}));
    if (c > 0) laid.months.push({x1: cellX(c), y1: rowY(r), x2: cellX(c), y2: rowY(r + 1)});
  }

  for (let d = from; d <= to; d++) {
    const r = rowOf(d), x = cellX(colOf(d)), top = must(rowTops[r]), off = offOf.get(d);
    const offPart = off === undefined ? undefined : partStep('off', off, offLabel(must(data.off[off]), lang));
    if (offPart) laid.fills.push({x, y: top, w: cw, h: rowH, part: offPart});
    text(cellLabel(d, d === from || isFirstOfMonth(d), lang), x + g4, top + g4, offPart ? PALETTE.muted : PALETTE.text, offPart ? {part: offPart} : {});
    must(tiersOf.get(d)).forEach((tier, k) => {
      let cx = x + g4;
      const ty = tierY(r, spanRows + k);
      for (const c of tier) {
        if (c.tone === null) text(c.text, cx, ty, PALETTE.muted, c.part ? {part: c.part} : {});
        else {
          const col = colors(c.tone);
          laid.chips.push({x: cx, y: ty, w: c.w, h: L, fill: col.fill, stroke: col.stroke, dashed: col.dashed, ...(c.part ? {part: c.part} : {})});
          text(c.text, cx + c.w / 2, ty, col.text, {anchor: 'middle', ...(c.part ? {part: c.part} : {})});
        }
        cx += c.w + g4;
      }
    });
  }

  for (const p of pieces) {
    const s = must(data.spans[p.span]), col = colors(s.tone ?? 'accent'), part = partStep('span', p.span, s.label);
    const x = cellX(colOf(p.a)) + g4, w = (p.b - p.a + 1) * cw - 2 * g4, y = tierY(rowOf(p.a), p.tier), mid = y + L / 2;
    laid.chips.push({x, y, w, h: L, fill: col.fill, stroke: col.stroke, dashed: col.dashed, part});
    if (p.left) laid.marks.push({x: x + 3 * gs, y: mid, dir: -1, color: col.text, part});
    if (p.right) laid.marks.push({x: x + w - 3 * gs, y: mid, dir: 1, color: col.text, part});
    const words = spanNamed[p.span] ? (width(s.label) <= room(p) ? s.label : '') : String(numberOf(1, p.span));
    if (words) text(words, x + g4 + (p.left ? mark : 0), y, col.text, {part});
  }

  // the list under the table (D6): number chip, date, name; columns as geoMap's list, every x and step on the 4px grid
  let bottom = gridBottom;
  if (items.length) {
    const W = 7 * cw, gap = G(24), top0 = gridBottom + G(12);
    const sized = items.map(it => {
      const nw = it.n === undefined ? 0 : chipW(String(it.n)) + g4, words = `${it.date} ${it.label}`;
      return {it, nw, words, w: nw + width(words)};
    });
    const colW = Math.min(W, ceil4(Math.max(...sized.map(s => s.w)))), cols = Math.max(1, Math.min(3, Math.floor((W + gap) / (colW + gap))));
    let top = top0;
    for (let k = 0; k < sized.length; k += cols) {
      let lines = 1;
      sized.slice(k, k + cols).forEach((s, j) => {
        const lx = x0 + j * (colW + gap), col = colors(s.it.tone);
        const wrapped = s.w <= colW ? [s.words] : wrapText(s.words, {maxWidth: Math.max(1, colW - s.nw), atomWidth: a => widthOf(a, N, 400, 'sans'), mode: env.wrap});
        if (s.it.n !== undefined) {
          const t = String(s.it.n), cw4 = chipW(t);
          laid.chips.push({x: lx, y: top, w: cw4, h: L, fill: col.fill, stroke: col.stroke, dashed: col.dashed, part: s.it.part});
          text(t, lx + cw4 / 2, top, col.text, {anchor: 'middle', part: s.it.part});
        }
        wrapped.forEach((line, m) => text(line, lx + s.nw, top + m * L, PALETTE.text, {part: s.it.part}));
        lines = Math.max(lines, wrapped.length);
      });
      top += lines * L + g4;
    }
    bottom = top - g4;
    const numbered = items.filter(it => it.numbered).length, capped = items.filter(it => it.kind === 2 && !it.numbered).length;
    laid.notes.push({rule: 'calendar-listed', severity: 'info', message: `calendar: ${items.length} 件を図の下の一覧に送った(名前がマスに入らない ${numbered} 件、1 日に入りきらない予定 ${capped} 件、段に入らない帯 ${items.length - numbered - capped} 本)。幅を広げるか、名前を短くするか、maxPerDay を増やす`});
  }
  if (cw < 48 * gs) laid.notes.push({rule: 'calendar-narrow', severity: 'warn', message: `calendar: 1 マスが ${cw}px しかない。図を広くする(幅 440 で 56px)`});
  laid.h = bottom - y0;
  return {laid, h: bottom - env.y, texts: laid.texts.map(t => ({x: t.x, y: t.y, text: t.text, size: t.size, weight: t.weight, anchor: t.anchor}))};
}
