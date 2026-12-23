// image({redact}) is baked into the embedded picture when it is read (ADR 0129): the covered pixels are in no output.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {checkDiagram, closeMeasurer, diagram, image, renderDiagram} from '../lib/dsl.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {redactPixels} from '../lib/image.ts';
import type {ImageBand} from '../lib/types/image.ts';
import {makePng} from './helpers/png.ts';
import {unzipEntry, unzipNames} from './helpers/pptx/unzip.ts';

process.env['SVG_DIAGRAM_STRICT_WIDTH'] = '1';
test.after(() => closeMeasurer());
const {Resvg} = createRequire(import.meta.url)('@resvg/resvg-js') as typeof import('@resvg/resvg-js');

// a white 100 x 60 picture with a checkerboard of two colours that appear nowhere else in [20, 10, 30, 30]
const SECRET = [[18, 239, 52], [250, 3, 140]] as const;
const png = makePng(100, 60, (x, y) => x >= 20 && x < 50 && y >= 10 && y < 40 ? [...SECRET[(x + y) % 2]!] : [255, 255, 255]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'image-redact-'));
const file = path.join(dir, 'secret.png');
fs.writeFileSync(file, png);
const original = png.toString('base64');

/** The RGBA pixels of a `data:` URI picture, and its size. */
function pixels(href: string): {px: Uint8Array; w: number; h: number} {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image href="${href}"/></svg>`;
  const r = new Resvg(svg, {fitTo: {mode: 'original'}}).render();
  return {px: r.pixels, w: r.width, h: r.height};
}
const hrefs = (text: string) => [...text.matchAll(/href="(data:image\/[^"]+)"/g)].map(m => m[1]!);
const hasSecret = (px: Uint8Array) => {
  for (let i = 0; i < px.length; i += 4) if (SECRET.some(c => px[i] === c[0] && px[i + 1] === c[1] && px[i + 2] === c[2])) return true;
  return false;
};

test('redactPixels widens a rect to whole pixels of the shown region and cuts it to the region', () => {
  const region = {x: 10, y: 0, w: 80, h: 60};
  const band = (units: 'px' | 'fraction', rect: [number, number, number, number]) => ({units, redact: [{rect}, {rect: [500, 0, 5, 5]}]}) as unknown as ImageBand;
  assert.deepEqual(redactPixels(band('px', [18.4, 8.6, 10, 10]), region), [{x: 8, y: 8, w: 11, h: 11, style: 'fill'}]);
  assert.deepEqual(redactPixels(band('px', [0, -5, 20, 20]), region), [{x: 0, y: 0, w: 10, h: 15, style: 'fill'}]);
  assert.deepEqual(redactPixels(band('fraction', [0.5, 0.5, 0.25, 0.5]), region), [{x: 40, y: 30, w: 20, h: 30, style: 'fill'}]);
});

for (const style of ['fill', 'blur', 'pixelate'] as const) {
  test(`redact ${style}: the covered pixels are in neither the SVG nor the PPTX, and the rest is kept`, async () => {
    const d = diagram({theme: 'blue', title: 't'}).add(image(file, {alt: 'x', units: 'px', redact: [{rect: [18, 8, 36, 36], style}], zooms: [{rect: [20, 10, 20, 20]}]}));
    const r = await renderDiagram(d, {name: 'r.svg', budget: 'cacheOnly'});
    assert.ok(!r.svg.includes(original.slice(40, 120)), 'the original file is not embedded');
    const pics = hrefs(r.svg);
    assert.equal(pics.length, 1);
    const {px, w, h} = pixels(pics[0]!);
    assert.deepEqual([w, h], [100, 60]);
    assert.ok(!hasSecret(px), 'no pixel keeps a covered colour');
    for (const [x, y] of [[5, 5], [90, 50], [60, 30]]) assert.deepEqual([...px.subarray((y! * w + x!) * 4, (y! * w + x!) * 4 + 3)], [255, 255, 255], `pixel ${x},${y} outside the rect is kept`);
    assert.ok(!r.verdict.findings.some(f => f.rule === 'image-redact-embedded'));
    assert.deepEqual(r.verdict.problems, [], 'a zoom of a baked redact shows only baked pixels');
    // the PPTX draws the same SVG and a PNG of it: neither carries the covered colours
    const pptx = emitPptx(r.laidOut, {rasterFonts: []});
    for (const name of unzipNames(pptx).filter(n => n.startsWith('ppt/media/'))) {
      const data = unzipEntry(pptx, name);
      if (name.endsWith('.svg')) { assert.ok(!data.toString().includes(original.slice(40, 120))); for (const href of hrefs(data.toString())) assert.ok(!hasSecret(pixels(href).px)); }
      if (name.endsWith('.png')) assert.ok(!hasSecret(pixels(`data:image/png;base64,${data.toString('base64')}`).px), name);
    }
  });
}

test('with a crop, a redact in px of the file lands on the same pixels, and a fraction one on the crop', async () => {
  // the fraction crop [0.105, ...] is 10.5px: it rounds to the same 10px cut
  for (const redact of [{rect: [18, 8, 36, 36] as const}, {rect: [8 / 80, 8 / 60, 36 / 80, 36 / 60] as const}]) {
    const units = redact.rect[0]! > 1 ? 'px' as const : 'fraction' as const;
    const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(file, {alt: 'x', units, crop: units === 'px' ? [10, 0, 80, 60] : [0.105, 0, 0.8, 1], redact: [redact]})));
    const img = laidOut.laidOut.find(b => b.type === 'image')!;
    const {px, w, h} = pixels((img as {href: string}).href);
    assert.deepEqual([w, h], [80, 60]);
    assert.ok(!hasSecret(px));
    assert.deepEqual([...px.subarray((5 * w + 50) * 4, (5 * w + 50) * 4 + 3)], [255, 255, 255]);
  }
});

test('fill: two pictures that differ only under the rect come out byte for byte the same', async () => {
  const other = path.join(dir, 'other.png');
  fs.writeFileSync(other, makePng(100, 60, (x, y) => x >= 20 && x < 50 && y >= 10 && y < 40 ? [x * 7 % 256, y * 5 % 256, 9] : [255, 255, 255]));
  const href = async (f: string) => hrefs((await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(f, {alt: 'x', units: 'px', redact: [{rect: [20, 10, 30, 30]}]})), {name: 'r.svg', budget: 'cacheOnly'})).svg)[0];
  assert.equal(await href(file), await href(other));
});

test('what a fill hides does not reach a blur or pixelate next to it or over it', async () => {
  const other = path.join(dir, 'other2.png');
  fs.writeFileSync(other, makePng(100, 60, (x, y) => x >= 20 && x < 50 && y >= 10 && y < 40 ? [x * 7 % 256, y * 5 % 256, 9] : [255, 255, 255]));
  const fill = {rect: [20, 10, 30, 30] as const};
  for (const second of [{rect: [40, 10, 30, 30] as const, style: 'blur' as const}, {rect: [50, 10, 30, 30] as const, style: 'blur' as const}, {rect: [35, 5, 30, 30] as const, style: 'pixelate' as const}]) {
    const href = async (f: string) => hrefs((await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(f, {alt: 'x', units: 'px', redact: [second, fill]})), {name: 'r.svg', budget: 'cacheOnly'})).svg)[0];
    assert.equal(await href(file), await href(other), JSON.stringify(second));
  }
});

test('a pixelate square half under a fill stays opaque beside it', async () => {
  const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(file, {alt: 'x', units: 'px', redact: [{rect: [20, 10, 30, 30], style: 'pixelate'}, {rect: [20, 10, 15, 30]}]})), {name: 'r.svg', budget: 'cacheOnly'});
  const {px, w} = pixels(hrefs(r.svg)[0]!);
  assert.equal(px[(20 * w + 45) * 4 + 3], 255);
});

test('a transparent picture, overlapping rects and a rect at the edge keep no covered pixel', async () => {
  const clear = path.join(dir, 'clear.png');
  fs.writeFileSync(clear, makePng(100, 60, (x, y) => x >= 20 && x < 50 && y >= 10 && y < 40 ? [...SECRET[(x + y) % 2]!, 120] : [0, 0, 0, 0], true));
  for (const style of ['fill', 'blur', 'pixelate'] as const) {
    const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(clear, {alt: 'x', units: 'px', redact: [{rect: [15, 5, 25, 40], style}, {rect: [30, 5, 25, 40], style}, {rect: [0, 0, 22, 60], style}]})), {name: 'r.svg', budget: 'cacheOnly'});
    const {px} = pixels(hrefs(r.svg)[0]!);
    // premultiplied by alpha 120: compare the colours as resvg holds them
    const held = SECRET.map(c => c.map(v => Math.round(v * 120 / 255)));
    for (let i = 0; i < px.length; i += 4) assert.ok(!held.some(c => px[i] === c[0] && px[i + 1] === c[1] && px[i + 2] === c[2] && px[i + 3] === 120), `${style}: pixel ${i / 4} is a covered one`);
  }
});

test('pixelate on a transparent picture depends only on the squares\' averages: the pixels under them are not drawn', async () => {
  const out = async (phase: number) => {
    const f = path.join(dir, `phase${phase}.png`);
    fs.writeFileSync(f, makePng(100, 60, (x, y) => x >= 20 && x < 50 && y >= 10 && y < 40 ? [...SECRET[(x + y + phase) % 2]!, 120] : [0, 0, 0, 0], true));
    return hrefs((await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(f, {alt: 'x', units: 'px', redact: [{rect: [20, 10, 30, 30], style: 'pixelate'}]})), {name: 'r.svg', budget: 'cacheOnly'})).svg)[0];
  };
  assert.equal(await out(0), await out(1));
});

test('a picture that cannot be baked (WebP) keeps the cover and the warning, and a zoom of it is a problem', async () => {
  const webp = Buffer.alloc(40); webp.write('RIFF', 0, 'latin1'); webp.write('WEBP', 8, 'latin1'); webp.write('VP8X', 12, 'latin1'); webp.writeUIntLE(99, 24, 3); webp.writeUIntLE(59, 27, 3);
  const href = `data:image/webp;base64,${webp.toString('base64')}`;
  const r = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(href, {alt: 'x', redact: [{rect: [0, 0, 0.3, 0.2], style: 'pixelate'}], zooms: [{rect: [0.1, 0.05, 0.1, 0.1]}]})));
  assert.ok(r.verdict.findings.some(f => f.rule === 'image-redact-embedded'));
  assert.ok(r.verdict.problems.some(p => /redacted region/.test(p)));
});
