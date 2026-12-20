#!/usr/bin/env node
// svg-diagram overlay <in.svg> --text TEXT [--at top-right | X,Y] [--size N] [--weight 400|700] [--color #RRGGBB] [--margin N] [--out FILE.svg]
// A line of text added to an SVG made before (a breadcrumb, a page number, "draft"), outlined with the project's fonts as the slides' text
// is (ADR 0103), so it looks the same on a machine without the font. Without --out the SVG goes to stdout.
import fs from 'node:fs';
import path from 'node:path';
import {loadConfig} from './lib/config.ts';
import {outlineFontCheck, outlineFontFromFiles, textBox} from './lib/font-metrics.ts';
import {OVERLAY_PLACES, overlaySvg, type OverlayPlace} from './lib/overlay.ts';
import type {FontFamily} from './lib/types/core.ts';

const USAGE = `Usage: svg-diagram overlay <in.svg> --text TEXT [--at ${OVERLAY_PLACES.join('|')}|X,Y] [--size N] [--weight 400|700] [--color #RRGGBB] [--margin N] [--out FILE.svg]\n  default: --at top-right --size 13 --weight 400 --color #6B7280 --margin 16; without --out, the SVG goes to stdout`;
const args = process.argv.slice(2);
const usage = (m?: string): never => { console.error(m ? `✗ ${m}\n${USAGE}` : USAGE); process.exit(2); };
const VALUED = ['--text', '--at', '--size', '--weight', '--color', '--margin', '--out'];
// an option's value is the next argument whatever it looks like (--text "--draft", --at -10,-5); --name=value works too
const opts = new Map<string, string>(), files: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i] as string, eq = /^(--[a-z]+)=(.*)$/s.exec(a);
  if (eq && VALUED.includes(eq[1] as string)) { if (opts.has(eq[1] as string)) usage(`${eq[1]} is given twice`); opts.set(eq[1] as string, eq[2] as string); continue; }
  if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
  if (VALUED.includes(a)) {
    if (args[i + 1] === undefined) usage(`${a} needs a value`);
    if (opts.has(a)) usage(`${a} is given twice`);
    opts.set(a, args[++i] as string);
    continue;
  }
  if (a.startsWith('--')) usage(`unknown option ${a}`);
  files.push(a);
}
const value = (k: string): string | undefined => opts.get(k);
if (files.length !== 1 || !files[0]?.endsWith('.svg')) usage('overlay takes one .svg file');
const text = value('--text');
if (!text) usage('--text is needed: the line to add');
const atArg = value('--at') ?? 'top-right', xy = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(atArg);
if (!xy && !(OVERLAY_PLACES as readonly string[]).includes(atArg)) usage(`--at is one of ${OVERLAY_PLACES.join(', ')}, or X,Y (got ${atArg})`);
const at: OverlayPlace = xy ? {x: Number(xy[1]), y: Number(xy[2])} : atArg as OverlayPlace;
const num = (k: string, d: number, lo: number, hi: number): number => { const v = value(k) === undefined ? d : Number(value(k)); if (!(v >= lo && v <= hi)) usage(`${k} needs a number from ${lo} to ${hi} (got ${value(k)})`); return v; };
const size = num('--size', 13, 6, 200), margin = num('--margin', 16, 0, 1000), weight = num('--weight', 400, 400, 700);
if (weight !== 400 && weight !== 700) usage('--weight is 400 or 700');
const color = value('--color') ?? '#6B7280';
if (!/^#[0-9a-fA-F]{6}$/.test(color)) usage(`--color needs #RRGGBB (got ${color})`);

const input = path.resolve(files[0] as string);
let svg: string;
try { svg = fs.readFileSync(input, 'utf8'); } catch (e) { console.error(`✗ ${input}: ${e instanceof Error ? e.message : String(e)}`); process.exit(1); }
const cfg = loadConfig(path.dirname(input));
const fonts = outlineFontCheck(cfg.fonts);
if (!fonts.ok) { console.error(`✗ the text is outlined from the font files, and these are missing: ${fonts.missing.join(', ')} (name them in .svg-diagram.json "fonts")`); process.exit(1); }
const measure = (t: string, family: FontFamily, s: number, w: number) => textBox(t, family, s, w, cfg.fonts);
let out: ReturnType<typeof overlaySvg>;
try { out = overlaySvg(svg, {text: text as string, at, size, weight: weight as 400 | 700, color, margin}, outlineFontFromFiles(cfg.fonts), measure); }
catch (e) { console.error(`✗ ${input}: ${e instanceof Error ? e.message : String(e)}`); process.exit(1); }
for (const m of out.missing) console.error(`✗ no font has a glyph for 「${m.char}」 (in 「${m.text}」): name a font that has it in .svg-diagram.json "fonts"`);
if (out.missing.length) process.exit(1);
const dest = value('--out');
if (dest) { fs.writeFileSync(path.resolve(dest), out.svg); console.error(`wrote ${dest}`); } else process.stdout.write(out.svg);
