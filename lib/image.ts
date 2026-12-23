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
import {wrapStyledAtoms} from './wrap.ts';
import {splitAtoms} from './atoms.ts';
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
/** A note or badge that covers this share of the picture's content (read from its pixels) is reported (image-note-covers-content). */
export const COVERS_WARN = 0.15;
const NOTE_PAD_X = 10, NOTE_PAD_Y = 6, NOTE_LINE = 1.35, NOTE_MAX_W = 240;

type Box = {x: number; y: number; w: number; h: number};
/** The region of the file shown, in its pixels (the whole file without `crop`). Throws when a crop in px is not inside the file. */
export function sourceOf(band: ImageBand): Box {
  const W = band.naturalW, H = band.naturalH;
  if (band.cut) return {x: band.cut.x, y: band.cut.y, w: W, h: H}; // the file was cut to the crop when it was read
  if (!band.crop) return {x: 0, y: 0, w: W, h: H};
  const [x, y, w, h] = band.crop;
  const r = band.units === 'px' ? {x, y, w, h} : {x: x * W, y: y * H, w: w * W, h: h * H};
  if (r.x < -0.5 || r.y < -0.5 || r.x + r.w > W + 0.5 || r.y + r.h > H + 0.5) throw new Error(`image(${band.src}): crop ${JSON.stringify(band.crop)} is not inside the file (${W}x${H}px)`);
  return r;
}
/** The redact rects in pixels of the shown region `r` (`r.x`, `r.y`: its corner in the file), widened to whole pixels so no covered pixel is half kept, and cut to the region (ADR 0129). */
export function redactPixels(band: ImageBand, r: Box): (Box & {style: 'fill' | 'blur' | 'pixelate'})[] {
  return (band.redact ?? []).flatMap(rd => {
    const [a = 0, b = 0, c = 0, d = 0] = rd.rect;
    const [fx, fy, fw, fh] = band.units === 'px' ? [a - r.x, b - r.y, c, d] : [a * r.w, b * r.h, c * r.w, d * r.h];
    const x0 = Math.max(0, Math.floor(fx + 1e-6)), y0 = Math.max(0, Math.floor(fy + 1e-6)), x1 = Math.min(r.w, Math.ceil(fx + fw - 1e-6)), y1 = Math.min(r.h, Math.ceil(fy + fh - 1e-6));
    return x1 > x0 && y1 > y0 ? [{x: x0, y: y0, w: x1 - x0, h: y1 - y0, style: rd.style ?? 'fill'}] : [];
  });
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
  if (band.scale !== undefined) {
    const w = src.w * band.scale;
    if (w > room + 0.5) throw new Error(`image(${band.src}): scale ${band.scale} draws the picture ${Math.round(w)}px wide, but there is room for ${Math.round(room)}px${col ? ` beside the notes' column (${col}px)` : ''} — make the diagram ${Math.ceil(w - room)}px wider (diagram({width})), or lower the scale`);
    return {w: Math.round(w), h: Math.round(src.h * band.scale)};
  }
  let w = Math.min(band.width ?? room, room), h = w / ar;
  if (band.height !== undefined) { h = band.height; w = h * ar; if (w > room) { w = room; h = w / ar; } }
  return {w: Math.round(w), h: Math.round(h)};
}

const OPEN = '(（「『[［【', CLOSE = ')）」』]］】';
/** A note's lines: broken between phrases (文節), a bracketed phrase kept on one line when it fits, and the lines made alike in length. */
export function wrapNote(text: string, maxW: number, atomWidth: (atom: string) => number): string[] {
  return text.split('\n').flatMap(part => {
    if (!part.trim()) return [''];
    const atoms = splitAtoms(part).map(t => ({text: t, glue: false}));
    for (let i = 0, open = -1; i < atoms.length; i++) {
      const t = must(atoms[i]).text;
      if (OPEN.includes(t) && open < 0) open = i;
      else if (CLOSE.includes(t) && open >= 0) {
        const width = atoms.slice(open, i + 1).reduce((n, a) => n + atomWidth(a.text), 0);
        if (width <= maxW) for (let k = open + 1; k <= i; k++) must(atoms[k]).glue = true;
        open = -1;
      }
    }
    const wrap = (w: number) => wrapStyledAtoms(atoms, {maxWidth: w, atomWidth: a => atomWidth(a.text), mode: 'bunsetsu'}).map(l => l.map(a => a.text).join('').trim()).filter(Boolean);
    const greedy = wrap(maxW);
    let best = greedy;
    if (greedy.length > 1) for (let w = maxW - 4; w > 40; w -= 4) { const l = wrap(w); if (l.length !== greedy.length) break; best = l; }
    return best;
  });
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

type Placing = {box: Box; line: Seg; clash?: string; cost: number};
const ZOOMED = 'a zoomed region';
/** An outline a line to `own` may pass: one round a note's mark; for a zoom, one round or inside the region it enlarges (its line ends on that region's edge). */
// (an obstacle is an outline grown by its stroke: one flush with the region's edge is still inside it)
const ownsLine = (m: Box, own: Box & {what?: string}): boolean => holds(m, own) || (own.what === ZOOMED && holds({x: own.x - MARK_STROKE, y: own.y - MARK_STROKE, w: own.w + 2 * MARK_STROKE, h: own.h + 2 * MARK_STROKE}, m));
type Obstacle = Box & {what: string; soft?: boolean; /** a mark's own label: the mark's line may pass it */ of?: Box};
/**
 * Where a note / zoom of size bw x bh goes over the picture `pic`, next to its target `r`: the nearest place (sides in `order`, gaps from 16px)
 * inside the picture, clear of every obstacle, whose leader line passes through no obstacle but its own target and crosses no other line.
 * When there is none, the place that hides least (`clash` says what it covers).
 */
function placeNear(r: Box, bw: number, bh: number, pic: Box, side: ImageSide, obstacles: readonly Obstacle[], lines: readonly Seg[], own: Obstacle, content: (b: Box) => number, along: (l: Seg, target: Box) => number = () => 0): Placing {
  if (side !== 'auto') {
    // the side asked for first; when it has no clear room (a clash, or the plate on the picture's text), the best of every side
    const asked = placeNearOn(r, bw, bh, pic, side, obstacles, lines, own, content, along);
    if (!asked.clash && content(asked.box) < COVERS_WARN) return asked;
    const any = placeNearOn(r, bw, bh, pic, 'auto', obstacles, lines, own, content, along);
    return any.cost < asked.cost ? any : asked;
  }
  return placeNearOn(r, bw, bh, pic, side, obstacles, lines, own, content, along);
}

function placeNearOn(r: Box, bw: number, bh: number, pic: Box, side: ImageSide, obstacles: readonly Obstacle[], lines: readonly Seg[], own: Obstacle, content: (b: Box) => number, along: (l: Seg, target: Box) => number): Placing {
  const order = side === 'auto' ? ['right', 'left', 'below', 'above'] as const : [side] as const;
  const M = 4, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  let best: {cost: number; p: Placing} | undefined;
  const consider = (box0: Box, rank: number, gap: number) => {
    // a place that runs past the picture is pushed back inside it (it may then cover something, which the costs weigh)
    const box = within(box0, pic, M) ? box0 : {...box0, x: clamp(box0.x, pic.x + M, pic.x + pic.w - box0.w - M), y: clamp(box0.y, pic.y + M, pic.y + pic.h - box0.h - M)};
    if (!within(box, pic, M)) return;
    if (box !== box0) rank += 2;
    const line = linkBoxes(box, r);
    let cost = gap + rank * 12 + 0.4 * Math.hypot(box.x + box.w / 2 - cx, box.y + box.h / 2 - cy) / 4;
    let clash: string | undefined;
    if (area(box, {x: own.x - 2, y: own.y - 2, w: own.w + 4, h: own.h + 4}) > 0) { cost += 100000; clash = 'its own mark'; }
    for (const o of obstacles) {
      if (o === own) continue;
      const a = area(box, {x: o.x - 2, y: o.y - 2, w: o.w + 4, h: o.h + 4});
      if (a > 0) { cost += (o.soft ? 4000 : 100000) + a; clash ??= o.what; }
      else if (o.of !== r && !ownsLine(o, own) && segHits(line, o, 8)) { cost += o.soft ? 3000 : 50000; clash ??= `${o.what} (its line)`; }
    }
    cost += 3000 * content(box) + 800 * along(line, r); // the picture's own text and lines, read from its pixels, under the plate and the line
    for (const l of lines) {
      if (cross(line, l)) cost += 600;
      if (segHits(l, box, 2)) { cost += 50000; clash ??= 'the line of another note'; } // a plate over another note's line cuts it
    }
    if (!best || cost < best.cost) best = {cost, p: {box, line, cost, ...(clash ? {clash} : {})}};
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
  return {box, line: linkBoxes(box, r), cost: 1e9, clash: 'the picture (it has no room for it)'};
}

/** Every order of `xs` (the given order first). */
function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map(rest => [x, ...rest]));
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
  const clamped: string[] = [];
  const where = (r: readonly number[], what: string, canClamp = false): Box => {
    const [a = 0, b = 0, c = 0, d = 0] = r;
    const f = px ? [(a - src.x) / src.w, (b - src.y) / src.h, c / src.w, d / src.h] : [a, b, c, d];
    let [fx = 0, fy = 0, fw = 0, fh = 0] = f;
    // clamp: true — a rect that reaches past the picture's edge (but overlaps it) is cut to the picture, with a warning
    if (canClamp && band.clamp && (fx < -0.001 || fy < -0.001 || fx + fw > 1.001 || fy + fh > 1.001) && fx < 1 && fy < 1 && fx + fw > 0 && fy + fh > 0) {
      const x1 = Math.min(1, fx + fw), y1 = Math.min(1, fy + fh);
      fx = Math.max(0, fx); fy = Math.max(0, fy); fw = x1 - fx; fh = y1 - fy;
      clamped.push(what);
    }
    if (fx < -0.001 || fy < -0.001 || fx + fw > 1.001 || fy + fh > 1.001) throw new Error(`image(${band.src}): ${what} ${JSON.stringify(r)} is not inside the picture${px ? ` (the ${band.crop ? 'crop' : 'file'} is [${Math.round(src.x)}, ${Math.round(src.y)}, ${Math.round(src.w)}, ${Math.round(src.h)}] px)` : ''}`);
    return {x: Math.round(ix + fx * w), y: Math.round(y + fy * h), w: Math.round(fw * w), h: Math.round(fh * h)};
  };
  const point = (p: readonly number[], what: string): [number, number] => { const r = where([p[0] ?? 0, p[1] ?? 0, 0, 0], what); return [r.x, r.y]; };
  const out: LaidOutImage = {
    type: 'image', id: band.id, x: ix, y, w, h, href: band.href, alt: band.alt, bytes: band.bytes, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}),
    marks: [], plates: [], notes: [], zooms: [], redact: [], clicks: [], anchors: [], scale: Math.min(sx, sy),
    ...(band.textPx === undefined ? {} : {textPx: band.textPx}), ...(band.minScale === undefined ? {} : {minScale: band.minScale}),
    ...(band.children?.length ? {backdrop: true} : {}), ...(band.baked ? {baked: true} : {}),
  };
  if (band.crop && !band.cut) out.file = {x: ix - src.x * sx, y: y - src.y * sy, w: band.naturalW * sx, h: band.naturalH * sy};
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
  // the share of a box (px of the drawing) that covers the picture's content (text, lines), read from its pixels; 0 when they were not read
  const cm = band.content;
  // a cell next to text counts as text too: the gaps between the words and digits of a table are part of it
  const dense = cm ? cm.cells.map((_v, k) => {
    const r = Math.floor(k / cm.cols), c = k % cm.cols;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < cm.rows && cc >= 0 && cc < cm.cols && (cm.cells[rr * cm.cols + cc] ?? 0) >= 0.04) return 1;
    }
    return 0;
  }) : [];
  const content = (b: Box, raw = false): number => {
    if (!cm) return 0;
    const cell = cm.cell, x0c = (b.x - ix) / sx, y0c = (b.y - y) / sy, x1c = (b.x + b.w - ix) / sx, y1c = (b.y + b.h - y) / sy;
    let hit = 0;
    for (let r = Math.max(0, Math.floor(y0c / cell)); r < Math.min(cm.rows, Math.ceil(y1c / cell)); r++) for (let c = Math.max(0, Math.floor(x0c / cell)); c < Math.min(cm.cols, Math.ceil(x1c / cell)); c++) {
      if (raw ? (cm.cells[r * cm.cols + c] ?? 0) < 0.04 : !dense[r * cm.cols + c]) continue;
      hit += Math.max(0, Math.min(x1c, (c + 1) * cell) - Math.max(x0c, c * cell)) * Math.max(0, Math.min(y1c, (r + 1) * cell) - Math.max(y0c, r * cell));
    }
    return hit / Math.max(1, (x1c - x0c) * (y1c - y0c));
  };
  // the share of a line's length that runs over content
  // (not counting the part near its own target, whose edge is content of its own)
  const along = (l: Seg, target: Box): number => {
    const n = Math.max(1, Math.round(Math.hypot(l[2] - l[0], l[3] - l[1]) / 6)), near = 24;
    let on = 0;
    for (let k = 1; k < n; k++) {
      const t = k / n, px0 = l[0] + (l[2] - l[0]) * t, py0 = l[1] + (l[3] - l[1]) * t;
      if (px0 >= target.x - near && px0 <= target.x + target.w + near && py0 >= target.y - near && py0 <= target.y + target.h + near) continue;
      if (content({x: px0 - 1, y: py0 - 1, w: 2, h: 2}) > 0.5) on++;
    }
    return n > 1 ? on / (n - 1) : 0;
  };
  const marks = band.marks ?? [];
  const rects = marks.map((m, i) => where(m.rect, `mark ${i + 1} rect`, true));
  marks.forEach((m, i) => {
    const r = must(rects[i]), life = lifeOf(band, m);
    out.marks.push({...r, id: m.id, tone: m.tone ?? 'accent', ...life});
    if (m.id) out.anchors.push({...r, id: m.id});
  });
  const labelPlates = (band.labels ?? []).map((l, i) => { const [lx, ly] = point(l.at, `label ${i + 1} at`), {plateH} = plateBox(l.text, l.role); return plate(l.text, lx, ly - plateH / 2, l.anchor ?? 'start', l.tone, lifeOf(band, l), l.role); });
  // a mark's label: a tab on its top-left corner inside it, or outside one of its sides (badge)
  const markPlates: LaidOutImagePlate[] = [];
  const G = 4;
  const sides = (r: Box, pw: number, plateH: number): Record<Exclude<ImageBadge, 'auto'>, [number, number]> => ({
    inside: [r.x, r.y], 'outside-left': [r.x - pw - G, r.y], 'outside-top': [r.x, r.y - plateH - G], 'outside-right': [r.x + r.w + G, r.y], 'outside-bottom': [r.x, r.y + r.h + G],
  });
  /** badge 'auto': outside the outline at each corner, in this order; the free one that hides least of the picture's content (text, buttons). */
  const autoSpot = (i: number, pw: number, plateH: number, plates: readonly LaidOutImagePlate[]): {p: [number, number]; name: string} | undefined => {
    const r = must(rects[i]), at = sides(r, pw, plateH);
    const tries: [[number, number], string][] = [[at['outside-left'], 'outside-left'], [at['outside-top'], 'outside-top'], [[r.x - pw - G, r.y + r.h - plateH], 'outside-left (at the bottom)'], [[r.x + r.w - pw, r.y - plateH - G], 'outside-top (at the right)'],
      [at['outside-right'], 'outside-right'], [[r.x + r.w + G, r.y + r.h - plateH], 'outside-right (at the bottom)'], [at['outside-bottom'], 'outside-bottom'], [[r.x + r.w - pw, r.y + r.h + G], 'outside-bottom (at the right)']];
    let best: {p: [number, number]; name: string; cost: number} | undefined;
    tries.forEach(([p, name], rank) => {
      const b = {x: p[0], y: p[1], w: pw, h: plateH};
      if (!within(b, pic) || rects.some((o, k) => k !== i && !holds(o, r) && hits(b, o, 2)) || plates.some(q => hits(b, q, 2))) return;
      const cost = content(b) * 100 + rank;
      if (!best || cost < best.cost) best = {p, name, cost};
    });
    return best;
  };
  marks.forEach((m, i) => {
    if (!m.label) return;
    const r = must(rects[i]), life = lifeOf(band, m), {plateH, pw} = plateBox(m.label, m.role);
    const mode = m.badge ?? band.badge ?? 'inside';
    const spot = mode === 'auto' ? autoSpot(i, pw, plateH, [...markPlates, ...labelPlates])?.p ?? sides(r, pw, plateH).inside : sides(r, pw, plateH)[mode];
    markPlates.push(plate(m.label, spot[0], spot[1], 'start', m.tone ?? 'accent', life, m.role, i));
  });
  out.plates.push(...markPlates, ...labelPlates);

  // zooms and notes: what they keep off, and their lines so far
  const obstacles: Obstacle[] = [
    ...rects.map((r, i) => ({x: r.x - MARK_STROKE, y: r.y - MARK_STROKE, w: r.w + 2 * MARK_STROKE, h: r.h + 2 * MARK_STROKE, what: `mark ${i + 1}`})),
    ...out.plates.map(p => ({...p, what: `label "${p.text}"`, ...(p.mark === undefined ? {} : {of: rects[p.mark]})})),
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
  zoomTargets.forEach(r => obstacles.push({...r, what: ZOOMED}));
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
    if (col && !z.at && (z.side ?? 'auto') === 'auto') column.push({target: r, w: zw, h: zh, put});
    else if (z.at) { const [ax, ay] = point(z.at, `zoom ${i + 1} at`), box = {x: ax, y: ay, w: zw, h: zh}; put(box, linkBoxes(box, r)); }
    else { const own = must(obstacles.find(o => o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h && o.what === 'a zoomed region')); const p = placeNear(r, zw, zh, pic, z.side ?? 'auto', obstacles, lines, own, content, along); put(p.box, p.line, p.clash); }
  });
  // the notes: their sizes first; those over the picture without `at` are placed in the order that costs least in all (up to 4 of them: every order)
  type Pending = {i: number; r: Box; bw: number; bh: number; side: ImageSide; put: (box: Box, line: Seg, clash?: string) => void};
  const pending: Pending[] = [];
  marks.forEach((m, i) => {
    const n = noteOf(m);
    if (!n) return;
    // a note that says where (side, at) goes over the picture, even when the others take the column beside it
    const inCol = col && !n.at && (n.side ?? 'auto') === 'auto' ? col : 0;
    const r = must(rects[i]), S = sizeOf(band, roles, n.role), maxW = Math.max(40, (inCol || n.maxWidth || NOTE_MAX_W) - 2 * NOTE_PAD_X);
    const lines0 = wrapNote(n.text, maxW, a => widthOf(a, S, 700, 'sans'));
    const tw = Math.max(...lines0.map(t => textWidth(widthOf, t, S, 700)));
    const bw = inCol || Math.ceil(tw + 2 * NOTE_PAD_X), bh = Math.ceil((lines0.length * S * NOTE_LINE + 2 * NOTE_PAD_Y) / 4) * 4;
    const tone = n.tone ?? (m.tone === 'danger' ? 'solid-danger' : 'solid'), life = lifeOf(band, m);
    const put = (box: Box, line: Seg, clash?: string) => {
      const covers = inCol ? 0 : content(box, true);
      out.notes.push({...box, lines: lines0, size: S, tone, ink: m.tone ?? 'accent', line, mark: i, ...life, ...(clash ? {clash} : {}), ...(covers >= COVERS_WARN ? {covers: Math.round(covers * 100) / 100} : {})});
      obstacles.push({...box, what: `the note "${n.text.slice(0, 16)}"`});
      lines.push(line);
    };
    if (inCol) column.push({target: r, w: bw, h: bh, put});
    else if (n.at) { const [ax, ay] = point(n.at, `mark ${i + 1} note at`), box = {x: ax, y: ay, w: bw, h: bh}; put(box, linkBoxes(box, r)); }
    else pending.push({i, r, bw, bh, side: n.side ?? 'auto', put});
  });
  let bottom = y + h;
  // the column first: its lines are fixed, and the notes over the picture keep their plates off them
  if (column.length) {
    const GAP = 8;
    // a line through another outline reads as pointing at it (the check sees it so): aim at the target's middle, else at the nearest
    // height of it whose level line to the column passes no other outline
    const crosses = (l: Seg, r: Box) => rects.some(m => m !== r && !ownsLine(m, rects.includes(r) ? r : {...r, what: ZOOMED}) && segHits(l, m, 8)); // 8: clear of the outline's stroke, not just of the check's 4
    const aim = (r: Box): number => {
      const mid = r.y + r.h / 2, cx = band.notes === 'left' ? colX + col : colX, ex = band.notes === 'left' ? r.x : r.x + r.w;
      const tries = [mid];
      for (let d = 4; d <= r.h / 2 - 6; d += 4) tries.push(mid - d, mid + d);
      if (r.h >= 12) tries.push(r.y + 6, r.y + r.h - 6); // 6px off the corners
      for (const at of tries) if (!crosses([cx, at, ex, at], r)) return at;
      return mid;
    };
    // in the order of the heights they aim at, so the lines do not cross one another
    const order = column.map((c, k) => { const a = aim(c.target); return {c, k, a, want: a - c.h / 2}; }).sort((a, b) => a.want - b.want || a.k - b.k);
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
      const ly = clamp(o.a, t + 6, t + o.c.h - 6), ty = clamp(ly, r.y, r.y + r.h);
      const line: Seg = band.notes === 'left' ? [bx + o.c.w, ly, r.x, ty] : [bx, ly, r.x + r.w, ty];
      o.c.put(box, line);
      bottom = Math.max(bottom, t + o.c.h);
    });
  }
  if (pending.length) {
    const run = (order: readonly Pending[]) => {
      const obs = [...obstacles], ls = [...lines];
      const placed = order.map(q => {
        const p = placeNear(q.r, q.bw, q.bh, pic, q.side, obs, ls, must(obstacles[q.i]), content, along);
        obs.push({...p.box, what: 'a note'}); ls.push(p.line);
        return {q, p};
      });
      return {placed, cost: placed.reduce((n, x) => n + x.p.cost, 0)};
    };
    const orders = pending.length <= 4 ? permutations(pending) : [pending];
    let best = run(must(orders[0]));
    for (const o of orders.slice(1)) { if (best.cost < 1) break; const r = run(o); if (r.cost < best.cost - 0.5) best = r; }
    for (const {q, p} of [...best.placed].sort((a, b) => a.q.i - b.q.i)) q.put(p.box, p.line, p.clash);
  }
  for (const [i, rd] of (band.redact ?? []).entries()) out.redact.push({...where(rd.rect, `redact ${i + 1} rect`, true), style: rd.style ?? 'fill', tone: rd.tone ?? 'muted'});
  if (clamped.length) out.clamped = clamped;
  // a badge that hides content (the picture's own text or a button)
  // only labels placed for the reader (badge 'auto' or outside): the default tab inside the outline sits on what it marks by design
  const hidden = out.plates.flatMap(p => {
    const mode = p.mark === undefined ? 'inside' : marks[p.mark]?.badge ?? band.badge ?? 'inside';
    if (mode === 'inside' || content(p, true) < COVERS_WARN) return [];
    // a badge placed by hand: where 'auto' on that mark alone would put it (it keeps off the plates before it), when that hides little and
    // is clear of the plates after it too
    const k = must(p.mark), free = mode === 'auto' ? undefined : autoSpot(k, p.w, p.h, out.plates.filter(q => q.mark === undefined || q.mark < k));
    const b = free && {x: free.p[0], y: free.p[1], w: p.w, h: p.h};
    const ok = b && content(b, true) < COVERS_WARN && !out.plates.some(q => q.mark !== undefined && q.mark > k && hits(b, q, 2));
    return [{text: p.text, ...(ok ? {free: free.name} : {})}];
  });
  if (hidden.length) out.badgesCover = hidden;
  if (col || bottom > y + h) out.outer = {x: x0, y, w: total, h: Math.round(bottom - y)};
  return out;
}

/** What a plate in a tone looks like: fill, outline and text colour keys. */
export const plateStyle = (tones: ToneEnv, tone: ImageLabel['tone'] | undefined) => {
  const t = toneStyle(tones, tone ?? 'plain');
  return {fill: t.fill, stroke: t.stroke ?? t.fill, text: t.text, ink: t.ink};
};
export {MARK_STROKE};
