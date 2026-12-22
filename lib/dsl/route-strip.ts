// routeStrip() (ADR 0125 D1, D3): the input of a route strip, checked. The checks return {path, message} so that the DSL throws them and
// the spec part (D11) lists them at its own place in the spec.
import {parseClock} from '../clock.ts';
import type {Declares, HandleOf} from '../strict.ts';
import type {RouteStop, RouteStripBand, RouteStripInput, RouteStripOpts} from '../types/route-strip.ts';
import {withHandle} from './shared.ts';
export type {RouteStop, RouteStripBand, RouteStripInput, RouteStripOpts} from '../types/route-strip.ts';

export interface RouteStripIssue {path: string; message: string}

const TONES: readonly string[] = ['accent', 'muted', 'danger'];
const MAX = {title: 20, sub: 30, leg: 10, label: 30, note: 30} as const;
const len = (s: string): number => [...s].length;
/** 'H:MM' back from minutes (for the overnight hint: '0:40' + 24 hours is '24:40'). */
const clockOf = (minutes: number): string => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
const notClock = (v: unknown): string => `${typeof v === 'string' ? `'${v}'` : String(v)} は時刻ではない。'10:40' のように H:MM で書く(0:00〜47:59)`;

/** Every problem of a routeStrip() input, with the place in the input it is at (`strips[0].stops[2].at`). */
export function routeStripIssues(input: {strips: unknown; height?: unknown; legend?: unknown; lang?: unknown}): RouteStripIssue[] {
  const out: RouteStripIssue[] = [];
  const add = (path: string, message: string) => out.push({path, message});
  const text = (path: string, v: unknown, max: number, required = false) => {
    if (v === undefined && !required) return;
    if (typeof v !== 'string' || v.trim() === '') add(path, required ? '文字で書く(空にしない)' : '文字で書く(空にしない。要らなければ消す)');
    else if (len(v) > max) add(path, `${max} 字まで(${len(v)} 字ある)`);
  };
  if (input.height !== undefined && !(typeof input.height === 'number' && input.height >= 120 && input.height <= 2000)) add('height', 'height は 120〜2000 の数で書く(比例の部分の長さ、px)');
  if (input.legend !== undefined && typeof input.legend !== 'boolean') add('legend', 'legend は true か false');
  if (input.lang !== undefined && input.lang !== 'ja' && input.lang !== 'en') add('lang', "lang は 'ja' か 'en'");
  const strips = input.strips;
  if (!Array.isArray(strips) || strips.length < 1 || strips.length > 3) {
    add('strips', `strips は 1〜3 本(${Array.isArray(strips) ? `${strips.length} 本ある` : '本の配列で書く'})`);
    return out;
  }
  strips.forEach((strip: Partial<RouteStripInput> | undefined, i) => {
    const at = `strips[${i}]`, before = out.length;
    if (!strip || typeof strip !== 'object') { add(at, '本は {title, leg, stops} で書く'); return; }
    text(`${at}.title`, strip.title, MAX.title);
    text(`${at}.sub`, strip.sub, MAX.sub);
    text(`${at}.leg`, strip.leg, MAX.leg);
    const stops = strip.stops;
    if (!Array.isArray(stops) || stops.length < 2 || stops.length > 12) {
      add(`${at}.stops`, `stops は 2〜12 か所(${Array.isArray(stops) ? `${stops.length} か所ある` : '場所の配列で書く'})`);
      return;
    }
    let depart: {minutes: number; text: string} | undefined;
    let first: number | undefined, last: number | undefined;
    stops.forEach((stop: Partial<RouteStop> | undefined, j) => {
      const sp = `${at}.stops[${j}]`;
      if (!stop || typeof stop !== 'object') { add(sp, '場所は {at, label} で書く'); depart = undefined; return; }
      text(`${sp}.label`, stop.label, MAX.label, true);
      text(`${sp}.note`, stop.note, MAX.note);
      text(`${sp}.leg`, stop.leg, MAX.leg);
      if (stop.leg !== undefined && j === stops.length - 1) add(`${sp}.leg`, '最後の場所の後に移動は無い。leg を消す');
      if (stop.tone !== undefined) {
        if (!TONES.includes(stop.tone)) add(`${sp}.tone`, 'tone は accent・muted・danger のどれか');
        else if (stop.until === undefined) add(`${sp}.tone`, 'tone は滞在(until のある場所)の帯の色。通過の点には書けない');
      }
      const a = parseClock(stop.at);
      if (a === undefined) add(`${sp}.at`, notClock(stop.at));
      else if (depart && a < depart.minutes) {
        const night = depart.minutes >= 20 * 60 && a < 6 * 60 && a + 24 * 60 >= depart.minutes ? `。夜をまたぐなら '${clockOf(a + 24 * 60)}' のように 24 を足して書く` : '';
        add(`${sp}.at`, `'${stop.at}' が前の場所の発った時刻 '${depart.text}' より早い。時刻を見直すか、場所の順を入れ替える${night}`);
      }
      let u: number | undefined;
      if (stop.until !== undefined) {
        u = parseClock(stop.until);
        if (u === undefined) add(`${sp}.until`, notClock(stop.until));
        else if (a !== undefined && u < a) add(`${sp}.until`, `until '${stop.until}' が at '${stop.at}' より早い。2 つを入れ替える`);
        else if (a !== undefined && u === a) add(`${sp}.until`, 'until が at と同じ。通過なら until を消す');
      }
      if (j === 0) first = a;
      if (j === stops.length - 1) last = stop.until === undefined ? a : u;
      // the next place is compared with this one's departure (an unreadable time compares nothing)
      const leave = stop.until === undefined ? a : u;
      depart = leave === undefined ? undefined : {minutes: leave, text: (stop.until ?? stop.at) as string};
    });
    if (out.length === before && first !== undefined && first === last) add(`${at}.stops`, `出発と到着が同じ時刻(${stops[0]?.at})。時刻を見直す`);
  });
  return out;
}

/**
 * A day's route as one vertical line whose length is proportional to time (ADR 0125): stays are thick bars, travels dotted lines,
 * and the travel time is worked out from the times. One to three strips; two or three are drawn to the same scale, side by side when
 * each gets 300px, else stacked.
 *   routeStrip([{title: '行き', leg: '車', stops: [{at: '9:10', label: '駅前'}, {at: '11:20', until: '12:05', label: '展望台', note: '散歩'}, {at: '13:45', label: '宿'}]}])
 */
export function routeStrip<const Id extends string = never>(strips: readonly RouteStripInput[], opts?: RouteStripOpts & {id?: Id}): RouteStripBand & Declares<Id> & HandleOf<Id>;
export function routeStrip(strips: readonly RouteStripInput[], opts: RouteStripOpts = {}): RouteStripBand {
  const issues = routeStripIssues({strips, height: opts.height, legend: opts.legend, lang: opts.lang});
  const issue = issues[0];
  if (issue) throw new Error(`routeStrip(): ${issue.path}: ${issue.message}`);
  const band: RouteStripBand = {type: 'routeStrip', strips: strips.map(s => ({...s, stops: s.stops.map(x => ({...x}))})),
    ...(opts.height === undefined ? {} : {height: opts.height}), ...(opts.legend === undefined ? {} : {legend: opts.legend}),
    ...(opts.lang === undefined ? {} : {lang: opts.lang}), ...(opts.id === undefined ? {} : {id: opts.id})};
  return withHandle(band, opts.id);
}
