import {shape} from './html-frame.ts';
import {px} from './html-adapter.ts';
import type {FontBox, HtmlBandAdapter} from './html-adapter.ts';
import type {ToneEnv} from './tokens.ts';
import type {LaidOutGroup} from './types/containers.ts';
import type {Theme} from './types/core.ts';

function group(b: LaidOutGroup, day: Theme, tones: ToneEnv, _fb: FontBox): string {
  return b.frame === false ? '' : shape(b, b, day, tones, 'muted') + headerBand(b);
}

const snap4 = (n: number): number => Math.round(n / 4) * 4; // as html-frame.ts: where the SVG twin's frame is

// header: 'band' (ADR 0143 D2): as the SVG's, out to the stroke's outer edge, top corners only, no border; nothing when dimmed
function headerBand(b: LaidOutGroup): string {
  if (!b.band || b.dim) return '';
  const x = snap4(b.x), y = snap4(b.band.y);
  return `<div class="sd-b" style="left:${px(x - 1.25)};top:${px(y - 1.25)};width:${px(snap4(b.x + b.w) - x + 2.5)};height:${px(b.band.h + 1.25)};background:${b.band.fill};border-radius:9.25px 9.25px 0 0"></div>`;
}

export const groupHtml: HtmlBandAdapter<'group'> = {type: 'group', accepts: b => !b.stamp && !b.titleIcon, render: group};
