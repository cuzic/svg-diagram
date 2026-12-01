import {renderBoxRect, renderStamp} from './emit-box-frame.ts';
import {iconSvg} from './icon-svg.ts';
import {PALETTE, textColorOf} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {LaidOutGroup} from './types/containers.ts';
import type {Roles, Theme} from './types/core.ts';

// group({icon}): the title's icon left of its first line, in the title's ink (a dimmed title: muted, like a box icon).
// With the title beside it the icon is decoration, so it is hidden from assistive technology. Drawn here (not in
// renderCaption) so caption-only bundles leave the icon drawing out.
export function renderGroup(band: LaidOutGroup, day: Theme, tones: ToneEnv, roles: Roles): string {
  if (band.frame === false) return renderStamp(band, roles);
  let icon = '';
  const t = band.titleIcon;
  if (t) {
    const color = band.dim ? PALETTE.muted : textColorOf(tones, t.tone, day);
    icon = `\n  ${iconSvg({glyph: t.glyph, name: t.name, x: t.x, y: t.y, size: t.size, color, dim: band.dim, labelled: true})}`;
  }
  return renderBoxRect(band, day, tones, 'muted') + icon + renderStamp(band, roles);
}
