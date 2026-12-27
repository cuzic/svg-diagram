// Reading a picture for image() (ADR 0031): a path, a file URL or a data URI -> a data URI and the picture's size. The only part of image()
// that touches the disk, so it is kept out of the rendering core (lib/image.ts), which has to stay free of I/O.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {describeImage, readDataImage, type ImageFile} from './image-sniff.ts';
import {PALETTE} from './tokens.ts';
import {redactPixels} from './image.ts';
import type {ImageBand} from './types/image.ts';
import type {Band} from './types/index.ts';
import {atBand} from './source-ref.ts';

export {IMAGE_MAX_BYTES, sniffImage, type ImageFile} from './image-sniff.ts';

let onRead: ((file: string) => void) | null = null;
/** Have every picture file read from now on reported to `fn` (null: stop): what `serve` watches (ADR 0056 D5). */
export function recordImageReads(fn: ((file: string) => void) | null): void { onRead = fn; }

let reading = 0;
/** Whether a deck's drawing of a slide's figure is reading its pictures now (ADR 0140 D1: those are read again at each drawing, so they are the drawing slide's only. imageFile(), or a helper's own renderDiagram(), reads once: not this). */
export const readingImage = (): boolean => reading > 0;

/** `src`: a file path (relative: from `baseDir` — the folder of the diagram source, else the working folder), a file: URL (`new URL('./a.png', import.meta.url)`), or a ready `data:image/…;base64,` URI. */
export function readImage(src: string | URL, baseDir: string = process.cwd()): ImageFile {
  if (typeof src === 'string' && src.startsWith('data:')) return readDataImage(src);
  const file = src instanceof URL ? fileURLToPath(src) : src.startsWith('file:') ? fileURLToPath(src) : path.resolve(baseDir, String(src));
  onRead?.(file);
  let buf: Buffer;
  try { buf = fs.readFileSync(file); } catch (e) { throw new Error(`image(): cannot read ${file} (${(e as NodeJS.ErrnoException).code ?? (e as Error).message})`); }
  return describeImage(buf);
}

export function resolveImageBand(band: ImageBand, baseDir: string): void {
  atBand(band, () => {
    if (band.unresolved) {
      const file = readImage(band.src, baseDir);
      band.href = file.href;
      band.naturalW = file.w;
      band.naturalH = file.h;
      band.bytes = file.bytes;
      delete band.unresolved;
    }
    prepareImage(band);
  });
}

type Resvg = typeof import('@resvg/resvg-js');
let resvg: Resvg | null | undefined;
/** resvg, loaded once and synchronously (a native module), or null where it cannot be loaded: then a crop embeds the whole file and nothing is read from the pixels. */
function loadResvg(): Resvg | null {
  if (resvg === undefined) { try { resvg = createRequire(import.meta.url)('@resvg/resvg-js') as Resvg; } catch { resvg = null; } }
  return resvg;
}

/** Content cells are this many pixels of the file on a side. */
export const CONTENT_CELL = 8;
/** How far apart (0 to 255) two neighbouring pixels' luminance must be to count as an edge: text and dark lines are, JPEG noise and Excel's pale grid are not. */
const EDGE = 60;

/**
 * Once a picture is read: cut it to `crop` (re-encoded as PNG, kept only when smaller than the whole file, so the cropped-away part is not
 * in the SVG), and map where it has content, so that what is laid over it (notes, zooms, badges) can keep off text it would hide.
 */
export function prepareImage(band: ImageBand): void {
  if (band.content || band.cut || band.baked || !band.href) return;
  // only what resvg reads (not WebP: it would draw a blank page), and only when something needs it: a crop, or what is laid over the picture
  if (!/^data:image\/(png|jpeg|gif);/.test(band.href)) return;
  if (!band.crop && !band.marks?.length && !band.zooms?.length && !band.clicks?.length && !band.redact?.length) return;
  const lib = loadResvg();
  if (!lib) return;
  const W = band.naturalW, H = band.naturalH;
  let r = {x: 0, y: 0, w: W, h: H};
  if (band.crop) {
    const [cx, cy, cw, ch] = band.crop;
    const px = band.units === 'px' ? {x: cx, y: cy, w: cw, h: ch} : {x: cx * W, y: cy * H, w: cw * W, h: ch * H};
    if (px.x < -0.5 || px.y < -0.5 || px.x + px.w > W + 0.5 || px.y + px.h > H + 0.5) return; // layout says what is wrong with it
    r = {x: Math.round(px.x), y: Math.round(px.y), w: Math.max(1, Math.round(px.w)), h: Math.max(1, Math.round(px.h))};
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${r.w}" height="${r.h}" viewBox="0 0 ${r.w} ${r.h}"><image href="${band.href}" x="${-r.x}" y="${-r.y}" width="${W}" height="${H}" preserveAspectRatio="none"/></svg>`;
  let drawn: ReturnType<InstanceType<Resvg['Resvg']>['render']>;
  try { drawn = new lib.Resvg(svg, {fitTo: {mode: 'original'}, font: {loadSystemFonts: false}}).render(); } catch { return; }
  const px = drawn.pixels;
  // nothing drawn (a file resvg could not read): neither a map nor a cut
  let any = false;
  for (let i = 3; i < px.length; i += 4) if (px[i]) { any = true; break; }
  if (!any) return;
  band.content = contentMap(px, r.w, r.h);
  // redact: the shown region drawn again without the covered pixels, so they are in no output (ADR 0129); larger or not
  const baked = band.redact?.length ? bakeRedact(lib, svg, px, r, band) : null;
  if (baked || band.crop) {
    const png = baked ?? Buffer.from(drawn.asPng());
    if (baked || png.length < band.bytes) {
      const cut = describeImage(png);
      if (band.crop) band.cut = {x: r.x, y: r.y, fileW: W, fileH: H};
      band.href = cut.href; band.naturalW = cut.w; band.naturalH = cut.h; band.bytes = cut.bytes;
      if (baked) band.baked = true;
    }
  }
}

type Box = {x: number; y: number; w: number; h: number};
/**
 * The shown region `r` (drawn by `svg` as `px`, premultiplied RGBA) as a PNG with each redact rect rebuilt: the picture is drawn
 * through a mask with the rects cut out, so no covered pixel is drawn, and each rect gets its own content (ADR 0129 D1, D4).
 * A blur or pixelate rect reads the picture without the fill rects, so what a fill hides does not reach its neighbours.
 */
function bakeRedact(lib: Resvg, svg: string, px: Uint8Array | Buffer, r: Box, band: ImageBand): Buffer | null {
  const rects = redactPixels(band, r);
  if (!rects.length) return null;
  const pic = /<image[^>]*\/>/.exec(svg)?.[0] ?? '';
  const rectEl = (b: Box, fill: string) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${fill}"/>`;
  // masks, not an even-odd clip: two overlapping rects must both stay out
  const fills = rects.filter(b => b.style === 'fill'), inFill = (x: number, y: number) => fills.some(b => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  const mask = (id: string, out: readonly Box[]) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${r.w}" height="${r.h}">${rectEl({x: 0, y: 0, w: r.w, h: r.h}, '#fff')}${out.map(b => rectEl(b, '#000')).join('')}</mask>`;
  const body: string[] = [mask('keep', rects), mask('nofill', fills), `<g mask="url(#keep)">${pic}</g>`];
  // fills last: nothing drawn after them reaches into them
  [...rects.filter(b => b.style !== 'fill'), ...fills].forEach((b, i) => {
    if (b.style === 'blur') {
      body.push(`<clipPath id="c${i}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/></clipPath><filter id="f${i}" filterUnits="userSpaceOnUse" x="0" y="0" width="${r.w}" height="${r.h}"><feGaussianBlur stdDeviation="${Math.max(8, Math.round(Math.min(b.w, b.h) / 3))}"/></filter>`);
      // over the page colour: the blur fades to transparent at the picture's edge
      body.push(`<g clip-path="url(#c${i})">${rectEl(b, PALETTE.bg)}<g filter="url(#f${i})"><g mask="url(#nofill)">${pic}</g></g></g>`);
    } else if (b.style === 'pixelate') {
      // about one text line per square: a line of text becomes one row of squares (ADR 0129 D4)
      const cell = Math.min(32, Math.max(12, Math.min(b.w, b.h)));
      for (let cy = b.y; cy < b.y + b.h; cy += cell) for (let cx = b.x; cx < b.x + b.w; cx += cell) {
        const cw = Math.min(cell, b.x + b.w - cx), ch = Math.min(cell, b.y + b.h - cy);
        const touched = fills.some(f => f.x < cx + cw && cx < f.x + f.w && f.y < cy + ch && cy < f.y + f.h);
        let sr = 0, sg = 0, sb = 0, sa = 0, n = 0;
        for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) {
          if (touched && inFill(x, y)) continue;
          const i = (y * r.w + x) * 4;
          sr += px[i] ?? 0; sg += px[i + 1] ?? 0; sb += px[i + 2] ?? 0; sa += px[i + 3] ?? 0; n++;
        }
        const rgb = (v: number) => Math.round(v * 255 / sa); // premultiplied: divide by the alpha
        // the alpha over the pixels averaged (not the cell): the part beside a fill is not left see-through
        if (sa) body.push(`<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="rgb(${rgb(sr)},${rgb(sg)},${rgb(sb)})" fill-opacity="${Math.round(sa / n) / 255}"/>`);
      }
    } else body.push(rectEl(b, PALETTE.muted));
  });
  const out = svg.replace(pic, () => body.join(''));
  try { return Buffer.from(new lib.Resvg(out, {fitTo: {mode: 'original'}, font: {loadSystemFonts: false}}).render().asPng()); } catch { return null; }
}

/** The share of each CONTENT_CELL square's pixels that sit on a sharp edge (RGBA pixels, w x h). */
export function contentMap(rgba: Uint8Array | Buffer, w: number, h: number): {cell: number; cols: number; rows: number; cells: number[]} {
  const C = CONTENT_CELL, cols = Math.ceil(w / C), rows = Math.ceil(h / C), counts = new Array<number>(cols * rows).fill(0), sizes = new Array<number>(cols * rows).fill(0);
  // seen over white: a transparent pixel is white (resvg's pixels are premultiplied by alpha)
  const lum = (i: number) => { const a = (rgba[i + 3] ?? 255) / 255; return 0.299 * (rgba[i] ?? 0) + 0.587 * (rgba[i + 1] ?? 0) + 0.114 * (rgba[i + 2] ?? 0) + 255 * (1 - a); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, l = lum(i), k = Math.floor(y / C) * cols + Math.floor(x / C);
    sizes[k] = (sizes[k] ?? 0) + 1;
    if ((x + 1 < w && Math.abs(lum(i + 4) - l) > EDGE) || (y + 1 < h && Math.abs(lum(i + 4 * w) - l) > EDGE)) counts[k] = (counts[k] ?? 0) + 1;
  }
  return {cell: C, cols, rows, cells: counts.map((n, k) => Math.round(100 * n / Math.max(1, sizes[k] ?? 1)) / 100)};
}

/** Read the pictures image() left for later, relative to the diagram's source. `slide`: a deck drawing a slide's figure (readingImage() is true meanwhile). */
export function resolveImages(bands: readonly Band[], baseDir: string, slide = false): void {
  if (slide) reading++;
  try { for (const band of bands) if (band.type === 'image') resolveImageBand(band, baseDir); } finally { if (slide) reading--; }
}
