import {renderTextRuns} from './emit-common.ts';
import {BOX_PAD_X, BOX_PAD_Y} from './layout-util.ts';
import type {ToneEnv} from './tokens.ts';
import type {Align, Theme} from './types/core.ts';
import type {LaidOutBanner, LaidOutBox} from './types/text-bands.ts';

/** How a box's text is aligned when it says nothing: a banner's and a top icon's text is centred. */
const alignOf = (band: {type: string; align?: Align; iconAt?: string}): Align => band.align ?? (band.type === 'banner' || band.iconAt === 'top' ? 'center' : 'left');

/** ADR 0120 D2: the room a line-ending 「、」「。」 may hang in: the box's padding less 4px, so the mark stays clear of the frame's ink
 *  (the build lint's container check); only for left-aligned text (a centred or right-aligned line is placed by its width, mark and all). */
export const hangRoom = (band: {type: string; align?: Align; iconAt?: string; padX?: number}): number =>
  alignOf(band) === 'left' ? Math.max(0, (band.padX ?? BOX_PAD_X) - 4) : 0;

export function boxTextPlacement(band: LaidOutBox | LaidOutBanner): {originX: number; originY: number; w: number; align: Align} {
  const align = alignOf(band);
  const px = band.padX ?? BOX_PAD_X, py = band.padY ?? BOX_PAD_Y;
  return {originX: band.x + px, originY: band.y + py, w: band.w - 2 * px, align};
}


export function renderBoxText(band: LaidOutBox | LaidOutBanner, day: Theme, tones: ToneEnv): string {
  return renderTextRuns(band.wrappedRuns, {...boxTextPlacement(band), day, tones, dim: band.dim, boxTone: band.tone});
}
