// The pure half of the `site` slide cache (ADR 0140 D1): the key of a slide's entry, the entry's shape, and when a stored entry may be
// used again. The shell (site-cache-io.ts at the project root) reads the files, records what a slide reads and writes the entries.
import {createHash} from 'node:crypto';
import {entryHolds, type Probe, type ReadFile, type World} from './drift-cache.ts';
import type {CachedSlide} from './present/render-deck.ts';

/** Raised when the key or the entry changes shape: every entry of an older version is then only a miss. */
export const SITE_CACHE_VERSION = 1;

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');

/** Everything a slide's key holds (ADR 0140 D1's table). Strings are hashes or JSON. */
export interface SlideKeyParts {
  tool: string;
  /** the installed fonts and their variables, and the content of the fonts the slides are outlined with */
  fonts: string;
  /** the slide as renderDeck keys it: the slide drawn (no notes), its fit, the settings (renderDeck's `slidePart`) */
  slide: string;
  /** the deck's folder: relative paths start there */
  deckDir: string;
  /** each .ts figure of the slide, by figureKey: its path, its content and the files it imports, and the named export it draws (ADR 0148 D4; left out for the default export) */
  sources: {key: string; path: string; sha256: string; deps: string; export?: string}[];
  /** each video figure of the slide, by figureKey (the paths and the title; the video's content is not drawn) */
  videos: {key: string; video: unknown}[];
  cwd: string;
  measure: 'chromium' | 'font';
}

export function slideKey(p: SlideKeyParts): string {
  return sha(JSON.stringify([SITE_CACHE_VERSION, p.tool, p.fonts, p.slide, p.deckDir, p.sources, p.videos, p.cwd, p.measure]));
}

/** A folder read for its names (readdir): `path` is `recursive|folder` (true: all the way down), the hash of the sorted names, null when it could not be read. */
export interface Listing {path: string; sha256: string | null}
export interface SiteEntry {version: number; key: string; slide: CachedSlide; reads: ReadFile[]; probes: Probe[]; listings: Listing[]}

/** The hash a listing is kept by. */
export const listingHash = (names: readonly string[]): string => sha([...names].sort().join('\0'));

const byPath = <T extends {path: string}>(a: readonly T[]): T[] => [...new Map(a.map(x => [x.path, x])).values()].sort((x, y) => (x.path < y.path ? -1 : x.path > y.path ? 1 : 0));
export function makeSiteEntry(key: string, slide: CachedSlide, reads: ReadFile[], probes: Probe[], listings: Listing[]): SiteEntry {
  return {version: SITE_CACHE_VERSION, key, slide, reads: byPath(reads), probes: byPath(probes), listings: byPath(listings)};
}

export function parseSiteEntry(text: string): SiteEntry | null {
  try {
    const e = JSON.parse(text) as Partial<SiteEntry>;
    if (e.version !== SITE_CACHE_VERSION || typeof e.key !== 'string' || !Array.isArray(e.reads) || !Array.isArray(e.probes) || !Array.isArray(e.listings)) return null;
    const s = e.slide?.slide;
    if (!s || typeof s.svg !== 'string' || typeof s.hash !== 'string' || !Array.isArray(e.slide?.warnings)) return null;
    return e as SiteEntry;
  } catch { return null; }
}

/** May the stored slide be used: the key is the one asked for, nothing it read has changed, and its SVG is the one it was stored with. */
export function siteEntryHolds(entry: SiteEntry | null, key: string, world: World & {listingOf(path: string): string | null}): boolean {
  if (!entry || !entryHolds({...entry, version: 0}, key, world)) return false;
  return entry.listings.every(l => world.listingOf(l.path) === l.sha256) && sha(entry.slide.slide.svg) === entry.slide.slide.hash;
}
