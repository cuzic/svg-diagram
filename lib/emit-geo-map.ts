// geoMap()'s SVG (ADR 0126 D11). Only top-level <rect>, <circle>, <line>, <polyline> and <text> (one per line, no <tspan> but an
// emoji's), so that the PowerPoint export reads the band as native shapes (lib/pptx/svg-shapes.ts): each number sits in its marker's
// circle, and dotted legs that touch the markers become connectors. Every shape starts with class="geo-map": the coordinates come from
// latitudes and longitudes, off the 4px grid by design (lint-svg.ts leaves them out of its grid check; it reads the class only as the
// first attribute). Polylines say fill="none" (an SVG polyline is filled black by default). Drawn in order: frame, outlines, routes,
// the scale and north plates, markers, names (a marker is never under a line, a name never under a marker).
import {emojiSpan} from './emit-common.ts';
import {colorOf, PALETTE, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Theme} from './types/core.ts';
import type {GeoMapMarker, GeoRouteTone, LaidOutGeoMap} from './types/geo-map.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The ink of a route or marker tone ('text' is the text colour). */
export const geoInk = (tones: ToneEnv, tone: GeoRouteTone | undefined, theme: Theme): string =>
  colorOf(toneStyle(tones, tone === undefined || tone === 'text' ? 'plain' : tone).ink, theme);

export function renderGeoMap(b: LaidOutGeoMap, theme: Theme, tones: ToneEnv): string {
  const out: string[] = [], gs = b.scale;
  const ink = (tone: GeoRouteTone | undefined) => (b.dim ? PALETTE.muted : geoInk(tones, tone, theme));
  const f = b.frame;
  out.push(`<rect class="geo-map" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" fill="none" stroke="${PALETTE.border}" stroke-width="${r2(gs)}"/>`);
  const poly = (pts: [number, number][], stroke: string, w: number) =>
    `<polyline class="geo-map" points="${pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${r2(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const l of b.outlines) out.push(poly(l, PALETTE.border, gs));
  const dash = (gap: number) => ` stroke-dasharray="0 ${r2(gap)}" stroke-linecap="round"`;
  for (const rt of b.routes) {
    for (const p of rt.paths) out.push(poly(p, ink(rt.tone), rt.width));
    for (const l of rt.lines) out.push(`<line class="geo-map" x1="${r2(l.x1)}" y1="${r2(l.y1)}" x2="${r2(l.x2)}" y2="${r2(l.y2)}" stroke="${ink(rt.tone)}" stroke-width="${r2(rt.width)}"${dash(rt.gap)}/>`);
  }
  for (const p of b.plates) out.push(`<rect class="geo-map" x="${r2(p.x)}" y="${r2(p.y)}" width="${r2(p.w)}" height="${r2(p.h)}" fill="${PALETTE.bg}"/>`);
  const muted = PALETTE.muted, bw = r2(1.5 * gs);
  for (const s of b.bars) {
    out.push(`<line class="geo-map" x1="${r2(s.x1)}" y1="${r2(s.y)}" x2="${r2(s.x2)}" y2="${r2(s.y)}" stroke="${muted}" stroke-width="${bw}"/>`);
    for (const x of [s.x1, s.x2]) out.push(`<line class="geo-map" x1="${r2(x)}" y1="${r2(s.y + 0.75 * gs)}" x2="${r2(x)}" y2="${r2(s.tick)}" stroke="${muted}" stroke-width="${bw}"/>`);
  }
  const marker = (m: GeoMapMarker) => {
    out.push(`<circle class="geo-map" cx="${r2(m.cx)}" cy="${r2(m.cy)}" r="${r2(m.r)}" fill="${ink(m.tone)}" stroke="${PALETTE.bg}" stroke-width="${r2(2 * gs)}"/>`);
    if (m.number) out.push(`<text x="${r2(m.cx)}" y="${r2(m.cy + 0.35 * b.size)}" text-anchor="middle" font-size="${b.size}" font-weight="700" fill="${PALETTE.bg}">${m.n}</text>`);
  };
  b.markers.forEach(marker);
  b.listMarkers.forEach(marker);
  for (const s of b.samples) {
    const rt = b.routes[s.route];
    if (rt) out.push(`<line class="geo-map" x1="${r2(s.x1)}" y1="${r2(s.y)}" x2="${r2(s.x2)}" y2="${r2(s.y)}" stroke="${ink(rt.tone)}" stroke-width="${r2(rt.width)}"${rt.dotted ? dash(rt.gap) : ' stroke-linecap="round"'}/>`);
  }
  for (const t of b.texts) {
    const fill = t.tone === 'muted' || b.dim ? PALETTE.muted : PALETTE.text;
    const anchor = t.anchor === 'start' ? '' : ` text-anchor="${t.anchor}"`;
    out.push(`<text x="${r2(t.x)}" y="${r2(t.y)}"${anchor} font-size="${t.size}"${t.weight === 700 ? ' font-weight="700"' : ''} fill="${fill}">${emojiSpan(t.text)}</text>`);
  }
  return out.join('\n');
}
