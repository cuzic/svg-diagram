// ESM resolve hook: lets diagram sources import svg-diagram and its public code subpaths
// regardless of which repo they live in. Registered by build-diagram.ts.
//
// It also makes a fresh load fresh all the way down: load-source.ts imports a source as `x.ts?svg-diagram-fresh=<n>` when asked
// for a re-read (a watcher), and every local file that import graph pulls in gets the same query here, so an edited helper is
// read again, not served from the module cache. svg-diagram's own modules and node_modules keep their URLs: they hold state
// that must stay one copy.
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import type {ResolveHookContext as ResolveContext} from 'node:module';

type ResolveResult = {url: string; shortCircuit?: boolean; format?: string | null | undefined; importAttributes?: Record<string, string>};
type PackageExports = Record<string, string | {node?: string; default?: string}>;
const IS_SOURCE = import.meta.url.endsWith('.ts');
const DSL = new URL(IS_SOURCE ? './dsl.ts' : './dsl.js', import.meta.url).href;
const OWN = new URL('.', import.meta.url).href;
const PACKAGE_ROOT = new URL(IS_SOURCE ? '../' : '../../', OWN);
const PACKAGE_PREFIX = 'svg-diagram/';
export const FRESH_PARAM = 'svg-diagram-fresh';
const FRESH = new RegExp(`[?&](${FRESH_PARAM}=\\d+)`);

let packageExports: PackageExports | undefined;
function resolvePackage(specifier: string): ResolveResult | undefined {
  if (specifier === 'svg-diagram') return {url: DSL, shortCircuit: true};
  if (!specifier.startsWith(PACKAGE_PREFIX) || specifier.includes('*')) return undefined;

  packageExports ??= (JSON.parse(readFileSync(new URL('package.json', PACKAGE_ROOT), 'utf8')) as {exports: PackageExports}).exports;
  const entry = packageExports[`./${specifier.slice(PACKAGE_PREFIX.length)}`];
  const target = typeof entry === 'string' ? entry : entry?.node ?? entry?.default;
  if (!target?.endsWith('.js')) return undefined;

  const file = IS_SOURCE ? target.replace(/^\.\/dist\/(.+)\.js$/, './$1.ts') : target;
  return {url: new URL(file, PACKAGE_ROOT).href, shortCircuit: true};
}

let onResolved: ((url: string) => void) | null = null;
/** Have every local file a source imports reported to `fn` (null: stop), as a file: URL with no query: what `serve` watches (ADR 0056 D5). */
export function recordResolved(fn: ((url: string) => void) | null): void { onResolved = fn; }

/** ADR 0140 D1: a resolution by a local module: the importer, what it asked for, and the file it got (`missing`: a file that was not there; null: it failed without naming one). file: URLs with no query. */
export interface ResolveEdge {from: string; specifier: string; to: string | null; missing?: boolean}
let onEdge: ((e: ResolveEdge) => void) | null = null;
/** Have every resolution a local module makes reported to `fn` (null: stop), failed ones too (ADR 0140 D1: the modules a slide's figures reach). */
export function recordEdges(fn: ((e: ResolveEdge) => void) | null): void { onEdge = fn; }
const local = (url: string): boolean => url.startsWith('file:') && !url.includes('/node_modules/') && !url.startsWith(OWN);
function edge(specifier: string, context: ResolveContext, url: string | null, missing = false): void {
  const from = context.parentURL?.replace(/[?#].*$/, '');
  if (!onEdge || !from || !local(from) || (url !== null && !local(url))) return;
  onEdge({from, specifier, to: url && url.replace(/[?#].*$/, ''), ...(missing ? {missing} : {})});
}
/** The error's file, when resolving failed because a file was not there (ERR_MODULE_NOT_FOUND names it). */
const missingUrl = (e: unknown): string | null => { const u = (e as {url?: unknown}).url; return typeof u === 'string' && u.startsWith('file:') ? u : null; };
let onLoaded: ((url: string, source: unknown) => void) | null = null;
/** Have every local module file loaded reported to `fn` (null: stop) with the source the loader got (bytes for import; decoded text or null for require), as it is loaded (ADR 0140 D1: its content then, not when the slide is stored). */
export function recordLoads(fn: ((url: string, source: unknown) => void) | null): void { onLoaded = fn; }
let loading = 0;
/** Whether the module loader is reading a module's file now (ADR 0140 D1: those reads are not a figure's data). */
export const inLoader = (): boolean => loading > 0;

// A local .ts in a package.json without "type" resolves with no format, and Node then warns on every run (MODULE_TYPELESS_PACKAGE_JSON)
// that it re-parsed it as an ES module. A diagram source is one (it has `export default`): say so when the file has import / export
// lines, so a project made by `pnpm add` alone runs quietly. A CommonJS .ts (no such lines) is left to Node's own detection.
// import(…), import.meta, import type and export type / interface are not ES module syntax a CommonJS file lacks; a template string's line starting with `import` still counts.
const ESM_SYNTAX = /^\s*(?:import\b(?!\s*(?:[(.]|type\s))|export\b(?!\s+(?:type|interface)\s))/m; // import type / export type are erased: no mark either
function typed(r: ResolveResult): ResolveResult {
  const url = r.url.replace(/[?#].*$/, ''); // a .mts / .cts already has its format
  if (r.format != null || !local(url) || !url.endsWith('.ts')) return r; // node_modules: Node strips no types there
  // shortcut: read once per import that reaches the file, only in a project without "type"; cache it if that ever shows up in a profile
  try { return ESM_SYNTAX.test(readFileSync(new URL(url), 'utf8')) ? {...r, format: 'module-typescript'} : r; } catch { return r; }
}

/** The two hook flavours differ only in how `next` answers (a value, or a promise of one), so the tag rewrite is shared. */
function tagged(resolved: ResolveResult, context: ResolveContext): ResolveResult {
  if (onResolved && resolved.url.startsWith('file:') && !resolved.url.includes('/node_modules/') && !resolved.url.startsWith(OWN)) onResolved(resolved.url.replace(/[?#].*$/, ''));
  const tag = context.parentURL ? FRESH.exec(context.parentURL)?.[1] : undefined;
  if (tag && resolved.url.startsWith('file:') && !resolved.url.includes('/node_modules/') && !resolved.url.startsWith(OWN) && !FRESH.test(resolved.url)) {
    return {...resolved, url: `${resolved.url}${resolved.url.includes('?') ? '&' : '?'}${tag}`};
  }
  return resolved;
}

export async function resolve(specifier: string, context: ResolveContext, next: (specifier: string, context: ResolveContext) => ResolveResult | Promise<ResolveResult>): Promise<ResolveResult> {
  return resolvePackage(specifier) ?? tagged(typed(await next(specifier, context)), context);
}

/** The same hook, in-thread. `module.register` starts a loader thread that loads the type stripper again: about two seconds per process, for every CLI run. */
export function installResolveHook(): void {
  registerHooks({
    resolve: (specifier, context, next) => {
      const own = resolvePackage(specifier);
      if (own) return own;
      let r: ResolveResult;
      try { r = next(specifier, context) as ResolveResult; } catch (e) { const u = missingUrl(e); edge(specifier, context, u, u !== null); throw e; }
      edge(specifier, context, r.url);
      return tagged(typed(r), context);
    },
    load: (url, context, next) => {
      loading++;
      let r: {source?: unknown} | undefined;
      try { return r = next(url, context); } finally { loading--; if (onLoaded && local(url)) onLoaded(url.replace(/[?#].*$/, ''), r?.source); }
    },
  });
}
