// group({stroke}) colours, collected into the diagram's tone env (ADR 0088 D1): the light #rrggbb joins the lint's
// allowed colours (data-tone-colors) and the dark side joins the light→dark pairs, exactly as a tones override does.
// Read through the band definition's frameStroke hook, so no band type is named here (ADR 0080 D2b).
import {defOf, walkDefinedBands} from './band-def.ts';
import {LIGHT_COLORS, toneEnv} from './tokens.ts';
import type {ToneEnv, ToneOverrides} from './tokens.ts';
import type {Band} from './types/index.ts';

/** One group({stroke}): the light colour, its dark side, and the band that wrote it (for dimming and source refs). */
export interface GroupStroke {light: string; dark?: string; band: Band}

/** Every group({stroke}) of the diagram, in band order (nested groups included). */
export function collectGroupStrokes(bands: readonly Band[]): GroupStroke[] {
  const out: GroupStroke[] = [];
  for (const b of walkDefinedBands(bands)) {
    const s = defOf(b)?.verify?.frameStroke?.(b);
    if (s) out.push({light: s.light.toLowerCase(), ...(s.dark === undefined ? {} : {dark: s.dark.toLowerCase()}), band: b});
  }
  return out;
}

/**
 * The diagram's tone env with every group({stroke}) registered: its colours join `colors`, its dark sides join `pairs`.
 * Without a stroke this is toneEnv(tones) itself, so a diagram that writes none is untouched. Throws, like checkTones,
 * when one light colour is given two dark colours (groups among themselves, or with the tones overrides), or when a
 * built-in colour is given a dark side (the DSL already rejects both for written values; this covers the whole figure).
 */
export function toneEnvWithGroups(tones: ToneOverrides | undefined, bands: readonly Band[]): ToneEnv {
  const strokes = collectGroupStrokes(bands);
  const base = toneEnv(tones);
  if (!strokes.length) return base;
  const pairs: Record<string, string> = {...base.pairs};
  const colors = [...base.colors];
  for (const s of strokes) {
    colors.push(s.light);
    if (s.dark !== undefined) {
      if (LIGHT_COLORS.has(s.light)) throw new Error(`group({stroke}): ${s.light} is a built-in colour (its dark colour is fixed); write it as '${s.light}' without dark`);
      const prev = pairs[s.light];
      if (prev !== undefined && prev !== s.dark) throw new Error(`group({stroke}): ${s.light} is given two dark colours (${prev} and ${s.dark}); one light colour has one dark colour`);
      if (prev === undefined) { pairs[s.light] = s.dark; colors.push(s.dark); }
    }
  }
  return {styles: base.styles, pairs, colors, merged: new Map()};
}
