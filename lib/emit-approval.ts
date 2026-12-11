// An approval chip (ADR 0096 D4) as SVG: a rounded chip in its tone (a box's fill, outline and dash), the icon and the label in the tone's
// text colour. A dimmed figure draws it as a dimmed box (muted).
import {approvalParts} from './approval.ts';
import type {LaidOutApproval} from './approval.ts';
import {resolveBoxStyle} from './box-style.ts';
import {emojiSpan} from './emit-common.ts';
import {iconSvg} from './icon-svg.ts';
import {PALETTE, colorOf, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Roles, Theme} from './types/core.ts';

export function renderApproval(c: LaidOutApproval, day: Theme, tones: ToneEnv, roles: Roles, dim = false): string {
  const style = resolveBoxStyle(tones, c.tone, day);
  const fill = dim ? PALETTE.bg : style.fill, stroke = dim ? PALETTE.muted : style.stroke, ink = dim ? PALETTE.muted : colorOf(toneStyle(tones, c.tone).text, day);
  const dash = style.dashed && !dim ? ' stroke-dasharray="6,4"' : '';
  const {icon, text} = approvalParts(c, roles);
  return `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${Math.min(8, c.h / 2)}" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash}/>\n  `
    + iconSvg({glyph: c.glyph, name: c.icon, x: icon.x, y: icon.y, size: icon.size, color: ink, dim, labelled: true})
    + `\n  <text x="${text.x}" y="${text.y}" font-size="${text.size}" font-weight="700" fill="${ink}">${emojiSpan(c.label)}</text>`;
}
