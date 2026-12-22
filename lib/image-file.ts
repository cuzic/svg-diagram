// Reading a picture for image() (ADR 0031): a path, a file URL or a data URI -> a data URI and the picture's size. The only part of image()
// that touches the disk, so it is kept out of the rendering core (lib/image.ts), which has to stay free of I/O.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {describeImage, readDataImage, type ImageFile} from './image-sniff.ts';
import type {ImageBand} from './types/image.ts';
import type {Band} from './types/index.ts';
import {atBand} from './source-ref.ts';

export {IMAGE_MAX_BYTES, sniffImage, type ImageFile} from './image-sniff.ts';

let onRead: ((file: string) => void) | null = null;
/** Have every picture file read from now on reported to `fn` (null: stop): what `serve` watches (ADR 0056 D5). */
export function recordImageReads(fn: ((file: string) => void) | null): void { onRead = fn; }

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
  if (band.content || band.cut || !band.href) return;
  // only what resvg reads (not WebP: it would draw a blank page), and only when something needs it: a crop, or what is laid over the picture
  if (!/^data:image\/(png|jpeg|gif);/.test(band.href)) return;
  if (!band.crop && !band.marks?.length && !band.zooms?.length && !band.clicks?.length) return;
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
  if (band.crop) {
    const png = Buffer.from(drawn.asPng());
    if (png.length < band.bytes) {
      const cut = describeImage(png);
      band.cut = {x: r.x, y: r.y, fileW: W, fileH: H};
      band.href = cut.href; band.naturalW = cut.w; band.naturalH = cut.h; band.bytes = cut.bytes;
    }
  }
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

/** Read the pictures image() left for later, relative to the diagram's source. */
export function resolveImages(bands: readonly Band[], baseDir: string): void {
  for (const band of bands) if (band.type === 'image') resolveImageBand(band, baseDir);
}
