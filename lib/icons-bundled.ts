// The icons svg-diagram ships (ADR 0096 D2): fourteen plain line icons drawn for this repository (its licence), on a 24 x 24 grid. Each is
// one stroked path (no circle, rect or line elements), so PowerPoint can draw it as a freeform shape. A spec part's `icon` is one of these
// names: a spec draws the same icon in every project and in the Worker, without svg-diagram.icons.json. The TypeScript DSL takes them only
// where the project has not installed an icon of the same name (lib/dsl.ts registers them as resolveIcon's fallback).
import type {IconGlyph, InstalledIcon} from './icon-store.ts';

/** The shapes of each bundled icon: the `d` of its one path, on a 24 x 24 grid. */
const PATHS = {
  person: 'M16 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  robot: 'M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z M12 8V5 M13 4a1 1 0 1 1-2 0a1 1 0 1 1 2 0Z M9 12.5v1.5 M15 12.5v1.5 M9.5 17h5 M2 13v2 M22 13v2',
  monitor: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M12 16v4 M8 20h8',
  browser: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M3 9h18 M6 6.5h0.5 M9.5 6.5h0.5',
  mail: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M3 7l9 6l9-6',
  calendar: 'M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  folder: 'M5 5h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z M14 3v5h5 M9 13h6 M9 17h6',
  clock: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0Z M12 7v5l3 2',
  note: 'M5 4h14a1 1 0 0 1 1 1v10l-5 5H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M20 15h-4a1 1 0 0 0-1 1v4 M8 9h8 M8 13h5',
  pin: 'M12 21C12 21 5 14.8 5 10a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z M14.5 10a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0Z',
  key: 'M12 15.5a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0Z M10.7 12.3L20 3 M17 6l2.5 2.5 M14.5 8.5l2 2',
  gate: 'M5 21V4 M19 21V4 M3 6h18 M5 11h14 M9 15.5l2 2l4-4',
  dial: 'M5.6 18.4a9 9 0 1 1 12.8 0 M12 12l4-4 M13.5 12a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0Z',
} as const;

/** The name of a bundled icon. */
export type BundledIconName = keyof typeof PATHS;
/** The bundled icons' names, in the order of the ADR. */
export const BUNDLED_ICON_NAMES = Object.keys(PATHS) as BundledIconName[];

/** The attributes every bundled icon's path is drawn with: a line in the colour of where it is placed, no fill. */
const STROKE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

/** The glyph of a bundled icon: its one path as the `body` (iconSvg draws `currentColor` in the tone's colour). */
const glyph = (d: string): IconGlyph => ({vb: [0, 0, 24], body: `<path d="${d}" ${STROKE}/>`});

/** Each bundled icon as a glyph (the shape the DSL and iconSvg draw). */
export const BUNDLED_ICONS: Readonly<Record<BundledIconName, IconGlyph>> = Object.freeze(Object.fromEntries(
  BUNDLED_ICON_NAMES.map(n => [n, glyph(PATHS[n])])) as Record<BundledIconName, IconGlyph>);

/** Whether `name` is a bundled icon. */
export const isBundledIcon = (name: unknown): name is BundledIconName => typeof name === 'string' && Object.hasOwn(PATHS, name);

/** The glyph of a bundled icon, or undefined for another name. */
export const bundledGlyph = (name: string): IconGlyph | undefined => isBundledIcon(name) ? BUNDLED_ICONS[name] : undefined;

/** A bundled icon as an installed one (where it came from, its licence), for `icons list` and the like. */
export const bundledIcon = (name: BundledIconName): InstalledIcon => ({...BUNDLED_ICONS[name], from: `bundled:${name}`, license: 'bundled'});
