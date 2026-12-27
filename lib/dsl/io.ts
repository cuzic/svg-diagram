import {image as buildImage} from './image.ts';
import {band} from '../band-def.ts';
import {imageDefinition} from '../bands/image.ts';
import type {LaidOutImage} from '../types/image.ts';
import fs from 'fs';
import path from 'path';
import {execFileSync} from 'child_process';
import {assertBuildOutput} from '../build-verdict.ts';
import {located} from '../located.ts';
import type {Diagram} from '../types/core.ts';
import type {BuildResult} from '../types/verdicts.ts';
import {math} from './math.ts';
import {renderWithStages} from './render.ts';

/** image() with its definition attached: the full-renderer table has no image entry, so the browser entry never bundles its layout (ADR 0045). */
const image = ((...args: Parameters<typeof buildImage>) => band<ReturnType<typeof buildImage>, LaidOutImage>(imageDefinition, buildImage(...args))) as typeof buildImage;
const locatedImage = located(image);
export {locatedImage as image};
// Lays out, verifies, renders, writes, and lints a diagram in one call.
// build(d, 'public/svg/day2-11-example.svg')
//
// Two verification layers, in order:
//   1. verifyDiagram() — pure-geometry checks on the laid-out tree, before
//      any SVG exists. Catches sibling/neighbor overlap, canvas-bounds
//      overflow, and low-contrast tone pairs in milliseconds, with no
//      Chromium render involved. This is the primary check.
//   2. lint-svg.ts --strict — a real Playwright render of the finished
//      file. Slower, but it's the only thing that can see what raw()
//      actually drew (verifyDiagram only checks raw()'s self-reported
//      x/y/w/h against its neighbors) and catches real-font-rendering
//      discrepancies verifyDiagram's measured-atom approximation can't.
// opts.name: the SVG's published name when outPath is a scratch file (it keys the slide-budget cache). opts.lint: false skips the per-file lint-svg.ts run (it starts its own Chromium), for callers that lint many
// files in one go afterwards (build-diagram.ts). Default true.
export async function build(d: Diagram, outPath: string, opts: {lint?: boolean; name?: string; html?: boolean} = {}): Promise<BuildResult> {
  const render = await renderWithStages(d, {name: opts.name ?? path.basename(outPath), budget: 'measure', html: opts.html});
  return finishBuild(render, outPath, opts.lint ?? true);
}
async function finishBuild({result: r, emitRevealStage}: Awaited<ReturnType<typeof renderWithStages>>, outPath: string, lint: boolean): Promise<BuildResult> {
  const {verdict} = r;
  assertBuildOutput(r, outPath);
  fs.mkdirSync(path.dirname(outPath), {recursive: true});
  fs.writeFileSync(outPath, r.svg);
  let htmlPath: string | undefined;
  if (r.html !== undefined) {
    htmlPath = outPath.replace(/\.svg$/, '') + '.html';
    // the file may be opened on its own (no server charset); the prescan finds a <meta charset> in the first 1024 bytes even outside <head>
    fs.writeFileSync(htmlPath, `<meta charset="utf-8">\n${r.html}`);
  }
  const revealPaths: string[] = [];
  if (r.laidOut.maxReveal) {
    const ext = path.extname(outPath), stem = outPath.slice(0, -ext.length);
    for (let stage = 0; stage <= r.laidOut.maxReveal; stage++) {
      const revealPath = `${stem}.reveal${stage}${ext}`;
      fs.writeFileSync(revealPath, emitRevealStage(stage));
      revealPaths.push(revealPath);
    }
  }
  const ext = path.extname(outPath), stem = outPath.slice(0, -ext.length);
  for (const name of fs.readdirSync(path.dirname(outPath))) {
    const m = new RegExp(`^${path.basename(stem).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.reveal(\\d+)${ext.replace('.', '\\.')}$$`).exec(name);
    if (m && (!r.laidOut.maxReveal || Number(m[1]) > r.laidOut.maxReveal)) fs.rmSync(path.join(path.dirname(outPath), name));
  }

  const lintScript = path.resolve(import.meta.dirname, '..', '..', import.meta.url.endsWith('.ts') ? 'lint-svg.ts' : 'lint-svg.js');
  if (lint) try {
    execFileSync('node', [lintScript, outPath, '--strict'], {encoding: 'utf8'});
  } catch (err) {
    const e = err as {stdout?: string; stderr?: string};
    const out = (e.stdout || '') + (e.stderr || '');
    throw new Error(`build(${outPath}) produced an SVG that fails lint-svg.ts --strict:\n${out}`);
  }
  const result: Omit<BuildResult, 'laidOut'> = {outPath, ...(htmlPath ? {htmlPath} : {}), revealPaths, width: r.width, height: r.height, fit: r.fit, budget: r.budget, fontScale: r.fontScale, warnings: verdict.warnings, findings: verdict.findings};
  return Object.defineProperty(result, 'laidOut', {value: r.laidOut}) as BuildResult;
}

const locatedMath = located(math);
export {locatedMath as math};
