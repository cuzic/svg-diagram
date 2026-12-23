// The calendar spec part (ADR 0130 D12): the same input as calendar(), checked by the same calendarIssues, so a date or range mistake
// reads the same in a spec as in the DSL (at its place in the spec). The schema bounds the counts, the lengths and the fixed values.
import {CALENDAR_TONES, calendarIssues} from '../dsl/calendar.ts';
import {list, object, oneOf, text} from '../spec-kit.ts';
import type {PartDef} from '../spec-kit.ts';
import {EN_MARK, english, withoutMarks} from './r3-common.ts';

// The part schema language has no `pattern`: check() reads the dates, and lib/schema-files.ts adds the pattern for the editor.
const DATE = (what: string) => ({type: 'string', minLength: 1, maxLength: 16, description: `${what}: 'YYYY-MM-DD'.`}) as const;
const TONE = (fallback: string) => ({...oneOf(...CALENDAR_TONES), description: `The colour (default ${fallback}). c1 to c6 have no meaning: say what a colour means in the name.`});

export function defineCalendarPart<Result>(builder: (opts: never) => Result): PartDef<Result> {
  return {
    type: 'calendar',
    description: "A schedule calendar: the weeks as rows of seven days (one table even across months; the 1st of a month is written '5/1' (en: 'May 1') and a thick line steps between the months), the day's events as chips, days off as filled cells with a name, and bands of several days cut at each week's end with ▶ / ◀ marks. Two events on one day: write the same `on` twice. Holidays are not built in: write them in `off`. A day off is `{on}` or `{from, to}`, with an optional label. A cell shows `maxPerDay` items (default 3), then 'ほか N 件' (en: '+N more'); what is not written, and names that do not fit a cell (most of them at width 440), go to a numbered list under the table. Use gantt for the spans, dependencies and progress of several tasks, timeline for a time axis without weekdays, routeStrip for the times within one day, table for a table that is not dates.",
    schema: object({
      type: {const: 'calendar'},
      from: DATE('The first day'),
      to: DATE('The last day, included (93 days at most, both ends counted)'),
      weekStart: {...oneOf('sun', 'mon'), description: 'The first column (default sun).'},
      events: list(object({on: DATE('The day'), label: text('The event ("説明会").', 20), tone: TONE('plain')}, ['on', 'label']), 200),
      spans: list(object({from: DATE('The first day'), to: DATE('The last day'), label: text('The band ("合宿").', 20), tone: TONE('accent')}, ['from', 'to', 'label']), 30),
      // one object for both forms (a day, or a range): check() says which fields go together, in the DSL's words (D12)
      off: list(object({on: DATE('One day off'), from: DATE('The first day of a range off'), to: DATE('The last day of a range off'), label: text('The name in the cell (default 休み).', 10)}, [], 'A day off: either on (one day), or from and to (a range), not both.'), 100),
      maxPerDay: {type: 'number', description: 'How many items one cell shows before "ほか N 件": an integer, 1 to 6 (default 3).'},
      labels: {...oneOf('auto', 'list'), description: 'list: every name goes to the numbered list under the table (default auto).'},
    }, ['type', 'from', 'to']),
    example: {type: 'calendar', from: '2031-04-01', to: '2031-04-21', weekStart: 'sun',
      events: [{on: '2031-04-03', label: '説明会'}, {on: '2031-04-03', label: '懇親会', tone: 'c2'}, {on: '2031-04-11', label: '見学会'}],
      off: [{on: '2031-04-09', label: '休館'}],
      spans: [{from: '2031-04-14', to: '2031-04-18', label: '合宿'}]},
    en: {[EN_MARK]: 'en'},
    check(part, at, issues) {
      // only the fields the schema does not already bound by value (the D8 "DSL only" rows are the schema's)
      const {from, to, events, spans, off, maxPerDay} = part;
      for (const {path, message} of calendarIssues({from, to, events, spans, off, maxPerDay})) issues.push({path: `${at}.${path}`, message});
    },
    build(part) {
      return builder({...withoutMarks(part), ...(english(part) ? {lang: 'en'} : {})} as never);
    },
  };
}
