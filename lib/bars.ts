import type {ValueAxis} from './axis-comparison.ts';
import {insetOrNeed} from './charts-base.ts';
import {axisPart, partStep, PLANE_AXES} from './parts.ts';
import {textWidth} from './atoms.ts';
import {fmt, ticksOf} from './axis-ticks.ts';
import type {BarDatum, BarsBand, BarsInk, BarsLine, LaidOutBars} from './types/bars.ts';
import type {ColorKey, FontFamily, WidthOf, Roles} from './types/core.ts';

import {must} from './must.ts';
import {TONES, isColourTone, type ToneStyle} from './tokens.ts';
const SERIES: Record<NonNullable<BarDatum['series']>, ColorKey> = {a: 'accent', b: 'text', c: 'muted'};
const TICK = 6, BAR = 28, GAP = 18, STACK_GAP = 2;

/**
 * The font-size of every label of a bars() band: the ONE place it is read, so measuring (barsTexts), layout and drawing
 * agree. Read from the `roles` the layout was made with.
 */
const sizeOf = (band: BarsBand, roles: Roles): number => roles[band.labelRole ?? 'note'];
/**
 * Bar thickness (horizontal): BAR, or the label's height when the labelRole is bigger than the bar. Only an explicit
 * labelRole grows it, so a band without one is laid out exactly as before (fill mode's scaled note included).
 */
const barH = (band: BarsBand, S: number): number => band.labelRole ? Math.max(BAR, S + 14) : BAR;

/**
 * A bar's value as written, unless valueFormat says otherwise: whole numbers exactly (1055 stays 1055); others to 3 significant
 * digits, but never fewer than the digits of their whole part (1055.5 is 1056, not 1060; 0.01234 is 0.0123).
 */
const valueNum = (v: number, f: BarsBand['valueFormat']): string => {
  if (typeof f === 'function') return String(f(v));
  if (f === 'exact' || Number.isInteger(v) && f === undefined) return String(v);
  if (typeof f === 'number') return v.toFixed(f);
  const whole = Math.abs(v) >= 1 ? Math.floor(Math.log10(Math.abs(v))) + 1 : 0;
  return whole > 3 && whole <= 21 ? String(parseFloat(v.toPrecision(whole))) : fmt(v);
};
/** Where a bar starts and ends along the value axis: a range `[lo, hi]`, or 0 up to the value. Every geometry and text of a bar reads this, never `d.value` (a range datum has none). */
export const barSpan = (d: BarDatum): {lo: number; hi: number} => d.range ? {lo: d.range[0], hi: d.range[1]} : {lo: 0, hi: d.value ?? 0};
/** What the bar's value says: `5.8万円`, or for a range `3.2〜5.8万円`. */
export const spanText = (d: BarDatum, format: BarsBand['valueFormat'], unit: string | undefined, mark = '〜'): string => {
  const {lo, hi} = barSpan(d);
  return d.range ? `${valueNum(lo, format)}${mark}${valueNum(hi, format)}${unit ?? ''}` : `${valueNum(hi, format)}${unit ?? ''}`;
};
const valueText = (d: BarDatum, band: BarsBand) => spanText(d, band.valueFormat, band.unit, band.rangeMark);

/** What a bars() band shows; every default is the original look. */
function flags(band: BarsBand) {
  const labels = band.labels ?? 'all', axis = band.axis !== false;
  return {showValues: labels === 'all', showCats: labels !== 'none', axis, grid: band.grid ?? (axis && !band.cumulative), baseline: band.baseline !== false, labels};
}
/** Text inside / beside a stacked segment: label and value, or what labels: leaves of them. */
const segmentOf = (d: BarDatum, band: BarsBand, labels: 'all' | 'category' | 'none') =>
  labels === 'all' ? `${d.label} ${valueText(d, band)}` : labels === 'category' ? d.label : '';
// a c1..c6 bar (ADR 0113) is drawn as a box of its tone: the tone's fill, its outline, the tone's text colour on it and its ink beside it
const colourTone = (d: BarDatum): ToneStyle | undefined => isColourTone(d.tone) ? TONES[d.tone] : undefined;
const series = (d: BarDatum): ColorKey => colourTone(d)?.fill ?? (d.tone as ColorKey | undefined) ?? SERIES[d.series ?? 'a'];
/** The colour of a bar's value written on the bar: white, or a c1..c6 tone's own text colour. */
const onBar = (d: BarDatum): ColorKey => colourTone(d)?.text ?? 'bg';
/** The colour of a bar's value written beside it: the bar's colour, or a c1..c6 tone's ink (its pale fill would not read on the page). */
const besideBar = (d: BarDatum): ColorKey => colourTone(d)?.ink ?? series(d);

/** Every string bars() draws, registered before its geometry is calculated. */
export function barsTexts(band: BarsBand, roles: Roles): [string, number, number, FontFamily][] {
  const out: [string, number, number, FontFamily][] = [];
  const f = flags(band), S = sizeOf(band, roles);
  for (const d of band.data) {
    if (f.showCats) out.push([d.label, S, 400, 'sans']);
    if (f.showValues) out.push([valueText(d, band), S, 700, 'sans']);
    const seg = segmentOf(d, band, f.labels);
    if (band.stack && seg) out.push([seg, S, 700, 'sans']);
  }
  if (f.axis) for (const t of ticksOf({max: band.max}, 'bars')) out.push([t.label, S, 400, 'sans']);
  for (const l of [...band.lines ?? [], ...band.vlines ?? []]) if (l.label) out.push([l.label, S, 700, 'sans']);
  for (const e of band.edges ?? []) if (e) out.push([e, S, 400, 'sans']);
  if (band.cumulative) {
    for (const p of CUM_TICKS) out.push([`${p}%`, S, 400, 'sans']);
    for (const p of cumulativeOf(band.data)) out.push([cumText(p), S, 700, 'sans']);
    if (f.axis) out.push([fmt(band.max), S, 400, 'sans']); // the total, a tick of the left axis
  }
  return out;
}

type Anchor = 'start' | 'middle' | 'end';
type LabelBox = {x: number; anchor: Anchor; x1: number; x2: number; lx: number};
type Placed = LabelBox & {row: number; leader: boolean};
/** The places a line's label may take, the preferred first: centred on the line, else beside it (right, then left), kept inside [lo, hi] when they can be. */
function labelPlaces(lx: number, tw: number, lo: number, hi: number): LabelBox[] {
  const at = (anchor: Anchor): LabelBox => {
    const x = lx + {start: 4, middle: 0, end: -4}[anchor], x1 = x - {start: 0, middle: tw / 2, end: tw}[anchor];
    return {x, anchor, x1, x2: x1 + tw, lx};
  };
  const all = (['middle', 'start', 'end'] as const).map(at), ok = all.filter(c => c.x1 >= lo && c.x2 <= hi);
  return ok.length ? ok : [all[lx - tw / 2 < lo ? 1 : 2] as LabelBox];
}
/**
 * The row and place of each reference-line label (0 is just above the plot; undefined where there is no label): the lowest row where some place clears the labels on its row,
 * and where its leader (the line's x, from the plot up to its row) crosses no label on a lower row and no leader of a higher one crosses it.
 * `blocked` adds a rule (a value label under it). If no row can keep the leaders clear, the leaders are given up.
 */
function labelRows(boxes: (LabelBox[] | undefined)[], blocked: (b: LabelBox, row: number) => boolean = () => false): (Placed | undefined)[] {
  const given = boxes.flatMap((b, i) => b ? [i] : []);
  const placed: Placed[] = [], out: (Placed | undefined)[] = boxes.map(() => undefined);
  const clash = (b: LabelBox, row: number, strict: boolean): boolean => placed.some(p => p.row === row && b.x1 < p.x2 + 6 && p.x1 < b.x2 + 6) || blocked(b, row)
    || strict && placed.some(p => p.row < row && b.lx > p.x1 - 3 && b.lx < p.x2 + 3 || p.row > row && p.lx > b.x1 - 3 && p.lx < b.x2 + 3);
  // depth first in the order given: each label takes its lowest row and first place that clears everything before it, so with no trouble this is the plain greedy;
  // a label that finds no room sends the one before it to its next choice (a leader must cross no label)
  let budget = 20000;
  const dfs = (k: number): boolean => {
    if (k === given.length) return true;
    const i = must(given[k]);
    for (let row = 0; row <= given.length; row++) for (const at of must(boxes[i])) {
      if (budget-- < 0) return false;
      if (clash(at, row, true)) continue;
      placed.push(out[i] = {...at, row, leader: true});
      if (dfs(k + 1)) return true;
      placed.pop(); out[i] = undefined;
    }
    return false;
  };
  if (dfs(0)) return out;
  // no way to keep every leader clear: the lowest row that clears the labels on its row; a leader that would run through a label on a lower row is left out (the label then touches nothing)
  placed.length = 0;
  for (const i of given) {
    let got: Placed | undefined;
    for (let row = 0; !got; row++) { const at = must(boxes[i]).find(c => !clash(c, row, false)); if (at) got = {...at, row, leader: true}; }
    placed.push(out[i] = got);
  }
  for (const o of placed) o.leader = !placed.some(p => p.row < o.row && o.lx > p.x1 - 3 && o.lx < p.x2 + 3);
  return out;
}

/** A raised label gets a leader to its line, or is noted as `bare` when none can be kept clear. */
function leaderOf(out: LaidOutBars, ink: BarsInk, at: Placed | undefined, x: number, y0: number, S: number, l: {label?: string; dashed?: boolean; at: number}, fill: ColorKey, part: string | undefined): void {
  if (!at?.row) return;
  if (!at.leader) out.bare = [...out.bare ?? [], `"${l.label}" (line at ${l.at})`];
  else ink.lines.push({x1: x, y1: y0 - at.row * (S + 4), x2: x, y2: y0, fill, dashed: l.dashed !== false, soft: true, part});
}

/**
 * Where the labels of the vertical reference lines go: centred on their line, or beside it when centred they would leave the plot,
 * each on the lowest row (0 is just above the plot) where it clears the labels already there.
 */
function vlineRows(band: BarsBand, plotL: number, plotR: number, plotT: number, S: number, widthOf: WidthOf, values: {x: number; y: number; w: number; h: number}[]): {rows: number; at: (Placed | undefined)[]} {
  const {count} = slotsOf(band.data), slot = (plotR - plotL) / count;
  const geo = (band.vlines ?? []).map(l => l.label ? labelPlaces(plotL + l.at * slot, textWidth(widthOf, l.label, S, 700), plotL + 2, plotR - 2) : undefined);
  const at = labelRows(geo, (b, row) => values.some(v => hitRect({x: b.x1 - 6, y: plotT - 8 - row * (S + 4) - S, w: b.x2 - b.x1 + 12, h: S + 4}, v)));
  return {rows: at.reduce((n, a) => a ? Math.max(n, a.row + 1) : n, 0), at};
}

type VerticalValue = {cx: number; base: number; inside: boolean; box: {x: number; y: number; w: number; h: number}};

/** The places actually chosen for the values of unstacked vertical bars. */
function verticalValues(band: BarsBand, plotL: number, plotR: number, plotT: number, plotB: number, S: number, widthOf: WidthOf, slots: number[], slot: number, bw: number, yOf: (v: number) => number): (VerticalValue | undefined)[] {
  const cumSegs: {x1: number; y1: number; x2: number; y2: number}[] = [];
  if (band.cumulative) {
    const pts = [{x: plotL, y: plotB}, ...cumulativeOf(band.data).map((p, k) => ({x: plotL + (k + 1) * slot, y: plotB - p / 100 * (plotB - plotT)}))];
    pts.slice(1).forEach((q, k) => cumSegs.push({x1: must(pts[k]).x, y1: must(pts[k]).y, x2: q.x, y2: q.y}));
    if (band.cumulative.guide !== undefined) { const gy = plotB - band.cumulative.guide / 100 * (plotB - plotT); cumSegs.push({x1: plotL, y1: gy, x2: plotR, y2: gy}); }
  }
  for (const l of band.lines ?? []) cumSegs.push({x1: plotL, y1: yOf(l.at), x2: plotR, y2: yOf(l.at)});
  const vx = (band.vlines ?? []).map(l => plotL + l.at * slot);
  const dodge = (cx: number, tw: number, lo: number, hi: number): number => {
    const cuts = (c: number) => vx.some(v => v > c - tw / 2 - 3 && v < c + tw / 2 + 3);
    if (!cuts(cx)) return cx;
    const sides = vx.flatMap(v => [v - 3.5 - tw / 2, v + 3.5 + tw / 2]).filter(c => !cuts(c));
    const near = (cs: number[]) => cs.length ? cs.reduce((a, b) => Math.abs(b - cx) < Math.abs(a - cx) ? b : a) : undefined;
    return near(sides.filter(c => c - tw / 2 >= lo + 1 && c + tw / 2 <= hi - 1)) ?? near(sides.filter(c => c - tw / 2 >= lo - tw && c + tw / 2 <= hi + tw)) ?? cx;
  };
  return band.data.map((d, i) => {
    const {lo, hi} = barSpan(d);
    if (band.hideZero && hi === 0) return undefined;
    const bh = (hi - lo) / band.max * (plotB - plotT), bx = plotL + must(slots[i]) * slot + (slot - bw) / 2, rY = plotB - hi / band.max * (plotB - plotT);
    const tw = textWidth(widthOf, valueText(d, band), S, 700);
    const cx = dodge(bx + bw / 2, tw, bx, bx + bw), cxOut = dodge(bx + bw / 2, tw, plotL + must(slots[i]) * slot, plotL + (must(slots[i]) + 1) * slot);
    const cut = (at: number, base: number): boolean => cumSegs.some(sg => segHitsRect(sg, {x: at - tw / 2, y: base - S + 2, w: tw, h: S}));
    const fitsIn = (base: number) => bw >= tw + 12 && base - S >= rY && base <= rY + bh && cx - tw / 2 >= bx - 0.5 && cx + tw / 2 <= bx + bw + 0.5;
    const places: {base: number; inside: boolean}[] = [];
    // a bar of runs (ADR 0104): its value goes above the runs' line (inside the bar the line would cross it)
    if (d.runs) {
      const top = plotB - Math.max(hi, ...d.runs) / band.max * (plotB - plotT) - RUN_DOT;
      for (const base of [top - 6, top - 6 - S - 6]) places.push({base, inside: false});
    }
    if (!d.runs && bh >= S + 10) places.push({base: rY + S + 4, inside: true});
    places.push({base: rY - 6, inside: false});
    if (!d.runs) {
      if (bh >= 2 * S + 14) places.push({base: rY + bh - 8, inside: true});
      places.push({base: rY - 6 - S - 6, inside: false});
      if (bh < S + 10 && cumSegs.length) places.push({base: rY + S + 2, inside: true});
    }
    const ok = places.filter(p => !p.inside || fitsIn(p.base));
    const pick = must((cumSegs.length ? ok.find(p => !cut(p.inside ? cx : cxOut, p.base)) : undefined) ?? ok[0] ?? places[1]);
    const at = pick.inside ? cx : cxOut;
    return {cx: at, base: pick.base, inside: pick.inside, box: {x: at - tw / 2, y: pick.base - S, w: tw, h: S + 4}};
  });
}

const hitRect = (a: {x: number; y: number; w: number; h: number}, b: {x: number; y: number; w: number; h: number}): boolean => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
/** Does the segment pass through the rectangle (Liang-Barsky)? */
export function segHitsRect(sg: {x1: number; y1: number; x2: number; y2: number}, r: {x: number; y: number; w: number; h: number}): boolean {
  let t0 = 0, t1 = 1;
  const dx = sg.x2 - sg.x1, dy = sg.y2 - sg.y1;
  for (const [p, q] of [[-dx, sg.x1 - r.x], [dx, r.x + r.w - sg.x1], [-dy, sg.y1 - r.y], [dy, r.y + r.h - sg.y1]] as const) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; t0 = Math.max(t0, t); } else { if (t < t0) return false; t1 = Math.min(t1, t); }
  }
  return t0 <= t1;
}
const CUM_TICKS = [0, 20, 40, 60, 80, 100];
/** Cumulative share (0-100) after each bar, in the order of the data. */
export const cumulativeOf = (data: readonly BarDatum[]): number[] => {
  const total = data.reduce((n, d) => n + barSpan(d).hi, 0);
  let run = 0;
  return data.map(d => { run += barSpan(d).hi; return total > 0 ? run / total * 100 : 0; });
};
const cumText = (pct: number): string => `${Math.round(pct * 10) / 10}%`;
const LINE_TONE: Record<NonNullable<BarsLine['tone']>, ColorKey> = {accent: 'accent', danger: 'danger', muted: 'muted', text: 'text'};

function putText(
  out: LaidOutBars, S: number, text: string, x: number, y: number, anchor: 'start' | 'middle' | 'end', fill: ColorKey,
  widthOf: WidthOf, bold = false, background?: ColorKey, bar?: number, part?: string,
): void {
  out.texts.push({text, x, y, anchor, fill, size: S, bold, reveal: bar === undefined ? undefined : must(out.bars[bar]).reveal, ...(bar === undefined || must(out.bars[bar]).until === undefined ? {} : {until: must(out.bars[bar]).until}), bar, ...(part ? {part} : {})});
  const w = textWidth(widthOf, text, S, bold ? 700 : 400);
  out.labelBoxes.push({label: text, x: anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x, y: y - S, w, h: S + 4, background, ...((background && fill !== 'bg') || (bar !== undefined && must(out.bars[bar]).stroke && fill !== 'text') ? {foreground: fill} : {}), bar});
}

function addBar(out: LaidOutBars, d: BarDatum, r: Omit<LaidOutBars['bars'][number], 'fill' | 'id'>): LaidOutBars['bars'][number] {
  // ADR 0054: a bar, its value and its category name are one part
  const bar = {...r, fill: series(d), ...(colourTone(d)?.stroke ? {stroke: colourTone(d)?.stroke as ColorKey} : {}), id: d.id, reveal: d.reveal, ...(d.until === undefined ? {} : {until: d.until}), part: partStep('bar', d.id ?? out.bars.length, d.label)};
  out.bars.push(bar);
  if (d.id) out.anchors.push({...bar, id: d.id});
  return bar;
}

/** The row / column each bar sits in: a bar that `replaces` another takes that one's slot (they are never on screen together). */
export function slotsOf(data: readonly BarDatum[]): {slots: number[]; count: number} {
  const at = new Map<string, number>(), slots: number[] = [];
  let count = 0;
  for (const d of data) {
    const slot = d.replaces !== undefined ? at.get(d.replaces) : undefined;
    const mine = slot ?? count++;
    slots.push(mine);
    if (d.id) at.set(d.id, mine);
  }
  return {slots, count};
}

/** `geom`: a canvas's font scale (1 off a canvas), which the height of a column chart grows by (written in px for 14px text), so its value axis holds its scaled tick labels. */
export function layoutBars(band: BarsBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, geom = 1): LaidOutBars {
  return band.dir === 'v' ? layoutVertical(band, x, y, w, widthOf, roles, geom) : layoutHorizontal(band, x, y, w, widthOf, roles);
}

/** Where the labels of the vertical reference lines of horizontal bars go: centred on their line (beside it near an end of the figure), on the lowest row above the bars where they clear each other. */
function hlineLabels(band: BarsBand, plotL: number, plotW: number, x: number, w: number, S: number, widthOf: WidthOf): (Placed | undefined)[] {
  return labelRows((band.lines ?? []).map(l => l.label ? labelPlaces(plotL + l.at / band.max * plotW, textWidth(widthOf, l.label, S, 700), x + 2, x + w - 2) : undefined));
}

function layoutHorizontal(band: BarsBand, x: number, y0: number, w: number, widthOf: WidthOf, roles: Roles): LaidOutBars {
  const f = flags(band), S = sizeOf(band, roles), BARH = barH(band, S);
  const {slots, count} = slotsOf(band.data);
  const rows = band.stack ? 1 : count;
  // barRatio replaces the bar : gap split of one row pitch; without it BAR / GAP as ever
  const bh = band.barRatio === undefined || band.stack ? BARH : (BARH + GAP) * band.barRatio, gp = band.barRatio === undefined || band.stack ? GAP : BARH + GAP - bh;
  const tickH = f.axis ? S + TICK + 8 : 0;
  const ticks = f.axis ? ticksOf({max: band.max}, 'bars') : [];
  const labelW = band.stack || !f.showCats ? 0 : Math.max(...band.data.map(d => textWidth(widthOf, d.label, S, 400))) + 12;
  const valueW = band.stack || !f.showValues ? 0 : Math.max(...band.data.map(d => textWidth(widthOf, valueText(d, band), S, 700) + (d.runs ? RUN_DOT : 0))) + 12;
  const tickPadL = band.stack && f.axis ? textWidth(widthOf, must(ticks[0]).label, S, 400) / 2 : 0;
  const tickPadR = band.stack && f.axis ? textWidth(widthOf, must(ticks[ticks.length - 1]).label, S, 400) / 2 : 0;
  const [insetL, insetR] = insetOrNeed('bars()', band.plotInset, labelW + tickPadL, valueW + tickPadR);
  const plotL = x + insetL, plotR = x + w - insetR, plotW = plotR - plotL;
  if (plotW < (f.axis || f.labels !== 'none' ? 80 : 20)) throw new Error('bars(): the figure is too narrow for its labels');
  const segs = band.data.map(d => segmentOf(d, band, f.labels));
  const hasOutside = band.stack && band.data.some((d, i) => segs[i] && barSpan(d).hi / band.max * plotW < textWidth(widthOf, segs[i], S, 700) + 12);
  const outsideH = hasOutside ? S + 6 : 0;
  const needH = rows * bh + Math.max(0, rows - 1) * gp + (f.axis ? tickH + 8 : 0) + outsideH;
  if (band.height !== undefined && band.height < needH) throw new Error(`bars(): height ${band.height} is too small for its content (need at least ${needH})`);
  // the labels of the reference lines stand on rows above the bars
  const lineAt = hlineLabels(band, plotL, plotW, x, w, S, widthOf), lineRows = lineAt.reduce((n, a) => a ? Math.max(n, a.row + 1) : n, 0), top = lineRows ? lineRows * (S + 4) + 4 : 0, y = y0 + top;
  const h = (band.height ?? needH) + top;
  const out: LaidOutBars = {type: 'bars', id: band.id, x, y: y0, w, h, dir: 'h', stack: band.stack, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), bars: [], ticks: [], texts: [], labelBoxes: [], anchors: []};
  const axisY = y + rows * bh + Math.max(0, rows - 1) * gp;
  const lx = (band.lines ?? []).map(l => plotL + l.at / band.max * plotW);
  for (const t of ticks) {
    const tx = plotL + t.at / band.max * plotW;
    // one line (tick + grid) as before; without grid only the short tick; the zero line is the baseline
    if (f.grid && (f.baseline || t.at !== 0)) out.ticks.push({x1: tx, y1: y, x2: tx, y2: axisY + TICK});
    else out.ticks.push({x1: tx, y1: axisY, x2: tx, y2: axisY + TICK});
    putText(out, S, t.label, tx, axisY + outsideH + TICK + S + 2, 'middle', 'muted', widthOf, false, undefined, undefined, PLANE_AXES);
  }
  if (f.baseline && !(f.axis && f.grid)) out.ticks.push({x1: plotL, y1: y, x2: plotL, y2: axisY});
  if (band.stack) {
    let at = plotL;
    band.data.forEach((d, i) => {
      const rawW = barSpan(d).hi / band.max * plotW, bw = Math.max(0, rawW - (i < band.data.length - 1 ? STACK_GAP : 0));
      const r = addBar(out, d, {x: at, y, w: bw, h: BARH});
      const bar = out.bars.length - 1;
      const text = must(segs[i]), tw = textWidth(widthOf, text, S, 700);
      if (text && bw >= tw + 12) putText(out, S, text, r.x + r.w / 2, r.y + BARH / 2 + S * .36, 'middle', onBar(d), widthOf, true, r.fill, bar);
      else if (text) putText(out, S, text, r.x + r.w / 2, r.y + BARH + S + 4, 'middle', besideBar(d), widthOf, true, undefined, bar);
      at += rawW;
    });
  } else band.data.forEach((d, i) => {
    const {lo, hi} = barSpan(d), by = y + must(slots[i]) * (bh + gp), x0 = plotL + lo / band.max * plotW, bw = (hi - lo) / band.max * plotW;
    const r = addBar(out, d, {x: x0, y: by, w: bw, h: bh});
    const bar = out.bars.length - 1;
    if (f.showCats) putText(out, S, d.label, plotL - 8, by + bh / 2 + S * .36, 'end', 'text', widthOf, false, undefined, bar);
    if (!f.showValues) return;
    const text = valueText(d, band), tw = textWidth(widthOf, text, S, 700), ty = by + bh / 2 + S * .36;
    // a vertical reference line must not cut the value: inside at the end, inside at the start, beside the bar, then beside the bar right of the line
    const cuts = (lo: number): boolean => lx.some(v => v > lo - 3 && v < lo + tw + 3);
    const roomOut = (lo: number): boolean => lo + tw <= x + w - 2;
    // a bar of runs (ADR 0104): the value goes past the runs' line, never inside the bar (the line would cross it)
    const end = d.runs ? plotL + Math.max(hi, ...d.runs) / band.max * plotW + RUN_DOT : x0 + bw;
    const inside = !d.runs && bw >= tw + 12 ? [x0 + bw - 6 - tw, x0 + 6].find(lo => !cuts(lo)) : undefined;
    if (inside !== undefined) putText(out, S, text, inside + tw, ty, 'end', onBar(d), widthOf, true, r.fill, bar);
    else {
      const beside = [end + 6, ...lx.filter(v => v > end + 6 - 3).map(v => v + 5)].find(lo => !cuts(lo) && roomOut(lo)) ?? end + 6;
      putText(out, S, text, beside, ty, 'start', besideBar(d), widthOf, true, undefined, bar);
    }
  });
  if (f.axis) out.ticks.push({x1: plotL, y1: axisY, x2: plotR, y2: axisY});
  if (band.lines?.length) {
    const ink: BarsInk = {lines: [], polylines: [], dots: []};
    for (const [i, l] of band.lines.entries()) {
      const px = lx[i] as number, fill = LINE_TONE[l.tone ?? 'danger'], at = lineAt[i], part = partStep('line', {index: `h${l.at}`}, l.label ?? '');
      ink.lines.push({x1: px, y1: y - 4, x2: px, y2: axisY, fill, dashed: l.dashed !== false, part});
      // a label on a higher row is reached by a leader
      leaderOf(out, ink, at, px, y - 4, S, l, fill, part);
      if (l.label && at) putText(out, S, l.label, at.x, y - 8 - at.row * (S + 4), at.anchor, fill, widthOf, true, undefined, undefined, part);
    }
    out.ink = ink;
  }
  runsInk(out, band, v => plotL + v / band.max * plotW, 'h');
  return out;
}

function layoutVertical(band: BarsBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, geom: number): LaidOutBars {
  const f = flags(band), S = sizeOf(band, roles);
  const h = (band.height ?? 280) * geom;
  const ticks = f.axis ? ticksOf({max: band.max}, 'bars') : [];
  // a Pareto's left axis also has the total, where its 100% is
  if (f.axis && band.cumulative && band.max - must(ticks[ticks.length - 1]).at > band.max * 0.08) ticks.push({at: band.max, label: fmt(band.max)});
  const tickW = Math.max(0, ...ticks.map(t => textWidth(widthOf, t.label, S, 400)));
  const cumW = band.cumulative ? Math.max(...CUM_TICKS.map(p => textWidth(widthOf, `${p}%`, S, 400))) + TICK + 10 : 0;
  // the edge labels are centred on the edges, so the first and the last stick out half their width
  const edgeHalf = (i: number) => band.edges ? textWidth(widthOf, band.edges[i] ?? '', S, 400) / 2 : 0;
  const plotL = Math.max(x + (f.axis ? tickW + TICK + 10 : 4), x + edgeHalf(0)), plotR = Math.min(x + w - (band.cumulative ? cumW : 8), x + w - edgeHalf(band.edges ? band.edges.length - 1 : 0) - 2);
  const {slots, count} = slotsOf(band.data), slot = (plotR - plotL) / count;
  const bw = band.barRatio === undefined ? Math.min(64, slot * .62) : slot * band.barRatio;
  const topLabels = [...band.lines ?? [], ...band.vlines ?? []].some(l => l.label);
  const plotB = f.showCats || band.edges ? y + h - S * 1.4 - 14 * geom : y + h - 4;
  const underGap = 10 * geom; // the category / edge labels under the plot: clear of the value axis's lowest tick label, whose box reaches 5S/14 + 4 under the axis
  // a bar of runs (ADR 0104) holds its value above the top dot: the dot's radius and its stroke more room at the top
  const runsTop = band.data.some(d => d.runs) ? RUN_DOT + 2 : 0;
  const plotTOf = (rows: number) => y + (f.axis || f.showValues || topLabels || band.cumulative ? S + 8 + runsTop : 4 + runsTop) + Math.max(0, rows - 1) * (S + 4);
  // the labels of the vertical reference lines stand on rows above the plot; one that would touch its neighbour or a value label goes a row higher
  const rowsAt = (rows: number) => {
    const plotT = plotTOf(rows), yOf = (v: number) => plotB - v / band.max * (plotB - plotT);
    const values = f.showValues && !band.stack ? verticalValues(band, plotL, plotR, plotT, plotB, S, widthOf, slots, slot, bw, yOf).flatMap(p => p ? [p.box] : []) : [];
    return vlineRows(band, plotL, plotR, plotT, S, widthOf, values);
  };
  // more rows lower the plot top and the values with it, which can free a row again: settle in a few passes; if the count swings,
  // keep the most rows seen (and more, while the labels laid out against the values at that height need more), never the labels of another height
  let rows = vlineRows(band, plotL, plotR, plotTOf(0), S, widthOf, []).rows, vrows = rowsAt(rows), most = Math.max(rows, vrows.rows);
  for (let n = 0; n < 3 && vrows.rows !== rows; n++) { rows = vrows.rows; vrows = rowsAt(rows); most = Math.max(most, vrows.rows); }
  if (vrows.rows !== rows) for (rows = most, vrows = rowsAt(rows); vrows.rows > rows; vrows = rowsAt(rows)) rows = vrows.rows;
  // the margins hold the value labels / top tick label above and the category labels below; none of them, none of the margin
  const plotT = plotTOf(rows);
  if (plotR - plotL < (f.axis || f.labels !== 'none' ? 80 : 20) || plotB - plotT < (f.axis || f.showValues ? 80 : 20)) throw new Error('bars(): the figure is too small; raise width / height');
  const out: LaidOutBars = {type: 'bars', id: band.id, x, y, w, h, dir: 'v', stack: band.stack, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), bars: [], ticks: [], texts: [], labelBoxes: [], anchors: []};
  const yOf = (v: number) => plotB - v / band.max * (plotB - plotT);
  for (const t of ticks) {
    const ty = yOf(t.at);
    if (f.grid && (f.baseline || t.at !== 0)) out.ticks.push({x1: plotL - TICK, y1: ty, x2: plotR, y2: ty});
    else out.ticks.push({x1: plotL - TICK, y1: ty, x2: plotL, y2: ty});
    putText(out, S, t.label, plotL - TICK - 4, ty + (band.labelRole ? S * 5 / 14 : 5), 'end', 'muted', widthOf, false, undefined, undefined, PLANE_AXES);
  }
  if (band.stack) {
    const bw = Math.min(72, (plotR - plotL) * .35), bx = (plotL + plotR - bw) / 2;
    let bottom = plotB;
    band.data.forEach((d, i) => {
      const rawH = barSpan(d).hi / band.max * (plotB - plotT), bh = Math.max(0, rawH - (i > 0 ? STACK_GAP : 0));
      const r = {x: bx, y: bottom - rawH, w: bw, h: bh, fill: series(d), id: d.id};
      addBar(out, d, r);
      const bar = out.bars.length - 1;
      const text = segmentOf(d, band, f.labels);
      const tw = textWidth(widthOf, text, S, 700);
      if (text && bh >= S + 10 && bw >= tw + 12) putText(out, S, text, bx + bw / 2, r.y + bh / 2 + S * .36, 'middle', onBar(d), widthOf, true, r.fill, bar);
      // a segment too small for its label: the label goes beside the column (above it would sit inside the next segment)
      else if (text) putText(out, S, text, bx + bw + 8, r.y + bh / 2 + S * .36, 'start', besideBar(d), widthOf, true, undefined, bar);
      bottom -= rawH;
    });
  } else {
    const values = f.showValues ? verticalValues(band, plotL, plotR, plotT, plotB, S, widthOf, slots, slot, bw, yOf) : [];
    band.data.forEach((d, i) => {
      const {lo, hi} = barSpan(d), bh = (hi - lo) / band.max * (plotB - plotT), bx = plotL + must(slots[i]) * slot + (slot - bw) / 2;
      const r = addBar(out, d, {x: bx, y: plotB - hi / band.max * (plotB - plotT), w: bw, h: bh});
      const bar = out.bars.length - 1;
      if (f.showCats && !band.edges) putText(out, S, d.label, bx + bw / 2, plotB + S + underGap, 'middle', 'text', widthOf, false, undefined, bar);
      const pick = values[i];
      if (!pick) return;
      const text = valueText(d, band);
      if (pick.inside) putText(out, S, text, pick.cx, pick.base, 'middle', onBar(d), widthOf, true, r.fill, bar);
      else putText(out, S, text, pick.cx, pick.base, 'middle', besideBar(d), widthOf, true, undefined, bar);
    });
  }
  if (f.axis) out.ticks.push({x1: plotL, y1: plotT, x2: plotL, y2: plotB});
  if (f.baseline) out.ticks.push({x1: plotL, y1: plotB, x2: plotR, y2: plotB});
  overlays(out, band, {plotL, plotR, plotT, plotB, S, widthOf, yOf, vrows, underGap});
  runsInk(out, band, yOf, 'v');
  return out;
}

/** The radius of a run's dot, as the ink's dots are drawn (lib/emit-bars.ts). */
const RUN_DOT = 4;

/**
 * Each bar's runs (ADR 0104): a line from the least to the greatest along the middle of the bar, a short cap at each end, and a dot per run
 * on the line (two runs too close to tell apart side by side, so both are seen). `at` is a value's place along the value axis.
 */
function runsInk(out: LaidOutBars, band: BarsBand, at: (v: number) => number, dir: 'h' | 'v'): void {
  if (!band.data.some(d => d.runs)) return;
  const ink: BarsInk = out.ink ?? {lines: [], polylines: [], dots: []};
  band.data.forEach((d, i) => {
    const r = out.bars[i], runs = d.runs;
    if (!r || !runs) return;
    const across = dir === 'v' ? r.w : r.h, mid = dir === 'v' ? r.x + r.w / 2 : r.y + r.h / 2, part = r.part;
    const lo = at(Math.min(...runs)), hi = at(Math.max(...runs)), cap = Math.min(8, across / 4);
    const line = (a1: number, b1: number, a2: number, b2: number) => ink.lines.push(dir === 'v' ? {x1: a1, y1: b1, x2: a2, y2: b2, fill: 'text', dashed: false, part} : {x1: b1, y1: a1, x2: b2, y2: a2, fill: 'text', dashed: false, part});
    line(mid, lo, mid, hi);
    for (const end of [lo, hi]) line(mid - cap, end, mid + cap, end);
    // the dots sit on the line; one that would cover an earlier one steps aside (right / below, then left / above, then further)
    const placed: {a: number; off: number}[] = [], step = 2 * RUN_DOT + 1;
    for (const v of runs) {
      const a = at(v), offs = [0, 1, -1, 2, -2, 3, -3].map(k => k * step).filter(o => Math.abs(o) <= Math.max(across / 2, step));
      const off = offs.find(o => !placed.some(p => Math.abs(p.a - a) < step && Math.abs(p.off - o) < step)) ?? 0;
      placed.push({a, off});
      ink.dots.push(dir === 'v' ? {x: mid + off, y: a, fill: 'text', part} : {x: a, y: mid + off, fill: 'text', part});
    }
  });
  out.ink = ink;
}

/** Reference lines, edge labels, the cumulative line (with its 0-100% axis) and the curve of a vertical bars(). */
function overlays(out: LaidOutBars, band: BarsBand, g: {plotL: number; plotR: number; plotT: number; plotB: number; S: number; widthOf: WidthOf; yOf: (v: number) => number; vrows: ReturnType<typeof vlineRows>; underGap: number}): void {
  const {plotL, plotR, plotT, plotB, S, widthOf, yOf, vrows, underGap} = g;
  const ink: BarsInk = {lines: [], polylines: [], dots: []};
  const count = slotsOf(band.data).count, slot = (plotR - plotL) / count, xOf = (at: number) => plotL + at * slot;
  const hy: number[] = []; // where the labels of the horizontal lines already are
  for (const l of (band.lines ?? []).toSorted((a, b) => b.at - a.at)) {
    const ly = yOf(l.at), fill = LINE_TONE[l.tone ?? 'danger'], part = partStep('line', {index: `h${l.at}`}, l.label ?? ''); // ADR 0054: a line and its label
    ink.lines.push({x1: plotL, y1: ly, x2: plotR, y2: ly, fill, dashed: l.dashed !== false, part});
    if (!l.label) continue;
    // a label closer than its height to the one before goes to the other end of its line (right, then left)
    const near = hy.filter(y => Math.abs(y - ly) < S + 6).length;
    hy.push(ly);
    if (near % 2 === 0) putText(out, S, l.label, plotR - 4, ly - 5, 'end', fill, widthOf, true, undefined, undefined, part);
    else putText(out, S, l.label, plotL + 4, ly - 5, 'start', fill, widthOf, true, undefined, undefined, part);
  }
  for (const [i, l] of (band.vlines ?? []).entries()) {
    const lx = xOf(l.at), fill = LINE_TONE[l.tone ?? 'danger'], at = vrows.at[i], part = partStep('line', {index: `v${i}`}, l.label ?? '');
    ink.lines.push({x1: lx, y1: plotT - 4, x2: lx, y2: plotB, fill, dashed: l.dashed !== false, part});
    // a label on a higher row is reached by a leader (it may pass the labels of the rows below)
    leaderOf(out, ink, at, lx, plotT - 4, S, l, fill, part);
    if (l.label && at) putText(out, S, l.label, at.x, plotT - 8 - at.row * (S + 4), at.anchor, fill, widthOf, true, undefined, undefined, part);
  }
  if (band.edges) band.edges.forEach((e, i) => { if (e) putText(out, S, e, xOf(i), plotB + S + underGap, 'middle', 'text', widthOf, false, undefined, undefined, PLANE_AXES); });
  if (band.curve) ink.polylines.push({pts: band.curve.through.map(([sx, v]) => ({x: xOf(sx), y: yOf(v)})), fill: LINE_TONE[band.curve.tone ?? 'text'], dashed: band.curve.dashed === true, soft: true});
  if (band.cumulative) {
    // ADR 0054: the percent axis on the right, and the cumulative line (its line, dots and percents), are parts
    const cum = cumulativeOf(band.data), yPct = (p: number) => plotB - p / 100 * (plotB - plotT), right = axisPart('y2'), line = partStep('cumulative', 0, '');
    ink.lines.push({x1: plotR, y1: plotT, x2: plotR, y2: plotB, fill: 'border', dashed: false, part: right});
    for (const p of CUM_TICKS) {
      ink.lines.push({x1: plotR, y1: yPct(p), x2: plotR + TICK, y2: yPct(p), fill: 'border', dashed: false, part: right});
      putText(out, S, `${p}%`, plotR + TICK + 4, yPct(p) + (band.labelRole ? S * 5 / 14 : 5), 'start', 'muted', widthOf, false, undefined, undefined, right);
    }
    if (band.cumulative.guide !== undefined) ink.lines.push({x1: plotL, y1: yPct(band.cumulative.guide), x2: plotR, y2: yPct(band.cumulative.guide), fill: 'muted', dashed: true});
    // the textbook line: from the origin, through the upper right corner of each bar
    const pts = [{x: plotL, y: plotB}, ...cum.map((p, i) => ({x: xOf(i + 1), y: yPct(p)}))];
    ink.polylines.push({pts, fill: 'danger', dashed: false, part: line});
    // each percent sits at the first of four places that touches neither another label nor a line (the line, the guide, the bars' own values)
    const segs = [...ink.lines.filter(l => !l.soft), ...ink.polylines.filter(l => !l.soft).flatMap(l => l.pts.slice(1).map((q, k) => ({x1: must(l.pts[k]).x, y1: must(l.pts[k]).y, x2: q.x, y2: q.y})))];
    for (const [i, p] of pts.slice(1).entries()) {
      ink.dots.push({x: p.x, y: p.y, fill: 'danger', part: line});
      const text = cumText(must(cum[i])), tw = textWidth(widthOf, text, S, 700);
      const places: ['start' | 'middle' | 'end', number, number][] = [['end', p.x - 6, p.y - 7], ['middle', p.x, p.y - 12], ['start', p.x + 6, p.y - 7], ['end', p.x - 6, p.y + S + 4], ['start', p.x + 6, p.y + S + 4]];
      const boxOf = (a: 'start' | 'middle' | 'end', lx: number, ly: number) => ({x: a === 'middle' ? lx - tw / 2 : a === 'end' ? lx - tw : lx, y: ly - S, w: tw, h: S + 4});
      const clear = (b: {x: number; y: number; w: number; h: number}): boolean => b.x >= out.x && b.x + b.w <= out.x + out.w && b.y >= out.y && !out.labelBoxes.some(o => hitRect(b, o)) && !segs.some(sg => segHitsRect(sg, b));
      const at = places.find(([a, lx, ly]) => clear(boxOf(a, lx, ly))) ?? must(places[0]);
      putText(out, S, text, at[1], at[2], at[0], 'danger', widthOf, true, undefined, undefined, line);
    }
  }
  if (ink.lines.length || ink.polylines.length || ink.dots.length) out.ink = ink;
}

export function barsValueAxis(s: BarsBand): ValueAxis | undefined {
  if (!s.unit) return undefined;
  return {label: `bars「${s.data[0]?.label ?? ''}」`, unit: s.unit, vertical: s.dir === 'v', min: 0, max: s.max, own: false};
}
