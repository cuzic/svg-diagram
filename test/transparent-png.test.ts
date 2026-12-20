// ADR 0121 D3 (U1): a transparent figure gets a transparent PNG from `build --png` and `preview --transparent`; plain `preview`
// paints it with the page colour it assumes (data-assumed-bg) and says so; a figure with its own background stays opaque white.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {assumedBackground, rasterize} from '../lib/raster.ts';
import {DARK_PALETTE} from '../lib/tokens.ts';
import {svgToPng} from '../lib/png.ts';
import {closeMeasurer} from '../lib/measure.ts';

test.after(() => closeMeasurer());
const ROOT = path.resolve(import.meta.dirname, '..');

/** The RGBA of pixel (x, y) of an 8-bit RGBA, non-interlaced PNG (what resvg and Chromium write). */
function pngPixel(png: Buffer, x: number, y: number): number[] {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  assert.equal(png[24], 8); assert.equal(png[25], 6, 'RGBA');
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length;) {
    const len = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * 4, out = Buffer.alloc(stride * h);
  for (let r = 0; r < h; r++) {
    const f = raw[r * (stride + 1)]!;
    for (let i = 0; i < stride; i++) {
      const v = raw[r * (stride + 1) + 1 + i]!, a = i >= 4 ? out[r * stride + i - 4]! : 0, b = r ? out[(r - 1) * stride + i]! : 0, c = i >= 4 && r ? out[(r - 1) * stride + i - 4]! : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]!;
      out[r * stride + i] = (v + pred) & 0xff;
    }
  }
  return [...out.subarray(y * stride + x * 4, y * stride + x * 4 + 4)];
}
const pngHeight = (png: Buffer) => png.readUInt32BE(20);
const hex = (rgba: number[]) => `#${rgba.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')}`;

const SQUARE = (attrs: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"${attrs}><rect x="5" y="5" width="10" height="10" fill="#1f5fa8"/></svg>`;

test('rasterize: white by default, `background` paints that colour, `transparent` leaves alpha 0 where nothing is drawn', async () => {
  const at = (r: {width: number; rgba: Buffer}, x: number, y: number) => [...r.rgba.subarray((y * r.width + x) * 4, (y * r.width + x) * 4 + 4)];
  const svg = SQUARE('');
  assert.deepEqual(at(await rasterize(svg), 0, 0), [255, 255, 255, 255]);
  assert.deepEqual(at(await rasterize(svg, {background: '#1b1a17'}), 0, 0), [0x1b, 0x1a, 0x17, 255]);
  const clear = await rasterize(svg, {transparent: true, png: true});
  assert.equal(at(clear, 0, 0)[3], 0);
  assert.deepEqual(at(clear, 10, 10), [0x1f, 0x5f, 0xa8, 255], 'the figure itself is drawn as before');
  assert.equal(pngPixel(clear.png!, 0, 0)[3], 0, 'the PNG keeps the alpha');
  // svgToPng is not changed (ADR 0121 D3): an untyped caller's `transparent` is not passed on
  assert.deepEqual(pngPixel((await svgToPng(svg, {transparent: true} as never)).png, 0, 0), [255, 255, 255, 255]);
});

test('rasterize: the browser engine paints the same way', async t => {
  let clear;
  try { clear = await rasterize(SQUARE(''), {engine: 'chromium', transparent: true}); } catch (e) { return t.skip(`no browser: ${(e as Error).message.split('\n')[0]}`); }
  assert.equal(clear.rgba[3], 0);
  assert.deepEqual([...(await rasterize(SQUARE(''), {engine: 'chromium', background: '#1b1a17'})).rgba.subarray(0, 4)], [0x1b, 0x1a, 0x17, 255]);
  assert.deepEqual([...(await rasterize(SQUARE(''), {engine: 'chromium'})).rgba.subarray(0, 4)], [255, 255, 255, 255]);
});

test('assumedBackground: only the root\'s #rrggbb data-assumed-bg', () => {
  assert.equal(assumedBackground(SQUARE(' data-assumed-bg="#1B1A17"')), '#1B1A17');
  assert.equal(assumedBackground(SQUARE('')), undefined);
  assert.equal(assumedBackground(SQUARE(' data-assumed-bg="red"')), undefined);
  assert.equal(assumedBackground(`<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><svg data-assumed-bg="#000000"/></svg>`), undefined, 'a nested <svg> is not the figure');
});

test('CLI: build --png and preview follow the figure; plain preview paints the assumed colour and says how to keep it transparent', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transparent-png-'));
  const dsl = JSON.stringify(path.join(ROOT, 'lib/dsl.ts'));
  fs.writeFileSync(path.join(dir, 'clear.ts'), `import {diagram, box} from ${dsl};\nexport default () => diagram({theme: 'blue', appearance: 'dark', transparent: true}).add(box({title: '受付'}));\n`);
  fs.writeFileSync(path.join(dir, 'solid.ts'), `import {diagram, box} from ${dsl};\nexport default () => diagram({theme: 'blue'}).add(box({title: '受付'}));\n`);
  const run = (script: string, ...a: string[]) => spawnSync(process.execPath, [path.join(ROOT, script), ...a], {cwd: dir, encoding: 'utf8'});
  const corner = (name: string) => pngPixel(fs.readFileSync(path.join(dir, name)), 0, 0);
  try {
    const b = run('build-diagram.ts', 'clear.ts', 'solid.ts', '--out-dir', 'svg', '--png', 'png', '--scale', '1', '--no-lint');
    assert.equal(b.status, 0, b.stdout + b.stderr);
    assert.equal(corner('png/clear.png')[3], 0, 'a transparent figure: transparent PNG');
    assert.deepEqual(corner('png/solid.png'), [255, 255, 255, 255], 'a figure with a background: opaque white');

    const plain = run('preview-svg.ts', 'svg/clear.svg', 'p.png', '1');
    assert.equal(plain.status, 0, plain.stdout + plain.stderr);
    assert.deepEqual(corner('p.png'), [...[1, 3, 5].map(i => parseInt(DARK_PALETTE.bg.slice(i, i + 2), 16)), 255]);
    assert.match(plain.stdout, new RegExp(`wrote p\\.png \\(\\d+x\\d+\\) \\(背景は ${DARK_PALETTE.bg} で塗った。透明のまま書くなら --transparent\\)`));

    const clear = run('preview-svg.ts', 'svg/clear.svg', 't.png', '1', '--transparent');
    assert.equal(clear.status, 0, clear.stdout + clear.stderr);
    assert.equal(corner('t.png')[3], 0);
    assert.doesNotMatch(clear.stdout, /背景は/);

    assert.equal(run('preview-svg.ts', 'svg/clear.svg', 'g.png', '1', '--gray').status, 0);
    const g = corner('g.png');
    assert.deepEqual(g, [0x1a, 0x1a, 0x1a, 255], `the assumed colour ${DARK_PALETTE.bg} is drawn as its grey: ${hex(g)}`);

    // an out-of-date SVG: the red band on top, the page colour under the rest, and both notes on the line
    fs.writeFileSync(path.join(dir, 'clear.ts'), fs.readFileSync(path.join(dir, 'clear.ts'), 'utf8') + '// edited\n');
    const stale = run('preview-svg.ts', 'svg/clear.svg', 'o.png', '1');
    assert.equal(stale.status, 0, stale.stdout + stale.stderr);
    assert.match(stale.stdout, /\(古い: [^)]*\) \(背景は #[0-9a-f]{6} で塗った/);
    const o = fs.readFileSync(path.join(dir, 'o.png'));
    assert.deepEqual(pngPixel(o, 0, 2), [0xc0, 0x39, 0x2b, 255], 'the band');
    assert.deepEqual(pngPixel(o, 0, pngHeight(o) - 1), corner('p.png'), 'the page colour below the band');

    for (const flag of [[], ['--transparent']]) {
      const s = run('preview-svg.ts', 'svg/solid.svg', 's.png', '1', ...flag);
      assert.equal(s.status, 0, s.stdout + s.stderr);
      assert.deepEqual(corner('s.png'), [255, 255, 255, 255], `its own background rectangle stays (${flag.join(' ') || 'no flag'})`);
      assert.doesNotMatch(s.stdout, /背景は/);
    }
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
