import {frameGeometry, renderBoxRect, renderStamp} from './emit-box-frame.ts';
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
    const color = band.dim ? PALETTE.muted : t.ink ?? textColorOf(tones, t.tone, day);
    icon = `\n  ${iconSvg({glyph: t.glyph, name: t.name, x: t.x, y: t.y, size: t.size, color, dim: band.dim, labelled: true})}`;
  }
  return renderBoxRect(band, day, tones, 'muted') + headerBand(band) + icon + renderStamp(band, roles);
}

// header: 'band' (ADR 0143 D2): the strip out to the outer edge of the frame's 2.5px stroke (so the top edge reads solid in the frame
// colour, dashed frame or not), top corners rounded as the stroke's outer edge (8 + 1.25), no outline. A dimmed group's band would be
// the page colour on its page-coloured fill, so it draws nothing (the top edge stays the frame's dotted line).
function headerBand(band: LaidOutGroup): string {
  if (!band.band || band.dim) return '';
  const {x, y, w} = frameGeometry(band), r = 9.25, x0 = x - 1.25, x1 = x + w + 1.25, y0 = y - 1.25;
  return `\n  <path d="M${x0} ${y0 + r} A${r} ${r} 0 0 1 ${x0 + r} ${y0} H${x1 - r} A${r} ${r} 0 0 1 ${x1} ${y0 + r} V${y + band.band.h} H${x0} Z" fill="${band.band.fill}"/>`;
}
