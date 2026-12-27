// A text engine as a Worker builds one (the core's harfbuzzTextEngine over Noto Sans JP and Liberation Mono), for the tests of the edge entries.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {harfbuzz, resolveFontFile} from '../../lib/font-metrics.ts';
import type {FontSpecs} from '../../lib/types/project.ts';
import type {TextEngine} from '../../lib/spec-edge.ts';
import {harfbuzzTextEngine, type FontData} from '../../lib/text-engine-hb.ts';

// The Japanese font a Worker bundles is Noto Sans JP, and the tests of what it lacks (Hangul, U+0104 `Ą`) are written for it. A machine
// without it would measure with the stack's sans-serif, a Latin font with no Japanese glyphs: so the engine and the Node path it is
// compared with both take Noto Sans JP (from SVG_DIAGRAM_JA_FONTS, or fontconfig), else the font fontconfig picks for Japanese.
const jaFile = (weight: number): string | undefined => {
  for (const pattern of [`Noto Sans JP:weight=${weight === 700 ? 200 : 80}`, `sans-serif:lang=ja:weight=${weight === 700 ? 200 : 80}`]) {
    const [file, index, family] = execFileSync('fc-match', ['-f', '%{file}\t%{index}\t%{family}', pattern], {encoding: 'utf8'}).split('\t');
    if (file && (pattern.startsWith('sans-serif') || family?.split(',').some(f => f.trim() === 'Noto Sans JP'))) return `${file}#${Number(index) & 0xffff}`;
  }
  return undefined;
};
// CI keeps the files out of fontconfig (the browser comparisons need its fonts as they are) and names their directory here
const dir = process.env['SVG_DIAGRAM_JA_FONTS'];
const regular = dir ? `${dir}/NotoSansJP-Regular.otf` : jaFile(400), bold = dir ? `${dir}/NotoSansJP-Bold.otf` : jaFile(700);
// The monospaced font a Worker bundles is Liberation Mono 2.1.5 (ADR 0139 D6): CI pins the upstream files and names their directory here;
// elsewhere both sides take the font the Node path measures monospaced text with on this machine
const monoDir = process.env['SVG_DIAGRAM_MONO_FONTS'];
/** The font files `realEngine` draws with, for `renderSpec(..., {config: {measure: 'font', fonts: JA_FONTS}})`. */
export const JA_FONTS: FontSpecs = {
  ...regular && bold ? {sans: {regular, bold}} : {},
  ...monoDir ? {mono: {regular: `${monoDir}/LiberationMono-Regular.ttf`, bold: `${monoDir}/LiberationMono-Bold.ttf`}} : {},
};
/** Whether the monospaced font is the pinned Liberation Mono (the tests of its numbers run only then). */
export const PINNED_MONO = !!monoDir;

export function realEngine(): TextEngine {
  const read = (family: 'sans' | 'mono', weight: number, required: boolean): FontData | undefined => {
    const r = resolveFontFile(family, weight, JA_FONTS);
    if (!r) { assert.ok(!required, 'a Japanese font must be installed for this test'); return undefined; }
    const b = fs.readFileSync(r.file);
    return {data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, index: r.index};
  };
  const sans = {regular: read('sans', 400, true) as FontData, bold: read('sans', 700, true) as FontData};
  const regularMono = read('mono', 400, false), boldMono = read('mono', 700, false);
  return harfbuzzTextEngine(harfbuzz(), {sans, ...regularMono && boldMono ? {mono: {regular: regularMono, bold: boldMono}} : {}});
}
