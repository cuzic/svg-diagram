// ADR 0122: figures → the files of a deck of Claude's Slides type (D6), with the checks of D7. Pure: the outline font and the measuring
// come in (the pictures' text is outlined, D5), the files come out as strings; nothing is written here (slides-diagram.ts writes them).
import type {LaidOutDiagram} from '../types/index.ts';
import type {OutlineFont} from '../svg-outline.ts';
import {outlineText} from '../svg-outline.ts';
import type {TextBoxFn} from '../svg-geom.ts';
import {planMarked, readSlide, type Stats} from './read.ts';
import {inlineSvg, uploadImg, writeSection, type Placed, type Placement, type SectionExtras} from './write.ts';
import {CONTENT, crumbText, type TextWidth} from '../deck-layout.ts';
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

const names = (bs: Placed[]): string => [...new Set(bs.map(b => b.name))].slice(0, 3).join('、') + (bs.length > 3 ? ' ほか' : '');

/** What one export collects across its slides. */
interface Sink {stats: Stats; problems: string[]; warnings: string[]; uploads: Upload[]; files: SlidesExport['files']; slides: SlidesExport['slides']; order: string[]}
const sink = (): Sink => ({stats: {}, problems: [], warnings: [], uploads: [], files: [], slides: [], order: []});

/** One slide from a planned slide's DrawingML, placed by `place`; its D7 checks go to the sink. */
function writeSlide(o: Sink, opts: SlidesOptions, id: string, name: string, xml: string, pictures: readonly {svg: string}[], place: Placement, extras: SectionExtras = {}): void {
  const at = `${id} (${name})`;
  const seen = {...o.stats};
  const {parts, bg, lost} = readSlide(xml, pictures, o.stats);
  // D1/D7: what the reader could not read would be left out of the slide: a problem, not a silent loss
  const unread = Object.keys(o.stats).filter(k => UNREAD.test(k) && o.stats[k] !== seen[k]).map(k => `${k} ×${(o.stats[k] ?? 0) - (seen[k] ?? 0)}`);
  if (unread.length) o.problems.push(`${at}: スライドに写せない部品がある(${unread.join('、')})`);
  const take = extras.take, own = take ? parts.filter(p => !take(p)) : parts;
  if (lost) o.warnings.push(`${at}: 図の線のうち ${lost} 本は、スライドで線として描かれない`);
  const pictured: string[] = [], missing = new Set<string>();
  const picture = (svg: string, box: {x: number; y: number; w: number; h: number}, pname: string): string => {
    const label = pictureLabel(svg, pname);
    pictured.push(pname);
    const out = outlineText(svg, opts.font, opts.measure, {liveEmoji: true});
    for (const m of out.missing) missing.add(m.char);
    const raster = /<image[\s>]/.test(out.svg);
    if (raster || Buffer.byteLength(out.svg) > INLINE_SVG_MAX_BYTES) {
      const n = o.uploads.length, file = `assets/${String(n).padStart(2, '0')}.${raster ? 'png' : 'svg'}`;
      o.uploads.push({n, file, slide: id, alt: label});
      o.files.push({path: file, data: raster ? opts.rasterize(out.svg, place.k) : out.svg});
      return uploadImg(n, box, label);
    }
    return inlineSvg(out.svg, box, label);
  };
  const w = writeSection(id, own, bg, place, o.stats, picture, extras);
  const bytes = Buffer.byteLength(w.html);
  const drawn = drawingBytes(w.html);
  if (bytes > SLIDE_MAX_BYTES) o.problems.push(`${at}: スライドが ${kb(bytes)} で、上限の ${kb(SLIDE_MAX_BYTES)} を超える(Slides で読み取り専用になる)。図を分ける`);
  if (bytes - drawn > SLIDE_MAX_TEXT_BYTES) o.problems.push(`${at}: 絵(<svg>)の外が ${kb(bytes - drawn)} で、上限の ${kb(SLIDE_MAX_TEXT_BYTES)} を超える。図を分ける`);
  if (w.cells > TABLE_MAX_CELLS) o.problems.push(`${at}: 表のセルが ${w.cells} で、上限の ${TABLE_MAX_CELLS} を超える`);
  if (w.rows > TABLE_MAX_ROWS || w.cols > TABLE_MAX_COLS) o.problems.push(`${at}: 表が ${w.rows} 行 × ${w.cols} 列で、上限の ${TABLE_MAX_ROWS} 行 × ${TABLE_MAX_COLS} 列を超える`);
  const out = w.boxes.filter(b => b.x < -0.5 || b.y < -0.5 || b.x + b.w > SLIDE_W + 0.5 || b.y + b.h > SLIDE_H + 0.5);
  if (out.length) o.problems.push(`${at}: ${out.length} 個の部品がスライドの外に出る(${names(out)})`);
  const bottom = SLIDE_H - MARGIN - (extras.footer ? FOOTER : 0);
  const past = w.boxes.filter(b => b.painted && !out.includes(b) && (b.x < MARGIN - 0.5 || b.y < MARGIN - 0.5 || b.x + b.w > SLIDE_W - MARGIN + 0.5 || b.y + b.h > bottom + 0.5));
  if (past.length) o.warnings.push(`${at}: ${past.length} 個の部品が 128px の余白にかかる(${names(past)})`);
  if (w.smallRuns) o.warnings.push(`${at}: 24px 未満の字が ${w.smallRuns} 件(最小 ${px1(w.minPx)}px、倍率 ×${place.k.toFixed(2)}${w.minPx < 8 ? '。8px 未満は Slides が 8px に上げる' : ''})。字を大きくするか、図を分ける`);
  if (pictured.length) o.warnings.push(`${at}: ${pictured.length} 個の帯を、編集できない絵にした(${[...new Set(pictured)].slice(0, 5).join('、')}${pictured.length > 5 ? ' ほか' : ''})`);
  if (missing.size) o.warnings.push(`${at}: 絵の中の字 ${[...missing].map(c => `「${c}」`).join('')} は字体に無く、輪郭にできない`);
  o.files.push({path: `project/slides/${id}.html`, data: w.html});
  o.order.push(id);
  o.slides.push({id, name, scale: place.k, bytes});
}

/** The deck's index and shared rules (D6), put first; the uploads' list last. */
function finish(o: Sink, opts: SlidesOptions, title: string): SlidesExport {
  const deck = {v: 5, createdOnFiles: {v: 1, at: opts.createdAt}, lists: 'css', format: {v: 1, shared: ['project/deck.css']},
    title, order: o.order, cover: o.order[0], sections: {s1: {description: title, start: o.order[0]}},
    faces: {
      'biz-udpgothic': {family: 'BIZ UDPGothic', href: 'https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&display=swap'},
      'biz-udgothic': {family: 'BIZ UDGothic', href: 'https://fonts.googleapis.com/css2?family=BIZ+UDGothic:wght@400;700&display=swap'},
    }, designSystems: []};
  o.files.unshift(
    {path: 'project/deck.json', data: JSON.stringify(deck, null, 2) + '\n'},
    {path: 'project/deck.css', data: "section { padding: 128px; background: #ffffff; font-family: 'BIZ UDPGothic', sans-serif; color: #22201b; }\nsection p, section h2 { margin: 0; }\n"});
  o.files.push({path: 'uploads.json', data: JSON.stringify(o.uploads, null, 2) + '\n'}); // (also when empty: it marks the folder as this command's export)
  return {files: o.files, uploads: o.uploads, problems: o.problems, warnings: o.warnings, stats: o.stats, slides: o.slides};
}

/** Figures, one slide each, each scaled to fit inside the margins and centred (D4). */
export function exportSlides(figures: readonly SlidesFigure[], opts: SlidesOptions): SlidesExport {
  if (!figures.length) throw new Error('exportSlides: no figures');
  const o = sink();
  let firstTitle = '';
  figures.forEach((fig, i) => {
    const id = figures.length === 1 ? 'figure' : `s${String(i + 1).padStart(2, '0')}`;
    const plan = planMarked(fig.laidOut);
    const W = plan.cx / 9525, H = plan.cy / 9525, k = Math.min(INNER_W / W, INNER_H / H);
    writeSlide(o, opts, id, fig.name, plan.xml, plan.pictures, {k, ox: MARGIN + (INNER_W - W * k) / 2, oy: MARGIN + (INNER_H - H * k) / 2});
    firstTitle ||= plan.title ?? '';
  });
  return finish(o, opts, opts.title ?? (firstTitle || 'Figures'));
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


/** A deck's slide as planned (lib/deck-plan-node.ts with planMarked), with what the chrome needs: its breadcrumb's names and progress. */
export interface DeckSlideOut {xml: string; pictures: readonly {svg: string}[]; notes: string; name: string; /** The page number it shows (withPageNumbers). */ page?: string; trail?: {crumb: readonly string[]; progress?: {at: number; of: number}}}
const CHROME: ReadonlySet<string> = new Set(['breadcrumb', 'progress track', 'progress', 'page number']);
/** The type's footer row (its SKILL.md): one 24px row at bottom:64px, and the slide's bottom padding 160px instead of 128. */
const FOOTER = 32;

/**
 * A deck (D4): every slide's content area (lib/deck-layout.ts CONTENT) scaled by one factor into the slide's inside (1664×792 above the
 * footer when the deck has page numbers, else 1664×824) and centred, so headings keep their size and place from slide to slide. The
 * breadcrumb, progress bar and page number go to the type's places at 24px, not scaled; the heading is an <h2>, the notes an <aside>.
 */
export function exportDeckSlides(deckSlides: readonly DeckSlideOut[], opts: SlidesOptions & {deckTitle?: string; width: TextWidth}): SlidesExport {
  if (!deckSlides.length) throw new Error('exportDeckSlides: no slides');
  const o = sink();
  const footer = deckSlides.some(s => s.page !== undefined);
  const H = INNER_H - (footer ? FOOTER : 0), k = Math.min(INNER_W / CONTENT.w, H / CONTENT.h);
  const place: Placement = {k, ox: MARGIN + (INNER_W - CONTENT.w * k) / 2 - CONTENT.x * k, oy: MARGIN + (H - CONTENT.h * k) / 2 - CONTENT.y * k};
  const grey = '#6b7280';
  deckSlides.forEach((s, i) => {
    const id = `s${String(i + 1).padStart(2, '0')}`;
    const page = s.page;
    const before: string[] = [];
    const p = s.trail?.progress;
    if (p && p.of > 0) before.push(`<div style="position:absolute;left:${MARGIN}px;top:40px;width:${INNER_W}px;height:6px;background:#e5e7eb"><div style="width:${Math.round(Math.min(1, p.at / p.of) * 1000) / 10}%;height:6px;background:#1f5fa8"></div></div>`);
    const crumb = s.trail?.crumb.length ? crumbText(s.trail.crumb, opts.width, INNER_W, 24) : '';
    if (crumb) before.push(`<p style="position:absolute;left:${MARGIN}px;top:60px;width:${INNER_W}px;margin:0;font-size:24px;line-height:32px;text-align:right;white-space:nowrap;color:${grey}">${esc(crumb)}</p>`);
    if (page) before.push(`<p style="position:absolute;left:${MARGIN}px;bottom:64px;width:${INNER_W}px;margin:0;font-size:24px;line-height:24px;text-align:right;color:${grey}">${esc(page)}</p>`);
    writeSlide(o, opts, id, s.name || id, s.xml, s.pictures, place, {
      take: part => part.band === 'root' && CHROME.has(part.name), heading: part => part.band === 'root' && part.name === 'title', ...(before.length ? {before: before.join('\n')} : {}),
      ...(footer ? {style: `padding:${MARGIN}px ${MARGIN}px ${MARGIN + FOOTER}px`, footer: true} : {}), ...(s.notes ? {notes: s.notes} : {})});
  });
  return finish(o, opts, opts.deckTitle ?? (deckSlides[0]?.name || 'Deck'));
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
