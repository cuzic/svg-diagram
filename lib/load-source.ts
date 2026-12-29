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

/** `abs`'s default export, or an error that says what a source should export. */
export async function importDefine(abs: string, opts: {fresh?: boolean} = {}): Promise<() => Diagram> {
  // fresh: a query makes the loader treat the entry as a new module, and lib/resolve-hook.ts passes it on to the local files it
  // imports, so a watcher re-reads an edited source and an edited helper alike
  const mod = await import(pathToFileURL(abs).href + (opts.fresh ? `?${FRESH_PARAM}=${++freshCount}${Date.now()}` : ''));
  if (typeof mod.default !== 'function') throw new Error(`${abs}: no default export function — export default function define() { return diagram(...) }`);
  return mod.default;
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
