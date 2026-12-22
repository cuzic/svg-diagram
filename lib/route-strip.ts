// routeStrip()'s layout (ADR 0125 D2, D4, D5, D6, D8): the strips side by side or stacked, one scale k (px per minute) for all of them,
// and each segment drawn to scale with a thin line under it where the words need more room than the time gives.
import {textWidth} from './atoms.ts';
import type {PublicEnv, TextItem} from './band-def.ts';
import {formatDuration, parseClock} from './clock.ts';
import {must} from './must.ts';
import type {FontFamily, Roles} from './types/core.ts';
import type {LaidOutRouteStrip, RouteStop, RouteStripBand, RouteStripInput, RouteStripSegment} from './types/route-strip.ts';
import {wrapText} from './wrap.ts';

type Lang = 'ja' | 'en';
const lineH = (size: number): number => Math.round(size * 1.4);
const minutes = (clock: string): number => must(parseClock(clock));
const isStay = (s: RouteStop): boolean => s.until !== undefined;
const stayMinutes = (s: RouteStop): number => (s.until === undefined ? 0 : minutes(s.until) - minutes(s.at));
const departure = (s: RouteStop): number => minutes(s.until ?? s.at);
const span = (strip: RouteStripInput): number => departure(must(strip.stops.at(-1))) - minutes(must(strip.stops[0]).at);

/** The words under a place: a stay's length and its note ('40分：散歩'), a point's note. */
function stopNote(s: RouteStop, lang: Lang): string {
  if (!isStay(s)) return s.note ?? '';
  const d = formatDuration(stayMinutes(s), lang);
  return s.note === undefined ? d : `${d}${lang === 'en' ? ': ' : '：'}${s.note}`;
}
/** A travel's words: the means and the time ('車 2時間20分'); a 0-minute travel has only the means. */
const legText = (leg: string | undefined, mins: number, lang: Lang): string => [leg, formatDuration(mins, lang)].filter(Boolean).join(' ');
const travelMinutes = (stops: readonly RouteStop[], j: number): number => minutes(must(stops[j + 1]).at) - departure(must(stops[j]));

const LEGEND = {
  ja: {head: '縦の長さは時間に比例。', stay: '太い帯=滞在、', travel: '点線=移動', pad: '。細い線は文字のための余白で、時間を表さない'},
  en: {head: 'Length is proportional to time. ', stay: 'Thick bar = stay, dotted line = travel.', travel: 'Dotted line = travel.', pad: ' Thin line: spacing for the labels, not time.'},
} as const;
function legendText(lang: Lang, stays: boolean, padded: boolean): string {
  const w = LEGEND[lang];
  const body = lang === 'en' ? (stays ? w.stay : w.travel) : `${stays ? w.stay : ''}${w.travel}`;
  return `${w.head}${body}${padded ? w.pad : ''}`;
}
const hasStay = (data: RouteStripBand): boolean => data.strips.some(s => s.stops.some(isStay));

/** Every text the layout measures: [text, size, weight, font]. */
export function routeStripTexts(data: RouteStripBand, roles: Roles): [string, number, number, FontFamily][] {
  const lang = data.lang ?? 'ja', out: [string, number, number, FontFamily][] = [];
  const note = (t: string) => { if (t) out.push([t, roles.note, 400, 'sans']); };
  for (const strip of data.strips) {
    if (strip.title) out.push([strip.title, roles.title, 700, 'sans']);
    note(strip.sub ?? '');
    strip.stops.forEach((s, j) => {
      out.push([s.label, roles.body, 700, 'sans']);
      note(s.at);
      note(stopNote(s, lang));
      if (j < strip.stops.length - 1) note(legText(s.leg ?? strip.leg, travelMinutes(strip.stops, j), lang));
    });
  }
  note(legendText(lang, hasStay(data), false));
  note(legendText(lang, hasStay(data), true));
  return out;
}

/** The largest k with Σ max(k·t, m) <= max(budget, Σm): the sum is flat up to the first breakpoint m/t, then strictly increasing (D4 4). */
export function fitScale(segments: readonly {t: number; m: number}[], budget: number): number {
  const sorted = segments.filter(s => s.t > 0).toSorted((a, b) => a.m / a.t - b.m / b.t);
  let rest = segments.reduce((a, s) => a + s.m, 0), active = 0;
  const target = Math.max(budget, rest);
  for (const s of sorted) {
    const k = s.m / s.t;
    // on [previous breakpoint, k] the sum is k·active + rest; active > 0 whenever it can pass the target (it starts at Σm <= target)
    if (k * active + rest > target) return (target - rest) / active;
    active += s.t;
    rest -= s.m;
  }
  return (target - rest) / active;
}

interface Measured {
  head: {title: string[]; sub: string[]; subInline: boolean; h: number};
  stops: {label: string[]; note: string[]; h: number}[];
  segments: {kind: 'stay' | 'travel'; stop: number; t: number; m: number; s: number; leg: string[]; hLeg: number}[];
  bottom: number;
}

export function layoutRouteStrip(data: RouteStripBand, env: PublicEnv): {laid: LaidOutRouteStrip; h: number; texts: TextItem[]} {
  const {x: x0, y: y0, w: W, roles, widthOf} = env;
  const gs = env.geometryScale ?? 1, lang = data.lang ?? 'ja';
  const B = roles.body, N = roles.note, T = roles.title, l = lineH(B), n = lineH(N), tl = lineH(T), g = 4 * gs;
  const ringR = 7 * gs, ringW = 3 * gs, dotR = 4 * gs, barW = 16 * gs, ringOut = ringR + ringW / 2;
  const width = (t: string, size: number, weight: number) => textWidth(widthOf, t, size, weight);
  const wrap = (t: string, size: number, weight: number, max: number): string[] => (t ? wrapText(t, {maxWidth: Math.max(1, max), atomWidth: a => widthOf(a, size, weight, 'sans'), mode: env.wrap}) : []);

  const count = data.strips.length, gap = 24 * gs;
  const each = (W - gap * (count - 1)) / count, side = each >= 300 * gs;
  const stripW = side ? each : W;
  const timeW = Math.max(...data.strips.flatMap(s => s.stops.map(x => width(x.at, N, 400)))) + 8 * gs;
  const lineW = barW + 16 * gs, textW = stripW - timeW - lineW;

  const measured: Measured[] = data.strips.map(strip => {
    const title = wrap(strip.title ?? '', T, 700, stripW);
    const subInline = !!strip.sub && title.length === 1 && width(must(title[0]), T, 700) + 8 * gs + width(strip.sub, N, 400) <= stripW;
    const sub = strip.sub ? (subInline ? [strip.sub] : wrap(strip.sub, N, 400, stripW)) : [];
    const headH = title.length * tl + (subInline ? 0 : sub.length * n);
    const stops = strip.stops.map(s => {
      const label = wrap(s.label, B, 700, textW), note = wrap(stopNote(s, lang), N, 400, textW);
      return {label, note, h: label.length * l + note.length * n};
    });
    const segments: Measured['segments'] = [];
    strip.stops.forEach((s, j) => {
      const h = must(stops[j]).h;
      if (isStay(s)) segments.push({kind: 'stay', stop: j, t: stayMinutes(s), m: h - l / 2 + g, s: 0, leg: [], hLeg: 0});
      if (j === strip.stops.length - 1) return;
      const leg = wrap(legText(s.leg ?? strip.leg, travelMinutes(strip.stops, j), lang), N, 400, textW), hLeg = leg.length * n;
      // a point's words hang below the travel's top by s; a stay's sit in its bar
      const over = isStay(s) ? 0 : Math.max(0, h - l / 2);
      segments.push({kind: 'travel', stop: j, t: travelMinutes(strip.stops, j), m: over + g + (hLeg ? hLeg + g : 0) + l / 2, s: over, leg, hLeg});
    });
    const last = must(strip.stops.at(-1)), lastH = must(stops.at(-1)).h;
    return {head: {title, sub, subInline, h: headH ? headH + 8 * gs : 0}, stops, segments, bottom: isStay(last) ? 0 : Math.max(ringOut, lastH - l / 2)};
  });

  const over = Math.max(ringOut, l / 2);
  const headMax = Math.max(...measured.map(m => m.head.h));
  const fixed = measured.map(m => (side ? headMax : m.head.h) + over + m.bottom);
  const tMax = Math.max(...data.strips.map(span));
  const target = (data.height ?? (side ? 480 : 360)) * gs, kTarget = target / tMax;
  const legendOn = data.legend !== false, stays = hasStay(data);
  let k = kTarget;
  if (env.canvas) {
    // the canvas budget below this band's top (D4 4); the note is counted at its longer form so its line count does not depend on k
    const legendEst = legendOn ? 8 * gs + wrap(legendText(lang, stays, true), N, 400, W).length * n : 0;
    const budget = env.canvas.height - y0 - (env.padY ?? 0) - legendEst;
    const fit = side
      ? Math.min(...measured.map((m, i) => fitScale(m.segments, budget - must(fixed[i]))))
      : fitScale(measured.flatMap(m => m.segments), budget - fixed.reduce((a, c) => a + c, 0) - gap * (count - 1));
    k = Math.max(kTarget / 4, Math.min(kTarget, fit));
  }

  const laid: LaidOutRouteStrip = {type: 'routeStrip', x: x0, y: y0, w: W, h: 0, k, side, textW, strips: [], bars: [], rings: [], dots: [], travels: [], pads: [], texts: [], boxes: [], tones: [], notes: [], scale: gs, ...(data.id ? {id: data.id} : {})};
  const lines = (list: string[], x: number, top: number, size: number, lh: number, weight: 400 | 700, tone: 'text' | 'muted', anchor: 'start' | 'end' = 'start') =>
    list.forEach((t, i) => laid.texts.push({x, y: top + i * lh + lh / 2 + 0.35 * size, text: t, size, weight, anchor, tone}));
  const box = (label: string, x: number, y: number, w: number, h: number) => { if (h > 0) laid.boxes.push({label, x, y, w, h}); };
  const widest = (list: string[], size: number, weight: number) => Math.max(0, ...list.map(t => width(t, size, weight)));
  // the findings are Japanese whatever lang the figure has (D8)
  const fmt = (m: number) => formatDuration(m, 'ja') || '0分';

  let cursor = y0, bottom = y0;
  data.strips.forEach((strip, i) => {
    const m = must(measured[i]);
    const sx = side ? x0 + i * (each + gap) : x0, sy = side ? y0 : cursor;
    const lineX = sx + timeW + lineW / 2, textX = sx + timeW + lineW, timeX = sx + timeW - 8 * gs;
    // heading
    const {title, sub, subInline} = m.head;
    lines(title, sx, sy, T, tl, 700, 'text');
    if (subInline) lines(sub, sx + width(must(title[0]), T, 700) + 8 * gs, sy + (tl - n) / 2, N, n, 400, 'muted');
    else lines(sub, sx, sy + title.length * tl, N, n, 400, 'muted');
    const headW = subInline ? width(must(title[0]), T, 700) + 8 * gs + width(must(sub[0]), N, 400) : Math.max(widest(title, T, 700), widest(sub, N, 400));
    box(strip.title ?? strip.sub ?? '', sx, sy, headW, m.head.h && m.head.h - 8 * gs);
    let y = sy + (side ? headMax : m.head.h) + over;
    const stops: LaidOutRouteStrip['strips'][number]['stops'] = [], segments: RouteStripSegment[] = [];
    const last = strip.stops.length - 1;
    const edge = (j: number) => (isStay(must(strip.stops[j])) ? 0 : j === 0 || j === last ? ringR : dotR);
    let padTotal = 0, lenTotal = 0;
    const place = (j: number) => {
      // a place: its mark, its time and its words (the first line's middle on the place's y)
      const stop = must(strip.stops[j]), words = must(m.stops[j]), labelTop = y - l / 2, tw = width(stop.at, N, 400);
      stops[j] = {y, labelTop};
      lines([stop.at], timeX, y - n / 2, N, n, 400, 'muted', 'end');
      box(stop.at, timeX - tw, y - n / 2, tw, n);
      lines(words.label, textX, labelTop, B, l, 700, 'text');
      lines(words.note, textX, labelTop + words.label.length * l, N, n, 400, 'muted');
      box(stop.label, textX, labelTop, Math.max(widest(words.label, B, 700), widest(words.note, N, 400)), words.h);
      if (!isStay(stop)) (j === 0 || j === last ? laid.rings : laid.dots).push({cx: lineX, cy: y, r: edge(j)});
    };
    for (const seg of m.segments) {
      if (seg.kind === 'stay' || !isStay(must(strip.stops[seg.stop]))) place(seg.stop);
      const stop = must(strip.stops[seg.stop]);
      const len = Math.max(k * seg.t, seg.m);
      let prop = seg.kind === 'stay' ? Math.max(2, k * seg.t) : k * seg.t, pad = len - prop;
      if (pad < 2) { prop = len; pad = 0; }
      // lines end on a ring's or a dot's outline, not its centre (D10)
      // a stay is followed by its own departure, with no mark: only a travel stops short of the next place's mark
      const top = y + edge(seg.stop), end = y + len - (seg.kind === 'travel' ? edge(seg.stop + 1) : 0);
      // a travel that takes time shows at least one dot, even where k·t is inside the mark it leaves; 3px is past TOUCH (2.5) in
      // lib/pptx/svg-shapes.ts, so in PowerPoint the thin line under it does not glue to that mark
      const dotsTo = seg.kind === 'stay' ? y + prop : Math.min(Math.max(y + prop, seg.t > 0 ? top + Math.max(3, 2 * gs) : top), end);
      // a thin line that would be hidden inside the next mark is not drawn: the bar or the dots go on to it instead
      if (pad && end - dotsTo < 2) { prop = len; pad = 0; }
      const out: RouteStripSegment = {kind: seg.kind, minutes: seg.t, y, len, min: seg.m, prop, pad};
      if (seg.kind === 'stay') {
        const tone = stop.tone ?? 'accent';
        laid.bars.push({x: lineX - barW / 2, y, w: barW, h: prop, rx: Math.min(barW / 2, prop / 2), tone});
        if (!laid.tones.includes(tone)) laid.tones.push(tone);
        if (pad) laid.pads.push({x: lineX, y1: y + prop, y2: y + len});
      } else {
        const to = pad ? dotsTo : end;
        if (to - top > 0.5) laid.travels.push({x: lineX, y1: top, y2: to});
        if (pad) laid.pads.push({x: lineX, y1: Math.max(to, top), y2: end});
        if (seg.hLeg) {
          // the travel's words sit in the middle of the room between the place above and the next place's name (D4 1)
          const a = y + seg.s + g, b = y + len - l / 2 - g, legTop = (a + b) / 2 - seg.hLeg / 2, w = widest(seg.leg, N, 400);
          lines(seg.leg, textX, legTop, N, n, 400, 'muted');
          out.legBox = {x: textX, y: legTop, w, h: seg.hLeg};
          box(seg.leg.join(''), textX, legTop, w, seg.hLeg);
        }
      }
      if (pad) {
        const what = seg.kind === 'stay' ? `「${stop.label}」の滞在(${fmt(seg.t)})` : `「${stop.label}」→「${must(strip.stops[seg.stop + 1]).label}」の移動(${fmt(seg.t)})`;
        laid.notes.push({rule: 'route-strip-padded', severity: 'info', message: seg.t === 0 ? `routeStrip: ${what}は余白だけで描いた` : `routeStrip: ${what}に ${Math.round(pad)}px の余白を足した(細い線)`});
      }
      padTotal += pad;
      lenTotal += len;
      segments.push(out);
      y += len;
    }
    if (!isStay(must(strip.stops[last]))) place(last);
    if (lenTotal > 0 && padTotal / lenTotal > 0.4) {
      laid.notes.push({rule: 'route-strip-distorted', severity: 'warn', message: `routeStrip: 「${strip.title ?? `${i + 1} 本目`}」の線の ${Math.round(padTotal / lenTotal * 100)}% が時間を表さない余白。height を大きくするか、短い立ち寄りをまとめるか、時間を表さないなら steps を使う`});
    }
    laid.strips.push({x: sx, w: stripW, lineX, segments, stops});
    const end = y + m.bottom;
    bottom = Math.max(bottom, end);
    cursor = end + gap;
  });

  const padded = laid.pads.length > 0;
  if (legendOn) {
    const legend = wrap(legendText(lang, stays, padded), N, 400, W), top = bottom + 8 * gs;
    lines(legend, x0, top, N, n, 400, 'muted');
    box(legend.join(''), x0, top, widest(legend, N, 400), legend.length * n);
    bottom = top + legend.length * n;
  }
  if (textW < 180 * gs) laid.notes.push({rule: 'route-strip-narrow', severity: 'warn', message: `routeStrip: 名前の欄が ${Math.round(textW)}px しかない。図を広くするか、名前を短くする`});
  if (padded && !legendOn) laid.notes.push({rule: 'route-strip-unexplained', severity: 'warn', message: 'routeStrip: 細い線(時間を表さない余白)の説明が図に無い。legend を消さないか、本文で説明して accept する'});
  laid.h = bottom - y0;
  return {laid, h: laid.h, texts: laid.texts};
}
