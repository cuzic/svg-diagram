// Reading a diagram source (a .ts whose default export builds a diagram()) into a Diagram — the one place the CLIs
// (build, check, notes, show) do it, so a change to how a source is loaded lands in all of them.
//
// This is not in dsl.ts on purpose: dsl.ts is the module a diagram source imports (`from 'svg-diagram'`), and a loader
// that imports sources does not belong in that public surface. The caller still registers lib/resolve-hook first (each
// CLI entry does), because that hook has to be in place before the first source is imported.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import type {Diagram} from './types/core.ts';
import type {Config} from './types/project.ts';
import {applyConfig, loadConfig} from './config.ts';
import {resolvePreset} from './preset.ts';
import {configureMeasure} from './measure.ts';
import {FRESH_PARAM} from './resolve-hook.ts';

let freshCount = 0;

/** The module `abs`. `fresh`: a query makes the loader treat the entry as a new module, and lib/resolve-hook.ts passes it on to the
 *  local files it imports, so a watcher re-reads an edited source and an edited helper alike. */
export async function importModule(abs: string, opts: {fresh?: boolean} = {}): Promise<Record<string, unknown>> {
  return import(pathToFileURL(abs).href + (opts.fresh ? `?${FRESH_PARAM}=${++freshCount}${Date.now()}` : ''));
}

/** `mod`'s default export, or an error that says what a source should export. */
export function defaultExport(mod: Record<string, unknown>, abs: string): () => Diagram {
  if (typeof mod['default'] !== 'function') throw new Error(`${abs}: no default export function — export default function define() { return diagram(...) }`);
  return mod['default'] as () => Diagram;
}

/** `abs`'s default export, or an error that says what a source should export. */
export async function importDefine(abs: string, opts: {fresh?: boolean} = {}): Promise<() => Diagram> {
  return defaultExport(await importModule(abs, opts), abs);
}

/** Import `abs`, run its define(), and apply the project's .svg-diagram.json (accepted rules, max width). `preset`: also the project's
 *  preset (ADR 0144 D2), for the commands that draw document figures (build, check, show, pptx, renderSource); a deck never asks for it. */
export async function loadDiagram(abs: string, config: Config = loadConfig(), opts: {fresh?: boolean; preset?: boolean} = {}): Promise<Diagram> {
  configureMeasure(config);
  const define = await importDefine(abs, opts);
  const d = applyConfig(define(), config);
  if (opts.preset) resolvePreset(d, config.preset);
  d.sourceDir ??= path.dirname(abs); // image() reads a relative path next to the source (resolveImages)
  return d;
}

const isDiagram = (v: unknown): v is Diagram => typeof v === 'object' && v !== null && typeof (v as {add?: unknown}).add === 'function' && Array.isArray((v as {bands?: unknown}).bands);
/** What a value is, said in an error, with how to fix it when that is plain (ADR 0148 D2). `called`: the value a function returned. */
function kindOf(v: unknown, called: boolean): string {
  if (Array.isArray(v)) return '配列';
  if (v === null) return 'null';
  if (!called && isDiagram(v)) return '図そのもの。export function X() { return … } で包む';
  if (called && v instanceof Promise) return 'Promise。async にしない';
  if (called && v === undefined) return 'undefined。return を書き忘れていないか';
  return typeof v;
}

/** ADR 0148 D2: the diagram a deck's .ts figure draws: module `mod`'s export `name` (its default export when left out), called with no arguments. */
export function deckExport(mod: Record<string, unknown>, src: string, name: string | undefined): Diagram {
  if (name === undefined) {
    const d: unknown = defaultExport(mod, src)();
    if (!isDiagram(d)) throw new Error(`既定の export が diagram() を返さなかった（${kindOf(d, true)}）。引数なしで図を返す関数を export default にする`);
    return d;
  }
  if (!Object.prototype.hasOwnProperty.call(mod, name)) {
    const fns = Object.keys(mod).filter(k => k !== 'default' && typeof mod[k] === 'function').sort().slice(0, 8);
    const markdown = name === 'svg' || name === 'html' ? '（Markdown の #svg / #html はデッキでは使えない）' : '';
    throw new Error(`"${name}" という export が無い。${fns.length ? `関数の export: ${fns.join(', ')}` : '関数の export が無い'}（綴りを直すか、export function ${name}() を足す）${markdown}`);
  }
  const f = mod[name];
  if (typeof f !== 'function') throw new Error(`"${name}" は関数ではない（${kindOf(f, false)}）。図は export function ${name}() { return diagram(...) } の形で書く`);
  const d: unknown = f();
  if (!isDiagram(d)) throw new Error(`"${name}" が diagram() を返さなかった（${kindOf(d, true)}）。引数なしで図を返す関数を名指しする`);
  return d;
}
