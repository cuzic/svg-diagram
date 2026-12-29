#!/usr/bin/env node
// svg-diagram site <deck.json...|site.json> --out DIR
// Several decks as a static site (ADR 0067): an index, and for each deck the viewer of `serve` (without a presenter), a print page and the
// slides as outlined SVGs with hashed names. Plain files only: deploying them (wrangler, CI, any static host) is not this command's job.
// Nothing is written unless every slide of every deck is drawn (with --keep-going, ADR 0134: a slide that cannot be drawn is written as a
// placeholder that says why, the rest is written, and the exit code is still 1; a deck that cannot be drawn at all still writes nothing); DIR is replaced only when `site` wrote it and nobody added to it since.
import {createHash, randomBytes} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {installResolveHook, recordResolved} from './lib/resolve-hook.ts';
import {recordImageReads} from './lib/image-file.ts';
import {loadConfig} from './lib/config.ts';
import {outlineFontCheck} from './lib/font-metrics.ts';
import {closeMeasurer, configureMeasure, currentMeasure} from './lib/measure.ts';
import {loadDeckSelective} from './lib/deck-load-selective.ts';
import {renderDeck, type RenderedSlide} from './lib/present/render-deck.ts';
import {PAGE_CSP_META, PRESENT_CSS, PRESENT_JS, printPage, SITE_CSS, siteIndexPage, viewerPage, type PageConfig} from './lib/present/ui.ts';
import {rasterize} from './lib/raster.ts';
import {openSiteCache, startSiteCache, type SiteCache} from './site-cache-io.ts';
import {hashFile, type LoadedDeck} from './lib/deck-file.ts';
import {sourceLabel} from './lib/deck-spec-core.ts';
import {mediaFiles, mediaName, mediaReport, pageVideos} from './lib/deck-video.ts';
import {assignSlugs, extraClash, failedSlides, headersFile, isInside, manifestJson, onlyOsFiles, parseSite, slidesJson, strangers, withPlaceholders, writtenBefore, type ManifestDeck, type SiteDeck, type SitePlan} from './lib/site.ts';

/** ADR 0148 D3: each .ts figure's head in an error (figureKey → `<path>` or `<path>#<name>`), for failedSlides. */
const headsOf = (l: LoadedDeck): Map<string, string> => new Map([...l.sources].map(([k, f]) => [k, sourceLabel(f, l.exports?.get(k))]));

installResolveHook();
const USAGE = 'Usage: svg-diagram site <deck.json>... --out DIR [--png PNGDIR [--scale N]] [--keep-going] [--cache-dir DIR | --no-cache]\n       svg-diagram site <site.json> --out DIR [--png PNGDIR [--scale N]] [--keep-going] [--cache-dir DIR | --no-cache]\n       svg-diagram site <deck.json>... --png PNGDIR [--scale N]   (only the PNGs: PNGDIR/<slug>/001.png, ...)\n  --keep-going   a slide that cannot be drawn is written as a placeholder that says why, the rest is written,\n                 and the exit code is still 1 (a deck that cannot be drawn at all still writes nothing)\n  --cache-dir DIR  where the slides drawn are kept for the next run: DIR/site (default .svg-diagram-cache, from the working folder)\n  --no-cache     neither read nor write the kept slides';
const args = process.argv.slice(2);
const usage = (message?: string): never => { console.error(message ? `✗ ${message}\n${USAGE}` : USAGE); process.exit(2); };
const VALUED = ['--out', '--png', '--scale', '--cache-dir'], FLAGS = ['--keep-going', '--no-cache'];
for (const [i, arg] of args.entries()) {
  if (arg === '--help' || arg === '-h') { console.log(USAGE); process.exit(0); }
  if (arg.startsWith('--') && !VALUED.includes(arg) && !FLAGS.includes(arg)) usage(`unknown option ${arg}`);
  if (VALUED.includes(arg) && (args[i + 1] === undefined || args[i + 1]?.startsWith('--'))) usage(`${arg} needs a value`);
}
for (const name of VALUED) if (args.filter(a => a === name).length > 1) usage(`${name} is given twice`);
const optionOf = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const outArg = optionOf('--out'), pngArg = optionOf('--png'), scaleArg = optionOf('--scale');
if (outArg === undefined && pngArg === undefined) usage('--out DIR is needed: the folder the site is written to (or --png PNGDIR for the slides as PNGs only)');
if (scaleArg !== undefined && pngArg === undefined) usage('--scale is for --png');
const pngScale = scaleArg === undefined ? 2 : Number(scaleArg);
if (!(Number.isFinite(pngScale) && pngScale >= 0.25 && pngScale <= 4)) usage(`--scale needs a number from 0.25 to 4 (got ${scaleArg})`);
/** The site's folder, or null when only the PNGs are asked for (ADR 0100). */
const siteOut = outArg === undefined ? null : path.resolve(outArg);
const out = siteOut ?? path.resolve(pngArg as string);
const pngOut = pngArg === undefined ? null : path.resolve(pngArg);
/** The path with its links followed as far as it exists: a link must not hide that one folder is inside the other. */
const real = (p: string): string => {
  let at = p, rest = '';
  while (!fs.existsSync(at) && path.dirname(at) !== at) { rest = path.join(path.basename(at), rest); at = path.dirname(at); }
  try { return path.join(fs.realpathSync(at), rest); } catch { return p; }
};
if (siteOut && pngOut && isInside(real(pngOut), real(siteOut))) usage(`--png ${pngOut} is inside --out ${siteOut}: the site's folder is replaced at each run, so put the PNGs elsewhere`);
if (siteOut && pngOut && isInside(real(siteOut), real(pngOut))) usage(`--out ${siteOut} is inside --png ${pngOut}: give them folders apart`);
const keepGoing = args.includes('--keep-going'), noCache = args.includes('--no-cache'), cacheArg = optionOf('--cache-dir');
if (noCache && cacheArg !== undefined) usage('--cache-dir and --no-cache: give one');
// ADR 0140 D5: the slides kept for the next run, in <cache-dir>/site; never inside a folder this run replaces
const cacheSite = noCache ? null : path.join(path.resolve(cacheArg ?? '.svg-diagram-cache'), 'site');
for (const [name, dir] of [['--out', siteOut], ['--png', pngOut]] as const) {
  if (cacheSite && dir && (isInside(real(cacheSite), real(dir)) || isInside(real(dir), real(cacheSite)))) usage(`--cache-dir ${path.dirname(cacheSite)} and ${name} ${dir} overlap (the cache is ${cacheSite}): give them folders apart`);
}
if (cacheSite) startSiteCache(); // before any figure is read: the modules an earlier slide loads are noted for the later ones too
const inputs = args.filter((a, i) => !FLAGS.includes(a) && !VALUED.includes(a) && !VALUED.includes(args[i - 1] ?? ''));
if (!inputs.length) usage('name the decks (deck.json files), or one site.json');
/** ADR 0140 D4: once the decks are drawn, the summary line comes before the errors of any later failure too. */
let beforeFail = (): void => {};
const failNow = (lines: readonly string[]): never => { beforeFail(); for (const l of lines) console.error(l.startsWith('✗') ? l : `✗ ${l}`); process.exit(1); };
const fail = failNow;

// --- what to draw: deck files, or one site.json (D1, D5) ---------------------------------------------------------------------------
const readJson = (f: string): unknown => {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fail([`${f}: ${e instanceof Error ? e.message : String(e)}`]); }
};
const isSite = (v: unknown): boolean => typeof v === 'object' && v !== null && Array.isArray((v as {decks?: unknown}).decks);
for (const f of inputs) if (!f.endsWith('.json')) usage(`${f}: site takes deck .json files or one site.json`);
for (const f of inputs) if (!fs.existsSync(f)) usage(`${f} does not exist`);
const read = inputs.map(f => ({file: path.resolve(f), json: readJson(f)}));
const sites = read.filter(r => isSite(r.json));
let plan: SitePlan, siteFile: string | null = null;
if (sites.length) {
  if (read.length > 1) usage('a site.json goes alone: name the decks in it');
  siteFile = (sites[0] as {file: string}).file;
  const got = parseSite((sites[0] as {json: unknown}).json, siteFile);
  if (!got.ok) fail(got.errors);
  plan = (got as {ok: true; plan: SitePlan}).plan;
} else {
  plan = {decks: read.map((r, i) => ({deck: r.file, place: `argument ${i + 1} (${path.relative(process.cwd(), r.file) || r.file})`})), extra: []};
}

const {slugs, errors: slugErrors, warnings: slugWarnings} = assignSlugs(plan.decks);
const planErrors = [...slugErrors];
for (const x of plan.extra) {
  const clash = extraClash(x.to, slugs);
  if (clash) planErrors.push(`${path.basename(siteFile ?? 'site.json')}.extra["${x.to}"]: ${clash}`);
  let st: fs.Stats | null = null;
  try { st = fs.lstatSync(x.from); } catch { /* below */ }
  if (!st) planErrors.push(`${path.basename(siteFile ?? 'site.json')}.extra["${x.to}"]: ${x.from} does not exist`);
  else if (!st.isFile()) planErrors.push(`${path.basename(siteFile ?? 'site.json')}.extra["${x.to}"]: ${x.from} is not a plain file (a folder or a link)`);
}
for (const d of plan.decks) if (!fs.existsSync(d.deck)) planErrors.push(`${d.place}: ${d.deck} does not exist`);
if (planErrors.length) fail(planErrors);
for (const w of slugWarnings) console.error(`⚠ ${w}`);

// --- DIR: refused before anything is drawn, when replacing it would lose something (D10) ----------------------------------------
const tmpPrefix = `${path.basename(out)}.tmp-`, oldPrefix = `${path.basename(out)}.old-`, parent = path.dirname(out);
function listAll(dir: string, rel = ''): string[] {
  const got: string[] = [];
  for (const e of fs.readdirSync(path.join(dir, rel), {withFileTypes: true})) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { got.push(`${r}/`); got.push(...listAll(dir, r)); } else got.push(r);
  }
  return got;
}
function checkOut(again = false, cleanUp?: () => void): void {
  const fail = (lines: readonly string[]): never => { cleanUp?.(); return failNow(lines); };
  if (path.parse(out).root === out) fail([`--out ${out}: not the root of a drive`]);
  let st: fs.Stats | null = null;
  try { st = fs.lstatSync(out); } catch { /* not there yet */ }
  if (st?.isSymbolicLink()) fail([`--out ${out} is a symbolic link: replacing it would put a folder where the link is. Give the folder it points to (${fs.realpathSync(out)})`]);
  if (st && !st.isDirectory()) fail([`--out ${out} is a file, not a folder`]);
  if (st) {
    const entries = listAll(out);
    if (entries.length && !onlyOsFiles(entries)) {
      let manifest: string | null = null;
      try { manifest = fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'); } catch { /* none */ }
      const before = writtenBefore(manifest);
      if (!before) fail([`--out ${out} is not empty and was not written by svg-diagram site (no manifest.json of it): give an empty or new folder`]);
      const added = strangers(entries, (before as {files: string[]}).files);
      if (added.length) fail([`--out ${out} has files svg-diagram site did not write, which replacing it would delete: ${added.slice(0, 10).join(', ')}${added.length > 10 ? ` and ${added.length - 10} more` : ''}`,
        '  move them out, or have each one copied in at every run with a site.json "extra": {"CNAME": "site-files/CNAME"}']);
    }
  }
  if (again) return;
  // what an earlier run left when it stopped half-way
  let left: string[] = [];
  try { left = fs.readdirSync(parent).filter(n => n.startsWith(tmpPrefix) || n.startsWith(oldPrefix)); } catch { /* the parent is made below */ }
  for (const n of left) console.error(n.startsWith(oldPrefix)
    ? `⚠ ${path.join(parent, n)} is the site before an earlier run that stopped half-way${st ? '' : `: to get it back, rename it to ${out}`}; delete it when it is not needed`
    : `⚠ ${path.join(parent, n)} is what an earlier run left half-written: delete it`);
}
if (siteOut) checkOut();
let cache: SiteCache | null = null, cacheOff = noCache ? '--no-cache' : '';
if (cacheSite) {
  const opened = openSiteCache(path.dirname(cacheSite));
  if (opened.ok) cache = opened.cache;
  else if ('usage' in opened) usage(opened.usage);
  else { console.error(`⚠ ${opened.warning}`); cacheOff = 'the cache cannot be used'; }
}

// --- drawing, one deck after another (D11: a project's settings are the whole process's) --------------------------------------------
const reads = new Set<string>();
recordResolved(url => { if (url.startsWith('file:')) reads.add(fileURLToPath(url)); });
recordImageReads(f => reads.add(path.resolve(f)));
interface Drawn {deck: SiteDeck; slug: string; title: string; slides: RenderedSlide[]; /** ADR 0134: the indexes of the placeholders. */ failed: Set<number>; /** The project's fonts: the emoji left as text are drawn with them in the PNGs. */ fonts: ReturnType<typeof loadConfig>['fonts']}
const drawn: Drawn[] = [], errors: string[] = [], placeholders: string[] = [];
let chromium = false, slideCount = 0, drawnCount = 0, reusedCount = 0;
/** ADR 0140 D4: the last line on stdout: every deck's slides, the time from the start of the process (stage 1a: no cache yet, so all drawn). */
const summary = (): void => {
  const rel = cache && path.relative(process.cwd(), cache.dir), where = cache ? ` from the cache (${rel && !rel.startsWith('..') ? rel : cache.dir})` : ` (cache off: ${chromium && !cacheOff ? 'Chromium measuring' : cacheOff})`;
  console.log(`✓ ${slideCount} slides: ${drawnCount} drawn, ${reusedCount} reused${where}, ${(performance.now() / 1000).toFixed(1)} s`);
};
const fontHashes = new Map<string, string>();
/** The content of the fonts the slides are outlined with (ADR 0140 D1: in the key), hashed once a run. */
const fontsHash = (files: readonly string[]): string => {
  const id = files.join('\0');
  if (!fontHashes.has(id)) { const h = createHash('sha256'); for (const f of files) h.update(f).update('\0').update(fs.readFileSync(f)).update('\0'); fontHashes.set(id, h.digest('hex')); }
  return fontHashes.get(id) as string;
};
for (const [i, d] of plan.decks.entries()) {
  const dir = path.dirname(d.deck), slug = slugs[i] as string, rel = path.relative(process.cwd(), d.deck), shown = rel && !rel.startsWith('..') ? rel : d.deck;
  reads.add(d.deck);
  for (let p = dir; ; p = path.dirname(p)) { const c = path.join(p, '.svg-diagram.json'); if (fs.existsSync(c)) reads.add(c); if (path.dirname(p) === p) break; }
  let cfg: ReturnType<typeof loadConfig>;
  try { cfg = loadConfig(dir); } catch (e) { errors.push(`${shown}: ${e instanceof Error ? e.message : String(e)}`); continue; }
  const fonts = outlineFontCheck(cfg.fonts);
  if (!fonts.ok) { errors.push(`${shown}: the slides are drawn with the text outlined, from the font files, and these are missing: ${fonts.missing.join(', ')} (name them in .svg-diagram.json "fonts", relative to it)`); continue; }
  for (const f of fonts.files) reads.add(path.resolve(dir, f));
  configureMeasure(cfg);
  const byChromium = currentMeasure().backend === 'chromium'; // ADR 0140 D1: a browser's version is in no key, so nothing is kept
  if (byChromium) chromium = true;
  const fontFiles = fonts.files.map(f => path.resolve(dir, f)), fontKey = cache && !byChromium ? fontsHash(fontFiles) : '';
  // ADR 0134: with --keep-going, each slide a problem is about is replaced by a placeholder and the deck read and drawn again, until it is
  // drawn or a problem is about no single slide (or about a placeholder: the deck is left out)
  const failed = new Map<number, string>(), bare = new Set<number>(), said: string[] = [], folders = [os.homedir(), process.cwd(), dir, os.tmpdir()];
  const t0 = Date.now();
  // ADR 0140 D4: a slide drawn in any round counts once as drawn; reused, only what the last round took from the cache and no round drew
  const drawnHere = new Set<number>();
  let reusedHere = new Set<number>();
  let json: unknown, got: Awaited<ReturnType<typeof loadDeckSelective>>, r: Awaited<ReturnType<typeof renderDeck>> | null = null, problems: string[] = [];
  for (;;) {
    got = await loadDeckSelective(d.deck, failed.size ? withPlaceholders(json, failed, folders, bare) : undefined);
    if (got.ok) {
      for (const f of got.loaded.files) reads.add(f);
      for (const f of got.loaded.sources.values()) reads.add(f);
      const store = cache && !byChromium ? cache.storeFor(got.loaded, dir, fontKey, new Set(failed.keys()), new Set(fontFiles), reads) : undefined;
      try { r = await renderDeck(got.loaded, cfg, store ? {store} : {}); } catch (e) { r = null; problems = [`${shown}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`]; break; }
      const reusedNow = new Set(r.reused);
      for (const k of r.slides.keys()) if (!reusedNow.has(k)) drawnHere.add(k);
      reusedHere = reusedNow;
      if (!r.errors.length && !r.slides.some(s => s === null)) break;
      problems = r.errors.map(e => `${shown}: ${e}`);
    } else problems = got.errors;
    const more = keepGoing ? failedSlides(got.ok ? r?.errors ?? [] : got.errors, got.ok ? headsOf(got.loaded) : new Map()) : null;
    // a placeholder that fails again is tried once more without the fields it kept (one of them may be what is wrong)
    const again = more ? [...more.keys()].filter(k => failed.has(k)) : [];
    if (!more || !more.size || again.some(k => bare.has(k))) { r = null; break; }
    for (const k of again) bare.add(k);
    if (!failed.size) { try { json = JSON.parse(fs.readFileSync(d.deck, 'utf8')); } catch { r = null; break; } }
    for (const [k, e] of more) if (!failed.has(k)) failed.set(k, e);
    said.push(...problems);
  }
  if (got.ok) slideCount += got.loaded.deck.slides.length;
  drawnCount += drawnHere.size;
  reusedCount += [...reusedHere].filter(k => !drawnHere.has(k)).length;
  if (!r) { errors.push(...new Set([...said, ...problems])); continue; }
  for (const e of new Set(said)) console.error(e.startsWith('✗') ? e : `✗ ${e}`);
  for (const k of [...failed.keys()].sort((a, b) => a - b)) placeholders.push(`${slug}/ slide ${k + 1}`);
  for (const w of r.warnings) console.error(`⚠ ${shown}: ${w}`);
  const slides = r.slides as RenderedSlide[];
  const title = d.title || r.title || slides.find((_s, k) => !failed.has(k))?.title || path.basename(d.deck, '.json'); // a placeholder's title is no deck's
  drawn.push({deck: d, slug, title, slides, failed: new Set(failed.keys()), fonts: cfg.fonts});
  console.log(`✓ ${slug}/: ${slides.length} slides (${Date.now() - t0} ms)  ${shown}`);
}
recordResolved(null);
recordImageReads(null);
await closeMeasurer();
if (chromium) console.error('⚠ a project measures text with Chromium: the result depends on its version, and the outlines come from the font files');
// ADR 0134 D4: a deck that cannot be drawn even with placeholders writes nothing, with --keep-going too (leaving it out would delete it from the site)
beforeFail = summary;
if (errors.length) fail([...errors, keepGoing ? 'nothing was written (a problem above is about a deck as a whole, not one slide: --keep-going cannot replace it)' : 'nothing was written (the site is written only when every slide is drawn; --keep-going writes the rest)']);
/** ADR 0134: the placeholders, said last; the exit code is 1 when there is any. */
const keptGoing = (): number => {
  if (placeholders.length) console.error(`✗ ${placeholders.length} slide(s) could not be drawn and are placeholders: ${placeholders.join(', ')}`);
  return placeholders.length ? 1 : 0;
};

// nothing read may be inside DIR: replacing DIR would delete it (D10)
const used = [...reads, ...(siteFile ? [siteFile] : []), ...plan.extra.map(x => x.from)];
if (siteOut) {
  const inside = used.filter(f => isInside(real(f), real(siteOut)));
  if (inside.length) fail([`--out ${siteOut} holds files the site is made from, which replacing it would delete: ${[...new Set(inside)].slice(0, 5).join(', ')}: write the site elsewhere`]);
}
// --png removes only the numbered PNGs of each deck's folder: only a file read from among those is in the way
const numbered = (f: string): boolean => pngOut !== null && drawn.some(d => isInside(real(f), real(path.join(pngOut, d.slug)))) && /^\d{3,}\.png$/.test(path.basename(f));
const clash = used.filter(numbered);
if (clash.length) fail([`--png ${pngOut} would replace files the slides are made from: ${[...new Set(clash)].slice(0, 5).join(', ')}: put the PNGs elsewhere`]);

// --- the slides as PNGs (ADR 0100): PNGDIR/<slug>/001.png, ... in the order of the deck, drawn in this one process -------------------
if (pngOut) {
  const t0 = Date.now(), problems: string[] = [];
  let n = 0;
  for (const d of drawn) {
    const dir = path.join(pngOut, d.slug), width = Math.max(3, String(d.slides.length).length);
    // every slide is drawn first; only then do the numbered PNGs of an earlier run go (a deck that got shorter leaves none behind,
    // nothing else in the folder is touched), so a failed run leaves the earlier PNGs as they were
    const pngs: Uint8Array[] = [];
    for (const [k, s] of d.slides.entries()) {
      try { pngs.push((await rasterize(s.svg, {scale: pngScale, png: true, engine: 'resvg', ...(d.fonts ? {fonts: d.fonts} : {})})).png as Uint8Array); }
      catch (e) { problems.push(`${d.slug} slide ${k + 1}: ${e instanceof Error ? e.message : String(e)}`); }
      await new Promise(r => setImmediate(r)); // ADR 0140 D3: resvg's native memory is freed only from the event loop
    }
    if (pngs.length !== d.slides.length) continue;
    try {
      fs.mkdirSync(dir, {recursive: true});
      for (const f of fs.readdirSync(dir)) if (/^\d{3,}\.png$/.test(f)) fs.rmSync(path.join(dir, f));
      for (const [k, png] of pngs.entries()) { fs.writeFileSync(path.join(dir, `${String(k + 1).padStart(width, '0')}.png`), png); n++; }
    } catch (e) { fail([`cannot write the PNGs to ${dir}: ${e instanceof Error ? e.message : String(e)}`]); }
  }
  if (problems.length) fail([...problems, `the PNGs of the decks drawn whole are in ${pngOut}; the others were left as they were`]);
  console.log(`✓ ${pngOut}: ${n} PNGs at ${pngScale}x (${Date.now() - t0} ms)`);
  if (!siteOut) { cache?.finish(); summary(); process.exit(keptGoing()); }
}

// --- the files (D2) ---------------------------------------------------------------------------------------------------------------
const hash = (s: string | Buffer): string => createHash('sha256').update(s).digest('hex').slice(0, 16);
const files = new Map<string, string | Buffer>();
const js = `assets/present.${hash(PRESENT_JS)}.js`, css = `assets/present.${hash(PRESENT_CSS)}.css`, siteCss = `assets/site.${hash(SITE_CSS)}.css`;
files.set(js, PRESENT_JS); files.set(css, PRESENT_CSS); files.set(siteCss, SITE_CSS);
const deckAssets = {js: `../${js}`, css: `../${css}`, csp: PAGE_CSP_META};
const viewerCfg: PageConfig = {role: 'viewer', transport: 'static', events: '', slides: 'slides.json', print: 'print.html'};
const manifestDecks: ManifestDeck[] = [];
// ADR 0124 D5: the videos and posters are copied, not read into memory: where each goes, and where it comes from
const copies = new Map<string, string>();
for (const d of drawn) {
  const urls = new Map(mediaFiles(d.slides).map(f => [f, mediaName(f, hashFile(f))]));
  for (const [f, name] of urls) copies.set(`${d.slug}/${name}`, f);
  const said = mediaReport([...urls.keys()].map(f => ({file: path.relative(process.cwd(), f), bytes: fs.statSync(f).size})));
  for (const l of said.lines) console.log(l);
  for (const w of said.warnings) console.error(`⚠ ${w}`);
  files.set(`${d.slug}/index.html`, viewerPage(d.title, viewerCfg, deckAssets));
  files.set(`${d.slug}/print.html`, printPage(d.title, d.slides.map(s => ({url: `s/${s.hash}.svg`, text: s.text})), deckAssets));
  files.set(`${d.slug}/slides.json`, slidesJson(d.title, d.slides.map((s, k) => ({...s, ...pageVideos(s.videos, f => urls.get(f) ?? ''), failed: d.failed.has(k)}))));
  for (const s of d.slides) files.set(`${d.slug}/s/${s.hash}.svg`, s.svg);
  manifestDecks.push({slug: d.slug, title: d.title, slides: d.slides.length, cover: `${d.slug}/s/${(d.slides[0] as RenderedSlide).hash}.svg`, ...(d.failed.size ? {failed: [...d.failed].sort((a, b) => a - b).map(k => k + 1)} : {})});
}
const siteTitle = plan.title || (drawn.length === 1 ? (drawn[0] as Drawn).title : 'スライド');
files.set('index.html', siteIndexPage(siteTitle, manifestDecks.map(m => ({href: `${m.slug}/`, title: m.title, slides: m.slides, cover: m.cover, failed: m.failed?.length})), {css: siteCss, csp: PAGE_CSP_META}));
files.set('_headers', headersFile());
for (const x of plan.extra) files.set(x.to, fs.readFileSync(x.from));
files.set('manifest.json', manifestJson(siteTitle, [...files.keys(), ...copies.keys(), 'manifest.json'], manifestDecks));

// --- written beside DIR, then put in its place (D10) -----------------------------------------------------------------------------
fs.mkdirSync(parent, {recursive: true});
const tmp = path.join(parent, `${tmpPrefix}${randomBytes(4).toString('hex')}`);
try {
  for (const [rel, body] of files) {
    const f = path.join(tmp, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), {recursive: true});
    fs.writeFileSync(f, body);
  }
  for (const [rel, from] of copies) {
    const f = path.join(tmp, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), {recursive: true});
    fs.copyFileSync(from, f);
    // named by its content when the slides were drawn: a copy that no longer matches would sit under another content's name
    if (hashFile(f).slice(0, 16) !== path.basename(rel).replace(/\..*$/, '')) throw new Error(`${from} changed while the site was written: run site again`);
  }
} catch (e) {
  fs.rmSync(tmp, {recursive: true, force: true});
  fail([`cannot write ${tmp}: ${e instanceof Error ? e.message : String(e)}`]);
}
checkOut(true, () => fs.rmSync(tmp, {recursive: true, force: true})); // again: someone may have added to DIR while the decks were drawn
const old = fs.existsSync(out) ? path.join(parent, `${oldPrefix}${randomBytes(4).toString('hex')}`) : null;
try {
  if (old) fs.renameSync(out, old);
} catch (e) {
  fs.rmSync(tmp, {recursive: true, force: true});
  fail([`cannot move ${out} aside (${e instanceof Error ? (e as NodeJS.ErrnoException).code ?? e.message : String(e)}): nothing was changed. Is it a mount point, or is its parent folder read-only?`]);
}
try {
  fs.renameSync(tmp, out);
} catch (e) {
  let back = '';
  if (old) { try { fs.renameSync(old, out); back = ' (the site before is back)'; } catch { back = ` (the site before is at ${old}: rename it to ${out})`; } }
  fs.rmSync(tmp, {recursive: true, force: true});
  fail([`cannot put the new site at ${out} (${e instanceof Error ? (e as NodeJS.ErrnoException).code ?? e.message : String(e)})${back}`]);
}
if (old) { try { fs.rmSync(old, {recursive: true, force: true}); } catch (e) { console.error(`⚠ the new site is in place, but the one before could not be deleted: ${old} (${e instanceof Error ? (e as NodeJS.ErrnoException).code ?? e.message : String(e)}); delete it yourself`); } }

// --- what was written (D11: the host's limits are the host's; the largest file and the count are told) ----------------------------------
let largest = {rel: '', size: 0};
for (const [rel, body] of files) { const n = Buffer.byteLength(body); if (n > largest.size) largest = {rel, size: n}; }
for (const [rel, from] of copies) { const n = fs.statSync(from).size; if (n > largest.size) largest = {rel, size: n}; }
const mib = (n: number) => `${(n / 1048576).toFixed(n < 1048576 ? 2 : 1)} MiB`;
console.log(`\n✓ ${out}: ${drawn.length} decks, ${files.size + copies.size} files (largest: ${largest.rel}, ${mib(largest.size)})`);
console.log('  deploy it, for example to Cloudflare (Workers static assets): npx wrangler deploy   (see docs/deck-site-deploy.md)');
cache?.finish();
summary();
process.exitCode = keptGoing();
