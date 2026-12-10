// group({stroke}) colours, collected into the diagram's tone env (ADR 0088 D1): the light #rrggbb joins the lint's
// allowed colours (data-tone-colors) and the dark side joins the light→dark pairs, exactly as a tones override does.
// Read through the band definition's frameStroke hook, so no band type is named here (ADR 0080 D2b).
// Only bands/group.ts reaches this from a selective bundle (through its strokeEnv hook); the shared emit paths ask the
// definition, so a bundle without groups pays nothing here.
import {defOf, walkDefinedBands} from './band-def.ts';
import {checkPalettePair, toneEnv} from './tokens.ts';
import type {ToneEnv, ToneOverrides} from './tokens.ts';
import type {Band, DiagramData} from './types/index.ts';

/** One group({stroke}): the light colour, its dark side, and the band that wrote it (for dimming and source refs). */
export interface CollectedStroke {light: string; dark?: string; band: Band}

/** Every group({stroke}) of the diagram, in band order (nested groups included). */
export function collectGroupStrokes(bands: readonly Band[]): CollectedStroke[] {
  const out: CollectedStroke[] = [];
  for (const b of walkDefinedBands(bands)) {
    const s = defOf(b)?.verify?.frameStroke?.(b);
    if (s) out.push({light: s.light.toLowerCase(), ...(s.dark === undefined ? {} : {dark: s.dark.toLowerCase()}), band: b});
  }
  return out;
}

/**
 * `base` with `strokes` registered: their colours join `colors`, their dark sides join `pairs`. Throws, like
 * checkTones, when one light colour is given two dark colours (groups among themselves, or with the tones overrides).
 * (A built-in colour with a dark side is rejected by group() itself, so it cannot arrive here.)
 */
export function toneEnvWithStrokes(base: ToneEnv, strokes: readonly CollectedStroke[]): ToneEnv {
  if (!strokes.length) return base;
  const pairs: Record<string, string> = {...base.pairs};
  const colors = [...base.colors];
  for (const s of strokes) {
    colors.push(s.light);
    if (s.dark !== undefined) {
      checkPalettePair(base.palette, s.light, 'group({stroke})');
      const prev = pairs[s.light];
      if (prev !== undefined && prev !== s.dark) throw new Error(`group({stroke}): ${s.light} is given two dark colours (${prev} and ${s.dark}); one light colour has one dark colour`);
      if (prev === undefined) { pairs[s.light] = s.dark; colors.push(s.dark); }
    }
  }
  return {...base, pairs, colors, merged: new Map()};
}

/**
 * The diagram's tone env with every group({stroke}) registered. Without a stroke this is toneEnv(tones) itself,
 * so a diagram that writes none is untouched. The full entries call this directly; the shared emit paths reach it
 * through the group definition's strokeEnv hook instead, so selective bundles without groups pay nothing.
 */
export function toneEnvWithGroups(tones: ToneOverrides | undefined, bands: readonly Band[], palette?: DiagramData['palette']): ToneEnv {
  return toneEnvWithStrokes(toneEnv(tones, palette), collectGroupStrokes(bands));
}
