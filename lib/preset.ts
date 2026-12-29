// ADR 0144 D2: a preset names the defaults of other values (`diagram({preset})`, the JSON spec's "preset", .svg-diagram.json's "preset").
// A value the figure writes wins; a canvas / slide / fill figure, or one whose medium is not 'doc' (a day figure by default), is never changed.
import type {DiagramData} from './types/core.ts';

export const PRESETS = {ebook: {width: 640, textScale: 1.25}} as const;
export type PresetName = keyof typeof PRESETS;

/** `value` as a preset name, `false` (the figure opts out) or undefined; anything else throws, saying where (`where`). */
export function checkPreset(value: unknown, where: string, allowFalse = true): PresetName | false | undefined {
  if (value === undefined || (allowFalse && value === false) || (typeof value === 'string' && Object.hasOwn(PRESETS, value))) return value as PresetName | false | undefined;
  throw new Error(`${where} は ${Object.keys(PRESETS).map(n => `'${n}'`).join('・')}${allowFalse ? ' か false' : ''}(${JSON.stringify(value)} は使えない)`);
}

/** The defaults a preset gives a figure: none for a canvas / slide / fill figure or one whose medium is not 'doc' (a day figure; theme: 1 is a
 *  document figure: ADR 0144 D2), or without a preset. A figure without a medium (a JSON spec) is a document figure. */
export function presetDefaults(name: PresetName | false | undefined, figure: {canvas?: unknown; slide?: unknown; fill?: unknown; medium?: string}): {width?: number; textScale?: number} {
  if (!name || figure.canvas !== undefined || figure.slide || figure.fill || (figure.medium !== undefined && figure.medium !== 'doc')) return {};
  return PRESETS[name];
}

/** The project's preset (.svg-diagram.json) on a figure that wrote none: a width and a textScale it left out. A figure that wrote a preset (its own, or false) keeps it. */
export function resolvePreset<D extends Pick<DiagramData, 'preset' | 'width' | 'widthSet' | 'textScale' | 'canvas' | 'slide' | 'fill' | 'medium'>>(d: D, project: PresetName | undefined): D {
  if (d.preset !== undefined) return d;
  const p = presetDefaults(project, d);
  if (p.width !== undefined && !d.widthSet) d.width = p.width;
  if (p.textScale !== undefined && d.textScale === undefined) d.textScale = p.textScale;
  return d;
}
