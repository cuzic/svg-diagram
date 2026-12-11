// `svg-diagram overlay` (ADR 0103): a line of text added to an SVG made before, outlined with the project's fonts like the slides' text
// (ADR 0056), so it looks the same where the font is missing. Pure: the font and the measuring come in, the SVG goes out as a string.
import {prefixTagIds} from './svg-ids.ts';
import {outlineText, type OutlineFont} from './svg-outline.ts';
import type {TextBoxFn} from './svg-geom.ts';

export const OVERLAY_PLACES = ['top-left', 'top', 'top-right', 'bottom-left', 'bottom', 'bottom-right'] as const;
export type OverlayPlace = typeof OVERLAY_PLACES[number] | {x: number; y: number};
export interface OverlayText {text: string; at: OverlayPlace; size: number; weight: 400 | 700; color: string; margin: number}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number): string => String(Math.round(v * 100) / 100);

/** The SVG's user space: its viewBox, else 0 0 width height; null when it gives neither. */
export function userSpace(svg: string): {x: number; y: number; w: number; h: number} | null {
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
  const vb = /\sviewBox="\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(root);
  if (vb) return {x: Number(vb[1]), y: Number(vb[2]), w: Number(vb[3]), h: Number(vb[4])};
  const num = (k: string) => Number(new RegExp(`\\s${k}="([\\d.]+)(?:px)?"`).exec(root)?.[1] ?? NaN);
  const w = num('width'), h = num('height');
  return w > 0 && h > 0 ? {x: 0, y: 0, w, h} : null;
}

/** Where the line starts (x) and its baseline (y): a corner or an edge's middle, `margin` in from the edges; or `{x, y}`, the top left of its box. */
export function overlayPlace(space: {x: number; y: number; w: number; h: number}, box: {w: number; ascent: number; descent: number}, at: OverlayPlace, margin: number): {x: number; y: number} {
  if (typeof at === 'object') return {x: space.x + at.x, y: space.y + at.y + box.ascent};
  const x = at.endsWith('left') ? space.x + margin : at.endsWith('right') ? space.x + space.w - margin - box.w : space.x + (space.w - box.w) / 2;
  const y = at.startsWith('top') ? space.y + margin + box.ascent : space.y + space.h - margin - box.descent;
  return {x, y};
}

/** `svg` with the text added last (on top), outlined. Characters no font has and features outlines cannot draw are returned to be said. */
export function overlaySvg(svg: string, t: OverlayText, font: OutlineFont, measure: TextBoxFn): {svg: string; missing: {text: string; char: string}[]} {
  const space = userSpace(svg);
  if (!space) throw new Error('the SVG gives no viewBox and no width and height on its root: there is no place to put the text');
  const box = measure(t.text, 'sans', t.size, t.weight), at = overlayPlace(space, box, t.at, t.margin);
  const text = `<text x="${n(at.x)}" y="${n(at.y)}" font-family="sans-serif" font-size="${t.size}" font-weight="${t.weight}" fill="${t.color}">${esc(t.text)}</text>`;
  const o = outlineText(`<svg xmlns="http://www.w3.org/2000/svg">${text}</svg>`, font, measure, {liveEmoji: true});
  // the glyphs' ids get a prefix of their own: an outlined SVG (a slide), or one given text before, may already hold glyphs of the same names
  const nth = (svg.match(/<g data-overlay="/g) ?? []).length + 1;
  const inner = prefixTagIds(o.svg.replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, ''), `overlay${nth}`);
  const close = svg.lastIndexOf('</svg>');
  if (close < 0) throw new Error('the SVG has no </svg>');
  return {svg: `${svg.slice(0, close)}<g data-overlay="${nth}">${inner}</g>${svg.slice(close)}`, missing: o.missing};
}
