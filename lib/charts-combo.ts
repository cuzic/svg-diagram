// A shared category axis with columns, lines and filled areas on either value axis.
import {axisPart, partStep} from './parts.ts';
import {Canvas, checkIds, checkText, fail, finiteNum, niceScale, numText, overlaps, thinTicks} from './charts-base.ts';
import type {ChartGeom, ChartOpts, ChartTone, LaidOutChartPart} from './charts-base.ts';
import {must} from './must.ts';
import type {ColorKey} from './types/core.ts';

export interface ComboSeries {
  label: string;
  type: 'bar' | 'line' | 'area';
  /** One value per category (null: a gap in a line or area, or an omitted bar). */
  values: readonly (number | null)[];
  /** Defaults to left for bars and areas, right for lines when bars stand on the left. */
  axis?: 'left' | 'right';
  tone?: ChartTone;
  id?: string;
}
export interface ComboAxis {min?: number; max?: number; /** The unit written after every value on this axis ('億円', '%'). */ unit?: string; /** A title over the axis (default: the unit). */ title?: string}
export interface ComboOpts extends ChartOpts {
  y?: ComboAxis;
  y2?: ComboAxis;
  /** Write the values (default true). */
  values?: boolean;
  /** Stack bars of the same axis in each category (values must be >= 0), with totals above. */
  stack?: boolean;
  /** Stack area series in input order on each axis (values must be >= 0). */
  stackAreas?: boolean;
}
export interface ComboSpec {categories: string[]; series: (Required<Pick<ComboSeries, 'label' | 'type' | 'axis'>> & {values: (number | null)[]; tone: ChartTone; id?: string})[]; y: ComboAxis; y2: ComboAxis; values: boolean; stack: boolean; stackAreas?: boolean}

const BAR_TONES: ChartTone[] = ['accent', 'text', 'muted'], LINE_TONES: ChartTone[] = ['danger', 'text', 'accent'];
export function resolveCombo(categories: readonly string[], series: readonly ComboSeries[], opts: ComboOpts = {}): ComboSpec {
  if (!Array.isArray(categories) || categories.length < 2) fail('combo', 'needs at least two categories');
  if (categories.length > 24) fail('combo', `${categories.length} categories are too many for one figure (at most 24)`);
  categories.forEach((k, i) => checkText('combo', `category ${i + 1}`, k));
  if (!Array.isArray(series) || series.length === 0) fail('combo', 'needs at least one series');
  if (new Set(categories).size !== categories.length) fail('combo', 'each category needs its own name');
  const bars = series.filter(s => s.type === 'bar');
  // a line reads on the right by default only when bars stand on the left (a bar moved to the right leaves the left to the line)
  const leftBars = bars.some(s => (s.axis ?? 'left') === 'left');
  for (const s of series) if (s.type !== 'bar' && s.type !== 'line' && s.type !== 'area') fail('combo', "each series' type must be 'bar', 'line' or 'area'");
  for (const type of ['bar', 'line', 'area']) {
    const count = series.filter(s => s.type === type).length;
    if (count > 3) fail('combo', `${count} ${type} series are too many to tell apart (at most 3)`);
  }
  checkIds('combo', series.map(s => s.id), opts.id);
  const labels = series.map((s, i) => checkText('combo', `series ${i + 1}'s label`, s.label));
  if (new Set(labels).size !== labels.length) fail('combo', 'each series needs its own label');
  const tones = ['accent', 'danger', 'muted', 'text'];
  // bars and areas are both filled: they take turns on one list of tones, so the first three filled series (bars and areas together) differ
  let fills = 0, strokes = 0;
  const out = series.map(s => {
    if (!Array.isArray(s.values) || s.values.length !== categories.length) fail('combo', `"${s.label}" needs ${categories.length} values, one per category (got ${Array.isArray(s.values) ? s.values.length : 'none'}; null is a gap)`);
    if (s.tone !== undefined && !tones.includes(s.tone)) fail('combo', `"${s.label}" tone must be accent, danger, muted or text`);
    if (s.axis !== undefined && s.axis !== 'left' && s.axis !== 'right') fail('combo', `"${s.label}" axis must be left or right`);
    const values = s.values.map((v, i) => v === null ? null : finiteNum('combo', `"${s.label}" value ${i + 1}`, v));
    if (values.every(v => v === null)) fail('combo', `"${s.label}" has no value`);
    if (s.type === 'bar' && opts.stack && values.some(v => v !== null && v < 0)) fail('combo', `"${s.label}": stacked bars cannot be negative`);
    if (s.type === 'area' && opts.stackAreas && values.some(v => v !== null && v < 0)) fail('combo', `"${s.label}": stacked areas cannot be negative`);
    const tone = s.tone ?? (s.type === 'line' ? must(LINE_TONES[strokes++]) : must(BAR_TONES[fills++ % BAR_TONES.length]));
    return {label: s.label, type: s.type, axis: s.axis ?? (s.type === 'line' && leftBars ? 'right' as const : 'left' as const), values, tone, ...(s.id === undefined ? {} : {id: s.id})};
  });
  for (const a of ['y', 'y2'] as const) {
    const ax = opts[a] ?? {};
    for (const f of ['min', 'max'] as const) if (ax[f] !== undefined) finiteNum('combo', `${a}.${f}`, ax[f]);
    if (ax.min !== undefined && ax.max !== undefined && !(ax.max > ax.min)) fail('combo', `${a}.max must be larger than ${a}.min`);
  }
  if (!out.some(s => s.axis === 'left')) fail('combo', 'needs a series on the left axis (the left axis is the one the figure is read from)');
  const pairOn = (type: 'bar' | 'area') => (['left', 'right'] as const).some(a => out.filter(x => x.type === type && x.axis === a).length >= 2);
  if (opts.stack && !pairOn('bar')) fail('combo', 'stack needs at least two bar series on one axis');
  if (opts.stackAreas && !pairOn('area')) fail('combo', 'stackAreas needs at least two area series on one axis');
  if (!out.some(s => s.axis === 'right') && opts.y2 !== undefined) fail('combo', 'y2 is given but no series reads on the right');
  const spec: ComboSpec = {categories: [...categories], series: out, y: opts.y ?? {}, y2: opts.y2 ?? {}, values: opts.values !== false, stack: opts.stack === true, ...(opts.stackAreas ? {stackAreas: true} : {})};
  for (const axis of ['left', 'right'] as const) {
    if (!out.some(s => s.axis === axis)) continue;
    const name = axis === 'left' ? 'y' : 'y2', ax = spec[name];
    const {lo, hi, standing} = extent(spec, axis);
    finiteNum('combo', `${name} minimum`, lo);
    finiteNum('combo', `${name} maximum`, hi);
    if (ax.max !== undefined && hi > ax.max) fail('combo', `${name}.max ${ax.max} is below the data (${hi}): raise it, or leave it out`);
    if (ax.min !== undefined && lo < ax.min) fail('combo', `${name}.min ${ax.min} is above ${standing.length && ax.min > 0 ? `zero, where ${standing.join(' and ')} start` : `the data (${lo})`}: lower it, or leave it out`);
  }
  return spec;
}
const unitOf = (s: ComboSpec, axis: 'left' | 'right'): string => (axis === 'left' ? s.y : s.y2).unit ?? '';
export function comboAlt(s: ComboSpec): string {
  const name = {bar: '棒', line: '折れ線', area: '面'};
  return `コンボチャート: ${s.series.map(x => `${name[x.type]} ${x.label}（${s.categories.map((k, i) => `${k} ${x.values[i] === null ? 'なし' : numText(x.values[i] as number) + unitOf(s, x.axis)}`).join('、')}）`).join('、')}`;
}
type ComboAxisSide = ComboSpec['series'][number]['axis'];
const totals = (s: ComboSpec, axis: ComboAxisSide, type: 'bar' | 'area'): number[] => {
  const group = s.series.filter(x => x.axis === axis && x.type === type);
  return group.length ? s.categories.map((_k, i) => group.reduce((sum, x) => sum + (x.values[i] ?? 0), 0)) : [];
};
function extent(s: ComboSpec, axis: ComboAxisSide) {
  const mine = s.series.filter(x => x.axis === axis), raw = mine.flatMap(x => x.values.filter(v => v !== null));
  if (mine.some(x => x.type !== 'line')) raw.push(0);
  return {
    lo: Math.min(...raw),
    hi: Math.max(...raw, ...(s.stack ? totals(s, axis, 'bar') : []), ...(s.stackAreas ? totals(s, axis, 'area') : [])),
    standing: (['bar', 'area'] as const).filter(t => mine.some(x => x.type === t)).map(t => `${t}s`),
  };
}
function scaleOf(s: ComboSpec, axis: ComboAxisSide, want = 5) {
  const ax = axis === 'left' ? s.y : s.y2, {lo, hi} = extent(s, axis);
  return niceScale(ax.min ?? lo, ax.max ?? hi, want);
}
export function comboTexts(s: ComboSpec): [string, number][] {
  const out: [string, number][] = [];
  for (const k of s.categories) out.push([k, 400]);
  for (const x of s.series) {
    out.push([x.label, 400]);
    for (const v of x.values) if (v !== null) out.push([`${numText(v)}${unitOf(s, x.axis)}`, 700]);
  }
  for (const axis of ['left', 'right'] as const) {
    if (!s.series.some(x => x.axis === axis)) continue;
    const ax = axis === 'left' ? s.y : s.y2;
    if (s.stack) for (const v of totals(s, axis, 'bar')) out.push([`${numText(v)}${unitOf(s, axis)}`, 700]);
    for (let w = 1; w <= 16; w++) for (const t of scaleOf(s, axis, w).ticks) out.push([numText(t), 400]);
    if (ax.title ?? ax.unit) out.push([ax.title ?? ax.unit ?? '', 700]);
  }
  return out;
}

export function layoutCombo(s: ComboSpec, g: ChartGeom): LaidOutChartPart {
  const S = g.size, n = s.categories.length, c = new Canvas(g.x, g.y, g.w, g.height ?? 380, S, g.widthOf, g.wrap), r1 = (v: number) => Math.round(v * 10) / 10;
  const hasRight = s.series.some(x => x.axis === 'right');
  const sl = scaleOf(s, 'left'), intervals = sl.ticks.length - 1;
  // the right axis gets as many intervals as the left one, so its ticks sit on the grid; failing that, its own ticks are written without grid
  let sr = hasRight ? scaleOf(s, 'right') : undefined, aligned = false;
  if (hasRight) for (const w of [intervals, intervals - 1, intervals + 1, intervals - 2, intervals + 2, 2, 3, 4, 5, 6, 7, 8]) { const t = scaleOf(s, 'right', Math.max(1, w)); if (t.ticks.length - 1 === intervals) { sr = t; aligned = true; break; } }
  const lw = Math.max(...sl.ticks.map(t => c.tw(numText(t)))), rw = sr ? Math.max(...sr.ticks.map(t => c.tw(numText(t)))) : 0;
  const plotL = g.x + lw + 14, plotR = g.x + g.w - (hasRight ? rw + 14 : 8), slot = (plotR - plotL) / n;
  if (slot < S * 2.2) fail('combo', `${n} categories do not fit in ${Math.round(g.w)}px (raise width, or use fewer categories)`);
  const bars = s.series.filter(x => x.type === 'bar'), lines = s.series.filter(x => x.type === 'line');
  const areas = s.series.filter(x => x.type === 'area');
  const barAxes = [...new Set(bars.map(x => x.axis))];
  const nb = s.stack ? barAxes.length : bars.length, groupW = Math.min(slot * 0.7, (s.stack ? 72 * nb : 56 * nb)), bw = nb ? Math.floor(groupW / nb) - (nb > 1 ? 2 : 0) : 0;
  const catX = (i: number) => plotL + (i + 0.5) * slot;
  const barX = (i: number, group: number) => catX(i) + (group - (nb - 1) / 2) * (bw + 2);
  const cats = s.categories.map(k => c.wrap(k, slot - 6)), catH = Math.max(...cats.map(l => l.length)) * c.lineH() + Math.ceil(S * 0.36) + 6;
  for (const [i, ls] of cats.entries()) for (const l of ls) if (c.tw(l) > slot - 2) fail('combo', `the category "${s.categories[i]}" is too long for a column ${Math.round(slot)}px wide (shorten it, or raise width)`);
  // legend over the plot (rows of swatch + name), then the axis titles
  const sw = 14, item = (x: ComboSeries | ComboSpec['series'][number]) => (x.type === 'line' ? sw + 10 : sw) + 6 + c.tw(x.label);
  const legend: {x: number; row: number; s: ComboSpec['series'][number]}[] = [];
  { let lx = plotL, row = 0;
    for (const x of s.series) { if (item(x) > g.w) fail('combo', `the series name "${x.label}" is wider than the figure (shorten it, or raise width)`); if (lx > plotL && lx + item(x) > g.x + g.w) { lx = plotL; row++; } legend.push({x: lx, row, s: x}); lx += item(x) + 22; } }
  const legendRows = must(legend[legend.length - 1]).row + 1, rowPitch = S + 12;
  const axTitle = (ax: ComboAxis) => ax.title ?? ax.unit ?? '';
  const titleH = (axTitle(s.y) || (hasRight && axTitle(s.y2))) ? S + 10 : 0;
  const headH = legendRows * rowPitch + titleH + 4;
  const plotT = g.y + headH, plotB = g.y + c.h - catH - 6;
  const yTop = plotT + Math.ceil(S / 2) + 4, yBot = plotB;
  if (yBot - yTop < 100) fail('combo', 'the figure is too short for its labels; raise height');
  const yL = (v: number) => yBot - (v - sl.min) / (sl.max - sl.min) * (yBot - yTop);
  const yR = (v: number) => yBot - (v - (sr as NonNullable<typeof sr>).min) / ((sr as NonNullable<typeof sr>).max - (sr as NonNullable<typeof sr>).min) * (yBot - yTop);
  const yOf = (x: ComboSpec['series'][number]) => (x.axis === 'left' ? yL : yR);
  const text = (x: ComboSpec['series'][number], v: number) => `${numText(v)}${unitOf(s, x.axis)}`;
  const shape = (i: number) => must((['disc', 'square', 'diamond'] as const)[i]);
  const mark = (kind: 'disc' | 'square' | 'diamond', cx: number, cy: number, r: number, tone: ColorKey, of: string) => {
    const d = kind === 'disc' ? `M${r1(cx - r)},${r1(cy)} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z` : kind === 'square' ? `M${r1(cx - r)},${r1(cy - r)} h${2 * r} v${2 * r} h${-2 * r} Z` : `M${r1(cx)},${r1(cy - r - 1)} l${r + 1},${r + 1} l${-r - 1},${r + 1} l${-r - 1},${-r - 1} Z`;
    c.path(d, {fill: tone, stroke: 'bg', sw: 1, of});
    c.marks.push({x: cx - r - 1, y: cy - r - 1, w: 2 * r + 2, h: 2 * r + 2});
  };
  // legend
  for (const [i, L] of legend.entries()) c.legendEntry(i, L.s.label, () => {
    const cy = g.y + L.row * rowPitch + Math.max(4 + sw / 2, Math.ceil(S * 0.64)), key = L.s.id ?? L.s.label;
    if (L.s.type === 'bar') c.rect(L.x, cy - sw / 2, sw, sw, {fill: L.s.tone, op: 0.4, stroke: L.s.tone, sw: 1});
    else if (L.s.type === 'area') {
      c.path(`M${L.x},${cy + 7} l5,-9 l4,3 l5,-7 v13 Z`, {fill: L.s.tone, op: 0.3});
      c.path(`M${L.x},${cy + 7} l5,-9 l4,3 l5,-7`, {fill: 'none', stroke: L.s.tone, sw: 2});
    } else { c.line(L.x, cy, L.x + sw + 10, cy, {stroke: L.s.tone, sw: 3, dash: lines.indexOf(L.s as never) === 1 ? '6,4' : undefined}); mark(shape(lines.indexOf(L.s as never)), L.x + (sw + 10) / 2, cy, 4, L.s.tone, key); }
    c.text(L.s.label, L.x + (L.s.type === 'line' ? sw + 10 : sw) + 6, c.mid(cy), 'start', 'text');
  });
  c.marks.length = 0;
  // axes: the grid from the left ticks; the right ticks are written beside it
  const tk = sl.ticks.map(v => ({v})), shown = thinTicks(tk, yL, () => S + 2, 2);
  // ADR 0054: the left axis (with the grid), the right axis, the category axis; a bar series (`bars`) and a line series (`series`)
  // are parts of different kinds, so a bar series is never drawn over a line
  // (the drawing order is the svg's: left ticks, right ticks, then the two titles)
  c.withPart(axisPart('y'), () => {
    for (const t of tk) { const y = r1(yL(t.v)); c.line(plotL - 6, y, plotR + (hasRight ? 6 : 0), y, {stroke: t.v === 0 ? 'text' : 'border'}); if (shown.has(t)) c.text(numText(t.v), plotL - 10, c.mid(y), 'end', 'muted'); }
  });
  if (sr) c.withPart(axisPart('y2'), () => {
    const rt = sr.ticks.map(v => ({v})), rShown = thinTicks(rt, yR, () => S + 2, 2);
    for (const t of rt) { const y = r1(yR(t.v)); if (!aligned) c.line(plotR, y, plotR + 6, y, {stroke: 'border'}); if (rShown.has(t)) c.text(numText(t.v), plotR + 10, c.mid(y), 'start', 'muted'); }
  });
  if (axTitle(s.y)) c.withPart(axisPart('y'), () => c.text(axTitle(s.y), g.x, plotT - 6, 'start', 'text', {bold: true}));
  if (hasRight && axTitle(s.y2)) c.withPart(axisPart('y2'), () => c.text(axTitle(s.y2), g.x + g.w, plotT - 6, 'end', 'text', {bold: true}));
  const areaBelow = {left: s.categories.map(() => 0), right: s.categories.map(() => 0)};
  const areaGeo = areas.map(x => {
    const key = x.id ?? x.label, y = yOf(x);
    const pts = x.values.map((v, i) => {
      if (v === null) return undefined;
      const base = must(areaBelow[x.axis][i]), top = base + v;
      if (s.stackAreas) areaBelow[x.axis][i] = top;
      return {x: catX(i), y: y(top), base: y(base), v, i};
    });
    const draw = (run: NonNullable<(typeof pts)[number]>[]) => {
      if (!run.length) return;
      const edge = run.map(p => `${r1(p.x)},${r1(p.y)}`).join(' L');
      if (run.length > 1) {
        const floor = [...run].reverse().map(p => `${r1(p.x)},${r1(p.base)}`).join(' L');
        c.path(`M${edge} L${floor} Z`, {fill: x.tone, op: 0.3, of: key});
        c.path(`M${edge}`, {fill: 'none', stroke: x.tone, sw: 2, of: key});
        for (let i = 1; i < run.length; i++) {
          const a = must(run[i - 1]), b = must(run[i]);
          c.segs.push({x1: a.x, y1: a.y, x2: b.x, y2: b.y});
        }
      } else {
        const p = must(run[0]);
        mark('disc', p.x, p.y, 4, x.tone, key);
      }
    };
    let run: NonNullable<(typeof pts)[number]>[] = [];
    for (const p of pts) {
      if (p) run.push(p);
      else { draw(run); run = []; }
    }
    draw(run);
    return {x, pts, key};
  });
  // bars: side by side in each category; light, so a line may cross them
  const stackedBelow = {left: s.categories.map(() => 0), right: s.categories.map(() => 0)};
  const barGeo = bars.map((x, bi) => x.values.map((v, i) => {
    if (v === null) return undefined;
    const cx = barX(i, s.stack ? barAxes.indexOf(x.axis) : bi), x0 = cx - bw / 2;
    const base = s.stack ? must(stackedBelow[x.axis][i]) : 0;
    if (s.stack) stackedBelow[x.axis][i] = base + v;
    const y = yOf(x), a = y(Math.max(v, 0) + base), b = y(Math.min(v, 0) + base), top = b - a < 2 ? a - 1 : a, h = Math.max(2, b - a), key = x.id ?? x.label;
    c.rect(r1(x0), r1(top), bw, r1(h), {fill: x.tone, op: 0.4, stroke: x.tone, sw: 1, of: key});
    return {x, v, i, cx, top, h, key};
  }));
  // lines: the path, then the markers
  const lineGeo = lines.map((x, li) => {
    const pts = x.values.map((v, i) => v === null ? undefined : {x: plotL + (i + 0.5) * slot, y: yOf(x)(v), v, i});
    const key = x.id ?? x.label;
    let d = '', pen = false;
    for (const p of pts) { if (!p) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${r1(p.x)},${r1(p.y)} `; pen = true; }
    c.path(d.trim(), {fill: 'none', stroke: x.tone, sw: 3, dash: li === 1 ? '6,4' : undefined, of: key});
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; if (a && b) c.segs.push({x1: a.x, y1: a.y, x2: b.x, y2: b.y}); }
    for (const p of pts) if (p) mark(shape(li), p.x, p.y, 4, x.tone, key);
    return {x, pts, key};
  });
  // anchors of the series that have an id: the bars of a series / the line's box
  for (const [bi, x] of bars.entries()) if (x.id) { const g2 = must(barGeo[bi]).filter((q): q is NonNullable<typeof q> => !!q); const x1 = Math.min(...g2.map(q => q.cx - bw / 2)), x2 = Math.max(...g2.map(q => q.cx + bw / 2)), y1 = Math.min(...g2.map(q => q.top)), y2 = Math.max(...g2.map(q => q.top + q.h)); c.anchors.push({id: x.id, x: r1(x1), y: r1(y1), w: r1(x2 - x1), h: r1(y2 - y1)}); }
  for (const L of [...areaGeo, ...lineGeo]) if (L.x.id) {
    const points: {x: number; y: number; base?: number}[] = L.pts.filter(q => q !== undefined);
    const edges = points.flatMap(q => [q.y, q.base ?? q.y]);
    const x1 = Math.min(...points.map(q => q.x)) - 5, x2 = Math.max(...points.map(q => q.x)) + 5;
    const y1 = Math.min(...edges) - 5, y2 = Math.max(...edges) + 5;
    c.anchors.push({id: L.x.id, x: r1(x1), y: r1(y1), w: r1(x2 - x1), h: r1(y2 - y1)});
  }
  // a value stays between the top of the plot and its floor (below it are the category names)
  const inPlot = (b: {y: number; h: number}) => b.y >= plotT - 2 && b.y + b.h <= plotB + 1;
  // values: a bar's above it (below a negative one); a line's above, below, then beside the point; the one with no room stays in the description
  if (s.values) {
    for (const row of barGeo) for (const q of row) {
      if (!q) continue;
      const t = text(q.x, q.v), up = q.v >= 0;
      if (s.stack) { // inside its own segment, or left to the description
        const fits = q.h >= S + 6 && c.tw(t, true) <= bw - 4;
        if (!fits || !c.place(t, [{x: q.cx, y: c.mid(q.top + q.h / 2), anchor: 'middle'}], 'text', {bold: true, of: q.key})) c.omitted.push(`${q.x.label} ${s.categories[q.i]} ${t}`);
        continue;
      }
      const above = {x: q.cx, y: q.top - 6, anchor: 'middle' as const}, below = {x: q.cx, y: q.top + q.h + S + 4, anchor: 'middle' as const};
      const cands = [above, below];
      const inside = {x: q.cx, y: c.mid(q.top + q.h / 2), anchor: 'middle' as const};
      const ok = (cs: typeof cands) => cs.filter(k => inPlot(c.boxOf(t, k.x, k.y, k.anchor, true)));
      if (!c.place(t, ok(up ? [...cands, inside] : [below, above, inside]), 'text', {bold: true, of: q.key})) c.omitted.push(`${q.x.label} ${s.categories[q.i]} ${t}`);
    }
    // a total only over a pile: an axis with one bar series already has its value in the bar
    if (s.stack) for (const [group, axis] of barAxes.entries()) if (bars.filter(x => x.axis === axis).length >= 2) totals(s, axis, 'bar').forEach((v, i) => {
      const t = `${numText(v)}${unitOf(s, axis)}`, top = (axis === 'left' ? yL : yR)(v), cx = barX(i, group);
      const cs = [{x: cx, y: top - 6, anchor: 'middle' as const}].filter(k => inPlot(c.boxOf(t, k.x, k.y, k.anchor, true)));
      if (!c.place(t, cs, 'text', {bold: true})) c.omitted.push(`合計 ${s.categories[i]} ${t}`);
    });
    // the pale fills a value may sit on: each bar, and the box round each piece of an area (a little more than the area: a plate on the page is harmless)
    const fills = [...barGeo.flatMap(row => row.flatMap(q => q ? [{x: q.cx - bw / 2, y: q.top, w: bw, h: q.h}] : [])),
      ...areaGeo.flatMap(({pts}) => pts.slice(1).flatMap((b, i) => { const a = pts[i]; return a && b ? [{x: a.x, y: Math.min(a.y, b.y), w: b.x - a.x, h: Math.max(a.base, b.base) - Math.min(a.y, b.y)}] : []; }))];
    const onFill = (b: {x: number; y: number; w: number; h: number}) => fills.some(f => overlaps(b, f));
    for (const L of [...lineGeo, ...areaGeo]) for (const p of L.pts) {
      if (!p) continue;
      const t = text(L.x, p.v), r = 7;
      const cands = [
        {x: p.x, y: p.y - r - 3, anchor: 'middle' as const}, {x: p.x, y: p.y + r + S + 1, anchor: 'middle' as const},
        {x: p.x + r + 4, y: c.mid(p.y), anchor: 'start' as const}, {x: p.x - r - 4, y: c.mid(p.y), anchor: 'end' as const},
        {x: p.x + r, y: p.y - r - 3, anchor: 'start' as const}, {x: p.x - r, y: p.y - r - 3, anchor: 'end' as const},
      ];
      const box = (k: typeof cands[number]) => c.boxOf(t, Math.round(k.x), Math.round(k.y), k.anchor, true);
      const pick = cands.find(k => inPlot(c.boxOf(t, k.x, k.y, k.anchor, true)) && c.free(box(k)));
      // a coloured value over a pale bar or area loses contrast on the dark side (#540): it gets a plate of the page colour there
      if (pick) c.text(t, pick.x, pick.y, pick.anchor, L.x.tone === 'muted' ? 'text' : L.x.tone, {bold: true, of: L.key, plate: onFill(box(pick))});
      else c.omitted.push(`${L.x.label} ${s.categories[p.i]} ${t}`);
    }
  }
  c.withPart(axisPart('x'), () => { for (const [i, ls] of cats.entries()) c.lines(ls, plotL + (i + 0.5) * slot, plotB + Math.ceil(S * 0.36) + S + 8, 'middle', 'text'); });
  c.partsByOf(new Map([...bars.map(x => [x.id ?? x.label, partStep('bars', x.id ?? {index: x.label}, x.label)] as const), ...[...areas, ...lines].map(x => [x.id ?? x.label, partStep('series', x.id ?? {index: x.label}, x.label)] as const)]));
  return c.done();
}
