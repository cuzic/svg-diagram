import {must} from './must.ts';

export const MS_DAY = 86400000;

/** 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD' -> days since the epoch (UTC; a year or month means its first day). Never reads the clock. */
export function timelineDay(at: string, what: string): number {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(at));
  if (!m) throw new Error(`timeline(): ${what} must be 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (got ${JSON.stringify(at)})`);
  const y = +must(m[1]), mo = m[2] ? +m[2] : 1, d = m[3] ? +m[3] : 1, t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) throw new Error(`timeline(): ${what} is not a real date (${at})`);
  return t / MS_DAY;
}

/** Ticks on the axis: a step of whole months (1, 3, 6, 12, 24, 60) that leaves at most ~8 of them; each tick is a month that is a multiple of the step. */
export function ticksOf(from: number, to: number): {day: number; label: string}[] {
  const a = new Date(from * MS_DAY), months = Math.max(1, (to - from) / 30.4375);
  const step = [1, 3, 6, 12, 24, 60, 120].find(s => months / s <= 8) ?? 120;
  const out: {day: number; label: string}[] = [];
  let y = a.getUTCFullYear(), m = a.getUTCMonth();
  for (let i = 0; i < 2000; i++) {
    const day = Date.UTC(y, m, 1) / MS_DAY;
    if (day > to) break;
    const idx = step >= 12 ? y : y * 12 + m;
    if (day >= from && (step >= 12 ? m === 0 && y % (step / 12) === 0 : idx % step === 0)) out.push({day, label: m === 0 ? `${y}` : `${y}/${m + 1}`});
    if (++m > 11) { m = 0; y++; }
  }
  return out;
}

/** Day-level tick sets for an axis under 2 months, finest first (every day, 2 days, Monday, every other Monday; at most 16 ticks each), labelled 'm/d'; the first tick of a new year carries the year. */
export function fineTickSets(from: number, to: number): {day: number; label: string}[][] {
  if (to - from >= 61) return [];
  const sets: {day: number; label: string}[][] = [];
  for (const [m, r] of [[1, 0], [2, 0], [7, 4], [14, 4]] as const) { // day 0 (1970-01-01) is a Thursday: Mondays are 4 mod 7
    const days: number[] = [];
    for (let d = Math.ceil(from); d <= to; d++) if (((d - r) % m + m) % m === 0) days.push(d);
    if (days.length > 16 || !days.length) continue;
    let year = -1;
    sets.push(days.map(day => {
      const d = new Date(day * MS_DAY), y = d.getUTCFullYear(), label = `${year >= 0 && y !== year ? `${y}/` : ''}${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
      year = y;
      return {day, label};
    }));
  }
  return sets;
}

// ---- calendar() (ADR 0130 D3): weekdays, month names and dates in ja / en. Tables of words: the output never depends on the machine's locale data. ----

export type CalendarLang = 'ja' | 'en';
const WEEKDAYS = {ja: ['日', '月', '火', '水', '木', '金', '土'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']} as const;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** 'YYYY-MM-DD' (exactly, a real date) -> days since the epoch, else undefined. */
export function calendarDay(at: unknown): number | undefined {
  if (typeof at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(at)) return undefined;
  const [y, m, d] = at.split('-').map(Number) as [number, number, number], t = Date.UTC(y, m - 1, d), back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d ? t / MS_DAY : undefined;
}
/** Days since the epoch -> 'YYYY-MM-DD'. */
export const isoDay = (day: number): string => new Date(day * MS_DAY).toISOString().slice(0, 10);
/** 0 = Sunday … 6 = Saturday (day 0, 1970-01-01, is a Thursday). */
export const weekdayOf = (day: number): number => ((day + 4) % 7 + 7) % 7;
/** The weekday heading: 日 … 土 / Sun … Sat. */
export const weekdayName = (wd: number, lang: CalendarLang): string => must(WEEKDAYS[lang][wd]);
function ymd(day: number): {y: number; m: number; d: number} {
  const t = new Date(day * MS_DAY);
  return {y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate()};
}
const shortMonth = (m: number): string => must(MONTHS[m - 1]).slice(0, 3);
/** A cell's number: '3', or '4/1' / 'Apr 1' with the month (the first cell and every 1st). */
export function cellLabel(day: number, withMonth: boolean, lang: CalendarLang): string {
  const {m, d} = ymd(day);
  return !withMonth ? String(d) : lang === 'en' ? `${shortMonth(m)} ${d}` : `${m}/${d}`;
}
/** A date in the list: '4/3(木)' / 'Thu Apr 3'. */
export function listDate(day: number, lang: CalendarLang): string {
  const {m, d} = ymd(day), wd = weekdayName(weekdayOf(day), lang);
  return lang === 'en' ? `${wd} ${shortMonth(m)} ${d}` : `${m}/${d}(${wd})`;
}
/** A range in the list: '4/14(月)〜4/18(金)' / 'Mon Apr 14 – Fri Apr 18' (one day: the date). */
export const listRange = (from: number, to: number, lang: CalendarLang): string =>
  from === to ? listDate(from, lang) : `${listDate(from, lang)}${lang === 'en' ? ' – ' : '〜'}${listDate(to, lang)}`;
/** The heading: 2031年4月 / 2031年4月〜5月 / 2031年12月〜2032年1月; April 2031 / April–May 2031 / December 2031 – January 2032. */
export function calendarHeading(from: number, to: number, lang: CalendarLang): string {
  const a = ymd(from), b = ymd(to), name = (m: number) => must(MONTHS[m - 1]);
  if (lang === 'en') {
    if (a.y !== b.y) return `${name(a.m)} ${a.y} – ${name(b.m)} ${b.y}`;
    return a.m === b.m ? `${name(a.m)} ${a.y}` : `${name(a.m)}–${name(b.m)} ${a.y}`;
  }
  if (a.y !== b.y) return `${a.y}年${a.m}月〜${b.y}年${b.m}月`;
  return a.m === b.m ? `${a.y}年${a.m}月` : `${a.y}年${a.m}月〜${b.m}月`;
}
/** The period in words, for the description: 2031年4月1日〜4月21日 / April 1, 2031 – April 21, 2031. */
export function calendarPeriod(from: number, to: number, lang: CalendarLang): string {
  const a = ymd(from), b = ymd(to);
  if (lang === 'en') return `${must(MONTHS[a.m - 1])} ${a.d}, ${a.y} – ${must(MONTHS[b.m - 1])} ${b.d}, ${b.y}`;
  return `${a.y}年${a.m}月${a.d}日〜${a.y === b.y ? '' : `${b.y}年`}${b.m}月${b.d}日`;
}
/** Whether a day is the 1st of its month. */
export const isFirstOfMonth = (day: number): boolean => ymd(day).d === 1;
