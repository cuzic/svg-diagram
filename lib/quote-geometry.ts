// box({quotes}) (ADR 0149): where the quote balloons are drawn. Pure geometry, shared by the SVG, the inventory, the checks and PPTX
// (no emit module: the PPTX bundles must not pull the SVG emitter in).
import {inkBaseline} from './badge.ts';
import {BOX_PAD_X, BOX_PAD_Y, LINE_HEIGHT_EM, QUOTE_TAIL, STAMP_GAP, STAMP_H, quoteFoot, quoteLeft} from './layout-util.ts';
import {balloonOutline} from './shapes/balloon.ts';
import type {Balloon} from './shapes/balloon.ts';
import type {Rect} from './types/core.ts';
import type {QuoteBox} from './types/text-bands.ts';

const snap4 = (n: number): number => Math.round(n / 4) * 4;
/** The frame as renderBoxRect draws it (emit-box-frame frameGeometry): left, top, right and height on the grid. */
const drawnFrame = (r: Rect): Rect => { const x = snap4(r.x); return {x, y: snap4(r.y), w: snap4(r.x + r.w) - x, h: snap4(r.h)}; };

/** What quoteGeometry reads off a laid-out box. */
export type Quoted = Rect & {padX?: number; padY?: number; quoteBoxes?: QuoteBox[]; quotesH?: number; quoteSize?: number; stampW?: number; stampH?: number};
/**
 * ADR 0149 D2: the quote strip and its balloons' bodies (no tail) where they are drawn. The strip hangs from the drawn frame's bottom edge
 * (quoteFoot: padY, at least 4px, and the stamp's strip, on the grid), so it follows the edge when a row stretches the frame (owner's
 * decision 4 (a)) and sits on the same grid as the frame; each line's baseline is centred in its balloon.
 */
export function quoteGeometry(band: Quoted): {strip: Rect; boxes: (QuoteBox & {baselines: number[]})[]} {
  const h = band.quotesH ?? 0, size = band.quoteSize ?? 14, pitch = Math.round(size * LINE_HEIGHT_EM), f = drawnFrame(band);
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
