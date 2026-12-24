// ADR 0100: `svg-diagram site --png PNGDIR [--scale N]`: every slide of every deck as a PNG, numbered in the deck's order, in the same run
// as the site (or alone, without --out); the numbered PNGs of an earlier run go, nothing else in PNGDIR is touched; a PNGDIR inside the
// site's folder is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {JA_FONTS} from './helpers/text-engine.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'site-png-'));
test.after(() => fs.rmSync(proj, {recursive: true, force: true}));
const write = (rel: string, v: unknown) => { const f = path.join(proj, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
write('talk/.svg-diagram.json', {measure: 'font', fonts: JA_FONTS});
const deck = write('talk/deck.json', {slides: [{layout: 'cover', title: '表紙'}, {title: '二枚目', lead: 'リード'}, {title: '三枚目'}]});
const run = (...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, 'site-diagram.ts'), ...args], {cwd: proj, encoding: 'utf8', timeout: 120_000});
const pngSize = (f: string): [number, number] => { const b = fs.readFileSync(f); assert.equal(b.subarray(1, 4).toString(), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('--png with --out: the site, and each slide as PNGDIR/<slug>/001.png ... at 2x by default', () => {
  const out = path.join(proj, 'site'), png = path.join(proj, 'png');
  const r = run(deck, '--out', out, '--png', png);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /3 PNGs at 2x/);
  assert.deepEqual(fs.readdirSync(path.join(png, 'talk')).sort(), ['001.png', '002.png', '003.png']);
  assert.deepEqual(pngSize(path.join(png, 'talk', '001.png')), [2560, 1440]);
  assert.ok(fs.existsSync(path.join(out, 'manifest.json')));
  assert.ok(!(JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')) as {files: string[]}).files.some(f => f.endsWith('.png')), 'the PNGs are not in the site');
});

test('--png alone: only the PNGs; --scale; an earlier run\'s numbered PNGs go, other files stay', () => {
  const png = path.join(proj, 'only');
  write('only/talk/009.png', 'old');
  write('only/talk/keep.txt', 'mine');
  const r = run(deck, '--png', png, '--scale', '1');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fs.readdirSync(path.join(png, 'talk')).sort(), ['001.png', '002.png', '003.png', 'keep.txt']);
  assert.match(r.stdout, /PNGs at 1x .*\n✓ 3 slides: \d drawn, \d reused from the cache \(\.svg-diagram-cache\/site\), \d+\.\d s\n$/, 'ADR 0140 D4: the last line after the PNGs');
  assert.deepEqual(pngSize(path.join(png, 'talk', '002.png')), [1280, 720]);
  assert.ok(!fs.existsSync(path.join(png, 'manifest.json')), 'no site is written');
});

test('mistakes: a PNGDIR inside the site, --scale without --png, a bad scale, neither --out nor --png', () => {
  const bad = (args: string[], re: RegExp) => { const r = run(...args); assert.equal(r.status, 2, r.stdout); assert.match(r.stderr, re); };
  bad([deck, '--out', 'site2', '--png', 'site2/png'], /is inside --out/);
  bad([deck, '--out', 'site2', '--scale', '2'], /--scale is for --png/);
  bad([deck, '--png', 'p', '--scale', '0'], /--scale needs a number from 0.25 to 4/);
  bad([deck], /--out DIR is needed/);
});
