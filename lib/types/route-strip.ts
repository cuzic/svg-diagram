// The types of routeStrip() (ADR 0125): a day's route as one vertical line whose length is proportional to time. The input holds
// clock times and words only; the layout works out the lengths, the positions and the notes.
import type {Dimmed, Rect} from './core.ts';

/** One place on the route. `until` makes it a stay (a thick bar); without it the route passes the place (a point). */
export interface RouteStop {
  /** Arrival, 'H:MM' (0:00 to 47:59; past 24 is the next day). */
  at: string;
  /** Departure, 'H:MM'. Written: a stay. */
  until?: string;
  /** The place (30 characters at most). */
  label: string;
  /** A word under the place (30 characters at most). */
  note?: string;
  /** How the route goes from here to the next place: overrides the strip's `leg` (10 characters at most). */
  leg?: string;
  /** The colour of the stay's bar (default 'accent'). Only on a stay. */
  tone?: 'accent' | 'muted' | 'danger';
}

/** One route: a strip. */
export interface RouteStripInput {
  /** The strip's heading (20 characters at most). */
  title?: string;
  /** A small word beside the heading (30 characters at most). */
  sub?: string;
  /** How the route goes between its places by default (10 characters at most). */
  leg?: string;
  /** 2 to 12 places, in time order. */
  stops: readonly RouteStop[];
}

export interface RouteStripOpts {
  id?: string;
  /** The length (px) of the proportional part of the longest strip, before the canvas scale: 120 to 2000. Default 480 side by side, 360 stacked. */
  height?: number;
  /** false: no note under the figure. */
  legend?: boolean;
  /** The language of the words the figure draws (durations, the note, the description). Default 'ja'. */
  lang?: 'ja' | 'en';
}

export interface RouteStripBand extends Omit<RouteStripOpts, 'id'> {
  type: 'routeStrip';
  id?: string;
  strips: RouteStripInput[];
}

/** One line of text, drawn as a <text> of its own (D10). `y` is the baseline. */
export interface RouteStripText {x: number; y: number; text: string; size: number; weight: 400 | 700; anchor: 'start' | 'end'; tone: 'text' | 'muted'}

/** A finding the layout noticed (D8). */
export interface RouteStripNote {rule: 'route-strip-padded' | 'route-strip-distorted' | 'route-strip-narrow' | 'route-strip-unexplained'; severity: 'info' | 'warn'; message: string}

/** A segment of a strip's line: a stay (`at` to `until`) or a travel. `prop` is the part drawn to scale, `pad` the thin line under it,
 * both measured from the place's centre (what is drawn of a travel starts and stops at the marks' outlines). */
export interface RouteStripSegment {kind: 'stay' | 'travel'; minutes: number; y: number; len: number; min: number; prop: number; pad: number; /** A travel's words (D4 1): the box of their lines. */ legBox?: Rect}

export interface LaidOutRouteStrip extends Rect, Dimmed {
  type: 'routeStrip';
  id?: string;
  /** px per minute, shared by every strip. */
  k: number;
  /** true: the strips side by side; false: stacked. */
  side: boolean;
  /** The width of the text column (right of the line). */
  textW: number;
  strips: {x: number; w: number; lineX: number; segments: RouteStripSegment[]; stops: {y: number; labelTop: number}[]}[];
  bars: (Rect & {rx: number; tone: 'accent' | 'muted' | 'danger'})[];
  rings: {cx: number; cy: number; r: number}[];
  dots: {cx: number; cy: number; r: number}[];
  /** Dotted travel lines and thin padding lines, vertical. */
  travels: {x: number; y1: number; y2: number}[];
  pads: {x: number; y1: number; y2: number}[];
  texts: RouteStripText[];
  /** The text blocks as line boxes, for the overlap and bounds checks (D8). */
  boxes: (Rect & {label: string})[];
  /** The stay tones used, for the grayscale comparison. */
  tones: string[];
  notes: RouteStripNote[];
  scale: number;
}
