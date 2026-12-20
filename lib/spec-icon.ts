// A spec part's `icon` (ADR 0096 D2): one of the icons svg-diagram ships (lib/icons-bundled.ts), never a project's. Only the parts that take
// an icon import this, so the others do not carry the icons. The part hands the DSL the glyph with the name (`iconGlyph`), so the DSL does
// not look the name up: the same spec draws the same icon in any project, in the browser and in the Worker.
import {BUNDLED_ICON_NAMES, bundledGlyph} from './icons-bundled.ts';
import {oneOf} from './spec-kit.ts';
import type {Json, JsonSchema} from './spec-kit.ts';

/** The schema of an `icon` field: a bundled icon's name. */
export const iconField = (where: string): JsonSchema => ({...oneOf(...BUNDLED_ICON_NAMES), description: `A small line icon ${where}, drawn in the colour of what holds it: ${BUNDLED_ICON_NAMES.join(', ')}.`});

/** The items with the glyph of each one's `icon` beside it (an item without one, or not an object, is left as it is). */
export function withIconGlyphs(list: unknown): unknown {
  if (!Array.isArray(list)) return list;
  return list.map((it: unknown) => {
    if (typeof it !== 'object' || it === null || typeof (it as Json)['icon'] !== 'string') return it;
    const g = bundledGlyph((it as Json)['icon'] as string);
    return g ? {...(it as Json), iconGlyph: g} : it;
  });
}
