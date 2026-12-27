// terminal()'s SVG (ADR 0137 D2, D4). The frame and the title bar are <rect>s on the 4px grid; what sits at measured places (a slot's
// ground and underline, the note divider, the OK mark) is a <path>, which the grid check does not count; the number badges carry
// class="terminal" first (their y follows the 19.6px rows). Every <text> of the window keeps its spaces (xml:space="preserve"): the
// spaces that line up output columns are drawn, measured and copied alike.
import {badgeSvg} from './badge.ts';
import {emojiSpan, escapeXml} from './emit-common.ts';
import {COLOUR_TONE_COLORS, PALETTE} from './tokens.ts';
import type {Theme} from './types/core.ts';
import type {LaidOutTerminal} from './types/terminal.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;
/** The OK mark's green: colour tone c2's light outline (ADR 0109; decision 9). */
export const OK_GREEN = COLOUR_TONE_COLORS[5] as string;

/** The OK mark as one path: a circle and a check (D4). */
export function okPath(cx: number, cy: number, r: number): string {
  const k = r * 0.5;
  return `M${r2(cx - r)} ${r2(cy)}a${r2(r)} ${r2(r)} 0 1 0 ${r2(2 * r)} 0a${r2(r)} ${r2(r)} 0 1 0 ${r2(-2 * r)} 0M${r2(cx - k)} ${r2(cy)}l${r2(k * 0.7)} ${r2(k * 0.7)}l${r2(k * 1.3)} ${r2(-k * 1.3)}`;
}

export function renderTerminal(b: LaidOutTerminal, theme: Theme): string {
  const out: string[] = [], gs = b.scale;
  const ink = b.dim ? PALETTE.muted : PALETTE.text, accent = b.dim ? PALETTE.border : PALETTE[theme].accent;
  const {bar} = b;
  out.push(`<rect x="${b.x}" y="${b.y}" width="${r2(b.w)}" height="${b.h}" rx="8" fill="${PALETTE.code}" stroke="${PALETTE.border}" stroke-width="${r2(1.5 * gs)}"/>`);
  out.push(`<rect x="${bar.x}" y="${bar.y}" width="${r2(bar.w)}" height="${bar.h}" rx="8" fill="${PALETTE.border}"/>`);
  out.push(`<rect x="${bar.x}" y="${bar.y + bar.h - 8}" width="${r2(bar.w)}" height="8" fill="${PALETTE.border}"/>`);
  const tx = r2(b.x + 12 * gs);
  out.push(`<text x="${tx}" y="${bar.titleY}" font-size="${bar.titleSize}" font-weight="700" fill="${ink}">${emojiSpan(bar.title)}</text>`);
  if (bar.label) out.push(`<text x="${r2(b.x + b.w - 12 * gs)}" y="${bar.titleY}" text-anchor="end" font-size="${b.noteSize}" fill="${ink}">${escapeXml(bar.label)}</text>`);
  if (b.divider) out.push(`<path d="M${b.divider.x} ${b.divider.y1}V${b.divider.y2}" stroke="${PALETTE.border}" stroke-width="${r2(gs)}"/>`);
  const lineH = b.size * 1.4;
  for (const row of b.drawn) for (const p of row.pieces) {
    if (!p.slot) continue;
    const top = r2(row.y - lineH / 2 - b.size * 0.375 + 1), h = r2(lineH - 2);
    out.push(`<path d="M${r2(p.x)} ${top}h${r2(p.w)}v${h}h${r2(-p.w)}Z" fill="${b.dim ? PALETTE.code : PALETTE[theme].soft}"/>`);
    out.push(`<path d="M${r2(p.x)} ${r2(top + h - 0.75 * gs)}h${r2(p.w)}" stroke="${accent}" stroke-width="${r2(1.5 * gs)}"/>`);
  }
  for (const row of b.drawn) {
    const [first] = row.pieces;
    if (!first) continue;
    if (row.kind === 'note') { out.push(`<text x="${r2(first.x)}" y="${row.y}" font-size="${b.size}" fill="${ink}">${emojiSpan(first.s)}</text>`); continue; }
    const base = row.kind === 'cmd' ? first.tone : 'muted';
    const fill = (t: 'text' | 'muted') => t === 'muted' || b.dim ? PALETTE.muted : PALETTE.text;
    const body = row.pieces.map(p => p.tone === base ? emojiSpan(p.s) : `<tspan fill="${fill(p.tone)}">${emojiSpan(p.s)}</tspan>`).join('');
    out.push(`<text xml:space="preserve" class="mono" x="${r2(first.x)}" y="${row.y}" font-size="${b.size}" fill="${fill(base)}">${body}</text>`);
  }
  for (const g of b.badges) {
    out.push(badgeSvg({cx: g.cx, cy: g.cy, shape: 'circle', r: r2(g.r), w: r2(g.w), label: String(g.n), aria: `手順 ${g.n}`, size: b.noteSize,
      fill: accent, snap: r2, esc: escapeXml, cls: 'terminal'}));
  }
  for (const o of b.oks) out.push(`<path d="${okPath(o.cx, o.cy, o.r)}" fill="none" stroke="${b.dim ? PALETTE.muted : OK_GREEN}" stroke-width="${r2(1.5 * gs)}" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="期待する出力"/>`);
  return out.join('\n');
}
