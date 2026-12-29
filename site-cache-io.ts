// The shell of the `site` slide cache (ADR 0140 D1, D5; the pure half is lib/site-cache.ts): what a slide reads while it is drawn, the
// modules its .ts figures import (as the loader resolved them), and one JSON entry per slide under <cache-dir>/site.
import crypto from 'node:crypto';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {fontEnvHash, toolHash} from './drift-cache-io.ts';
import type {Probe, ReadFile} from './lib/drift-cache.ts';
import {readingImage} from './lib/image-file.ts';
import {inLoader, recordEdges, recordLoads, type ResolveEdge} from './lib/resolve-hook.ts';
import type {LoadedDeck} from './lib/deck-file.ts';
import {depsOf, depsSha256} from './lib/source-deps.ts';
import {currentMeasure} from './lib/measure.ts';
import type {SlideStore} from './lib/present/render-deck.ts';
import {listingHash, makeSiteEntry, parseSiteEntry, siteEntryHolds, slideKey, type Listing} from './lib/site-cache.ts';

const sha = (data: string | Uint8Array): string => crypto.createHash('sha256').update(data).digest('hex');
/** svg-diagram's own files: those toolHash covers (lib/ and the CLI files beside it). */
const ownFile = (f: string): boolean => f.startsWith(path.join(import.meta.dirname, 'lib') + path.sep) || (path.dirname(f) === import.meta.dirname && /\.(ts|js)$/.test(f));
const strip = (u: string): string => u.replace(/[?#].*$/, '');

// ---- what a slide reads ------------------------------------------------------------------------------------------------------
interface Noted {sha256: string | null; /** only ever read by the module loader or by readImage, or svg-diagram's own: not a figure's data (ADR 0140 D1 (2)) */ own: boolean}
/** Every read while slides were drawn (the process so far), and those of the slide being drawn now. Listings by `recursive|path`. */
const all = {reads: new Map<string, Noted>(), probes: new Map<string, boolean>(), listings: new Map<string, string | null>()};
let now: typeof all | null = null;
const fresh = (): typeof all => ({reads: new Map(), probes: new Map(), listings: new Map()});
const pathOf = (p: unknown): string | null => typeof p === 'string' ? path.resolve(p) : p instanceof URL ? (p.protocol === 'file:' ? fileURLToPath(p) : null) : Buffer.isBuffer(p) ? path.resolve(p.toString()) : null;
let rawRead: Fn = () => null, rawList: Fn = () => null;
/** The file's bytes hashed as a check will hash them (whatever the encoding it was read with), null when it is not there. */
const bytesHash = (f: string): string | null => { try { return sha(rawRead.call(fs, f) as Uint8Array); } catch { return null; } };
/** The names under a folder (all the way down when `recursive`), hashed; null when it cannot be read. */
export const listingOf = (f: string, recursive: boolean): string | null => { try { return listingHash((rawList.call(fs, f, {recursive}) as string[]).map(String)); } catch { return null; } };
/** `got`: what the read returned (bytes are hashed as they are; decoded text, by reading the bytes again). */
const noteRead = (p: unknown, got?: unknown): void => {
  const f = now && pathOf(p);
  if (!f) return;
  // a file read once as data stays data, whoever reads it after (the loader, readImage)
  const n = {sha256: got instanceof Uint8Array ? sha(got) : bytesHash(f), own: (all.reads.get(f)?.own ?? true) && (inLoader() || readingImage() || ownFile(f))};
  (now as typeof all).reads.set(f, n); all.reads.set(f, n);
};
const noteListing = (p: unknown, opts: unknown): void => {
  const f = now && pathOf(p);
  if (!f) return;
  const recursive = typeof opts === 'object' && opts !== null && (opts as {recursive?: unknown}).recursive === true, k = `${recursive}|${f}`;
  const h = listingOf(f, recursive);
  (now as typeof all).listings.set(k, h); all.listings.set(k, h);
};
type Fn = (...a: unknown[]) => unknown;
let patched = false;
function patch(): void {
  if (patched) return;
  patched = true;
  const F = fs as unknown as Record<string, Fn>, P = fs.promises as unknown as Record<string, Fn>;
  const rd = F['readFileSync'] as Fn, ex = F['existsSync'] as Fn, ls = F['readdirSync'] as Fn, ard = F['readFile'] as Fn, als = F['readdir'] as Fn, prd = P['readFile'] as Fn, pls = P['readdir'] as Fn;
  rawRead = rd; rawList = ls;
  // each read is noted as the file is now (hashed from its bytes again: the result may be decoded text)
  F['readFileSync'] = (...a) => { let r: unknown; try { return r = rd.apply(fs, a); } finally { noteRead(a[0], r); } };
  F['existsSync'] = (...a) => { const r = ex.apply(fs, a) as boolean, f = now && pathOf(a[0]); if (f && now) { now.probes.set(f, r); all.probes.set(f, r); } return r; };
  F['readdirSync'] = (...a) => { try { return ls.apply(fs, a); } finally { noteListing(a[0], a[1]); } };
  // the callback forms: the last argument is the callback
  const viaCallback = (orig: Fn, note: (p: unknown, r: unknown, opts: unknown) => void) => (...a: unknown[]) => {
    const cb = a[a.length - 1] as Fn, at = a[0], opts = a.length > 2 ? a[1] : undefined;
    return orig.apply(fs, [...a.slice(0, -1), (err: unknown, r: unknown) => { note(at, r, opts); cb(err, r); }]);
  };
  F['readFile'] = viaCallback(ard, (p, r) => noteRead(p, r));
  F['readdir'] = viaCallback(als, (p, _r, opts) => noteListing(p, opts));
  P['readFile'] = async (...a) => { let r: unknown; try { return r = await prd.apply(fs.promises, a); } finally { noteRead(a[0], r); } };
  P['readdir'] = async (...a) => { try { return await pls.apply(fs.promises, a); } finally { noteListing(a[0], a[1]); } };
  syncBuiltinESMExports(); // a figure's `import {readFileSync} from 'node:fs'` is bound to the original until the exports are synced
}

// ---- the modules: importer -> target, for the whole process (ADR 0140 D1) ------------------------------------------------------------
const edges = new Map<string, ResolveEdge[]>();
/** Each module file's hash when the loader loaded it: what the figures ran (a save later in the run must not be taken for it). */
const loadedHash = new Map<string, string | null>();
const seenEdge = new Set<string>();
/** Start noting the modules resolved: before the first figure is read, so no slide misses what an earlier one loaded. */
export function startSiteCache(): void {
  patch();
  recordLoads((url, source) => {
    const f = fileURLToPath(url);
    if (!loadedHash.has(f)) loadedHash.set(f, source instanceof Uint8Array ? sha(source) : bytesHash(f));
  });
  recordEdges(e => {
    const k = `${e.from}\0${e.specifier}\0${e.to}`;
    if (seenEdge.has(k)) return;
    seenEdge.add(k);
    let list = edges.get(e.from);
    if (!list) edges.set(e.from, list = []);
    list.push(e);
  });
}
const nearestPackage = (file: string): string | null => {
  for (let d = path.dirname(file); ; d = path.dirname(d)) {
    const p = path.join(d, 'package.json');
    if (fs.existsSync(p)) return p;
    if (path.dirname(d) === d) return null;
  }
};
const RELATIVE = /^(\.\.?\/|\/|file:)/;
/** The files the modules of `source` reach, followed from the URL the loader resolved it to (a link in the way is followed as it does). */
function moduleFiles(source: string): Set<string> {
  const start = strip(import.meta.resolve(pathToFileURL(source).href)), files = new Set<string>(), seen = new Set([start]), todo = [start];
  while (todo.length) {
    const from = todo.pop() as string;
    for (const e of edges.get(from) ?? []) {
      const to = e.to && fileURLToPath(e.to);
      if (to) files.add(to); // a target that was not there (e.missing) is kept too: its hash is null until it is made
      if (!RELATIVE.test(e.specifier) || !to) {
        // where `#x` or a package name leads is in a package.json the loader reads without the public fs
        for (const f of [fileURLToPath(from), ...(to ? [to] : [])]) { const p = nearestPackage(f); if (p) files.add(p); }
      }
      if (e.to && !e.missing && !seen.has(e.to)) { seen.add(e.to); todo.push(e.to); }
    }
  }
  return files;
}

// ---- the folder ----------------------------------------------------------------------------------------------------------------
/** The slide a figureKey is of ("3" or "3:1"). */
const slideOf = (fk: string): number => Number.parseInt(fk, 10);
const MARK = '.svg-diagram-site-cache', ENTRY = /^[0-9a-f]{64}\.json$/, TMP = /\.\d+\.tmp$/;
const DAY = 86_400_000;

export interface SiteCacheStats {drawn: number; reused: number}
export interface SiteCache {
  dir: string;
  /** The store for one deck: `failed`, the placeholders of --keep-going (never kept); `keyed`, the font files (their content is in the key). */
  storeFor(loaded: LoadedDeck, deckDir: string, settingsFonts: string, failed: ReadonlySet<number>, keyed: ReadonlySet<string>, reads: Set<string>): SlideStore;
  /** At the end: entries unused for 30 days are deleted (once a day). */
  finish(): void;
}

/** The cache folder (<dir>/site), made and marked, or a reason it cannot be used. `warn` is told once when it cannot be read or written. */
export function openSiteCache(cacheDir: string): {ok: true; cache: SiteCache} | {ok: false; usage: string} | {ok: false; warning: string} {
  const dir = path.join(path.resolve(cacheDir), 'site');
  try {
    if (fs.existsSync(dir) && !fs.existsSync(path.join(dir, MARK))) {
      const strangers = fs.readdirSync(dir).filter(n => !ENTRY.test(n) && !TMP.test(n) && n !== '.gitignore');
      if (strangers.length) return {ok: false, usage: `--cache-dir: ${dir} is not empty and is not svg-diagram site's cache (no ${MARK} in it): give another --cache-dir`};
    }
    fs.mkdirSync(dir, {recursive: true});
    if (!fs.existsSync(path.join(dir, MARK))) fs.writeFileSync(path.join(dir, MARK), 'svg-diagram site slide cache (ADR 0140)\n');
    if (!fs.existsSync(path.join(dir, '.gitignore'))) fs.writeFileSync(path.join(dir, '.gitignore'), '*\n');
  } catch (e) { return {ok: false, warning: `the slide cache ${dir} cannot be used (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}): drawing every slide`}; }
  let broken = false;
  const warnOnce = (e: unknown): void => { if (!broken) console.error(`⚠ the slide cache ${dir} cannot be written (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}): going on without it`); broken = true; };
  const hashed = new Map<string, string | null>(), listed = new Map<string, string | null>();
  const world = {
    hashOf: (p: string): string | null => { if (!hashed.has(p)) { try { hashed.set(p, sha(fs.readFileSync(p))); } catch { hashed.set(p, null); } } return hashed.get(p) ?? null; },
    exists: (p: string): boolean => fs.existsSync(p),
    listingOf: (k: string): string | null => { if (!listed.has(k)) { const bar = k.indexOf('|'); listed.set(k, listingOf(k.slice(bar + 1), k.slice(0, bar) === 'true')); } return listed.get(k) ?? null; },
  };
  const fileOf = (key: string): string => path.join(dir, `${key}.json`);
  const env = {tool: toolHash(), fontEnv: fontEnvHash(), cwd: process.cwd()};
  return {ok: true, cache: {
    dir,
    storeFor(loaded, deckDir, fontFiles, failed, keyed, reads) {
      const keys = new Map<number, string | null>(), readBy = new Map<number, typeof all>();
      const keyOf = (i: number, slidePart: string): string | null => {
        if (keys.has(i)) return keys.get(i) ?? null;
        let k: string | null = null;
        const measure = currentMeasure().backend;
        const mine = ([fk]: [string, unknown]): boolean => slideOf(fk) === i;
        const sources = [...loaded.sources].filter(e => mine(e) && !loaded.videos?.has(e[0]));
        if (!failed.has(i) && measure === 'font' && !sources.some(([, f]) => depsOf(f).unfollowable.length)) {
          k = slideKey({
            tool: env.tool, fonts: `${env.fontEnv}\0${fontFiles}`, slide: slidePart, deckDir, cwd: env.cwd, measure,
            sources: sources.map(([fk, f]) => { const name = loaded.exports?.get(fk); return {key: fk, path: f, sha256: world.hashOf(f) ?? '', deps: depsSha256(f), ...(name ? {export: name} : {})}; }),
            videos: [...loaded.videos ?? []].filter(mine).map(([fk, v]) => ({key: fk, video: v})),
          });
        }
        keys.set(i, k);
        return k;
      };
      return {
        get(i, slidePart) {
          const k = keyOf(i, slidePart);
          if (!k) return null;
          let e: ReturnType<typeof parseSiteEntry>;
          try { e = parseSiteEntry(fs.readFileSync(fileOf(k), 'utf8')); } catch { return null; }
          if (!e || !siteEntryHolds(e, k, world)) return null;
          try { const t = new Date(); fs.utimesSync(fileOf(k), t, t); } catch { /* used: only its age is not kept */ }
          // ADR 0140 D5: what it read counts for the checks on --out and --png as if it were drawn
          for (const r of e.reads) reads.add(r.path);
          for (const [fk, f] of loaded.sources) if (slideOf(fk) === i) { reads.add(f); if (!loaded.videos?.has(fk)) for (const d of depsOf(f).files) reads.add(d); }
          return e.slide;
        },
        async drawing(i, fn) {
          const mine = fresh();
          now = mine;
          try { return await fn(); } finally { now = null; readBy.set(i, mine); }
        },
        put(i, slidePart, slide) {
          const k = keyOf(i, slidePart), mine = readBy.get(i);
          if (!k || !mine || broken || currentMeasure().backend !== 'font') return; // a fall back to Chromium on the way: nothing is kept
          const read = new Map<string, string | null>();
          // (1) what this slide read, (2) what the process read before that is not the loader's, a picture's or in the key
          for (const [f, n] of mine.reads) read.set(f, n.sha256);
          for (const [f, n] of all.reads) if (!n.own && !keyed.has(f) && !read.has(f)) read.set(f, n.sha256);
          // the modules its .ts figures reach, as they are now
          for (const [fk, f] of loaded.sources) if (slideOf(fk) === i && !loaded.videos?.has(fk)) for (const m of moduleFiles(f)) if (!read.has(m)) read.set(m, loadedHash.has(m) ? loadedHash.get(m) ?? null : world.hashOf(m));
          const probes: Probe[] = [...all.probes].map(([p, e]) => ({path: p, exists: e}));
          const listings: Listing[] = [...all.listings].map(([p, h]) => ({path: p, sha256: h}));
          const entry = makeSiteEntry(k, slide, [...read].map(([p, s]): ReadFile => ({path: p, sha256: s})), probes, listings);
          const tmp = `${fileOf(k)}.${process.pid}.tmp`;
          try { fs.writeFileSync(tmp, JSON.stringify(entry)); fs.renameSync(tmp, fileOf(k)); } catch (e) { warnOnce(e); try { fs.rmSync(tmp, {force: true}); } catch { /* gone */ } }
        },
      };
    },
    finish() {
      try {
        const mark = path.join(dir, MARK);
        if (Date.now() - fs.statSync(mark).mtimeMs < DAY) return;
        for (const n of fs.readdirSync(dir)) {
          const f = path.join(dir, n), age = Date.now() - fs.statSync(f).mtimeMs;
          if ((ENTRY.test(n) && age > 30 * DAY) || (TMP.test(n) && age > DAY)) fs.rmSync(f, {force: true});
        }
        const t = new Date(); fs.utimesSync(mark, t, t);
      } catch { /* a cache that cannot be cleaned is only larger */ }
    },
  }};
}
