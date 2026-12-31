import {inkBaseline} from './badge.ts';
import {PALETTE} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {EmphasisTone, Rect, Roles, Theme} from './types/core.ts';
import {emojiSpan, escapeAttr, resolveBoxStyle, snap4} from './emit-common.ts';
import {BOX_PAD_X, BOX_PAD_Y, LINE_HEIGHT_EM, QUOTE_TAIL, STAMP_GAP, STAMP_H, quoteFoot, quoteLeft} from './layout-util.ts';
import {balloonOutline} from './shapes/balloon.ts';
import type {Balloon} from './shapes/balloon.ts';
import type {QuoteBox} from './types/text-bands.ts';

export type BoxLike = Rect & {tone?: EmphasisTone; dashed?: boolean; dim?: boolean; /** group({stroke}): the frame's outline colour, over the tone's */ stroke?: string; /** ADR 0034: written as `data-node` on the frame */ dataNode?: string};

export function frameGeometry(rect: Rect): Rect {
  // Snap the right edge too, so adjacent frames with the same extent end at the same point.
  const x = snap4(rect.x);
  return {x, y: snap4(rect.y), w: snap4(rect.x + rect.w) - x, h: snap4(rect.h)};
}

export function renderBoxRect(band: BoxLike, day: Theme, tones: ToneEnv, defaultTone: EmphasisTone): string {
  const style = resolveBoxStyle(tones, band.tone ?? defaultTone, day, band.dashed);
  if (band.stroke !== undefined) style.stroke = band.stroke; // before the dimming: a dimmed frame is muted, whatever was written
  if (band.dim) { style.fill = PALETTE.bg; style.stroke = PALETTE.muted; }
  const dash = style.dashed ? ' stroke-dasharray="6,4"' : band.dim ? ' stroke-dasharray="2,5" stroke-linecap="round"' : '';
  const {x: rx, y: ry, w: rw, h: rh} = frameGeometry(band);
  return `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="8" fill="${style.fill}" stroke="${style.stroke}" stroke-width="2.5"${dash}${band.dataNode ? ` data-node="${escapeAttr(band.dataNode)}"` : ''}/>`;
}

// The stamp chip follows the bottom edge even when layout stretches the frame.
export function stampGeometry(band: Rect, stampW: number, stampH = 24): Rect {
  return {x: snap4(band.x + band.w - 8 - stampW), y: snap4(band.y + band.h - 6 - stampH), w: snap4(stampW), h: stampH};
}

/** What quoteGeometry reads off a laid-out box. */
export type Quoted = Rect & {padX?: number; padY?: number; quoteBoxes?: QuoteBox[]; quotesH?: number; quoteSize?: number; stampW?: number; stampH?: number};
/**
 * ADR 0149 D2: the quote strip and its balloons' bodies (no tail) where they are drawn. The strip hangs from the drawn frame's bottom edge
 * (quoteFoot: padY, at least 4px, and the stamp's strip, on the grid), so it follows the edge when a row stretches the frame (owner's
 * decision 4 (a)) and sits on the same grid as the frame; each line's baseline is centred in its balloon.
 */
export function quoteGeometry(band: Quoted): {strip: Rect; boxes: (QuoteBox & {baselines: number[]})[]} {
  const h = band.quotesH ?? 0, size = band.quoteSize ?? 14, pitch = Math.round(size * LINE_HEIGHT_EM), f = frameGeometry(band);
  const bottom = f.y + f.h - quoteFoot(band.padY ?? BOX_PAD_Y, band.stampW === undefined ? 0 : (band.stampH ?? STAMP_H) + STAMP_GAP);
  const left = quoteLeft(band.padX ?? BOX_PAD_X);
  const strip = {x: f.x + left, y: bottom - h, w: f.w - left - (band.padX ?? BOX_PAD_X), h};
  return {strip, boxes: (band.quoteBoxes ?? []).map(q => {
    const x = strip.x + q.x, y = strip.y + q.y, top = y + (q.h - q.lines.length * pitch) / 2;
    return {...q, x, y, baselines: q.lines.map((_, i) => inkBaseline(top + (i + 0.5) * pitch, size))};
  })};
}
/** A quote balloon's outline: its body with rounded corners and a small tail up from its top edge, 16px in from the left. */
export const quoteOutline = (r: Rect): Balloon => balloonOutline('round', r, [r.x + 16, r.y - QUOTE_TAIL], {radius: 8, halfWidth: 4});

export function renderStamp(band: Rect & {stamp?: string; stampW?: number; stampLines?: string[]; stampH?: number}, roles: Roles): string {
  if (!band.stamp || band.stampW === undefined) return '';
  const {x, y, w, h} = stampGeometry(band, band.stampW, band.stampH);
  const cx = snap4(band.x + band.w - 8 - band.stampW / 2);
  if (band.stampLines) { // a stamp that was wrapped: one text line per row, the first at the one-line chip's baseline
    const pitch = Math.round(roles.note * 1.4);
    const rows = band.stampLines.map((l, i) => `\n  <text x="${cx}" y="${y + 17 + i * pitch}" font-size="${roles.note}" text-anchor="middle" fill="${PALETTE.muted}">${emojiSpan(l)}</text>`).join('');
    return `\n  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1"/>${rows}`;
  }
  return `\n  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1"/>\n  <text x="${cx}" y="${inkBaseline(y + h / 2, roles.note)}" font-size="${roles.note}" text-anchor="middle" fill="${PALETTE.muted}">${emojiSpan(band.stamp)}</text>`;
}

export function tagGeometry({x, y, w, h}: Rect): Rect {
  return {x: snap4(x), y: snap4(y), w: snap4(w), h};
}
