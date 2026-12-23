// The types of calendar() (ADR 0130): a schedule as a table of weeks, with the day's events, days off and bands of several days.
// The input holds dates and words only; the layout works out the weeks, the tiers, the numbers and the list under the table.
import type {Dimmed, Rect} from './core.ts';

/** The colours an event, a band or a list chip takes: the meaningful four and the plain colours c1 to c6 (ADR 0109). */
export type CalendarTone = 'plain' | 'accent' | 'muted' | 'danger' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6';

/** An event of one day. Two on one day: write the same `on` twice. */
export interface CalendarEvent {
  /** 'YYYY-MM-DD', inside the period. */
  on: string;
  /** The name (20 characters at most). */
  label: string;
  /** Default 'plain'. */
  tone?: CalendarTone;
}

/** A band of several days: cut at the week's end and continued on the next row with a mark. It may run past the period. */
export interface CalendarSpan {
  from: string;
  to: string;
  /** The name (20 characters at most). */
  label: string;
  /** Default 'accent'. */
  tone?: CalendarTone;
}

/** A day off (a filled cell): one day (`on`) or a range (`from`, `to`). `label` (10 characters at most) defaults to '休み' / 'Off'. */
export type CalendarOff = {on: string; label?: string} | {from: string; to: string; label?: string};

export interface CalendarOpts {
  /** The first day, 'YYYY-MM-DD'. */
  from: string;
  /** The last day, 'YYYY-MM-DD' (included). 93 days at most, both ends counted. */
  to: string;
  /** The first column. Default 'sun'. */
  weekStart?: 'sun' | 'mon';
  /** 0 to 200. */
  events?: readonly CalendarEvent[];
  /** 0 to 30. */
  spans?: readonly CalendarSpan[];
  /** 0 to 100. */
  off?: readonly CalendarOff[];
  /** How many items one cell shows before 'ほか N 件': 1 to 6, default 3. */
  maxPerDay?: number;
  /** 'list': every name goes to the numbered list under the table. Default 'auto'. */
  labels?: 'auto' | 'list';
  /** The language of the weekdays, the months, the list and the description. Default 'ja'. */
  lang?: 'ja' | 'en';
  id?: string;
}

export interface CalendarBand extends Omit<CalendarOpts, 'id' | 'events' | 'spans' | 'off'> {
  type: 'calendar';
  id?: string;
  events: CalendarEvent[];
  spans: CalendarSpan[];
  off: CalendarOff[];
}

/** One line of text, drawn as a <text> of its own (D11). `y` is the baseline. */
export interface CalendarText {x: number; y: number; text: string; size: number; weight: 400 | 700; anchor: 'start' | 'middle'; color: string; part?: string}

/** A rounded box: an event's chip, a band's piece, a list number. Colours resolved to the light tokens' hex. */
export interface CalendarChip extends Rect {fill: string; stroke: string | null; dashed: boolean; part?: string}

/** A finding the layout noticed (D9). */
export interface CalendarNote {rule: 'calendar-listed' | 'calendar-narrow'; severity: 'info' | 'warn'; message: string}

export interface LaidOutCalendar extends Rect, Dimmed {
  type: 'calendar';
  id?: string;
  /** The cell width. */
  cw: number;
  /** The weeks' rows: top y of each, and the shared row height. */
  rowTops: number[];
  rowH: number;
  /** Filled cells (days off), as 4-point polygons (D9 2: not <rect>). */
  fills: (Rect & {part?: string})[];
  /** The cell borders, merged into runs. */
  lines: {x1: number; y1: number; x2: number; y2: number}[];
  /** The month boundaries (thick). */
  months: {x1: number; y1: number; x2: number; y2: number}[];
  chips: CalendarChip[];
  /** The continuation marks: tip x, middle y, pointing right (1) or left (-1). */
  marks: {x: number; y: number; dir: 1 | -1; color: string; part?: string}[];
  texts: CalendarText[];
  /** The text lines as boxes, for the overlap and bounds checks (D9 1). */
  boxes: (Rect & {label: string})[];
  notes: CalendarNote[];
  scale: number;
}
