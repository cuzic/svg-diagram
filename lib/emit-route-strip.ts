// routeStrip()'s SVG (ADR 0125 D2, D10). Only top-level <rect>, <circle>, <line> and <text> (one per line, no <tspan> but an emoji's), so
// that the PowerPoint export reads the band as native shapes (lib/pptx/svg-shapes.ts): the bars and marks become shapes, the lines that
// touch them connectors. The colours are the light tokens; a dark figure is recoloured at the end, as every band is. The shapes carry
// class="route-strip": their y follows the time, off the 4px grid by design (lint-svg.ts leaves them out of its grid check).
import {emojiSpan} from './emit-common.ts';
import {PALETTE} from './tokens.ts';
import type {Theme} from './types/core.ts';
import type {LaidOutRouteStrip} from './types/route-strip.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;

export function renderRouteStrip(b: LaidOutRouteStrip, theme: Theme): string {
  const out: string[] = [], gs = b.scale;
  const ink = b.dim ? PALETTE.muted : PALETTE.text;
  const tone = (t: 'accent' | 'muted' | 'danger'): string => b.dim ? PALETTE.border : t === 'accent' ? PALETTE[theme].accent : t === 'danger' ? PALETTE.danger : PALETTE.muted;
  for (const p of b.pads) out.push(`<line class="route-strip" x1="${r2(p.x)}" y1="${r2(p.y1)}" x2="${r2(p.x)}" y2="${r2(p.y2)}" stroke="${PALETTE.border}" stroke-width="${r2(gs)}"/>`);
  for (const t of b.travels) out.push(`<line class="route-strip" x1="${r2(t.x)}" y1="${r2(t.y1)}" x2="${r2(t.x)}" y2="${r2(t.y2)}" stroke="${PALETTE.muted}" stroke-width="${r2(3 * gs)}" stroke-dasharray="0 ${r2(6 * gs)}" stroke-linecap="round"/>`);
  for (const r of b.bars) out.push(`<rect class="route-strip" x="${r2(r.x)}" y="${r2(r.y)}" width="${r2(r.w)}" height="${r2(r.h)}" rx="${r2(r.rx)}" fill="${tone(r.tone)}"/>`);
  for (const c of b.rings) out.push(`<circle class="route-strip" cx="${r2(c.cx)}" cy="${r2(c.cy)}" r="${r2(c.r)}" fill="${PALETTE.bg}" stroke="${ink}" stroke-width="${r2(3 * gs)}"/>`);
  for (const c of b.dots) out.push(`<circle class="route-strip" cx="${r2(c.cx)}" cy="${r2(c.cy)}" r="${r2(c.r)}" fill="${ink}"/>`);
  for (const t of b.texts) {
    const fill = t.tone === 'muted' || b.dim ? PALETTE.muted : PALETTE.text;
    out.push(`<text x="${r2(t.x)}" y="${r2(t.y)}"${t.anchor === 'end' ? ' text-anchor="end"' : ''} font-size="${t.size}"${t.weight === 700 ? ' font-weight="700"' : ''} fill="${fill}">${emojiSpan(t.text)}</text>`);
  }
  return out.join('\n');
}
