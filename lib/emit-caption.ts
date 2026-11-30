import type {SpotlightHooks} from './band-def.ts';
import {renderTextRuns} from './emit-common.ts';
import {iconSvg} from './icon-svg.ts';
import {PALETTE, textColorOf} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Align, Theme} from './types/core.ts';
import type {LaidOutCaption, CaptionBand} from './types/text-bands.ts';

export function captionTextPlacement(band: LaidOutCaption): {originX: number; originY: number; w: number; align: Align} {
  return {originX: band.x, originY: band.y, w: band.w, align: band.align ?? 'center'};
}

// group({icon}): the title's icon left of its first line, in the title's ink (a dimmed title: muted). With the title beside
// it the icon is decoration, so it is hidden from assistive technology.
export function renderCaption(band: LaidOutCaption, day: Theme, tones: ToneEnv): string {
  const text = renderTextRuns(band.wrappedRuns, {...captionTextPlacement(band), day, tones, dim: band.dim});
  if (!band.titleIcon) return text;
  const {name, glyph, x, y, size} = band.titleIcon;
  const color = band.dim ? PALETTE.muted : textColorOf(tones, band.tone, day);
  return `${text}\n  ${iconSvg({glyph, name, x, y, size, color, dim: band.dim, labelled: true})}`;
}

export const captionSpotlight: SpotlightHooks<CaptionBand, LaidOutCaption> = {
  dim(laid, focus) {
    // The title and pinned source line are furniture.
    if (!laid.sourceLine && !laid.titleLine) laid.dim = !focus.contains(laid);
  },
};
