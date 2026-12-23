// The types of geoMap() (ADR 0126): a simple map that shows where a few places are and how far apart, from their latitude and longitude.
// The input holds degrees and words only; the layout works out the projection, the frame, the labels and the notes.
import type {ColourTone} from '../tokens.ts';
import type {Dimmed, Rect} from './core.ts';

/** A point as GeoJSON writes it: [longitude, latitude], with an optional height that is read and dropped. */
export type GeoPoint = readonly [lon: number, lat: number] | readonly [lon: number, lat: number, alt: number];

export interface GeoPlace {
  /** What a route's `through` names this place by. */
  id?: string;
  /** Latitude (degrees, north positive). */
  lat: number;
  /** Longitude (degrees, east positive). */
  lon: number;
  /** The place's name (20 characters at most). */
  label: string;
  /** The marker's colour (default: the text colour). */
  tone?: 'accent' | 'muted' | 'danger';
}

export type GeoRouteTone = 'text' | 'accent' | 'muted' | 'danger' | ColourTone;

export interface GeoRoute {
  /** The ids of the places visited, in order: two or more; the same id may come back, but not twice in a row. */
  through: readonly string[];
  /** The road's shape, 2 to 5000 points: drawn as a solid line instead of the dotted order of visits. */
  path?: readonly GeoPoint[];
  /** The route's name in the legend (20 characters at most). */
  label?: string;
  /** The line's colour (default: 'text', 'accent', 'muted' for the first, second and third route). */
  tone?: GeoRouteTone;
}

export interface GeoBounds {west: number; south: number; east: number; north: number}

export interface GeoMapOpts {
  /** 1 to 30 places, numbered 1, 2, 3 … in the order written. */
  places: readonly GeoPlace[];
  /** 0 to 3 routes. */
  routes?: readonly GeoRoute[];
  /** Outlines (coastlines, rivers, borders), [longitude, latitude] as in GeoJSON. Not filled. */
  outlines?: readonly (readonly GeoPoint[])[];
  /** The range that must be shown (degrees). Default: the places' (and the roads') range. */
  bounds?: GeoBounds;
  /** The scale bar's units. Default 'km'. */
  units?: 'km' | 'mi' | 'both';
  /** 'list': every name goes to the list under the map instead of beside its marker. Default 'auto'. */
  labels?: 'auto' | 'list';
  /** The map frame's height (px, before the canvas scale): 120 to 2000. Default from the range's shape. */
  height?: number;
  /** false: no legend and no note under the map (the list and the source stay). */
  legend?: boolean;
  /** Where the outlines and roads come from, written under the map as is (80 characters at most). */
  source?: string;
  /** The language of the words the map draws (north, the note, the description). Default 'ja'. */
  lang?: 'ja' | 'en';
  id?: string;
}

export interface GeoMapBand extends Omit<GeoMapOpts, 'id'> {
  type: 'geoMap';
  id?: string;
}

/** One line of text, drawn as a <text> of its own. `y` is the baseline. */
export interface GeoMapText {x: number; y: number; text: string; size: number; weight: 400 | 700; anchor: 'start' | 'middle' | 'end'; tone: 'text' | 'muted'}

/** A numbered marker; `number: false` when a later marker covers where its number would be (D4). */
export interface GeoMapMarker {cx: number; cy: number; r: number; n: number; tone?: 'accent' | 'muted' | 'danger'; number: boolean}

/** A route as drawn: dotted segments between markers, or the road's polylines. `gap` is the dotted line's gap; `width` its stroke. */
export interface GeoMapRoute {label: string; tone: GeoRouteTone; dotted: boolean; gap: number; width: number; lines: {x1: number; y1: number; x2: number; y2: number}[]; paths: [number, number][][]}

/** A finding the layout noticed (D9). */
export interface GeoMapNote {rule: 'geo-map-listed' | 'geo-map-markers-overlap' | 'geo-map-distorted' | 'geo-map-simplified' | 'geo-map-outline-outside' | 'geo-map-unexplained' | 'geo-map-no-source'; severity: 'info' | 'warn'; message: string}

export interface LaidOutGeoMap extends Rect, Dimmed {
  type: 'geoMap';
  id?: string;
  /** The map's frame. */
  frame: Rect;
  /** px per km. */
  k: number;
  outlines: [number, number][][];
  routes: GeoMapRoute[];
  /** The scale and the north blocks' background rectangles (routes and outlines may pass under them). */
  plates: Rect[];
  /** The scale bars: the bar and its two ticks. */
  bars: {x1: number; x2: number; y: number; tick: number}[];
  markers: GeoMapMarker[];
  /** The markers of the list under the map (their numbers are always drawn). */
  listMarkers: GeoMapMarker[];
  /** The legend's line samples. */
  samples: {x1: number; x2: number; y: number; route: number}[];
  texts: GeoMapText[];
  /** Text blocks as boxes, for the overlap and bounds checks (D9). */
  boxes: (Rect & {label: string})[];
  /** The places whose names went to the list (indexes). */
  listed: number[];
  notes: GeoMapNote[];
  /** The text size (the note role): the names and the numbers. */
  size: number;
  scale: number;
}
