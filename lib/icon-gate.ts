// The bundled `gate` icon on its own (ADR 0096 D2, D4): the approval chip draws it by default, and only it, so the figures with a chip do
// not carry the other bundled icons (lib/icons-bundled.ts lists it with them).
import type {IconGlyph} from './icon-store.ts';

/** The `d` of the gate icon's one path, on a 24 x 24 grid. */
export const GATE_PATH = 'M5 21V4 M19 21V4 M3 6h18 M5 11h14 M9 15.5l2 2l4-4';

/** The attributes every bundled icon's path is drawn with: a line in the colour of where it is placed, no fill. */
const STROKE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

/** The glyph of a bundled icon: its one path as the `body` (iconSvg draws `currentColor` in the tone's colour). */
export const lineGlyph = (d: string): IconGlyph => ({vb: [0, 0, 24], body: `<path d="${d}" ${STROKE}/>`});

/** The gate icon's glyph. */
export const GATE_GLYPH: IconGlyph = {vb: [0, 0, 24], body: `<path d="${GATE_PATH}" ${STROKE}/>`};
