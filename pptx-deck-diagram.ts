#!/usr/bin/env node
// svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]
// A deck (lib/deck-spec.ts, ADR 0055) as one PowerPoint file of 16:9 slides. A slide's `figure` is a JSON spec, or the path of a diagram
// source (.ts) or of a spec file (.json), relative to the deck file. Measured and drawn as `svg-diagram pptx` does (the project's fonts,
// resvg for the PNG fallbacks); ./lib/pptx-deck-edge.ts is the same writer for a Worker.
import fs from 'node:fs';
import path from 'node:path';
import {installResolveHook} from './lib/resolve-hook.ts';
import {closeMeasurer} from './lib/measure.ts';
import {deckEntries} from './lib/pptx/deck.ts';
import {planSlide} from './lib/pptx/slide.ts';
import {fontFilesOf, rasterize} from './lib/pptx/emit.ts';
import {zipStore} from './lib/pptx/zip-node.ts';
import {planDeckFile} from './lib/deck-plan-node.ts';
installResolveHook();
const USAGE = 'Usage: svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]';
const args = process.argv.slice(2), values = ['--out', '--png-scale', '--font'];
const usage = (message?: string): never => { console.error(message ? `✗ ${message}\n${USAGE}` : USAGE); process.exit(2); };
for (const [i, arg] of args.entries()) {
  if (arg.startsWith('--') && !values.includes(arg)) usage(`unknown option ${arg}`);
  if (values.includes(arg) && (args[i + 1] === undefined || args[i + 1]?.startsWith('--'))) usage(`${arg} needs a value`);
}
const value = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const files = args.filter((arg, i) => !arg.startsWith('--') && !values.includes(args[i - 1] ?? ''));
if (files.length !== 1 || !files[0]?.endsWith('.json')) usage('pptx-deck takes one deck .json file');
const scaleText = value('--png-scale'), pngScale = scaleText === undefined ? 2 : Number(scaleText);
if (!(Number.isFinite(pngScale) && pngScale > 0)) usage(`--png-scale needs a positive number (got ${scaleText})`);
const font = value('--font');

const deckFile = path.resolve(files[0] as string), dir = path.dirname(deckFile);
const fail = (lines: string[]): never => { for (const l of lines) console.error(`✗ ${l}`); process.exit(1); };

try {
  const got = await planDeckFile(deckFile, {...(font ? {font} : {}), plan: planSlide, warn: line => console.error(`⚠ ${line}`)});
  if (!got.ok) fail(got.errors);
  const {planned, deck, cfg} = got as Extract<typeof got, {ok: true}>;
  const rasterFonts = fontFilesOf(cfg.fonts);
  const pngs = planned.map(p => p.pictures.map(pic => rasterize(pic.pngSvg, rasterFonts, pngScale)));
  const out = value('--out') ?? path.join(dir, path.basename(deckFile, '.json') + '.pptx');
  fs.mkdirSync(path.dirname(path.resolve(out)), {recursive: true});
  fs.writeFileSync(out, zipStore(deckEntries(planned, pngs, deck.title)));
  console.log(`wrote ${out} (${planned.length} slides)`);
} finally { await closeMeasurer(); }
