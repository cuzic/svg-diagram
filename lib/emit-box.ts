import type {SpotlightHooks} from './band-def.ts';
import {badgeSvg, pillSvg} from './badge.ts';
import {boxIconAt, ringed, stepBadgeAt} from './box-step-geometry.ts';
import {renderBoxRect, renderStamp, tagGeometry} from './emit-box-frame.ts';
import {renderBoxText} from './emit-box-text.ts';
import {emojiSpan, escapeXml, snap4} from './emit-common.ts';
import {iconSvg} from './icon-svg.ts';
import {must} from './must.ts';
import {PALETTE, TAG_SIZE, colorOf, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Rect, Roles, Theme} from './types/core.ts';
import type {LaidOutBox} from './types/text-bands.ts';

export function renderStepBadge(band: LaidOutBox, day: Theme, roles?: Roles): string {
  const {cx, cy, r: R, size, baseline} = stepBadgeAt(band, roles);
  return badgeSvg({cx, cy, r: R, w: 2 * R, shape: 'circle', label: String(band.step), aria: `${band.stepWord ?? '手順'} ${band.step}`, size, fill: PALETTE[day].accent, ...(ringed(band) ? {stroke: PALETTE.bg} : {}), baseline, snap: snap4, esc: escapeXml});
}


// box({icon}): the icon's path scaled from its source viewBox to ICON_SIZE, at the box's top-left. Its colour is a text tone
// (a dimmed box: muted). With a title the label carries the meaning, so the icon is hidden from assistive technology.
export function renderBoxIcon(band: LaidOutBox, day: Theme, tones: ToneEnv): string {
  const {x, y, size, color} = boxIconAt(band, day, tones);
  return '\n  ' + iconSvg({glyph: must(band.iconGlyph), name: must(band.icon), x, y, size, color, dim: band.dim, labelled: !!band.title});
}

export function renderTag(band: LaidOutBox, day: Theme, tones: ToneEnv, roles: Roles): string {
  const t = band.tagBox as Rect; // caller checked tagBox
  const fill = band.dim ? PALETTE.muted : colorOf(toneStyle(tones, band.tagTone === 'danger' || band.tagTone === 'muted' ? band.tagTone : 'accent').ink, day);
  return pillSvg({...tagGeometry(t), fill, cx: t.x + t.w / 2, baseline: t.y + 17, rawY: t.y, text: PALETTE.bg, ...(ringed(band) ? {stroke: PALETTE.bg} : {}), size: (roles.tag ?? TAG_SIZE), labelHtml: emojiSpan(band.tag as string)});
}

export function renderBox(band: LaidOutBox, day: Theme, tones: ToneEnv, roles: Roles): string {
  const badge = band.step != null ? `\n  ${renderStepBadge(band, day, roles)}` : '';
  const iconText = band.icon ? renderBoxIcon(band, day, tones) : '';
  const tag = band.tagBox ? `\n  ${renderTag(band, day, tones, roles)}` : '';
  const frame = band.frame === false ? '' : `${renderBoxRect(band, day, tones, 'plain')}\n  `;
  return `${frame}${renderBoxText(band, day, tones)}${badge}${iconText}${tag}${renderStamp(band, roles)}`;
}

export const boxSpotlight: SpotlightHooks<never, LaidOutBox> = {scopedId: true};
