// The SVG of one installed icon: its path (or shapes) scaled from the set's viewBox to `size`, with its top-left at (x, y). Shared by every
// primitive that can carry an icon (box, table cell, state, sankey node).
import {prefixIds} from './icon-store.ts';
import type {IconGlyph} from './icon-store.ts';

export interface IconDraw {
  glyph: IconGlyph; name: string; x: number; y: number; size: number;
  /** The colour (a token colour). */
  color: string;
  /** Faded when the thing it belongs to is dimmed (only a fixed-colour icon: the others are already muted). */
  dim?: boolean;
  /** With a label beside it the icon is decoration (`aria-hidden`); alone it is `role="img"` with its name. */
  labelled: boolean;
}

export function iconSvg(o: IconDraw): string {
  const g = o.glyph, {vb: [vx, vy, vs]} = g, s = o.size / vs;
  const n = (v: number) => +v.toFixed(4);
  const a11y = o.labelled ? 'aria-hidden="true"' : `role="img" aria-label="${o.name}"`;
  const at = `transform="translate(${n(o.x - vx * s)} ${n(o.y - vy * s)}) scale(${n(s)})"`;
  if (g.body === undefined) return `<path d="${g.d}" ${at} fill="${o.color}"${g.rule ? ' fill-rule="evenodd"' : ''} ${a11y} data-icon="${o.name}"/>`;
  // shapes drawn the way the set drew them: `currentColor` is the tone colour; an icon with colours of its own keeps them (faded when dimmed)
  // (ids inside it are made unique to this place: the same icon drawn twice must not share a gradient id)
  const inner = prefixIds(g.body.replaceAll('currentColor', o.color), `ic-${Math.round(o.x)}-${Math.round(o.y)}-`);
  return `<g ${at} fill="${o.color}"${g.fixed ? ` data-icon-fixed="true"${o.dim ? ' opacity="0.35"' : ''}` : ''} ${a11y} data-icon="${o.name}">${inner}</g>`;
}

/**
 * The SVG with every fixed-colour icon group (`data-icon-fixed`, the vendor colours of a pack icon) taken out, for the colour checks:
 * those colours are the icon's own and are not the figure's palette. Colours the author wrote elsewhere stay.
 */
export function stripFixedIcons(svg: string): string {
  const tag = /<(\/?)g\b[^>]*>/g;
  let out = '', last = 0, m: RegExpExecArray | null;
  while ((m = tag.exec(svg)) !== null) {
    if (m[1] || !/\sdata-icon-fixed="true"/.test(m[0]) || m[0].endsWith('/>')) continue;
    let depth = 1, end = -1;
    for (let n: RegExpExecArray | null; depth > 0 && (n = tag.exec(svg)) !== null;) {
      if (n[1]) depth--;
      else if (!n[0].endsWith('/>')) depth++;
      if (depth === 0) end = tag.lastIndex;
    }
    if (end < 0) break;
    out += svg.slice(last, m.index); last = end;
  }
  return out + svg.slice(last);
}
