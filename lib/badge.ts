// Badge: a short label (a number, a letter) drawn inside a shape, as ONE primitive.
//
// Every numbered / lettered mark in the tool (callouts, note numbers, robot markers, route points,
// box({step})) used to be a hand-assembled circle + text, with the workarounds repeated at each site
// (an invisible "container" rect so the lint does not read the number as covered, a fixed radius, a
// hard-coded label colour, a +4 nudge for triangles). Here they live in one place:
//  - the shape grows to fit the label (a 1-char label keeps the base radius, longer ones widen it);
//  - the label colour is picked from the fill so the contrast is >= 4.5:1;
//  - the vertical centring is decided per shape;
//  - the SVG is a <g role="img" aria-label data-badge>: one accessible unit, and the lint treats the
//    group as the label's own container.
import {PALETTE, wcagRatio} from './tokens.ts';
import type {ColorKey} from './types/core.ts';

export type BadgeShape = 'circle' | 'square' | 'triangle';
export interface BadgeBox {x: number; y: number; w: number; h: number}

export const BADGE_R = 11;       // base radius: fits 1-2 digits or one letter at the wireframe's 14px
const BADGE_PAD = 6;             // room each side of a label wider than the base shape
/** Where the middle of a glyph's ink sits above its baseline, in em. Measured on the sans stack's fonts for digits, capitals, kana and
 *  kanji (0.38 on Yu Gothic, 0.366-0.370 on Noto Sans JP): the label is centred by its ink, not by the font's line box (ADR 0118 D1). */
export const INK_MID = 0.375;

/** The baseline that puts the middle of a label's ink on `cy`, on the quarter-pixel grid (ADR 0118 D2): a badge's number, a pill's word. */
export function inkBaseline(cy: number, size: number): number {
  return Math.round((cy + size * INK_MID) * 4) / 4;
}
const hundredth = (n: number): number => Math.round(n * 100) / 100;
const APEX = 3;                  // a triangle's apex rises this far above the circle of the same r

/** Width/height of a badge for a label of measured width `textW`; `r` is the base radius. */
export function badgeBox(cx: number, cy: number, textW: number, r = BADGE_R, shape: BadgeShape = 'circle'): BadgeBox {
  const reach = shape === 'triangle' ? r + APEX : r;
  const w = Math.max(2 * reach, textW + 2 * BADGE_PAD);
  return {x: cx - w / 2, y: cy - r - (shape === 'triangle' ? APEX : 0), w, h: 2 * r + (shape === 'triangle' ? APEX : 0)};
}

/** Label colour for a fill (resolved #rrggbb): white-ish `bg` or `text`, whichever contrasts more. */
export function badgeTextKey(fillHex: string): 'bg' | 'text' {
  return wcagRatio(PALETTE.bg, fillHex) >= wcagRatio(PALETTE.text, fillHex) ? 'bg' : 'text';
}

export interface BadgeSvgOpts {
  cx: number; cy: number; shape: BadgeShape; r: number; w: number;
  label: string; aria: string; size: number; weight?: number;
  /** Resolved colours (#rrggbb). `text` is picked from `fill` when omitted. */
  fill: string; stroke?: string | null; sw?: number; text?: string;
  /** Explicit text baseline (box({step}) sits on its title's baseline): the shape is centred on the number's ink instead (ADR 0118 D3), so
   *  cy is not used up and down. Else the number is centred on cy. */
  baseline?: number;
  snap: (n: number) => number; esc: (s: string) => string;
  /** A class on the shape, written as its first attribute (lint-svg.ts reads it there to leave an off-grid shape out of its grid check). */
  cls?: string;
}

export function badgeSvg(o: BadgeSvgOpts): string {
  const {r, w, snap} = o;
  const cls = o.cls ? ` class="${o.cls}"` : '';
  const st = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw ?? 2}"` : '';
  // The centre is decided ONCE, from the shape as it is drawn, and the label uses the same point: the shape snaps to the grid and
  // the text used to be rounded on its own, so they disagreed by up to 2px.
  let shape: string, cx: number, cy: number;
  // a given baseline: the number stays on it (on the quarter-pixel grid), and the shape's centre follows the number's ink (off the grid)
  const given = o.baseline === undefined ? undefined : Math.round(o.baseline * 4) / 4, fixedCy = given === undefined ? undefined : hundredth(given - o.size * INK_MID);
  if (o.shape === 'triangle') {
    const hw = w / 2, p = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
    cx = Math.round(o.cx); const top = Math.round(o.cy) - r - APEX, bottom = Math.round(o.cy) + r;
    // the label goes at the centre of the triangle's inscribed circle (where the most room is), not at its bounding box's middle
    const side = Math.hypot(hw, bottom - top), inradius = (w * (bottom - top) / 2) / ((w + 2 * side) / 2);
    cy = bottom - inradius;
    shape = `<path${cls} d="M${p(cx, top)} L${p(cx + hw, bottom)} L${p(cx - hw, bottom)} Z" fill="${o.fill}"${st} stroke-linejoin="round"/>`;
  } else if (o.shape === 'square' || w > 2 * r) { // a square, or a wide label: the circle becomes a pill
    const x0 = snap(o.cx - w / 2), x1 = snap(o.cx + w / 2), y0 = fixedCy === undefined ? snap(o.cy - r) : hundredth(fixedCy - r), y1 = fixedCy === undefined ? snap(o.cy + r) : hundredth(fixedCy + r);
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
    shape = `<rect${cls} x="${x0}" y="${y0}" width="${x1 - x0}" height="${hundredth(y1 - y0)}" rx="${o.shape === 'square' ? 3 : r}" fill="${o.fill}"${st}/>`;
  } else {
    cx = snap(o.cx); cy = fixedCy ?? snap(o.cy);
    shape = `<circle${cls} cx="${cx}" cy="${cy}" r="${r}" fill="${o.fill}"${st}/>`;
  }
  const base = given ?? inkBaseline(cy, o.size);
  const fill = o.text ?? PALETTE[badgeTextKey(o.fill)];
  const text = o.label === '' ? '' : `\n  <text x="${cx}" y="${base}" text-anchor="middle" font-size="${o.size}" font-weight="${o.weight ?? 700}" fill="${fill}">${o.esc(o.label)}</text>`;
  return `<g role="img" aria-label="${o.esc(o.aria).replace(/"/g, '&quot;')}" data-badge="">\n  ${shape}${text}\n  </g>`;
}

// ---- pill: a rounded label that holds TEXT (a tag on a box, a chip in a wireframe, the label on a connector) -------------
// The badge's sibling: a badge is a short mark (a number) in a shape, a pill is a word in a stadium. Both are one primitive here,
// so the pill's geometry (corner radius = half the height, text centred) and its text-on-fill look are written once.
export interface PillSvgOpts {
  /** The pill's rect, already snapped by the caller (each drawing context snaps its own way). */
  x: number; y: number; w: number; h: number;
  fill: string; stroke?: string | null; sw?: number;
  /** stroke-dasharray of the outline (the status badge's dashed frame); none by default. */
  dash?: string;
  /** Text: its centre x, colour, size / weight, and the markup (already escaped / emoji-spanned). Its baseline is not given: the word's ink
   *  is centred on the rect as drawn (ADR 0118 D4). */
  cx: number; text: string; size: number; weight?: number; labelHtml: string;
}

export function pillSvg(o: PillSvgOpts): string {
  const st = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw ?? 2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}` : '';
  return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.h / 2}" fill="${o.fill}"${st}/>\n  <text x="${Math.round(o.cx)}" y="${inkBaseline(o.y + o.h / 2, o.size)}" text-anchor="middle" font-size="${o.size}"${(o.weight ?? 700) === 400 ? '' : ` font-weight="${o.weight ?? 700}"`} fill="${o.text}">${o.labelHtml}</text>`;
}

export type { ColorKey };
