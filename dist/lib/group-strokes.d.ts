import type { ToneEnv, ToneOverrides } from './tokens.ts';
import type { Band } from './types/index.ts';
/** One group({stroke}): the light colour, its dark side, and the band that wrote it (for dimming and source refs). */
export interface CollectedStroke {
    light: string;
    dark?: string;
    band: Band;
}
/** Every group({stroke}) of the diagram, in band order (nested groups included). */
export declare function collectGroupStrokes(bands: readonly Band[]): CollectedStroke[];
/**
 * `base` with `strokes` registered: their colours join `colors`, their dark sides join `pairs`. Throws, like
 * checkTones, when one light colour is given two dark colours (groups among themselves, or with the tones overrides).
 * (A built-in colour with a dark side is rejected by group() itself, so it cannot arrive here.)
 */
export declare function toneEnvWithStrokes(base: ToneEnv, strokes: readonly CollectedStroke[]): ToneEnv;
/**
 * The diagram's tone env with every group({stroke}) registered. Without a stroke this is toneEnv(tones) itself,
 * so a diagram that writes none is untouched. The full entries call this directly; the shared emit paths reach it
 * through the group definition's strokeEnv hook instead, so selective bundles without groups pay nothing.
 */
export declare function toneEnvWithGroups(tones: ToneOverrides | undefined, bands: readonly Band[]): ToneEnv;
