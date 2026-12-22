import {anchoredSpotlightTarget} from './emit-spotlight.ts';
import type {SpotlightHooks} from './band-def.ts';
import {PALETTE, colorOf, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Theme, ColorKey} from './types/core.ts';
import type {LaidOutImage, ImageBand} from './types/image.ts';
import {visibleAt} from './reveal-visibility.ts';
import {MARK_STROKE, plateStyle} from './image.ts';
import {inkBaseline} from './badge.ts';
import {snap4, escapeAttr, emojiSpan} from './emit-common.ts';

/** A pointer (tip at 0,0) in the shape of the usual arrow cursor. */
const CURSOR = '0,0 0,20 5,15.5 8.8,23.5 12.3,22 8.6,14.2 15,14.2';

export function renderImage(b: LaidOutImage, day: Theme, tones: ToneEnv, stage?: number): string {
  const col = (k: ColorKey) => colorOf(k, day);
  const out: string[] = [];
  const esc = escapeAttr;
  const r4 = (r: {x: number; y: number; w: number; h: number}) => ({x: snap4(r.x), y: snap4(r.y), w: snap4(r.x + r.w) - snap4(r.x), h: snap4(r.y + r.h) - snap4(r.y)});
  const pic = r4(b);
  const tag = `${pic.x}-${pic.y}`, picId = `svgd-pic-${tag}`, n = (v: number) => Math.round(v * 100) / 100;
  const needsId = b.zooms.length > 0 || (!b.baked && b.redact.some(r => r.style === 'blur'));
  const aria = b.alt ? ` role="img" aria-label="${esc(b.alt)}"` : ' aria-hidden="true"';
  if (b.file) {
    // crop: the whole file drawn larger, clipped to the picture's rectangle
    out.push(`<clipPath id="${picId}-crop"><rect x="${pic.x}" y="${pic.y}" width="${pic.w}" height="${pic.h}"/></clipPath>`);
    out.push(`<image${needsId ? ` id="${picId}"` : ''} x="${n(b.file.x)}" y="${n(b.file.y)}" width="${n(b.file.w)}" height="${n(b.file.h)}" href="${b.href}" preserveAspectRatio="none" clip-path="url(#${picId}-crop)"${aria}/>`);
  } else out.push(`<image${needsId ? ` id="${picId}"` : ''} x="${pic.x}" y="${pic.y}" width="${pic.w}" height="${pic.h}" href="${b.href}" preserveAspectRatio="none"${aria}/>`);
  // redaction: baked into the picture when it was read (ADR 0128), so only a fill's tone is drawn over it; else covers (the pixels stay underneath)
  b.redact.forEach((r0, i) => {
    const r = {...r0, ...r4(r0)};
    if (b.baked && r.style !== 'fill') return;
    if (r.style !== 'blur') { out.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${col(toneStyle(tones, r.tone).ink)}"/>`); return; }
    const id = `${picId}-blur${i}`;
    out.push(`<clipPath id="${id}-c"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/></clipPath><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="8"/></filter>`);
    out.push(`<g clip-path="url(#${id}-c)" aria-hidden="true"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${PALETTE.bg}"/><use href="#${picId}" filter="url(#${id})"/></g>`);
  });
  // spotlight: the picture outside the focused marks is veiled (all of it when nothing in it is focused)
  if (b.dim || b.holes?.length) {
    const hole = (m: {x: number; y: number; w: number; h: number}) => { const r = r4(m); return ` M${r.x},${r.y} h${r.w} v${r.h} h${-r.w} Z`; };
    out.push(`<path d="M${pic.x},${pic.y} h${pic.w} v${pic.h} h${-pic.w} Z${b.dim ? '' : (b.holes ?? []).map(hole).join('')}" fill="${PALETTE.bg}" fill-opacity="0.7" fill-rule="evenodd"/>`);
  }
  const inkOf = (tone: LaidOutImage['marks'][number]['tone'], dim: boolean | undefined) => dim || b.dim ? PALETTE.muted : col(toneStyle(tones, tone).ink);
  const marks = b.marks.filter(m => visibleAt(m, stage));
  for (const mk of marks) {
    const m = {...mk, ...r4(mk)};
    const ink = inkOf(m.tone, m.dim);
    out.push(`<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" fill="none" stroke="${ink}" stroke-width="${MARK_STROKE}"${m.dim || b.dim ? ' stroke-dasharray="2,5" stroke-linecap="round"' : ''}/>`);
  }
  // a leader line: a light halo under the line, so it reads on a dark and on a light picture; a dot where it meets the outline
  const leader = (l: readonly number[], ink: string) => {
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = l.map(snap4);
    out.push(`<path d="M${x1},${y1} L${x2},${y2}" fill="none" stroke="${PALETTE.bg}" stroke-width="6" stroke-linecap="round"/>`);
    out.push(`<path d="M${x1},${y1} L${x2},${y2}" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>`);
    out.push(`<circle cx="${x2}" cy="${y2}" r="4" fill="${ink}" stroke="${PALETTE.bg}" stroke-width="1.5"/>`);
  };
  const zooms = b.zooms.filter(z => visibleAt(z, stage));
  for (const z of zooms) {
    const ink = inkOf(z.tone, z.dim), s4 = r4(z.src);
    out.push(`<rect x="${s4.x}" y="${s4.y}" width="${s4.w}" height="${s4.h}" fill="none" stroke="${ink}" stroke-width="2" stroke-dasharray="6,4"/>`);
    leader(z.line, ink);
  }
  const notes = b.notes.filter(x => visibleAt(x, stage));
  for (const nt of notes) leader(nt.line, inkOf(nt.ink, nt.dim));
  b.zooms.forEach((z0, i) => {
    if (!visibleAt(z0, stage)) return;
    const z = {...z0, ...r4(z0)}, ink = inkOf(z.tone, z.dim), k = z.w / z.src.w, id = `${picId}-zoom${i}`;
    out.push(`<clipPath id="${id}"><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}"/></clipPath>`);
    out.push(`<g${z.dim || b.dim ? ' opacity="0.35"' : ''}><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="${PALETTE.bg}"/><g clip-path="url(#${id})" aria-hidden="true"><use href="#${picId}" transform="translate(${n(z.x - k * z.src.x)},${n(z.y - k * z.src.y)}) scale(${n(k * 1000) / 1000})"/></g>`
      + `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="none" stroke="${ink}" stroke-width="${MARK_STROKE}"/></g>`);
  });
  for (const nt0 of notes) {
    const nt = {...nt0, ...r4(nt0)}, st = plateStyle(tones, nt.tone), dim = nt.dim || b.dim;
    out.push(`<rect x="${nt.x}" y="${nt.y}" width="${nt.w}" height="${nt.h}" rx="6" fill="${dim ? PALETTE.bg : col(st.fill)}" stroke="${dim ? PALETTE.muted : col(st.stroke)}" stroke-width="2"/>`);
    const lh = nt.size * 1.35, top = nt.y + (nt.h - nt.lines.length * lh) / 2;
    nt.lines.forEach((t, j) => { if (t) out.push(`<text x="${nt.x + 10}" y="${n(top + j * lh + lh / 2 + nt.size * 0.36)}" font-size="${nt.size}" font-weight="700" fill="${dim ? PALETTE.muted : col(st.text)}">${emojiSpan(t)}</text>`); });
  }
  for (const p of b.plates.filter(p => visibleAt(p, stage))) {
    const st = plateStyle(tones, p.tone), dim = p.dim || b.dim;
    const x = snap4(p.x), y = snap4(p.y), w = snap4(p.x + p.w) - x;
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${p.h}" rx="${p.h / 2}" fill="${dim ? PALETTE.bg : col(st.fill)}" stroke="${dim ? PALETTE.muted : col(st.stroke)}" stroke-width="2"/>`);
    out.push(`<text x="${Math.round(x + w / 2)}" y="${inkBaseline(y + p.h / 2, p.size)}" text-anchor="middle" font-size="${p.size}" font-weight="700" fill="${dim ? PALETTE.muted : col(st.text)}">${emojiSpan(p.text)}</text>`);
  }
  for (const c0 of b.clicks.filter(c => visibleAt(c, stage))) {
    const c = {...c0, x: snap4(c0.x), y: snap4(c0.y)}, ink = inkOf(c.tone, c.dim);
    out.push(`<g aria-hidden="true"><circle cx="${c.x}" cy="${c.y}" r="16" fill="none" stroke="${ink}" stroke-width="2" stroke-opacity="0.5"/><circle cx="${c.x}" cy="${c.y}" r="9" fill="${ink}" fill-opacity="0.35" stroke="${ink}" stroke-width="2"/>`
      + `<polygon points="${CURSOR}" transform="translate(${c.x},${c.y})" fill="${ink}" stroke="${PALETTE.bg}" stroke-width="1.5" stroke-linejoin="round"/></g>`);
  }
  return out.join('\n  ');
}

export const imageSpotlight: SpotlightHooks<ImageBand, LaidOutImage> = {
  targets: anchoredSpotlightTarget,
  dim(laid, focus) {
    if (focus.contains(laid)) { laid.dim = false; return; }
    const lit = laid.marks.map(focus.contains);
    laid.marks.forEach((mark, i) => { mark.dim = !lit[i]; });
    laid.plates.forEach(plate => { plate.dim = plate.mark === undefined || !lit[plate.mark]; });
    laid.notes.forEach(note => { note.dim = !lit[note.mark]; });
    laid.zooms.forEach(zoom => { zoom.dim = !focus.contains(zoom); });
    const holes = laid.marks.filter((_mark, i) => lit[i]).map(({x, y, w, h}) => ({x, y, w, h}));
    laid.clicks.forEach(c => { c.dim = !holes.some(h => c.x >= h.x && c.x <= h.x + h.w && c.y >= h.y && c.y <= h.y + h.h); });
    if (holes.length) laid.holes = holes; else laid.dim = true;
  },
};
