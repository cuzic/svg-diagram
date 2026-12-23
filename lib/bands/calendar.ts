import {band} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {calendarDay, calendarPeriod, listDate, listRange} from '../calendar-axis.ts';
import {calendarTexts, layoutCalendar} from '../calendar.ts';
import {calendarRules} from '../calendar-rules.ts';
import {oneLine} from '../diagram-description.ts';
import {calendar as build} from '../dsl/calendar.ts';
import {renderCalendar} from '../emit-calendar.ts';
import {at} from '../finding-rules.ts';
import {must} from '../must.ts';
import type {CalendarBand, CalendarOpts, LaidOutCalendar} from '../types/calendar.ts';

/** '2031年4月1日〜4月21日のカレンダー(日曜はじまり)。4/3(木) 説明会、懇親会。4/9(水) 休み: 休館。4/14(月)〜4/18(金) 合宿。' (D10). */
function describeCalendar(data: CalendarBand): string {
  const lang = data.lang ?? 'ja', en = lang === 'en', day = (s: string) => must(calendarDay(s));
  const start = data.weekStart === 'mon' ? (en ? 'Monday' : '月曜') : (en ? 'Sunday' : '日曜');
  const parts: {at: number; kind: number; text: string}[] = [];
  data.off.forEach(o => {
    const [a, b] = 'on' in o ? [day(o.on), day(o.on)] : [day(o.from), day(o.to)];
    const what = o.label === undefined ? '' : `: ${oneLine(o.label)}`;
    parts.push({at: a, kind: 0, text: `${listRange(a, b, lang)} ${en ? 'off' : '休み'}${what}`});
  });
  data.spans.forEach(s => parts.push({at: day(s.from), kind: 1, text: `${listRange(day(s.from), day(s.to), lang)}${en ? ':' : ''} ${oneLine(s.label)}`}));
  const byDay = new Map<number, string[]>();
  for (const e of data.events) byDay.set(day(e.on), [...(byDay.get(day(e.on)) ?? []), oneLine(e.label)]);
  for (const [d, names] of byDay) parts.push({at: d, kind: 2, text: `${listDate(d, lang)}${en ? ':' : ''} ${names.join(en ? ', ' : '、')}`});
  parts.sort((p, q) => p.at - q.at || p.kind - q.kind);
  const head = en ? `Calendar, ${calendarPeriod(day(data.from), day(data.to), lang)} (weeks start on ${start})` : `${calendarPeriod(day(data.from), day(data.to), lang)}のカレンダー(${start}はじまり)`;
  return [head, ...parts.map(p => p.text)].join(en ? '. ' : '。') + (en ? '.' : '。');
}

const definition = {
  type: 'calendar',
  // outside a spotlight it greys itself (lib/emit-calendar.ts): the common recolouring would paint each chip and its word the same grey
  selfDimming: true,
  textSizes: laid => laid.texts.map(t => t.size),
  measure(data, {atoms, roles}) {
    for (const [text, size, weight, font] of calendarTexts(data, roles)) atoms(text, size, weight, font);
  },
  layout: (data, env) => layoutCalendar(data, env),
  emit: laid => renderCalendar(laid),
  describe: data => ['structure', describeCalendar(data)],
  rules: calendarRules,
  verify: {
    // the text lines as boxes (D9 1): the chips and band pieces hold their words, so they are not checked as boxes
    rects: laid => laid.boxes.map(r => ({id: null, label: r.label, x: r.x, y: r.y, w: r.w, h: r.h})),
    layoutFindings: laid => laid.notes.map(n => ({...at(laid), rule: n.rule, severity: n.severity, message: n.message})),
  },
} satisfies BandDef<CalendarBand, LaidOutCalendar>;

/** Builds a schedule calendar band for renderBands(). */
export function calendar<const Id extends string = never>(opts: CalendarOpts & {id?: Id}): WithBandDef<ReturnType<typeof build<Id>>, LaidOutCalendar> {
  const data = build<Id>(opts);
  return band<typeof data, LaidOutCalendar>(definition, data);
}

/** @internal Definition used by the full renderer. */
export const calendarDefinition: BandDef<CalendarBand, LaidOutCalendar> = definition;
