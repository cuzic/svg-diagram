#!/usr/bin/env node
// svg-diagram annotate <config.json> [--out FILE.svg] [--png FILE.png] [--scale N]
// A screenshot with its marks, notes and labels, from a JSON file instead of a .ts source (ADR 0101). The JSON holds image()'s own options
// (lib/image.ts: marks, labels, notes, crop, zooms, units, ...) and `image`, the picture's path: it is written as a small diagram source and
// drawn by `build`, so the checks, the placing of the notes and the PNG are the ones a .ts source gets.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {annotateSource, parseAnnotate, withConfigSource} from './lib/annotate.ts';

const USAGE = 'Usage: svg-diagram annotate <config.json> [--out FILE.svg] [--png FILE.png] [--scale N]\n  config.json: {"image": "shot.png", "alt": "…", "marks": [{"rect": [x, y, w, h], "note": "…"}], ...} — the options of image(), paths relative to config.json\n  default out: <config>.svg beside config.json';
const args = process.argv.slice(2);
const usage = (m?: string): never => { console.error(m ? `✗ ${m}\n${USAGE}` : USAGE); process.exit(2); };
const VALUED = ['--out', '--png', '--scale'];
for (const [i, a] of args.entries()) {
  if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
  if (a.startsWith('--') && !VALUED.includes(a)) usage(`unknown option ${a}`);
  if (VALUED.includes(a) && (args[i + 1] === undefined || args[i + 1]?.startsWith('--'))) usage(`${a} needs a value`);
}
const value = (n: string): string | undefined => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; };
const files = args.filter((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1] ?? ''));
if (files.length !== 1 || !files[0]?.endsWith('.json')) usage('annotate takes one config .json file');
const configFile = path.resolve(files[0] as string), dir = path.dirname(configFile), base = path.basename(configFile, '.json');
if (value('--scale') !== undefined && value('--png') === undefined) usage('--scale is the PNG scale: use it with --png FILE.png');
const out = path.resolve(value('--out') ?? path.join(dir, `${base}.svg`)), png = value('--png') === undefined ? null : path.resolve(value('--png') as string);
if (!out.endsWith('.svg')) usage(`--out names an .svg file (got ${out})`);
if (png && !png.endsWith('.png')) usage(`--png names a .png file (got ${png})`);

let raw: unknown;
try { raw = JSON.parse(fs.readFileSync(configFile, 'utf8')); } catch (e) { console.error(`✗ ${configFile}: ${e instanceof Error ? e.message : String(e)}`); process.exit(1); }
const parsed = parseAnnotate(raw, dir);
if (!parsed.ok) { for (const e of parsed.errors) console.error(`✗ ${path.basename(configFile)}: ${e}`); process.exit(1); }

// the source goes in a folder of its own inside the config's folder, so the project's .svg-diagram.json (fonts, theme) is found as for a source there
const work = fs.mkdtempSync(path.join(dir, '.svg-diagram-annotate-'));
const source = path.join(work, `${base}.ts`);
let status = 1;
try {
  fs.writeFileSync(source, annotateSource(parsed.config));
  const root = import.meta.dirname, ext = import.meta.url.endsWith('.js') ? 'js' : 'ts';
  const build = [path.join(root, `build-diagram.${ext}`), source, '--out', out, ...(png ? ['--png', work, ...(value('--scale') ? ['--scale', value('--scale') as string] : [])] : [])];
  const r = spawnSync(process.execPath, build, {stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', cwd: process.cwd()});
  // the messages name the source only as the config: it is the file the writer has
  const said = (t: string) => t.split(source).join(configFile).replace(new RegExp(`${configFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\d+:\\d+`, 'g'), configFile).split(work + path.sep).join('');
  // build's line for the PNG names the one in the work folder, which goes: the line for the PNG copied out follows below
  process.stdout.write(said((r.stdout ?? '').split('\n').filter(l => !(l.includes(work) && /\.png\b/.test(l))).join('\n')));
  process.stderr.write(said(r.stderr ?? ''));
  status = r.status ?? 1;
  if (status === 0) {
    const sha = createHash('sha256').update(fs.readFileSync(configFile)).digest('hex');
    fs.writeFileSync(out, withConfigSource(fs.readFileSync(out, 'utf8'), path.relative(process.cwd(), configFile).split(path.sep).join('/'), sha));
  }
  if (status === 0 && png) {
    fs.mkdirSync(path.dirname(png), {recursive: true});
    fs.copyFileSync(path.join(work, `${path.parse(out).name}.png`), png);
    console.log(`wrote ${path.relative(process.cwd(), png) || png}`);
  }
} finally {
  fs.rmSync(work, {recursive: true, force: true});
}
process.exit(status);
