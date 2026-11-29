import {PALETTE, colorOf, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {EmphasisTone, TagTone, Theme} from './types/core.ts';
import type {LaidOutTreeTag} from './types/diagrams.ts';
import {snap4, emojiSpan, resolveBoxStyle} from './emit-common.ts';
import {pillSvg} from './badge.ts';

/**
 * The fill and text colours of a tag (ADR 0081 D4): the first row that applies, from the top: a dimmed band, a muted node,
 * a tag whose resolved colour equals the box's fill (inverted: white with the colour as its text), the plain tag (colour with white text).
 */
export function treeTagColors(nodeTone: EmphasisTone, tagTone: TagTone, dim: boolean | undefined, day: Theme, tones: ToneEnv): {fill: string; text: string} {
  if (dim || nodeTone === 'muted') return {fill: PALETTE.muted, text: PALETTE.bg};
  const own = tagTone === 'muted' ? PALETTE.muted : colorOf(toneStyle(tones, tagTone).ink, day);
  if (resolveBoxStyle(tones, nodeTone, day).fill.toLowerCase() === own.toLowerCase()) return {fill: PALETTE.bg, text: own};
  return {fill: own, text: PALETTE.bg};
}

/**
 * The pills of one tag row (ADR 0081 D4, ADR 0087 D3), a rect and a text each, on the 4px grid (the origin snapped once, then each tag's offset and width whole).
 * `snap: false` (the assumption list, ADR 0087) rounds instead, so a tag stays on its text line.
 * A tag is decoration: no data-node.
 */
export function tagRowSvg(tags: readonly LaidOutTreeTag[], itemTone: EmphasisTone, dim: boolean | undefined, day: Theme, tones: ToneEnv, snap = true): string[] {
  const first = tags[0], sn = snap ? snap4 : Math.round, rowX = first ? sn(first.x) : 0; // snap the row origin once, then keep each tag's offset and width whole: the gap stays the laid-out gap and the text stays centred on its rect
  return tags.map(t => {
    const c = treeTagColors(itemTone, t.tone, dim, day, tones), g = {x: rowX + Math.round(t.x - (first as typeof t).x), y: sn(t.y), w: Math.round(t.w), h: t.h};
    return pillSvg({...g, fill: c.fill, cx: g.x + g.w / 2, baseline: t.baseline, rawY: t.y, text: c.text, size: t.size, labelHtml: emojiSpan(t.text)});
  });
}
