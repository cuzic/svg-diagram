#!/usr/bin/env node
// svg-diagram slides <source.ts>... | <deck.json> --out DIR [--title TEXT] [--created-at ISO]   (ADR 0122: the files of a deck of Claude's Slides type)
// svg-diagram slides --urls DIR N=URL...                                         (D5: put the uploaded pictures' addresses in the slides)
import fs from 'node:fs';
import path from 'node:path';
import {installResolveHook} from './lib/resolve-hook.ts';
import {loadConfig} from './lib/config.ts';
import {loadDiagram} from './lib/load-source.ts';
import {renderDiagram} from './lib/dsl/render.ts';
import {closeMeasurer} from './lib/measure.ts';
import {outlineFontCheck, outlineFontFromFiles, textBox} from './lib/font-metrics.ts';
import {formatBuildError} from './lib/error-format.ts';
import {fontFilesOf, rasterize} from './lib/pptx/emit.ts';
import {exportDeckSlides, exportSlides, fillUploads, type SlidesExport, type SlidesFigure} from './lib/slides/export.ts';
import {planDeckFile} from './lib/deck-plan-node.ts';
import {planMarked} from './lib/slides/read.ts';
import type {FontFamily} from './lib/types/core.ts';
import {must} from './lib/must.ts';

installResolveHook();
const USAGE = 'Usage: svg-diagram slides <source.ts>... | <deck.json> --out DIR [--title TEXT] [--created-at ISO]\n       svg-diagram slides --urls DIR N=URL...';
const args = process.argv.slice(2), values = ['--out', '--title', '--created-at', '--urls'];
const usage = (message?: string): never => { console.error(message ? `✗ ${message}\n${USAGE}` : USAGE); process.exit(2); };
if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
for (const [i, arg] of args.entries()) {
  if (arg.startsWith('--') && !values.includes(arg)) usage(`unknown option ${arg}`);
  if (values.includes(arg) && (args[i + 1] === undefined || args[i + 1]?.startsWith('--'))) usage(`${arg} needs a value`);
}
const value = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const rest = args.filter((arg, i) => !arg.startsWith('--') && !values.includes(args[i - 1] ?? ''));

if (value('--urls') !== undefined) {
  // D5's second step: the pictures were uploaded (upload_asset); their addresses go in the <img>s, by number
  const dir = path.resolve(value('--urls') as string), slidesDir = path.join(dir, 'project', 'slides');
  if (!fs.existsSync(slidesDir)) usage(`${dir} holds no project/slides (write it with svg-diagram slides --out first)`);
  const urls = new Map<number, string>();
  for (const a of rest) {
    const m = /^(\d+)=(\S+)$/.exec(a);
    if (!m) usage(`each address is N=URL (got ${a})`);
    const url = must(m)[2] as string;
    if (!/^\/?_blob\/[A-Za-z0-9_-]+$|^project\/ds\/[A-Za-z0-9._/-]+$/.test(url) || url.includes('..')) usage(`${a}: the address is the upload's /_blob/<id> (or a project/ds/ path)`);
    if (urls.has(Number(must(m)[1]))) usage(`${must(m)[1]} is given twice`);
    urls.set(Number(must(m)[1]), url);
  }
  if (!urls.size) usage('--urls needs one or more N=URL');
  // every number checked before any file is written: a mistake writes nothing
  const filled = new Set<number>(), changed: {file: string; html: string}[] = [];
  for (const f of fs.readdirSync(slidesDir).filter(f => f.endsWith('.html')).sort()) {
    const file = path.join(slidesDir, f), r = fillUploads(fs.readFileSync(file, 'utf8'), urls);
    if (r.filled.length) { changed.push({file, html: r.html}); r.filled.forEach(n => filled.add(n)); }
  }
  const unknown = [...urls.keys()].filter(n => !filled.has(n));
  if (unknown.length) { console.error(`✗ no picture waits for ${unknown.join(', ')} (see uploads.json; a filled one is not filled again); nothing was written`); process.exit(1); }
  for (const c of changed) { fs.writeFileSync(c.file, c.html); console.log(`wrote ${path.relative(process.cwd(), c.file)}`); }
} else {
  const out = value('--out');
  if (!out) usage('--out DIR is needed');
  // the folder is new, empty, or an earlier export of this command (project/deck.json and its uploads.json, which every export writes):
  // no other folder's files are replaced or removed, and what an earlier export lists is read before anything goes
  if (fs.existsSync(out as string) && !fs.statSync(out as string).isDirectory()) usage(`${out} is a file: give a folder`);
  const list = path.join(out as string, 'uploads.json');
  const earlier = fs.existsSync(path.join(out as string, 'project', 'deck.json')) && fs.existsSync(list);
  if (!earlier && fs.existsSync(out as string) && fs.readdirSync(out as string).length) usage(`${out} is not empty and holds no earlier export of svg-diagram slides (project/deck.json and uploads.json): give a new or empty folder`);
  let oldAssets: string[] = [];
  if (earlier) {
    let old: unknown;
    try { old = JSON.parse(fs.readFileSync(list, 'utf8')); } catch { usage(`${list} cannot be read: remove the folder's export by hand, or give a new folder`); }
    if (!Array.isArray(old)) usage(`${list} is not a list: remove the folder's export by hand, or give a new folder`);
    oldAssets = (old as {file?: unknown}[]).map(u => u?.file).filter((f): f is string => typeof f === 'string' && /^assets\/\d+\.(svg|png)$/.test(f));
  }
  const deckFile = rest.length === 1 && must(rest[0]).endsWith('.json') ? path.resolve(must(rest[0])) : undefined;
  if (!deckFile && (!rest.length || rest.some(f => !f.endsWith('.ts')))) usage('slides takes one or more .ts diagram sources, or one deck .json');
  // D6: --created-at, else SOURCE_DATE_EPOCH, else now; a time with its zone, so the bytes do not depend on the machine's
  const given = value('--created-at'), epoch = process.env['SOURCE_DATE_EPOCH'];
  if (given !== undefined && !/(Z|[+-]\d\d:\d\d)$/.test(given)) usage(`--created-at needs a time with its zone, such as 2026-12-20T09:00:00Z (got ${given})`);
  if (given === undefined && epoch !== undefined && !/^\d+$/.test(epoch)) usage(`SOURCE_DATE_EPOCH must be whole seconds (got ${JSON.stringify(epoch)})`);
  const createdAt = new Date(given ?? (epoch !== undefined ? Number(epoch) * 1000 : Date.now()));
  if (Number.isNaN(createdAt.getTime())) usage(`--created-at needs a time such as 2026-12-20T09:00:00Z (got ${given})`);
  const title = value('--title'), at = createdAt.toISOString().replace(/\.\d+Z$/, 'Z');
  const optsFor = (cfg: ReturnType<typeof loadConfig>) => {
    const fonts = outlineFontCheck(cfg.fonts);
    if (!fonts.ok) { console.error(`✗ the fonts to outline the pictures' text are missing: ${fonts.missing.join(', ')}`); process.exit(1); }
    const rasterFonts = fontFilesOf(cfg.fonts);
    return {font: outlineFontFromFiles(cfg.fonts), measure: (t: string, family: FontFamily, s: number, w: number) => textBox(t, family, s, w, cfg.fonts), createdAt: at,
      rasterize: (svg: string, k: number) => rasterize(svg, rasterFonts, Math.max(2, Math.ceil(k)))};
  };
  const write = (x: SlidesExport): void => {
    for (const w of x.warnings) console.error(`⚠ ${w}`);
    if (x.problems.length) {
      for (const p of x.problems) console.error(`✗ ${p}`);
      console.error(`✗ ${x.problems.length} problem(s); nothing was written`);
      process.exitCode = 1;
      return;
    }
    // an earlier export's slides and pictures go first: the type shows every slide file in the folder, listed in order or not
    if (earlier) {
      const slidesDir = path.join(out as string, 'project', 'slides');
      for (const f of fs.existsSync(slidesDir) ? fs.readdirSync(slidesDir) : []) if (/^(figure|s\d+)\.html$/.test(f)) fs.rmSync(path.join(slidesDir, f));
      for (const f of oldAssets) fs.rmSync(path.join(out as string, f), {force: true});
    }
    for (const f of x.files) { const file = path.join(out as string, f.path); fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, f.data); }
    for (const s of x.slides) console.log(`wrote ${path.join(out as string, 'project', 'slides', s.id + '.html')} (${s.name}, ×${s.scale.toFixed(2)}, ${Math.round(s.bytes / 1024)}KB)`);
    if (x.uploads.length) console.log(`${x.uploads.length} picture(s) to upload: see ${path.join(out as string, 'uploads.json')}, then svg-diagram slides --urls ${out} 0=/_blob/<id> ...`);
  };
  try {
    if (deckFile) {
      // a deck (D4): planned as pptx-deck plans it, each figure marked by band for the reader
      const got = await planDeckFile(deckFile, {plan: planMarked, warn: line => console.error(`⚠ ${line}`)});
      if (!got.ok) { got.errors.forEach(e => console.error(`✗ ${e}`)); console.error('✗ nothing was written'); process.exitCode = 1; }
      else {
        const width = (t: string, s: number, b: boolean) => textBox(t, 'sans', s, b ? 700 : 400, got.cfg.fonts).w;
        const slides = got.planned.map((p, i) => { const {page, trail} = got.deck.slides[i] ?? {}; return {xml: p.xml, pictures: p.pictures, notes: p.notes, name: p.name, ...(page ? {page} : {}), ...(trail ? {trail} : {})}; });
        const deckTitle = title ?? got.deck.title;
        write(exportDeckSlides(slides, {...optsFor(got.cfg), width, ...(deckTitle ? {deckTitle} : {})}));
      }
    } else {
      const figures: SlidesFigure[] = [], failures: string[] = [];
      const cfg = loadConfig(path.dirname(path.resolve(rest[0] as string)));
      for (const source of rest) {
        try {
          const abs = path.resolve(source), own = loadConfig(path.dirname(abs));
          // the pictures' text is outlined with one set of fonts: sources from projects with other fonts go in exports of their own
          if (JSON.stringify(own.fonts ?? null) !== JSON.stringify(cfg.fonts ?? null)) throw new Error(`its project's fonts differ from those of ${rest[0]}: export it on its own`);
          const r = await renderDiagram(await loadDiagram(abs, own), {name: path.basename(abs, '.ts') + '.svg', budget: 'cacheOnly'});
          figures.push({laidOut: r.laidOut, name: path.basename(abs, '.ts')});
        } catch (error) { failures.push(formatBuildError(source, error)); }
      }
      if (failures.length) {
        failures.forEach(f => console.error(f));
        console.error(`✗ ${failures.length} of ${rest.length} inputs failed; nothing was written`);
        process.exitCode = 1;
      } else write(exportSlides(figures, {...optsFor(cfg), ...(title ? {title} : {})}));
    }
  } finally { await closeMeasurer(); }
}
