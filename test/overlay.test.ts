// ADR 0103: `svg-diagram overlay`: a line of text added to an SVG made before, outlined with the project's fonts. Where it goes (overlayPlace,
// userSpace), that it is outlined and on top, that a second overlay does not reuse the first's glyph ids, and the command.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {OVERLAY_PLACES, overlayPlace, overlaySvg, userSpace} from '../lib/overlay.ts';
import {outlineFontFromFiles, textBox} from '../lib/font-metrics.ts';
import type {FontFamily} from '../lib/types/core.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#fff"/></svg>';
const measure = (t: string, f: FontFamily, s: number, w: number) => textBox(t, f, s, w, JA_FONTS);

test('userSpace: the viewBox, else width and height; overlayPlace: corners and edges margin in, or X,Y as the top left', () => {
  assert.deepEqual(userSpace('<svg viewBox="10 20 300 200" width="600">'), {x: 10, y: 20, w: 300, h: 200});
  assert.deepEqual(userSpace('<svg width="300px" height="200">'), {x: 0, y: 0, w: 300, h: 200});
  assert.equal(userSpace('<svg>'), null);
  assert.deepEqual(userSpace(`<!-- <svg width="1" height="1"> --><svg aria-label="a > b" viewBox = '0 0 1e2 50' width="300">`), {x: 0, y: 0, w: 100, h: 50});
  assert.throws(() => userSpace('<svg viewBox="0 0 x 50">'), /cannot be read/);
  const space = {x: 0, y: 0, w: 1000, h: 500}, box = {w: 100, ascent: 10, descent: 3};
  assert.deepEqual(OVERLAY_PLACES.map(at => overlayPlace(space, box, at, 16)), [
    {x: 16, y: 26}, {x: 450, y: 26}, {x: 884, y: 26}, {x: 16, y: 481}, {x: 450, y: 481}, {x: 884, y: 481},
  ]);
  assert.deepEqual(overlayPlace({x: 10, y: 20, w: 1, h: 1}, box, {x: 5, y: 5}, 16), {x: 15, y: 35});
});

test('overlaySvg: the line is outlined, added last, ends margin from the right; a second one gets glyph ids of its own', () => {
  const font = outlineFontFromFiles(JA_FONTS);
  const t = {text: '第 4 部 › コマ 6', at: 'top-right' as const, size: 13, weight: 400 as const, color: '#6B7280', margin: 16};
  const one = overlaySvg(BASE, t, font, measure);
  assert.deepEqual(one.missing, []);
  assert.doesNotMatch(one.svg, /<text\b/);
  assert.match(one.svg, /<g data-overlay="1">[\s\S]*<\/g><\/svg>$/);
  const x = Number(new RegExp(`aria-label="${t.text}"><use href="[^"]+" transform="translate\\(([\\d.]+) `).exec(one.svg)?.[1]);
  assert.ok(Math.abs(x - (1280 - 16 - measure(t.text, 'sans', 13, 400).w)) < 0.02, String(x));
  const two = overlaySvg(one.svg, {...t, at: 'bottom-left'}, font, measure).svg;
  const ids = [...two.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'no id twice');
  assert.throws(() => overlaySvg('<svg xmlns="http://www.w3.org/2000/svg"></svg>', t, font, measure), /no viewBox/);
  assert.throws(() => overlaySvg(BASE, {...t, text: ' a'}, font, measure), /one line/);
  assert.throws(() => overlaySvg(BASE, {...t, text: 'a\nb'}, font, measure), /one line/);
});

test('the command: writes --out (or stdout); refuses a bad --at, --color or --weight', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'overlay-'));
  try {
    fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
    fs.writeFileSync(path.join(dir, 'in.svg'), BASE);
    const run = (...a: string[]) => spawnSync(process.execPath, [path.join(ROOT, 'overlay-diagram.ts'), ...a], {cwd: dir, encoding: 'utf8', timeout: 60_000});
    const r = run('in.svg', '--text', '下書き', '--at', 'bottom', '--out', 'out.svg');
    assert.equal(r.status, 0, r.stderr);
    assert.match(fs.readFileSync(path.join(dir, 'out.svg'), 'utf8'), /aria-label="下書き"/);
    assert.match(run('in.svg', '--text', 'x', '--at', '10,20').stdout, /^<svg[\s\S]*data-overlay="1"/);
    for (const bad of [['--at', 'middle'], ['--color', 'red'], ['--weight', '500']]) assert.equal(run('in.svg', '--text', 'x', ...bad).status, 2, bad.join(' '));
    assert.equal(run('in.svg').status, 2, '--text is needed');
    assert.match(run('in.svg', '--text', '--draft', '--at', '-0,-0').stdout, /aria-label="--draft"/, 'a value that starts with - is the value');
    assert.match(run('in.svg', '--text=-h').stdout, /aria-label="-h"/);
    assert.equal(run('in.svg', '--text', 'a', '--text', 'b').status, 2, 'twice');
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
