#!/usr/bin/env node
// svg-diagram slides <source.ts>... --out DIR [--title TEXT] [--created-at ISO]   (ADR 0122: the files of a deck of Claude's Slides type)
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
import {exportSlides, fillUploads, type SlidesFigure} from './lib/slides/export.ts';
import type {FontFamily} from './lib/types/core.ts';

installResolveHook();
const USAGE = 'Usage: svg-diagram slides <source.ts>... --out DIR [--title TEXT] [--created-at ISO]\n       svg-diagram slides --urls DIR N=URL...';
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
    const url = m![2] as string;
    if (!/^\/?_blob\/[A-Za-z0-9_-]+$|^project\/ds\/[A-Za-z0-9._/-]+$/.test(url) || url.includes('..')) usage(`${a}: the address is the upload's /_blob/<id> (or a project/ds/ path)`);
    urls.set(Number(m![1]), url);
  }
  if (!urls.size) usage('--urls needs one or more N=URL');
  const filled = new Set<number>();
  for (const f of fs.readdirSync(slidesDir).filter(f => f.endsWith('.html')).sort()) {
    const file = path.join(slidesDir, f), r = fillUploads(fs.readFileSync(file, 'utf8'), urls);
    if (r.filled.length) { fs.writeFileSync(file, r.html); r.filled.forEach(n => filled.add(n)); console.log(`wrote ${path.relative(process.cwd(), file)}`); }
  }
  const unknown = [...urls.keys()].filter(n => !filled.has(n));
  if (unknown.length) { console.error(`✗ no picture waits for ${unknown.join(', ')} (see uploads.json)`); process.exitCode = 1; }
} else {
  const out = value('--out');
  if (!out) usage('--out DIR is needed');
  if (!rest.length || rest.some(f => !f.endsWith('.ts'))) usage('slides takes one or more .ts diagram sources');
  const created = value('--created-at') ?? (process.env['SOURCE_DATE_EPOCH'] ? new Date(Number(process.env['SOURCE_DATE_EPOCH']) * 1000).toISOString() : new Date().toISOString());
  const createdAt = new Date(created);
  if (Number.isNaN(createdAt.getTime())) usage(`--created-at needs a time such as 2026-12-20T09:00:00Z (got ${created})`);
  try {
    const figures: SlidesFigure[] = [], failures: string[] = [];
    let cfg = loadConfig(path.dirname(path.resolve(rest[0] as string)));
    for (const source of rest) {
      try {
        const abs = path.resolve(source);
        cfg = loadConfig(path.dirname(abs));
        const r = await renderDiagram(await loadDiagram(abs, cfg), {name: path.basename(abs, '.ts') + '.svg', budget: 'cacheOnly'});
        figures.push({laidOut: r.laidOut, name: path.basename(abs, '.ts')});
      } catch (error) { failures.push(formatBuildError(source, error)); }
    }
    if (failures.length) {
      failures.forEach(f => console.error(f));
      console.error(`✗ ${failures.length} of ${rest.length} inputs failed; nothing was written`);
      process.exitCode = 1;
    } else {
      const fonts = outlineFontCheck(cfg.fonts);
      if (!fonts.ok) { console.error(`✗ the fonts to outline the pictures' text are missing: ${fonts.missing.join(', ')}`); process.exit(1); }
      const measure = (t: string, family: FontFamily, s: number, w: number) => textBox(t, family, s, w, cfg.fonts);
      const title = value('--title');
      const x = exportSlides(figures, {font: outlineFontFromFiles(cfg.fonts), measure, createdAt: createdAt.toISOString().replace(/\.\d+Z$/, 'Z'), ...(title ? {title} : {})});
      for (const w of x.warnings) console.error(`⚠ ${w}`);
      if (x.problems.length) {
        for (const p of x.problems) console.error(`✗ ${p}`);
        console.error(`✗ ${x.problems.length} problem(s); nothing was written`);
        process.exitCode = 1;
      } else {
        for (const f of x.files) { const file = path.join(out as string, f.path); fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, f.data); }
        for (const s of x.slides) console.log(`wrote ${path.join(out as string, 'project', 'slides', s.id + '.html')} (${s.name}, ×${s.scale.toFixed(2)}, ${Math.round(s.bytes / 1024)}KB)`);
        if (x.uploads.length) console.log(`${x.uploads.length} picture(s) to upload: see ${path.join(out as string, 'uploads.json')}, then svg-diagram slides --urls ${out} 0=/_blob/<id> ...`);
      }
    }
  } finally { await closeMeasurer(); }
}
