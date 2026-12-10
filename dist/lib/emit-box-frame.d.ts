import type { ToneEnv } from './tokens.ts';
import type { EmphasisTone, Rect, Roles, Theme } from './types/core.ts';
export type BoxLike = Rect & {
    tone?: EmphasisTone;
    dashed?: boolean;
    dim?: boolean; /** group({stroke}): the frame's outline colour, over the tone's */
    stroke?: string; /** ADR 0034: written as `data-node` on the frame */
    dataNode?: string;
};
export declare function frameGeometry(rect: Rect): Rect;
export declare function renderBoxRect(band: BoxLike, day: Theme, tones: ToneEnv, defaultTone: EmphasisTone): string;
export declare function stampGeometry(band: Rect, stampW: number, stampH?: number): Rect;
export declare function renderStamp(band: Rect & {
    stamp?: string;
    stampW?: number;
    stampLines?: string[];
    stampH?: number;
}, roles: Roles): string;
export declare function tagGeometry({ x, y, w, h }: Rect): Rect;
