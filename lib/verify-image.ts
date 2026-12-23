import {at} from './finding-rules.ts';
import {largeImageWarning, plateStyle, segHits} from './image.ts';
import {colorOf, luminance as lightLuminance, paintOf} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {ImageBand, LaidOutImage} from './types/image.ts';
import type {Appearance, Rect, Theme} from './types/core.ts';
import {CONTRAST_THRESHOLD, dxdy, eachOverlap, outsideBox} from './verify-base.ts';

const overlapOf = (a: {x: number; y: number; w: number; h: number}, b: {x: number; y: number; w: number; h: number}): {dx: number; dy: number} | null => {
  const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return dx > 0.5 && dy > 0.5 ? {dx, dy} : null;
};
import type {CheckRect, Finding} from './types/verdicts.ts';

// image(): a label plate must stay inside the picture and clear of the other plates (it sits on the picture, so a plate over a plate hides words).
export function imageProblems(band: LaidOutImage): string[] {
  const problems: string[] = [];
  for (const p of band.plates) {
    if (outsideBox(p, band)) problems.push(`image: label "${p.text}" does not fit inside the picture (shorten it or make the picture bigger)`);
  }
  eachOverlap(band.plates, (a, b, o) => problems.push(`image: label "${a.text}" overlaps label "${b.text}" by ${dxdy(o)} (move one: its position is a fraction of the picture)`));
  const noteName = (n: LaidOutImage['notes'][number]) => `note "${n.lines.join('').slice(0, 20)}"`;
  // a note over a note or a label hides words; a note or a zoom placed by hand outside the picture (with notes over it) falls off it
  eachOverlap(band.notes, (a, b, o) => problems.push(`image: ${noteName(a)} overlaps ${noteName(b)} by ${dxdy(o)} (give one a side or at, shorten them, or put the notes beside the picture: notes: 'right')`));
  for (const n of band.notes) for (const p of band.plates) {
    const o = overlapOf(n, p);
    if (o) problems.push(`image: ${noteName(n)} overlaps label "${p.text}" by ${dxdy(o)} (give the note a side or at, or move the label: badge: 'auto')`);
  }
  if (!band.outer) for (const n of [...band.notes, ...band.zooms]) if (outsideBox(n, band)) problems.push(`image: ${'lines' in n ? noteName(n) : 'a zoom'} does not fit inside the picture (move its at, or put it beside the picture: notes: 'right')`);
  if (!band.baked) for (const z of band.zooms) for (const r of band.redact) if (overlapOf(z.src, r)) problems.push('image: a zoom enlarges a redacted region — the zoom draws the file as it is, so it would show what the redaction hides');
  return problems;
}

export function imageContrast(band: LaidOutImage, day: Theme, appearance: Appearance | undefined, tones: ToneEnv): string[] {
  const problems: string[] = [];
  const paint = paintOf(tones, appearance);
  const luminance = (hex: string) => lightLuminance(paint(hex));
  for (const p of [...band.plates, ...band.notes.map(n => ({...n, text: n.lines.join('')}))]) {
    const st = plateStyle(tones, p.tone), fg = colorOf(st.text, day), bg = colorOf(st.fill, day), delta = Math.abs(luminance(fg) - luminance(bg));
    if (!p.dim && !band.dim && delta < CONTRAST_THRESHOLD) problems.push(`image: label "${p.text}" (${fg} on ${bg}) has low contrast (delta=${delta.toFixed(0)}, want >= ${CONTRAST_THRESHOLD})`);
  }
  return problems;
}

export const imageRects = (band: LaidOutImage): CheckRect[] => { const r = band.outer ?? band; return [{id: band.id ?? null, label: band.id ?? 'image', x: r.x, y: r.y, w: r.w, h: r.h, holds: band.anchors.map(a => a.id), ...(band.backdrop ? {backdrop: true} : {})}]; };

/** The smallest drawn size of the file's text below which image-text-small warns. */
export const IMAGE_MIN_TEXT_PX = 10;

export function imageSizeFindings(band: ImageBand): Finding[] {
  const message = largeImageWarning(band.bytes);
  const out: Finding[] = message ? [{...at(band), rule: 'image-large', severity: 'warn', message}] : [];
  if (band.redact?.length && !band.baked) out.push({...at(band), rule: 'image-redact-embedded', severity: 'warn', message: `image: redact (${band.redact.length}) could not be baked into this picture (only PNG, JPEG and GIF can be, and only where resvg loads), so it only covers it and the covered pixels are still in the SVG. Convert the file to PNG, or edit it first`});
  return out;
}

export function imageLayoutFindings(band: LaidOutImage): Finding[] {
  const out: Finding[] = [];
  const pct = Math.round(band.scale * 100);
  if (band.textPx !== undefined && band.textPx * band.scale < IMAGE_MIN_TEXT_PX - 0.05) out.push({...at(band), rule: 'image-text-small', severity: 'warn', message: `image: the picture is drawn at ${pct}% of its pixels, so its ${band.textPx}px text comes out at ${(band.textPx * band.scale).toFixed(1)}px (under ${IMAGE_MIN_TEXT_PX}px). Crop it (crop), make it wider, or enlarge the part to read (zooms)`});
  else if (band.minScale !== undefined && band.scale < band.minScale - 0.005) out.push({...at(band), rule: 'image-text-small', severity: 'warn', message: `image: the picture is drawn at ${pct}% of its pixels (under minScale ${Math.round(band.minScale * 100)}%), so its text comes out smaller than on the screen. Crop it (crop), make it wider, or enlarge the part to read (zooms)`});
  for (const n of band.notes) if (n.clash) out.push({...at(band), rule: 'image-note-covers', severity: 'warn', message: `image: the note "${n.lines.join('').slice(0, 20)}" found no free place in the picture and covers ${n.clash} (give it a side or at, shorten it, or put the notes beside the picture: notes: 'right')`});
  for (const n of band.notes) if (n.covers !== undefined) out.push({...at(band), rule: 'image-note-covers-content', severity: 'warn', message: `image: the note "${n.lines.join('').slice(0, 20)}" covers the picture's own text or lines (${Math.round(n.covers * 100)}% of it; read from the pixels) — give it a side or at, keep it off with avoid, or put the notes beside the picture: notes: 'right'`});
  for (const t of band.badgesCover ?? []) out.push({...at(band), rule: 'image-note-covers-content', severity: 'warn', message: `image: the label "${t.text}" covers the picture's own text or a button (read from the pixels) — ${t.free ? `${t.free} is free: badge: 'auto' on that mark alone puts it there` : "choose its place for that mark alone with marks[].badge ('outside-left', 'outside-top', ...), or widen the mark's rect"}`});
  for (const w of band.clamped ?? []) out.push({...at(band), rule: 'image-mark-clamped', severity: 'warn', message: `image: ${w} reaches past the picture's edge and was cut to it (clamp: true)`});
  // a leader line through another outline reads as pointing at it
  for (const n of [...band.notes, ...band.zooms]) {
    if (n.clash) continue; // already said, with what it covers
    // the line ends on a note's own mark or on the region a zoom enlarges: an outline round it (or, for a zoom, inside it) is not another one
    const own = 'mark' in n ? band.marks[n.mark] : n.src, holds = (a: Rect, b: Rect) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;
    for (const [k, m] of band.marks.entries()) {
      if (m === own || (own && (holds(m, own) || (!('mark' in n) && holds(own, m))))) continue;
      if (segHits(n.line, m, 4)) { out.push({...at(band), rule: 'image-note-covers', severity: 'warn', message: `image: the line of ${'lines' in n ? `the note "${n.lines.join('').slice(0, 20)}"` : 'a zoom'} crosses mark ${k + 1} — ${n.x >= band.x + band.w || n.x + n.w <= band.x ? `give that note a side or at (it then goes over the picture instead of the column)` : `give the note a side or at, or put the notes beside the picture: notes: 'right'`}`}); break; }
    }
  }
  for (const z of band.zooms) if (z.clash) out.push({...at(band), rule: 'image-note-covers', severity: 'warn', message: `image: a zoom found no free place in the picture and covers ${z.clash} (give it a side or at, a smaller scale, or put it beside the picture: notes: 'right')`});
  return out;
}

export const imageRules = /* @__PURE__ */ Object.freeze({
  'image-large': {doc: '埋め込んだ画像が大きい（300 KB 超）。ファイルがそのまま SVG に入り、段階表示の各ファイルにも入る。縮小・圧縮してから使う', scope: 'band'},
  'image-text-small': {doc: '画像の縮小率が大きく、画面の文字が読めないほど小さくなる（image({textPx}) で元の文字の高さ、または image({minScale}) で縮小率の下限を書いたときだけ見る）。crop で切り抜く、幅を広げる、zooms で拡大する', scope: 'band'},
  'image-note-covers': {doc: '印の説明（marks[].note）や拡大（zooms）が、写真の中に空いた場所を見つけられず、ほかの枠などに重なった。side / at で置き場所を決める、文を短くする、notes: "right" で写真の横に並べる', scope: 'band'},
  'image-note-covers-content': {doc: '印の説明（marks[].note）か番号の板が、写真の中の字や線（画素から読む）を隠している。side / at / badge で置き場所を決める、avoid で避ける、notes: "right" で写真の横に並べる', scope: 'band'},
  'image-mark-clamped': {doc: 'image({clamp: true}) で、写真の外にはみ出した枠（marks / redact）を写真の内側に切り詰めた', scope: 'band'},
  'image-redact-embedded': {doc: 'redact を画像に焼き込めなかった（PNG・JPEG・GIF 以外の形式か、resvg が使えない）ので、覆うだけになり、元の画素が SVG に残る。PNG に変換するか、元の画像を加工してから使う', scope: 'band'},
} as const);
