// calendar()'s SVG (ADR 0130 D9 2, D11). Only top-level <polygon> (the days off, the marks), <line> (the borders, the month boundaries),
// <rect> (chips and band pieces) and <text> (one per line, no <tspan> but an emoji's), with the attributes lib/pptx/svg-shapes.ts reads,
// so the PowerPoint export makes native shapes. The cells are lines and the days off polygons, not <rect>: lint-svg takes the smallest
// <rect> around a text as its box, which must be the chip or band piece the text sits in. Drawn in order: fills, borders, month
// boundaries, chips and bands, marks, every text (a text is never under a shape). Light tokens; a dark figure is recoloured at the end.
import {emojiSpan} from './emit-common.ts';
import {partAttr, partsOn} from './parts.ts';
import {PALETTE} from './tokens.ts';
import type {LaidOutCalendar} from './types/calendar.ts';

const r2 = (v: number): number => Math.round(v * 100) / 100;

export function renderCalendar(b: LaidOutCalendar): string {
  const out: string[] = [], gs = b.scale, on = partsOn(b), pa = (part?: string) => (part ? partAttr(on, part) : '');
  const pts = (list: [number, number][]) => list.map(([x, y]) => `${r2(x)},${r2(y)}`).join(' ');
  for (const f of b.fills) out.push(`<polygon${pa(f.part)} points="${pts([[f.x, f.y], [f.x + f.w, f.y], [f.x + f.w, f.y + f.h], [f.x, f.y + f.h]])}" fill="${PALETTE.border}"/>`);
  const line = (l: LaidOutCalendar['lines'][number], color: string, w: number) => `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${color}" stroke-width="${r2(w)}"/>`;
  for (const l of b.lines) out.push(line(l, PALETTE.border, gs));
  for (const l of b.months) out.push(line(l, b.dim ? PALETTE.muted : PALETTE.text, 2 * gs));
  for (const c of b.chips) {
    // dimmed (outside a spotlight): a page-coloured chip with a border outline, its word muted (D9's muted-on-border pair stays)
    const [fill, line] = b.dim ? [PALETTE.bg, PALETTE.border] : [c.fill, c.stroke];
    const stroke = line ? ` stroke="${line}" stroke-width="${r2(gs)}"${c.dashed && !b.dim ? ` stroke-dasharray="${r2(4 * gs)} ${r2(3 * gs)}"` : ''}` : '';
    out.push(`<rect${pa(c.part)} x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${r2(4 * gs)}" fill="${fill}"${stroke}/>`);
  }
  // a mark is 6 wide and 8 tall, its tip at x, pointing the way the band goes on
  for (const m of b.marks) out.push(`<polygon${pa(m.part)} points="${pts([[m.x, m.y], [m.x - m.dir * 6 * gs, m.y - 4 * gs], [m.x - m.dir * 6 * gs, m.y + 4 * gs]])}" fill="${b.dim ? PALETTE.muted : m.color}"/>`);
  for (const t of b.texts) {
    out.push(`<text${pa(t.part)} x="${r2(t.x)}" y="${r2(t.y)}"${t.anchor === 'middle' ? ' text-anchor="middle"' : ''} font-size="${t.size}"${t.weight === 700 ? ' font-weight="700"' : ''} fill="${b.dim ? PALETTE.muted : t.color}">${emojiSpan(t.text)}</text>`);
  }
  return out.join('\n');
}
