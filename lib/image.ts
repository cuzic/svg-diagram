// image(): a picture placed as a part, with marks (outlines for spotlight / connect) and label plates over it.
//
// The file is read ONCE, when image() is called (lib/image-file.ts, the only part that touches the disk), and embedded as a data URI,
// so the SVG is self-contained (no file next to it, no network). Everything here works on the band: layout needs only the picture's
// size, and the pixels are never inspected.
//
// Because the pixels are unknown, the contrast of text drawn on them cannot be checked. So the DSL gives text over an image no way to sit
// on the bare picture: every label is drawn on an opaque plate (a tone's fill), and the contrast lint treats a text over an <image> that
// has no opaque shape behind it as a finding (svg-lint.ts).
import {textWidth} from './atoms.ts';
import {toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {FontFamily, LabelRole, Roles, WidthOf} from './types/core.ts';
import type {ImageBadge, ImageBand, ImageLabel, ImageMark, ImageNote, ImageSide, LaidOutImage, LaidOutImagePlate} from './types/image.ts';
import {wrapText} from './wrap.ts';
import {must} from './must.ts';

/** Larger than this and rules.ts warns (`image-large`): the whole file travels inside every SVG, and again in every reveal stage. */
export const IMAGE_WARN_BYTES = 300 * 1024;

export function largeImageWarning(bytes: number): string | undefined {
  if (bytes <= IMAGE_WARN_BYTES) return undefined;
  return `画像（${Math.round(bytes / 1024)} KB）が大きい。SVG に埋め込まれ、段階表示の各ファイルにも入る。解像度を下げるか圧縮する（${IMAGE_WARN_BYTES / 1024} KB 以下が目安）`;
}

const PLATE_PAD_X = 8, PLATE_H_EXTRA = 14, MARK_STROKE = 3;

/** The font-size of a label plate: its own role, else the picture's, else 'note'. Read at call time (fill mode rewrites ROLES). */
const sizeOf = (band: ImageBand, roles: Roles, role?: LabelRole): number => roles[role ?? band.labelRole ?? 'note'];

/** Space between the picture's edge and the parts laid over it (`pad` overrides). */
export const IMAGE_PAD = 16;
/** Space between the picture and the notes' column (`notes: 'right' | 'left'`). */
export const NOTE_COL_GAP = 24;
const NOTE_PAD_X = 10, NOTE_PAD_Y = 6, NOTE_LINE = 1.35, NOTE_MAX_W = 240;

type Box = {x: number; y: number; w: number; h: number};
/** The region of the file shown, in its pixels (the whole file without `crop`). Throws when a crop in px is not inside the file. */
export function sourceOf(band: ImageBand): Box {
  const W = band.naturalW, H = band.naturalH;
  if (!band.crop) return {x: 0, y: 0, w: W, h: H};
  const [x, y, w, h] = band.crop;
  const r = band.units === 'px' ? {x, y, w, h} : {x: x * W, y: y * H, w: w * W, h: h * H};
  if (r.x < -0.5 || r.y < -0.5 || r.x + r.w > W + 0.5 || r.y + r.h > H + 0.5) throw new Error(`image(${band.src}): crop ${JSON.stringify(band.crop)} is not inside the file (${W}x${H}px)`);
  return r;
}
/** The width of the notes' column, or 0 when the notes go over the picture. */
export function notesColumn(band: ImageBand, cw: number): number {
  if (band.notes !== 'right' && band.notes !== 'left') return 0;
  return Math.round(band.notesWidth ?? clamp(Math.round(cw * 0.3), 160, 280));
}
/** The picture's drawn size in a content width `cw`: the one place it is worked out, so the width pass and the layout agree. */
export function imageSize(band: ImageBand, cw: number): {w: number; h: number} {
  if (band.unresolved) throw new Error(`image(${band.src}): the picture was not read — draw or check the diagram through renderDiagram() / checkDiagram() (they read it from the source's folder)`);
  const src = sourceOf(band), ar = src.w / src.h, col = notesColumn(band, cw), room = col ? cw - col - NOTE_COL_GAP : cw;
  if (room < 40) throw new Error(`image(): the notes' column (${col}px) leaves no room for the picture in ${cw}px (make notesWidth smaller or the diagram wider)`);
  let w = Math.min(band.width ?? room, room), h = w / ar;
  if (band.height !== undefined) { h = band.height; w = h * ar; if (w > room) { w = room; h = w / ar; } }
  return {w: Math.round(w), h: Math.round(h)};
}

const noteOf = (m: ImageMark): ImageNote | undefined => m.note === undefined ? undefined : typeof m.note === 'string' ? {text: m.note} : m.note;

/** Every string an image() draws, registered before its geometry is calculated. */
export function imageTexts(band: ImageBand, roles: Roles): [string, number, number, FontFamily][] {
  return [
    ...(band.marks ?? []).flatMap(m => m.label ? [[m.label, sizeOf(band, roles, m.role)] as const] : []),
    ...(band.labels ?? []).map(l => [l.text, sizeOf(band, roles, l.role)] as const),
    ...(band.marks ?? []).flatMap(m => { const n = noteOf(m); return n ? n.text.split('\n').map(t => [t, sizeOf(band, roles, n.role)] as const) : []; }),
  ].map(([t, S]) => [t, S, 700, 'sans']);
}

type Life = {reveal?: number; until?: number};
/** When a mark / label is on screen: never before the picture (the later reveal) and never after it (the earlier until). */
function lifeOf(band: ImageBand, x: Life): Life {
  const reveal = Math.max(band.reveal ?? 0, x.reveal ?? 0), until = band.until === undefined ? x.until : x.until === undefined ? band.until : Math.min(band.until, x.until);
  return {...(reveal ? {reveal} : {}), ...(until === undefined ? {} : {until})};
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(Math.max(n, lo), Math.max(lo, hi));
const hits = (a: Box, b: Box, m = 0): boolean => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const within = (a: Box, o: Box, m = 0): boolean => a.x >= o.x + m - 0.01 && a.y >= o.y + m - 0.01 && a.x + a.w <= o.x + o.w - m + 0.01 && a.y + a.h <= o.y + o.h - m + 0.01;
const holds = (a: Box, b: Box): boolean => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
const area = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
type Seg = [x1: number, y1: number, x2: number, y2: number];
/** Whether the segment passes through the inside of `r` (Liang–Barsky); touching the edge does not count. */
export function segHits([x1, y1, x2, y2]: Seg, r: Box, m = 0): boolean {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - (r.x - m)], [dx, r.x + r.w + m - x1], [-dy, y1 - (r.y - m)], [dy, r.y + r.h + m - y1]] as const) {
    if (p === 0) { if (q <= 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
    if (t0 >= t1) return false;
  }
  return t1 - t0 > 1e-6;
}
const cross = ([a, b, c, d]: Seg, [e, f, g, h]: Seg): boolean => {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return o(a, b, c, d, e, f) * o(a, b, c, d, g, h) < 0 && o(e, f, g, h, a, b) * o(e, f, g, h, c, d) < 0;
};
/** The shortest straight link between two boxes that do not overlap: from the edge of `a` to the edge of `b` (along a shared row or column when they have one). */
export function linkBoxes(a: Box, b: Box): Seg {
  const axis = (a0: number, a1: number, b0: number, b1: number): [number, number] => {
    const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
    if (lo <= hi) { const c = (lo + hi) / 2; return [c, c]; }
    return a1 < b0 ? [a1, b0] : [a0, b1];
  };
  const [x1, x2] = axis(a.x, a.x + a.w, b.x, b.x + b.w), [y1, y2] = axis(a.y, a.y + a.h, b.y, b.y + b.h);
  return [x1, y1, x2, y2];
}

type Placing = {box: Box; line: Seg; clash?: string};
type Obstacle = Box & {what: string; soft?: boolean};
/**
 * Where a note / zoom of size bw x bh goes over the picture `pic`, next to its target `r`: the nearest place (sides in `order`, gaps from 16px)
 * inside the picture, clear of every obstacle, whose leader line passes through no obstacle but its own target and crosses no other line.
 * When there is none, the place that hides least (`clash` says what it covers).
 */
function placeNear(r: Box, bw: number, bh: number, pic: Box, side: ImageSide, obstacles: readonly Obstacle[], lines: readonly Seg[], own: Box): Placing {
  const order = side === 'auto' ? ['right', 'left', 'below', 'above'] as const : [side] as const;
  const M = 4, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  let best: {cost: number; p: Placing} | undefined;
  const consider = (box: Box, rank: number, gap: number) => {
    if (!within(box, pic, M)) return;
    const line = linkBoxes(box, r);
    let cost = gap + rank * 12 + 0.4 * Math.hypot(box.x + box.w / 2 - cx, box.y + box.h / 2 - cy) / 4;
    let clash: string | undefined;
    for (const o of obstacles) {
      if (o === own) continue;
      const a = area(box, {x: o.x - 2, y: o.y - 2, w: o.w + 4, h: o.h + 4});
      if (a > 0) { cost += (o.soft ? 4000 : 100000) + a; clash ??= o.what; }
      else if (!holds(o, own) && segHits(line, o, 1)) { cost += o.soft ? 3000 : 50000; clash ??= `${o.what} (its line)`; }
    }
    for (const l of lines) if (cross(line, l)) cost += 600;
    if (!best || cost < best.cost) best = {cost, p: {box, line, ...(clash ? {clash} : {})}};
  };
  order.forEach((s, rank) => {
    for (const gap of [16, 28, 44, 64, 96, 140, 200]) {
      const along: number[] = [];
      if (s === 'right' || s === 'left') {
        for (const t of [cy - bh / 2, r.y, r.y + r.h - bh]) along.push(t);
        for (let t = pic.y + M; t <= pic.y + pic.h - bh - M; t += 8) along.push(t);
        const x = s === 'right' ? r.x + r.w + gap : r.x - gap - bw;
        for (const t of along) consider({x, y: t, w: bw, h: bh}, rank, gap);
      } else {
        for (const t of [cx - bw / 2, r.x, r.x + r.w - bw]) along.push(t);
        for (let t = pic.x + M; t <= pic.x + pic.w - bw - M; t += 8) along.push(t);
        const y = s === 'below' ? r.y + r.h + gap : r.y - gap - bh;
        for (const t of along) consider({x: t, y, w: bw, h: bh}, rank, gap);
      }
    }
  });
  if (best) return best.p;
  // nowhere inside the picture: at its edge nearest the target, flagged
  const box = {x: clamp(r.x + r.w + 16, pic.x, pic.x + pic.w - bw), y: clamp(cy - bh / 2, pic.y, pic.y + pic.h - bh), w: bw, h: bh};
  return {box, line: linkBoxes(box, r), clash: 'the picture (it has no room for it)'};
}

export function layoutImage(band: ImageBand, x: number, y: number, cw: number, widthOf: WidthOf, roles: Roles): LaidOutImage {
  const {w, h} = imageSize(band, cw);
  const col = notesColumn(band, cw), total = w + (col ? NOTE_COL_GAP + col : 0);
  const x0 = x + Math.round(band.align === 'left' ? 0 : band.align === 'right' ? cw - total : (cw - total) / 2);
  const ix = band.notes === 'left' ? x0 + col + NOTE_COL_GAP : x0, colX = band.notes === 'left' ? x0 : ix + w + NOTE_COL_GAP;
  const src = sourceOf(band), sx = w / src.w, sy = h / src.h;
  const pic: Box = {x: ix, y, w, h};
  // a rect / point in the picture's units -> px of the drawing
  const px = band.units === 'px';
  const where = (r: readonly number[], what: string): Box => {
    const [a = 0, b = 0, c = 0, d = 0] = r;
    const f = px ? [(a - src.x) / src.w, (b - src.y) / src.h, c / src.w, d / src.h] : [a, b, c, d];
    const [fx = 0, fy = 0, fw = 0, fh = 0] = f;
    if (fx < -0.001 || fy < -0.001 || fx + fw > 1.001 || fy + fh > 1.001) throw new Error(`image(${band.src}): ${what} ${JSON.stringify(r)} is not inside the picture${px ? ` (the ${band.crop ? 'crop' : 'file'} is [${Math.round(src.x)}, ${Math.round(src.y)}, ${Math.round(src.w)}, ${Math.round(src.h)}] px)` : ''}`);
    return {x: Math.round(ix + fx * w), y: Math.round(y + fy * h), w: Math.round(fw * w), h: Math.round(fh * h)};
  };
  const point = (p: readonly number[], what: string): [number, number] => { const r = where([p[0] ?? 0, p[1] ?? 0, 0, 0], what); return [r.x, r.y]; };
  const out: LaidOutImage = {
    type: 'image', id: band.id, x: ix, y, w, h, href: band.href, alt: band.alt, bytes: band.bytes, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}),
    marks: [], plates: [], notes: [], zooms: [], redact: [], clicks: [], anchors: [], scale: Math.min(sx, sy),
    ...(band.textPx === undefined ? {} : {textPx: band.textPx}), ...(band.minScale === undefined ? {} : {minScale: band.minScale}),
    ...(band.children?.length ? {backdrop: true} : {}),
  };
  if (band.crop) out.file = {x: ix - src.x * sx, y: y - src.y * sy, w: band.naturalW * sx, h: band.naturalH * sy};
  const plateBox = (text: string, role: LabelRole | undefined) => {
    const S = sizeOf(band, roles, role), plateH = Math.ceil((S + PLATE_H_EXTRA) / 4) * 4; // a multiple of 4: the plate sits on the 4px grid
    return {S, plateH, pw: Math.ceil(textWidth(widthOf, text, S, 700) + 2 * PLATE_PAD_X)};
  };
  const plate = (text: string, px0: number, py: number, anchor: 'start' | 'middle' | 'end', tone: ImageMark['tone'], life: Life, role: LabelRole | undefined, mark?: number) => {
    const {S, plateH, pw} = plateBox(text, role);
    const left = clamp(anchor === 'start' ? px0 : anchor === 'middle' ? px0 - pw / 2 : px0 - pw, ix, ix + w - pw);
    const top = clamp(py, y, y + h - plateH);
    return {x: Math.round(left), y: Math.round(top), w: pw, h: plateH, text, size: S, tone: tone ?? 'plain', ...life, ...(mark === undefined ? {} : {mark})};
  };
  const marks = band.marks ?? [];
  const rects = marks.map((m, i) => where(m.rect, `mark ${i + 1} rect`));
  marks.forEach((m, i) => {
    const r = must(rects[i]), life = lifeOf(band, m);
    out.marks.push({...r, id: m.id, tone: m.tone ?? 'accent', ...life});
    if (m.id) out.anchors.push({...r, id: m.id});
  });
  const labelPlates = (band.labels ?? []).map((l, i) => { const [lx, ly] = point(l.at, `label ${i + 1} at`), {plateH} = plateBox(l.text, l.role); return plate(l.text, lx, ly - plateH / 2, l.anchor ?? 'start', l.tone, lifeOf(band, l), l.role); });
  // a mark's label: a tab on its top-left corner inside it, or outside one of its sides (badge)
  const markPlates: LaidOutImagePlate[] = [];
  marks.forEach((m, i) => {
    if (!m.label) return;
    const r = must(rects[i]), life = lifeOf(band, m), {plateH, pw} = plateBox(m.label, m.role), G = 4;
    const at: Record<Exclude<ImageBadge, 'auto'>, [number, number]> = {
      inside: [r.x, r.y], 'outside-left': [r.x - pw - G, r.y], 'outside-top': [r.x, r.y - plateH - G], 'outside-right': [r.x + r.w + G, r.y], 'outside-bottom': [r.x, r.y + r.h + G],
    };
    const mode = m.badge ?? band.badge ?? 'inside';
    let spot = mode === 'auto' ? undefined : at[mode];
    if (!spot) {
      const free = (p: [number, number]) => {
        const b = {x: p[0], y: p[1], w: pw, h: plateH};
        return within(b, pic) && !rects.some((o, k) => k !== i && !holds(o, r) && hits(b, o, 2)) && ![...markPlates, ...labelPlates].some(q => hits(b, q, 2));
      };
      spot = (['outside-left', 'outside-top', 'outside-right', 'outside-bottom'] as const).map(k => at[k]).find(free) ?? at.inside;
    }
    markPlates.push(plate(m.label, spot[0], spot[1], 'start', m.tone ?? 'accent', life, m.role, i));
  });
  out.plates.push(...markPlates, ...labelPlates);

  // zooms and notes: what they keep off, and their lines so far
  const obstacles: Obstacle[] = [
    ...rects.map((r, i) => ({x: r.x - MARK_STROKE, y: r.y - MARK_STROKE, w: r.w + 2 * MARK_STROKE, h: r.h + 2 * MARK_STROKE, what: `mark ${i + 1}`})),
    ...out.plates.map(p => ({...p, what: `label "${p.text}"`})),
    ...(band.avoid ?? []).map((a, i) => ({...where(a, `avoid ${i + 1}`), what: `avoid ${i + 1}`, soft: true})),
  ];
  const lines: Seg[] = [];
  for (const [i, c] of (band.clicks ?? []).entries()) {
    const [cx, cy] = point(c.at, `click ${i + 1} at`);
    out.clicks.push({x: cx, y: cy, tone: c.tone ?? 'danger', ...lifeOf(band, c)});
    obstacles.push({x: cx - 20, y: cy - 20, w: 44, h: 48, what: `click ${i + 1}`});
  }
  // the column beside the picture: items take turns down it, each as near its target's height as the ones above allow
  const column: {target: Box; w: number; h: number; put: (box: Box, line: Seg) => void}[] = [];
  const zoomTargets = (band.zooms ?? []).map((z, i) => where(z.rect, `zoom ${i + 1} rect`));
  zoomTargets.forEach(r => obstacles.push({...r, what: 'a zoomed region'}));
  (band.zooms ?? []).forEach((z, i) => {
    const r = must(zoomTargets[i]), k = z.scale ?? 2;
    let zw = Math.round(r.w * k), zh = Math.round(r.h * k);
    const cap = col ? col : w - 8;
    if (zw > cap) { zh = Math.round(zh * cap / zw); zw = cap; }
    const life = lifeOf(band, z), tone = z.tone ?? 'accent';
    const put = (box: Box, line: Seg, clash?: string) => {
      out.zooms.push({...box, src: r, tone, line, ...(z.id ? {id: z.id} : {}), ...life, ...(clash ? {clash} : {})});
      if (z.id) out.anchors.push({...box, id: z.id});
      obstacles.push({...box, what: `zoom ${i + 1}`});
      lines.push(line);
    };
    if (col) column.push({target: r, w: zw, h: zh, put});
    else if (z.at) { const [ax, ay] = point(z.at, `zoom ${i + 1} at`), box = {x: ax, y: ay, w: zw, h: zh}; put(box, linkBoxes(box, r)); }
    else { const own = must(obstacles.find(o => o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h && o.what === 'a zoomed region')); const p = placeNear(r, zw, zh, pic, z.side ?? 'auto', obstacles, lines, own); put(p.box, p.line, p.clash); }
  });
  marks.forEach((m, i) => {
    const n = noteOf(m);
    if (!n) return;
    const r = must(rects[i]), S = sizeOf(band, roles, n.role), maxW = Math.max(40, (col || n.maxWidth || NOTE_MAX_W) - 2 * NOTE_PAD_X);
    const lines0 = n.text.split('\n').flatMap(part => part ? wrapText(part, {maxWidth: maxW, atomWidth: a => widthOf(a, S, 700, 'sans'), mode: 'phrase'}) : ['']);
    const tw = Math.max(...lines0.map(t => textWidth(widthOf, t, S, 700)));
    const bw = col || Math.ceil(tw + 2 * NOTE_PAD_X), bh = Math.ceil((lines0.length * S * NOTE_LINE + 2 * NOTE_PAD_Y) / 4) * 4;
    const tone = n.tone ?? (m.tone === 'danger' ? 'solid-danger' : 'solid'), life = lifeOf(band, m);
    const put = (box: Box, line: Seg, clash?: string) => {
      out.notes.push({...box, lines: lines0, size: S, tone, ink: m.tone ?? 'accent', line, mark: i, ...life, ...(clash ? {clash} : {})});
      obstacles.push({...box, what: `the note "${n.text.slice(0, 16)}"`});
      lines.push(line);
    };
    if (col) column.push({target: r, w: bw, h: bh, put});
    else if (n.at) { const [ax, ay] = point(n.at, `mark ${i + 1} note at`), box = {x: ax, y: ay, w: bw, h: bh}; put(box, linkBoxes(box, r)); }
    else { const own = must(obstacles[i]); const p = placeNear(r, bw, bh, pic, n.side ?? 'auto', obstacles, lines, own); put(p.box, p.line, p.clash); }
  });
  let bottom = y + h;
  if (column.length) {
    const GAP = 8;
    const order = column.map((c, k) => ({c, k, want: c.target.y + c.target.h / 2 - c.h / 2})).sort((a, b) => a.want - b.want || a.k - b.k);
    let next = y;
    const tops = order.map(o => { const t = Math.max(Math.round(o.want), next); next = t + o.c.h + GAP; return t; });
    // pull the stack back up when it runs past the picture's foot and there is room above
    let over = next - GAP - (y + h);
    for (let j = tops.length - 1; j >= 0 && over > 0; j--) {
      const above = j === 0 ? y : must(tops[j - 1]) + must(order[j - 1]).c.h + GAP, slack = must(tops[j]) - above;
      const take = Math.min(slack, over);
      for (let q = j; q < tops.length; q++) tops[q] = must(tops[q]) - take;
      over -= take;
    }
    order.forEach((o, j) => {
      const t = must(tops[j]), bx = band.notes === 'left' ? colX + col - o.c.w : colX, box = {x: bx, y: t, w: o.c.w, h: o.c.h}, r = o.c.target;
      // a level line where the item and its target share a height, else from the item's side to the nearest point of the target's side
      const ly = clamp(r.y + r.h / 2, t + 6, t + o.c.h - 6), ty = clamp(ly, r.y, r.y + r.h);
      const line: Seg = band.notes === 'left' ? [bx + o.c.w, ly, r.x, ty] : [bx, ly, r.x + r.w, ty];
      o.c.put(box, line);
      bottom = Math.max(bottom, t + o.c.h);
    });
  }
  for (const [i, rd] of (band.redact ?? []).entries()) out.redact.push({...where(rd.rect, `redact ${i + 1} rect`), style: rd.style ?? 'fill', tone: rd.tone ?? 'muted'});
  if (col || bottom > y + h) out.outer = {x: x0, y, w: total, h: Math.round(bottom - y)};
  return out;
}

/** What a plate in a tone looks like: fill, outline and text colour keys. */
export const plateStyle = (tones: ToneEnv, tone: ImageLabel['tone'] | undefined) => {
  const t = toneStyle(tones, tone ?? 'plain');
  return {fill: t.fill, stroke: t.stroke ?? t.fill, text: t.text, ink: t.ink};
};
export {MARK_STROKE};
