// ADR 0122: parts (read.ts) → one <section> of Claude's Slides type. Coordinates are scaled by k and moved by (ox, oy) as they are
// written (Slides drops transform: scale). Counts what it wrote how in `stats`; a picture is written by the caller (`picture`, D5).
import type {Pt} from '../pptx/geom.ts';
import {at, kid, kids, type El} from './xml.ts';
import {CONNECTOR_BANDS_OF, type Part, type Stats} from './read.ts';
import {must} from '../must.ts';

const bump = (s: Stats, k: string, n = 1): void => { s[k] = (s[k] ?? 0) + n; };
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f1 = (v: number): string => String(Math.round(v * 10) / 10);
const HEAD: Record<string, string> = {none: 'none', triangle: 'filled', stealth: 'filled', arrow: 'open', diamond: 'diamond', oval: 'dot'};

export interface Placement {k: number; ox: number; oy: number}
/** A box of the slide (px on the 1920×1080 canvas), for the D7 checks. */
/** `painted`: it draws something across its box (a fill, an outline, a picture, a table); a text box only draws its words, which may be narrower. */
export interface Placed {name: string; x: number; y: number; w: number; h: number; painted: boolean}
export interface Written {html: string; minPx: number; smallRuns: number; boxes: Placed[]; cells: number; /** The largest table's rows and columns. */ rows: number; cols: number}
/** Writes a picture (an <svg> or an <img>) at the slide's px: `svg` is the PPTX writer's picture, `name` its shape's name. */
export type PictureWriter = (svg: string, box: {x: number; y: number; w: number; h: number}, name: string) => string;

/** A deck's slide (D4, D6): which text parts are headings, what goes first (the chrome, at the type's places), the section's own style
 *  (a footer's padding), and the speaker notes (the last child, an <aside>). */
export interface SectionExtras {heading?: (part: Part) => boolean; before?: string; style?: string; notes?: string; /** Parts the caller writes itself (the chrome): left out here. */ take?: (part: Part) => boolean; /** The slide has the type's footer row (the D7 margin check stops above it). */ footer?: boolean}

export function writeSection(id: string, parts: Part[], bg: string | undefined, p: Placement, stats: Stats, picture: PictureWriter, extras: SectionExtras = {}): Written {
  const X = (x: number): number => p.ox + x * p.k, Y = (y: number): number => p.oy + y * p.k, S = (v: number): number => v * p.k;
  const out: string[] = [];
  let minPx = Infinity, smallRuns = 0, cells = 0, rows = 0, cols = 0;
  const boxes: Placed[] = [];
  const buckets = new Map<string, {d: string; paint: Part['paint']; fill: boolean}[]>();
  const bucketBox = new Map<string, {x0: number; y0: number; x1: number; y1: number}>();
  // ADR 0122 D2: consecutive svg-bound items of one band share an <svg>; any other part in between starts the next one
  let open = '', opened = 0;
  const toBucket = (bandName: string, d: string, paint: Part['paint'], fill: boolean, pts: Pt[]): void => {
    if (!open.startsWith(bandName + '#') || out[out.length - 1] !== `<!--svg:${open}-->`) { open = `${bandName}#${++opened}`; buckets.set(open, []); out.push(`<!--svg:${open}-->`); }
    const band = open;
    must(buckets.get(band)).push({d, paint, fill});
    const b = bucketBox.get(band) ?? {x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity};
    for (const q of pts) { b.x0 = Math.min(b.x0, q.x); b.y0 = Math.min(b.y0, q.y); b.x1 = Math.max(b.x1, q.x); b.y1 = Math.max(b.y1, q.y); }
    bucketBox.set(band, b);
  };

  const runsHtml = (runs: {text: string; px: number; bold: boolean; color: string}[], base: {color: string; bold: boolean}): string => runs.map(r => {
    const px = S(r.px); minPx = Math.min(minPx, px); if (px < 24) smallRuns++;
    const t = esc(r.text).replace(/\t/g, '&#9;');
    const st = [r.color !== base.color ? `color:${r.color}` : '', r.bold !== base.bold ? `font-weight:${r.bold ? 700 : 400}` : ''].filter(Boolean).join(';');
    return st ? `<span style="${st}">${t}</span>` : t;
  }).join('');

  const textPs = (part: Part, x: number, y: number, w: number, h: number, local: boolean): string => {
    const tf = must(part.text);
    const total = tf.paras.reduce((s, q) => s + q.before + q.lines.length * q.pitch, 0);
    let top = tf.anchor === 't' ? tf.t : tf.anchor === 'b' ? h - tf.b - total : tf.t + (h - tf.t - tf.b - total) / 2;
    return tf.paras.map(q => {
      top += q.before;
      const first = q.lines.flat()[0];
      const base = {color: first?.color ?? '#000000', bold: first?.bold ?? false};
      const tabs = q.tabs.length ? ` data-tabs="${q.tabs.map(t => (t.align === 'r' ? 'r' : t.align === 'ctr' ? 'c' : '') + Math.round(S(t.pos))).join(' ')}"` : '';
      const left = (local ? 0 : x) + S(tf.l + q.marL), width = w - S(tf.l + q.marL + tf.r);
      const s = `<p${tabs} style="position:absolute;left:${f1(left)}px;top:${f1((local ? 0 : y) + S(top))}px;width:${f1(width)}px;margin:0;white-space:nowrap;font-size:${f1(S(first?.px ?? 14))}px;line-height:${f1(S(q.pitch))}px;text-align:${q.align};color:${base.color};font-weight:${base.bold ? 700 : 400}">${q.lines.map(l => runsHtml(l, base)).join('<br>')}</p>`;
      top += q.lines.length * q.pitch;
      return s;
    }).join('');
  };

  const fillCss = (pt: NonNullable<Part['paint']>): string => [
    pt.fill ? `background:${pt.fillAlpha !== undefined ? rgba(pt.fill, pt.fillAlpha) : pt.fill}` : '',
    pt.stroke ? `border:${f1(Math.max(0.5, S(pt.strokeW)))}px ${pt.dash ? 'dashed' : 'solid'} ${pt.stroke}` : ''].filter(Boolean).join(';');

  const connector = (pts: Pt[], pt: NonNullable<Part['paint']>, startHead: boolean, endHead: boolean): string => {
    const st = `color:${pt.stroke ?? '#000000'};border-width:${f1(Math.max(1, S(pt.strokeW)))}px${pt.dash ? ';border-style:dashed' : ''}`;
    const hs = startHead ? HEAD[pt.head] ?? 'filled' : 'none', he = endHead ? HEAD[pt.tail] ?? 'filled' : 'none';
    const one = (a: Pt, b: Pt, route: string, s: string, e: string): string =>
      `<x-connector x1="${f1(X(a.x))}" y1="${f1(Y(a.y))}" x2="${f1(X(b.x))}" y2="${f1(Y(b.y))}"${route === 'straight' ? '' : ` route="${route}"`} head-start="${s}" head-end="${e}" style="${st}"></x-connector>`;
    const n = pts.length - 1, a = must(pts[0]), b = must(pts[n]);
    const axis = pts.slice(1).every((q, i) => Math.abs(q.x - must(pts[i]).x) < 0.01 || Math.abs(q.y - must(pts[i]).y) < 0.01);
    if (n === 1) { bump(stats, 'x-connector straight'); return one(a, b, 'straight', hs, he); }
    if (axis && n === 2) { bump(stats, 'x-connector hv/vh'); return one(a, b, Math.abs(must(pts[1]).y - a.y) < 0.01 ? 'hv' : 'vh', hs, he); }
    if (axis && n === 3) {
      const horizFirst = Math.abs(must(pts[1]).y - a.y) < 0.01, dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
      const along = horizFirst ? dx >= dy : dy > dx;
      const mid = horizFirst ? Math.abs(must(pts[1]).x - (a.x + b.x) / 2) : Math.abs(must(pts[1]).y - (a.y + b.y) / 2);
      if (along && mid <= 0.5) { bump(stats, 'x-connector elbow'); return one(a, b, 'elbow', hs, he); }
    }
    bump(stats, `x-connector chain (${axis ? 'right angles' : 'diagonal'}, ${n} segments)`);
    return pts.slice(1).map((q, i) => one(must(pts[i]), q, 'straight', i === 0 ? hs : 'none', i === n - 1 ? he : 'none')).join('');
  };

  for (const part of parts) {
    const x = X(part.x), y = Y(part.y), w = S(part.w), h = S(part.h), pt = part.paint;
    if (part.kind === 'line') {
      const xs = must(part.pts).map(q => X(q.x)), ys = must(part.pts).map(q => Y(q.y));
      boxes.push({name: part.name, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), painted: true});
    } else boxes.push({name: part.name, x, y, w, h, painted: part.kind !== 'shape' || !!(pt?.fill || pt?.stroke)});
    if (part.kind === 'line') {
      const pts = must(part.pts);
      if (CONNECTOR_BANDS_OF(part)) out.push(connector(pts, must(pt), true, true));
      else { toBucket(part.band, 'M' + pts.map(q => `${f1(X(q.x))} ${f1(Y(q.y))}`).join(' L'), pt, false, pts.map(q => ({x: X(q.x), y: Y(q.y)}))); bump(stats, 'line → svg (band ' + part.band + ')'); }
      continue;
    }
    if (part.kind === 'pic') { out.push(picture(must(part.svg), {x, y, w, h}, part.name)); bump(stats, 'picture'); continue; }
    if (part.kind === 'table') { const trs = kids(must(part.table), 'a:tr'); cells += trs.reduce((s, tr) => s + kids(tr, 'a:tc').length, 0); rows = Math.max(rows, trs.length); cols = Math.max(cols, ...trs.map(tr => kids(tr, 'a:tc').length)); out.push(tableHtml(must(part.table), x, y, w, p.k, stats, px => { minPx = Math.min(minPx, px); if (px < 24) smallRuns++; })); continue; }
    const geo = must(part.geo);
    if (geo.k === 'path' && geo.open && !pt?.fill) {
      const seg = geo.segs?.length === 1 ? must(geo.segs[0]) : null;
      if (seg && seg.length - 1 <= 5 && CONNECTOR_BANDS_OF(part)) { out.push(connector(seg.map(q => ({x: q.x + part.x, y: q.y + part.y})), must(pt), true, true)); bump(stats, 'custGeom line → x-connector'); }
      else { toBucket(part.band, shiftPath(geo.subpaths.flat().join(' '), part.x, part.y, X, Y), pt, false, [{x, y}, {x: x + w, y: y + h}]); bump(stats, 'custGeom line → svg (band ' + part.band + (geo.segs?.length === 1 ? '' : ', not one straight subpath') + ')'); }
      if (part.text) out.push(textPs(part, x, y, w, h, false));
      continue;
    }
    if (geo.k === 'path' && geo.subpaths.length > 1) {
      toBucket(part.band, shiftPath(geo.subpaths.flat().join(' '), part.x, part.y, X, Y), pt, true, [{x, y}, {x: x + w, y: y + h}]); bump(stats, 'multi-subpath shape → svg');
      if (part.text) out.push(textPs(part, x, y, w, h, false));
      continue;
    }
    const box = `position:absolute;left:${f1(x)}px;top:${f1(y)}px;width:${f1(w)}px;height:${f1(h)}px;box-sizing:border-box`;
    if (geo.k === 'rect' || geo.k === 'round') {
      const radius = geo.k === 'round' ? `;border-radius:${f1(S(geo.r))}px` : '';
      const tf = part.text;
      const sizes = new Set(tf?.paras.flatMap(q => q.lines.flat().map(r => r.px)) ?? []), aligns = new Set(tf?.paras.map(q => q.align) ?? []);
      if (tf && sizes.size === 1 && aligns.size === 1 && tf.paras.every(q => !q.tabs.length && !q.marL && !q.before) && new Set(tf.paras.map(q => q.pitch)).size === 1) {
        const q0 = must(tf.paras[0]), first = must(q0.lines.flat()[0]), base = {color: first.color, bold: first.bold};
        const lines = tf.paras.flatMap(q => q.lines);
        const tag = extras.heading?.(part) ? 'h2' : 'p';
        out.push(`<${tag} style="${box};${fillCss(must(pt))}${radius};padding:${f1(S(tf.t))}px ${f1(S(tf.r))}px ${f1(S(tf.b))}px ${f1(S(tf.l))}px;margin:0;white-space:nowrap;font-size:${f1(S(first.px))}px;line-height:${f1(S(q0.pitch))}px;text-align:${q0.align};align-content:${tf.anchor === 't' ? 'start' : tf.anchor === 'b' ? 'end' : 'center'};color:${base.color};font-weight:${base.bold ? 700 : 400}">${lines.map(l => runsHtml(l, base)).join('<br>')}</${tag}>`);
        bump(stats, `box → one <${tag}>`);
      } else if (tf) {
        out.push(`<div style="${box};${fillCss(must(pt))}${radius}">${textPs(part, 0, 0, w, h, true)}</div>`);
        bump(stats, 'box (mixed text) → painted <div> + <p>s');
      } else if (pt?.fill || pt?.stroke) { out.push(`<div style="${box};${fillCss(must(pt))}${radius}"></div>`); bump(stats, 'box without text → <div>'); }
      continue;
    }
    const shape = geo.k === 'ellipse' ? `<x-shape kind="ellipse" style="position:absolute;left:0;top:0;width:${f1(w)}px;height:${f1(h)}px;${fillCss(must(pt))}"></x-shape>`
      : `<x-shape kind="rect" outline="${outlinePct(must(geo.subpaths[0]).join(' '), geo.w, geo.h)}" style="position:absolute;left:0;top:0;width:${f1(w)}px;height:${f1(h)}px;${fillCss(must(pt))}"></x-shape>`;
    bump(stats, geo.k === 'ellipse' ? 'ellipse → x-shape' : 'custGeom → x-shape outline');
    out.push(part.text ? `<div data-group style="${box}">${shape}${textPs(part, 0, 0, w, h, true)}</div>` : `<div style="${box}">${shape}</div>`);
  }

  // each band's svg-bound lines and shapes: one <svg> where its first member was
  let html = out.join('\n');
  for (const [band, items] of buckets) {
    const b = must(bucketBox.get(band)), pad = 8;
    const vb = {x: Math.floor(b.x0 - pad), y: Math.floor(b.y0 - pad), w: Math.ceil(b.x1 - b.x0 + 2 * pad), h: Math.ceil(b.y1 - b.y0 + 2 * pad)};
    const body = items.map(it => `<path d="${it.d}" fill="${it.fill && it.paint?.fill ? it.paint.fill : 'none'}"${it.paint?.fillAlpha !== undefined && it.fill ? ` fill-opacity="${it.paint.fillAlpha}"` : ''} stroke="${it.paint?.stroke ?? 'none'}" stroke-width="${f1(S(it.paint?.strokeW ?? 0))}"${it.paint?.dash ? ' stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>`).join('');
    html = html.replace(`<!--svg:${band}-->`, () => `<svg aria-label="${esc(band.replace(/#\d+$/, '').replace(/^annot#\d+ /, ''))}" style="position:absolute;left:${vb.x}px;top:${vb.y}px" width="${vb.w}" height="${vb.h}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}">${body}</svg>`);
  }
  const style = [bg ? `background:${bg}` : '', extras.style ?? ''].filter(Boolean).join(';');
  const notes = extras.notes ? `\n<aside>${esc(extras.notes)}</aside>` : '';
  return {html: `<section id="${id}" lang="ja"${style ? ` style="${style}"` : ''}>\n${extras.before ? extras.before + '\n' : ''}${html}${notes}\n</section>\n`, minPx: minPx === Infinity ? 0 : minPx, smallRuns, boxes, cells, rows, cols};
}

const rgba = (hex: string, a: number): string => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${Math.round(a * 1000) / 1000})`;

/** Path data in a box's px, moved to the canvas. */
function shiftPath(d: string, bx: number, by: number, X: (x: number) => number, Y: (y: number) => number): string {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, m => { const v = Number(m); return f1(i++ % 2 === 0 ? X(v + bx) : Y(v + by)); });
}
/** Path data in a box's px, as % of the box (the outline attribute). */
function outlinePct(d: string, w: number, h: number): string {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, m => f1(Number(m) / (i++ % 2 === 0 ? w : h) * 100)).replace(/([MLQCZ])/g, ' $1').trim();
}

/** A picture as an inline <svg> at the slide's px: its own viewBox scaled into the box (Slides needs width/height equal to the viewBox). */
export function inlineSvg(svg: string, box: {x: number; y: number; w: number; h: number}, label: string): string {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1]?.split(/[\s,]+/).map(Number) ?? [0, 0, box.w, box.h];
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>/g, '');
  const W = Math.round(box.w), H = Math.round(box.h);
  return `<svg aria-label="${esc(label)}" style="position:absolute;left:${f1(box.x)}px;top:${f1(box.y)}px" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g transform="scale(${W / must(vb[2])} ${H / must(vb[3])}) translate(${-must(vb[0])} ${-must(vb[1])})">${inner}</g></svg>`;
}

/** A picture to upload (ADR 0122 D5): an <img> with no src, its number in data-upload (`svg-diagram slides --urls` fills the src). */
export function uploadImg(n: number, box: {x: number; y: number; w: number; h: number}, alt: string): string {
  return `<img data-upload="${n}" alt="${esc(alt)}" width="${Math.round(box.w)}" height="${Math.round(box.h)}" style="position:absolute;left:${f1(box.x)}px;top:${f1(box.y)}px;width:${Math.round(box.w)}px;height:${Math.round(box.h)}px;object-fit:contain">`;
}

function tableHtml(tbl: El, x: number, y: number, w: number, k: number, stats: Stats, seen: (px: number) => void): string {
  const EMU = 9525;
  const cols = kids(kid(tbl, 'a:tblGrid'), 'a:gridCol').map(c => Number(c.attrs['w']) / EMU * k);
  const border = (ln: El | undefined): string => {
    if (!ln || kid(ln, 'a:noFill')) return 'none';
    const c = at(ln, 'a:solidFill', 'a:srgbClr')?.attrs['val'];
    return c ? `${f1(Math.max(0.5, Number(ln.attrs['w'] ?? 12700) / EMU * k))}px solid #${c.toLowerCase()}` : 'none';
  };
  const rows = kids(tbl, 'a:tr').map(tr => {
    const cells = kids(tr, 'a:tc').filter(tc => tc.attrs['hMerge'] !== '1' && tc.attrs['vMerge'] !== '1').map(tc => {
      const pr = kid(tc, 'a:tcPr');
      const fill = at(pr, 'a:solidFill', 'a:srgbClr')?.attrs['val'];
      const paras = kids(kid(tc, 'a:txBody'), 'a:p');
      let size = 0;
      const text = paras.map(p => kids(p).filter(c => c.name === 'a:r' || c.name === 'a:br').map(c => {
        if (c.name === 'a:br') return '<br>';
        const rPr = kid(c, 'a:rPr'), px = Number(rPr?.attrs['sz'] ?? 1800) / 100 * 96 / 72 * k; size ||= px; seen(px);
        const col = at(rPr, 'a:solidFill', 'a:srgbClr')?.attrs['val'];
        const t = esc(kid(c, 'a:t')?.children.map(n => 'text' in n ? n.text : '').join('') ?? '');
        return `<span style="${col ? `color:#${col.toLowerCase()};` : ''}font-weight:${rPr?.attrs['b'] === '1' ? 700 : 400}">${t}</span>`;
      }).join('')).join('<br>');
      const algn = at(paras[0], 'a:pPr')?.attrs['algn'];
      const mar = (a: string, d: number): string => f1(Number(pr?.attrs[a] ?? d) / EMU * k);
      const span = tc.attrs['gridSpan'] ? ` colspan="${tc.attrs['gridSpan']}"` : '', rs = tc.attrs['rowSpan'] ? ` rowspan="${tc.attrs['rowSpan']}"` : '';
      return `<td${span}${rs} style="${fill ? `background:#${fill.toLowerCase()};` : ''}padding:${mar('marT', 45720)}px ${mar('marR', 91440)}px ${mar('marB', 45720)}px ${mar('marL', 91440)}px;font-size:${f1(size || 18)}px;text-align:${algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left'};vertical-align:${pr?.attrs['anchor'] === 'ctr' ? 'middle' : pr?.attrs['anchor'] === 'b' ? 'bottom' : 'top'};border-left:${border(kid(pr, 'a:lnL'))};border-right:${border(kid(pr, 'a:lnR'))};border-top:${border(kid(pr, 'a:lnT'))};border-bottom:${border(kid(pr, 'a:lnB'))};white-space:nowrap">${text}</td>`;
    }).join('');
    return `<tr style="height:${f1(Number(tr.attrs['h'] ?? 0) / EMU * k)}px">${cells}</tr>`;
  }).join('');
  bump(stats, 'table → <table data-cells>');
  return `<table data-cells style="position:absolute;left:${f1(x)}px;top:${f1(y)}px;width:${f1(w)}px;border-collapse:collapse"><colgroup>${cols.map(c => `<col style="width:${f1(c)}px">`).join('')}</colgroup>${rows}</table>`;
}
