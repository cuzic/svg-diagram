// Two legend swatches with different meanings that render identically (ADR 0088 D7): the fill, frame, width,
// dashes and doubling after paint, compared per legend band. Line samples are not swatches and never count.
// A layoutFindings hook, so the full and selective entries share it; in `auto` appearance both paints are
// compared here because these findings run once. Group strokes cannot redirect token colours (tones check),
// so the entry tones resolve the same paints the draw uses.
import {DARK_NOTE} from './appearance-auto.ts';
import type {VerifyCtx} from './band-def.ts';
import {resolveBoxStyle} from './emit-common.ts';
import {at} from './finding-rules.ts';
import {must} from './must.ts';
import {paintOf} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {LaidOutLegend, LaidOutLegendItem} from './types/containers.ts';
import type {Theme} from './types/core.ts';
import type {Finding} from './types/verdicts.ts';

/** What the eye compares: the same fields renderLegend draws a box swatch with. Undefined for line samples. */
function swatchKey(it: LaidOutLegendItem, tones: ToneEnv, day: Theme, paint: (hex: string) => string): string | undefined {
  if (it.ftaEvent || it.ftaGate) return undefined;
  if (it.swatch || it.mark) {
    const style = resolveBoxStyle(tones, it.swatch?.tone ?? 'plain', day, it.swatch?.dashed);
    if (it.swatch?.hex) return ['hex', paint(style.fill).toLowerCase(), paint(style.stroke).toLowerCase(), 2, style.dashed, false].join('|');
    return ['rect', paint(style.fill).toLowerCase(), paint(style.stroke).toLowerCase(), it.mark ? 3.5 : 2.5, style.dashed, !!it.swatch?.double].join('|');
  }
  if (it.edge || it.line) return undefined;
  const style = resolveBoxStyle(tones, it.tone ?? 'plain', day, it.dashed);
  return ['rect', paint(style.fill).toLowerCase(), paint(style.stroke).toLowerCase(), 2.5, style.dashed, false].join('|');
}

function collisions(laid: LaidOutLegend, tones: ToneEnv, day: Theme, paint: (hex: string) => string): Finding[] {
  const out: Finding[] = [];
  const keys = laid.items.map(it => swatchKey(it, tones, day, paint));
  for (let i = 0; i < laid.items.length; i++) for (let j = i + 1; j < laid.items.length; j++) {
    const a = must(laid.items[i]), b = must(laid.items[j]);
    if (a.label === b.label || keys[i] === undefined || keys[i] !== keys[j]) continue;
    out.push({...at(laid), rule: 'legend-swatch-identical', severity: 'warn', message: `凡例の『${a.label}』と『${b.label}』の見本が同じに見える。片方のトーンを替えるか、diagram({tones}) で色を替える`});
  }
  return out;
}

export function legendSwatchLayoutFindings(laid: LaidOutLegend, ctx: Pick<VerifyCtx, 'theme' | 'tones' | 'appearance'>): Finding[] {
  if (ctx.appearance !== 'auto') return collisions(laid, ctx.tones, ctx.theme, paintOf(ctx.tones, ctx.appearance));
  const light = collisions(laid, ctx.tones, ctx.theme, paintOf(ctx.tones, 'light'));
  const seen = new Set(light.map(f => f.message));
  const darkOnly = collisions(laid, ctx.tones, ctx.theme, paintOf(ctx.tones, 'dark')).filter(f => !seen.has(f.message));
  return [...light, ...darkOnly.map(f => ({...f, message: `${f.message} (${DARK_NOTE})`}))];
}
