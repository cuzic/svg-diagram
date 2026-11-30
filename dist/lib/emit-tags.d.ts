import type { ToneEnv } from './tokens.ts';
import type { EmphasisTone, TagTone, Theme } from './types/core.ts';
import type { LaidOutTreeTag } from './types/diagrams.ts';
/**
 * The fill and text colours of a tag (ADR 0081 D4): the first row that applies, from the top: a dimmed band, a muted node,
 * a tag whose resolved colour equals the box's fill (inverted: white with the colour as its text), the plain tag (colour with white text).
 */
export declare function treeTagColors(nodeTone: EmphasisTone, tagTone: TagTone, dim: boolean | undefined, day: Theme, tones: ToneEnv, onBox?: boolean): {
    fill: string;
    text: string;
};
/**
 * The pills of one tag row (ADR 0081 D4, ADR 0087 D3), a rect and a text each, on the 4px grid (the origin snapped once, then each tag's offset and width whole).
 * `sn: Math.round` (the assumption list, ADR 0087) rounds instead, so a tag stays on its text line, and never inverts: it sits on the white page, not on a box.
 * A tag is decoration: no data-node.
 */
export declare function tagRowSvg(tags: readonly LaidOutTreeTag[], itemTone: EmphasisTone, dim: boolean | undefined, day: Theme, tones: ToneEnv, sn?: (n: number) => number): string[];
