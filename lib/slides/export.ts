// ADR 0122: figures → the files of a deck of Claude's Slides type (D6), with the checks of D7. Pure: the outline font and the measuring
// come in (the pictures' text is outlined, D5), the files come out as strings; nothing is written here (slides-diagram.ts writes them).
import type {LaidOutDiagram} from '../types/index.ts';
import type {OutlineFont} from '../svg-outline.ts';
import {outlineText} from '../svg-outline.ts';
import type {TextBoxFn} from '../svg-geom.ts';
import {planMarked, readSlide, type Part, type Stats} from './read.ts';
import {inlineSvg, uploadImg, writeSection, type Placed} from './write.ts';
import {must} from '../must.ts';

export const SLIDE_W = 1920, SLIDE_H = 1080, MARGIN = 128;
const INNER_W = SLIDE_W - 2 * MARGIN, INNER_H = SLIDE_H - 2 * MARGIN;
/** The type's limits (its format.md): a slide's file, and what is outside its drawings (<svg>) and embeds; a table's cells. */
export const SLIDE_MAX_BYTES = 500 * 1024, SLIDE_MAX_TEXT_BYTES = 240 * 1024, TABLE_MAX_CELLS = 4000, TABLE_MAX_ROWS = 100, TABLE_MAX_COLS = 64;
/** The reader's counts of what it left out (read.ts): each is a D7 problem. */
const UNREAD = /^(unread |shape rotated|picture not found)/;
/** A picture larger than this goes to a file to upload instead of an inline <svg> (D5). */
export const INLINE_SVG_MAX_BYTES = 500 * 1024;

export interface SlidesFigure {laidOut: LaidOutDiagram; name: string}
/** `rasterize`: a picture holding a raster image as PNG bytes, for a slide that draws it `scale` times its size (D5: an uploaded SVG loses its embedded images). */
export interface SlidesOptions {font: OutlineFont; measure: TextBoxFn; createdAt: string; title?: string; rasterize: (svg: string, scale: number) => Uint8Array}
export interface Upload {n: number; file: string; slide: string; alt: string}
export interface SlidesExport {
  /** Paths under the output folder: project/deck.json, project/deck.css, project/slides/<id>.html, and assets/… + uploads.json (D5). */
  files: {path: string; data: string | Uint8Array}[];
  uploads: Upload[];
  /** D7: any problem fails the export (nothing is written); warnings do not. Each names its slide. */
  problems: string[];
  warnings: string[];
  /** How each part was written, by kind (for the report). */
  stats: Stats;
  slides: {id: string; name: string; scale: number; bytes: number}[];
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const kb = (n: number): string => `${Math.round(n / 1024)}KB`;
const px1 = (v: number): string => String(Math.round(v * 10) / 10);

/** The words a picture shows (its <text>), for its alt text: the band's name and its words (D5). */
function pictureLabel(svg: string, name: string): string {
  const words = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(m => unesc(must(m[1]).replace(/<[^>]+>/g, '')).trim()).filter(Boolean);
  const label = [name, words.join(' ')].filter(Boolean).join(': ');
  return label.length > 500 ? label.slice(0, 499) + '…' : label;
}

export function exportSlides(figures: readonly SlidesFigure[], opts: SlidesOptions): SlidesExport {
  if (!figures.length) throw new Error('exportSlides: no figures');
  const stats: Stats = {}, problems: string[] = [], warnings: string[] = [], uploads: Upload[] = [];
  const files: SlidesExport['files'] = [], slides: SlidesExport['slides'] = [], order: string[] = [];
  let firstTitle = '';
  figures.forEach((fig, i) => {
    const id = figures.length === 1 ? 'figure' : `s${String(i + 1).padStart(2, '0')}`, at = `${id} (${fig.name})`;
    const plan = planMarked(fig.laidOut);
    const seen = {...stats};
    const {parts, bg} = readSlide(plan.xml, plan.pictures, stats);
    // D1/D7: what the reader could not read would be left out of the slide: a problem, not a silent loss
    const unread = Object.keys(stats).filter(k => UNREAD.test(k) && stats[k] !== seen[k]).map(k => `${k} ×${(stats[k] ?? 0) - (seen[k] ?? 0)}`);
    if (unread.length) problems.push(`${at}: スライドに写せない部品がある(${unread.join('、')})`);
    const lost = markAnnotations(parts, fig.laidOut.connects.map(c => !!(c as {annot?: unknown}).annot));
    if (lost) warnings.push(`${at}: 図の線 ${fig.laidOut.connects.length} 本のうち、スライドで線として読めたのは ${fig.laidOut.connects.length - lost} 本`);
    const W = plan.cx / 9525, H = plan.cy / 9525, k = Math.min(INNER_W / W, INNER_H / H);
    const pictured: string[] = [], missing = new Set<string>();
    const picture = (svg: string, box: {x: number; y: number; w: number; h: number}, name: string): string => {
      const label = pictureLabel(svg, name);
      pictured.push(name);
      const o = outlineText(svg, opts.font, opts.measure, {liveEmoji: true});
      for (const m of o.missing) missing.add(m.char);
      const raster = /<image[\s>]/.test(o.svg);
      if (raster || Buffer.byteLength(o.svg) > INLINE_SVG_MAX_BYTES) {
        const n = uploads.length, file = `assets/${String(n).padStart(2, '0')}.${raster ? 'png' : 'svg'}`;
        uploads.push({n, file, slide: id, alt: label});
        files.push({path: file, data: raster ? opts.rasterize(o.svg, k) : o.svg});
        return uploadImg(n, box, label);
      }
      return inlineSvg(o.svg, box, label);
    };
    const w = writeSection(id, parts, bg, {k, ox: MARGIN + (INNER_W - W * k) / 2, oy: MARGIN + (INNER_H - H * k) / 2}, stats, picture);
    const bytes = Buffer.byteLength(w.html);
    const drawn = drawingBytes(w.html);
    if (bytes > SLIDE_MAX_BYTES) problems.push(`${at}: スライドが ${kb(bytes)} で、上限の ${kb(SLIDE_MAX_BYTES)} を超える(Slides で読み取り専用になる)。図を分ける`);
    if (bytes - drawn > SLIDE_MAX_TEXT_BYTES) problems.push(`${at}: 絵(<svg>)の外が ${kb(bytes - drawn)} で、上限の ${kb(SLIDE_MAX_TEXT_BYTES)} を超える。図を分ける`);
    if (w.cells > TABLE_MAX_CELLS) problems.push(`${at}: 表のセルが ${w.cells} で、上限の ${TABLE_MAX_CELLS} を超える`);
    if (w.rows > TABLE_MAX_ROWS || w.cols > TABLE_MAX_COLS) problems.push(`${at}: 表が ${w.rows} 行 × ${w.cols} 列で、上限の ${TABLE_MAX_ROWS} 行 × ${TABLE_MAX_COLS} 列を超える`);
    const out = w.boxes.filter(b => b.x < -0.5 || b.y < -0.5 || b.x + b.w > SLIDE_W + 0.5 || b.y + b.h > SLIDE_H + 0.5);
    if (out.length) problems.push(`${at}: ${out.length} 個の部品がスライドの外に出る(${names(out)})`);
    const past = w.boxes.filter(b => b.painted && !out.includes(b) && (b.x < MARGIN - 0.5 || b.y < MARGIN - 0.5 || b.x + b.w > SLIDE_W - MARGIN + 0.5 || b.y + b.h > SLIDE_H - MARGIN + 0.5));
    if (past.length) warnings.push(`${at}: ${past.length} 個の部品が 128px の余白にかかる(${names(past)})`);
    if (w.smallRuns) warnings.push(`${at}: 24px 未満の字が ${w.smallRuns} 件(最小 ${px1(w.minPx)}px、倍率 ×${k.toFixed(2)}${w.minPx < 8 ? '。8px 未満は Slides が 8px に上げる' : ''})。字を大きくするか、図を分ける`);
    if (pictured.length) warnings.push(`${at}: ${pictured.length} 個の帯を、編集できない絵にした(${[...new Set(pictured)].slice(0, 5).join('、')}${pictured.length > 5 ? ' ほか' : ''})`);
    if (missing.size) warnings.push(`${at}: 絵の中の字 ${[...missing].map(c => `「${c}」`).join('')} は字体に無く、輪郭にできない`);
    files.push({path: `project/slides/${id}.html`, data: w.html});
    order.push(id);
    slides.push({id, name: fig.name, scale: k, bytes});
    firstTitle ||= plan.title ?? '';
  });
  const title = opts.title ?? (firstTitle || 'Figures');
  const deck = {v: 5, createdOnFiles: {v: 1, at: opts.createdAt}, lists: 'css', format: {v: 1, shared: ['project/deck.css']},
    title, order, cover: order[0], sections: {s1: {description: title, start: order[0]}},
    faces: {
      'biz-udpgothic': {family: 'BIZ UDPGothic', href: 'https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&display=swap'},
      'biz-udgothic': {family: 'BIZ UDGothic', href: 'https://fonts.googleapis.com/css2?family=BIZ+UDGothic:wght@400;700&display=swap'},
    }, designSystems: []};
  files.unshift(
    {path: 'project/deck.json', data: JSON.stringify(deck, null, 2) + '\n'},
    {path: 'project/deck.css', data: "section { padding: 128px; background: #ffffff; font-family: 'BIZ UDPGothic', sans-serif; color: #22201b; }\nsection p { margin: 0; }\n"});
  files.push({path: 'uploads.json', data: JSON.stringify(uploads, null, 2) + '\n'}); // (also when empty: it marks the folder as this command's export)
  return {files, uploads, problems, warnings, stats, slides};
}

/** The bytes of the slide's drawings: its outermost <svg> elements (an <svg> inside a picture is part of it). */
function drawingBytes(html: string): number {
  let depth = 0, start = 0, total = 0;
  for (const m of html.matchAll(/<svg\b|<\/svg>/g)) {
    if (m[0] === '</svg>') { if (--depth === 0) total += Buffer.byteLength(html.slice(start, m.index + 6)); }
    else if (depth++ === 0) start = m.index;
  }
  return total;
}

const names = (bs: Placed[]): string => [...new Set(bs.map(b => b.name))].slice(0, 3).join('、') + (bs.length > 3 ? ' ほか' : '');

/** The lines after the last band are the diagram's connects, one each in ld.connects order (D1): mark the annotations. Returns how many
 *  connects were not found as lines (0 when they all were). */
function markAnnotations(parts: Part[], annot: boolean[]): number {
  let i = 0;
  for (const p of parts) {
    if (p.band !== 'connects') continue;
    const isLine = p.kind === 'line' || (p.kind === 'shape' && p.geo?.k === 'path' && p.geo.open && !p.paint?.fill);
    if (!isLine) continue;
    if (annot[i]) p.annot = true;
    i++;
  }
  return Math.max(0, annot.length - i);
}

/** `svg-diagram slides --urls` (D5): the uploaded pictures' addresses put in their <img>s. `urls` maps an upload's number to its src. */
export function fillUploads(html: string, urls: ReadonlyMap<number, string>): {html: string; filled: number[]} {
  const filled: number[] = [];
  const out = html.replace(/<img data-upload="(\d+)" /g, (m, n: string) => {
    const url = urls.get(Number(n));
    if (url === undefined) return m;
    filled.push(Number(n));
    return `<img src="${esc(url)}" `;
  });
  return {html: out, filled};
}
