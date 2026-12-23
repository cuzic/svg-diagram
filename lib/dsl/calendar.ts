// calendar() (ADR 0130 D1, D8): the input of a schedule calendar, checked. The checks return {path, message} so that the DSL throws them
// and the spec part (D12) lists them at its own place in the spec. Every check depends on the input only (not on the width or the canvas).
import {calendarDay, isoDay} from '../calendar-axis.ts';
import type {Declares, HandleOf} from '../strict.ts';
import type {CalendarBand, CalendarOpts} from '../types/calendar.ts';
import {withHandle} from './shared.ts';
export type {CalendarBand, CalendarEvent, CalendarOff, CalendarOpts, CalendarSpan, CalendarTone} from '../types/calendar.ts';

export interface CalendarIssue {path: string; message: string}
/** What the checks read: any shape (the spec part passes parsed JSON). */
export interface CalendarInput {from?: unknown; to?: unknown; weekStart?: unknown; events?: unknown; spans?: unknown; off?: unknown; maxPerDay?: unknown; labels?: unknown; lang?: unknown}
interface Loose {on?: unknown; from?: unknown; to?: unknown; label?: unknown; tone?: unknown}

export const CALENDAR_TONES: readonly string[] = ['plain', 'accent', 'muted', 'danger', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
/** The longest period, both ends counted (D8). */
export const CALENDAR_MAX_DAYS = 93;
const MAX = {events: 200, spans: 30, off: 100, label: 20, offLabel: 10} as const;
const len = (s: string): number => [...s].length;
const notDate = (v: unknown): string => `${typeof v === 'string' ? `'${v}'` : String(v)} は日付ではない。'2031-04-30' のように YYYY-MM-DD で書く`;

/** Every problem of a calendar() input, with the place in the input it is at (`events[3].on`). */
export function calendarIssues(input: CalendarInput): CalendarIssue[] {
  const out: CalendarIssue[] = [];
  const add = (path: string, message: string) => out.push({path, message});
  const day = (path: string, v: unknown): number | undefined => {
    const d = calendarDay(v);
    if (d === undefined) add(path, notDate(v));
    return d;
  };
  const label = (path: string, v: unknown, max: number, what: string, required: boolean) => {
    if (v === undefined && !required) return;
    if (typeof v !== 'string' || v.trim() === '') add(path, `${path} が空。${what}の名前を書く`);
    else if (len(v) > max) add(path, `${max} 字まで(${len(v)} 字ある)`);
  };
  const tone = (path: string, v: unknown) => { if (v !== undefined && !CALENDAR_TONES.includes(v as string)) add(path, `tone は ${CALENDAR_TONES.join('・')} のどれか`); };
  const list = (key: 'events' | 'spans' | 'off', what: string): unknown[] => {
    const v = input[key];
    if (v === undefined) return [];
    if (!Array.isArray(v)) { add(key, `${key} は${what}の配列で書く`); return []; }
    if (v.length > MAX[key]) add(key, `${what}は ${MAX[key]} 件まで(${v.length} 件ある)`);
    return v;
  };
  /** to before from: say so; returns whether the pair is usable. */
  const ordered = (path: string, from: number | undefined, to: number | undefined, fromText: unknown, toText: unknown): boolean => {
    if (from === undefined || to === undefined) return false;
    if (to < from) { add(path, `to '${String(toText)}' が from '${String(fromText)}' より前。2 つを入れ替える`); return false; }
    return true;
  };

  if (input.weekStart !== undefined && input.weekStart !== 'sun' && input.weekStart !== 'mon') add('weekStart', "weekStart は 'sun' か 'mon'");
  if (input.labels !== undefined && input.labels !== 'auto' && input.labels !== 'list') add('labels', "labels は 'auto' か 'list'");
  if (input.lang !== undefined && input.lang !== 'ja' && input.lang !== 'en') add('lang', "lang は 'ja' か 'en'");
  const mpd = input.maxPerDay;
  if (mpd !== undefined && !(typeof mpd === 'number' && Number.isInteger(mpd) && mpd >= 1 && mpd <= 6)) add('maxPerDay', 'maxPerDay は 1〜6 の整数で書く');

  const from = day('from', input.from), to = day('to', input.to);
  let period: {from: number; to: number} | undefined;
  if (ordered('to', from, to, input.from, input.to)) {
    const days = (to as number) - (from as number) + 1;
    if (days > CALENDAR_MAX_DAYS) add('to', `期間が ${days} 日ある。${CALENDAR_MAX_DAYS} 日(約 3 か月)までにする。カレンダーを分ける`);
    else period = {from: from as number, to: to as number};
  }
  const words = period ? `${isoDay(period.from)}〜${isoDay(period.to)}` : '';
  const inside = (path: string, d: number | undefined, text: unknown, what: string) => {
    if (period && d !== undefined && (d < period.from || d > period.to)) add(path, `'${String(text)}' が期間(${words})の外。from / to を広げるか、この${what}を外す`);
  };
  /** A range wholly outside the period is a mistake; one that runs past an end is cut there (D8). */
  const overlaps = (path: string, a: number, b: number, what: string) => {
    if (period && (b < period.from || a > period.to)) add(path, `この${what}(${isoDay(a)}〜${isoDay(b)})は期間の外にある。from / to を広げるか、${what}を外す`);
  };

  list('events', '予定').forEach((e, i) => {
    const at = `events[${i}]`;
    if (!e || typeof e !== 'object') { add(at, '予定は {on, label} で書く'); return; }
    const ev = e as Loose;
    inside(`${at}.on`, day(`${at}.on`, ev.on), ev.on, '予定');
    label(`${at}.label`, ev.label, MAX.label, '予定', true);
    tone(`${at}.tone`, ev.tone);
  });
  list('spans', '帯').forEach((s, i) => {
    const at = `spans[${i}]`;
    if (!s || typeof s !== 'object') { add(at, '帯は {from, to, label} で書く'); return; }
    const sp = s as Loose;
    const a = day(`${at}.from`, sp.from), b = day(`${at}.to`, sp.to);
    if (ordered(`${at}.to`, a, b, sp.from, sp.to)) overlaps(at, a as number, b as number, '帯');
    label(`${at}.label`, sp.label, MAX.label, '帯', true);
    tone(`${at}.tone`, sp.tone);
  });
  const offBy = new Map<number, number>();
  list('off', '休み').forEach((o, i) => {
    const at = `off[${i}]`;
    if (!o || typeof o !== 'object') { add(at, '休みは on か、from と to の組で書く'); return; }
    const of = o as Loose;
    label(`${at}.label`, of.label, MAX.offLabel, '休み', false);
    const hasOn = of.on !== undefined, hasFrom = of.from !== undefined, hasTo = of.to !== undefined;
    if (hasOn === (hasFrom || hasTo) || hasFrom !== hasTo) { add(at, '休みは on か、from と to の組で書く'); return; }
    let a: number | undefined, b: number | undefined;
    if (hasOn) {
      a = b = day(`${at}.on`, of.on);
      inside(`${at}.on`, a, of.on, '休み');
    } else {
      a = day(`${at}.from`, of.from); b = day(`${at}.to`, of.to);
      if (!ordered(`${at}.to`, a, b, of.from, of.to)) return;
      overlaps(at, a as number, b as number, '休み');
    }
    if (a === undefined || b === undefined || !period) return;
    // only the days inside the period can clash (a range may run past an end, D8): the loop is at most 93 days
    for (let d = Math.max(a, period.from); d <= Math.min(b, period.to); d++) {
      const before = offBy.get(d);
      if (before !== undefined) { add(at, `${isoDay(d)} が off[${before}] と off[${i}] で休みになる。1 つにする`); break; }
      offBy.set(d, i);
    }
  });
  return out;
}

/**
 * A schedule calendar (ADR 0130): the weeks as rows of seven days, one table even across months; a day's events as chips, days off as
 * filled cells, bands of several days cut at each week's end with a mark. What does not fit a cell goes to a numbered list under it.
 *   calendar({from: '2031-04-01', to: '2031-04-21', events: [{on: '2031-04-03', label: '説明会'}], off: [{on: '2031-04-09', label: '休館'}],
 *     spans: [{from: '2031-04-14', to: '2031-04-18', label: '合宿'}]})
 */
export function calendar<const Id extends string = never>(opts: CalendarOpts & {id?: Id}): CalendarBand & Declares<Id> & HandleOf<Id>;
export function calendar(opts: CalendarOpts): CalendarBand {
  const issue = calendarIssues(opts)[0];
  if (issue) throw new Error(`calendar(): ${issue.path}: ${issue.message}`);
  const {id, events, spans, off, ...rest} = opts;
  const band: CalendarBand = {type: 'calendar', ...rest, events: (events ?? []).map(e => ({...e})), spans: (spans ?? []).map(s => ({...s})),
    off: (off ?? []).map(o => ({...o})), ...(id === undefined ? {} : {id})};
  return withHandle(band, id);
}
