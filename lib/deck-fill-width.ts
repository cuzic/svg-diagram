// ADR 0106 D5: a 'fill' slide's figure that gives a width of its own, told when leaving the width out would fill its room better.
// Pure: the drawing comes in as a function. The warning's text lives here so that only the deck's modules carry it.
import {fillSearch, type Drawn, type StretchMiss} from './deck-layout.ts';

/** The rule the warning is reported under (lib/rules.ts), and the key that silences it in `accept`. */
export const FILL_WIDTH_RULE = 'deck-fill-width';
/** How many times larger the width found must draw the figure than its own width does before the author is told. */
export const FILL_WIDTH_GAIN = 1.1;

const scaleIn = (box: {w: number; h: number}, cap: number, d: {w: number; h: number}) => Math.min(box.w / d.w, box.h / d.h, cap);

/**
 * Whether a figure drawn at its own width (`d`, laid-out size) leaves its room for a search to fill: held back by its height and drawn
 * under 0.9 of the room's width (empty at the sides), or held back by its width at a scale under 1 (its own width wider than the room).
 */
export function fillWidthWorthSearching(box: {w: number; h: number}, cap: number, d: {w: number; h: number}): boolean {
  const k = scaleIn(box, cap, d);
  if (!(k > 0) || k >= cap) return false;
  return box.h / d.h <= box.w / d.w ? d.w * k < 0.9 * box.w : k < 1;
}

/** What the search found: the layout width (null for the default, 940) and how many times larger than as written it draws the figure. */
export interface FillWidthNote {width: number | null; gain: number}

/**
 * The search a figure with a width of its own is spared (fillSearch on the figure with its width left out, `draw`), run only when
 * fillWidthWorthSearching says so. A note when the width found draws it at least FILL_WIDTH_GAIN times larger than `written` (the figure as
 * drawn at its own width) and raises no check that one does not (the search's baseline: a check only the default width raises passes over
 * no width); else null. The figure is still drawn at its own width. `sameAsDefault`: its own width is the default one, so the search's
 * first drawing is `written` itself. The scales compared are those before ADR 0085's larger labels, on both sides. `inset` (ADR 0147 D2):
 * the widths `written` and `draw` give leave it out on each side (as fillSearch's).
 */
export async function fillWidthNote<T>(box: {w: number; h: number}, cap: number, written: {w: number; h: number; flags: readonly string[]}, draw: (width: number | null) => Promise<Drawn<T>>, sameAsDefault = false, inset = 0): Promise<FillWidthNote | null> {
  if (!fillWidthWorthSearching(box, cap, written)) return null;
  const flags = new Map<number | null, readonly string[]>();
  const found = await fillSearch<T | null>(box, cap, async width => {
    const d: Drawn<T | null> = width === null && sameAsDefault ? {ok: true, ...written, value: null} : await draw(width);
    if (d.ok) flags.set(width, d.flags);
    return d;
  }, written.flags, false, inset);
  if (!found.ok) return null;
  if ((flags.get(found.width) ?? []).some(f => !written.flags.includes(f))) return null;
  const gain = found.k / scaleIn(box, cap, written);
  return gain >= FILL_WIDTH_GAIN - 1e-9 ? {width: found.width, gain} : null;
}

/** The warning: for a .ts figure (`source`), the width to write (or to leave out); for a spec, whose `width` stops at 940, only to leave it out. */
export function fillWidthMessage(note: FillWidthNote, source: boolean, defaultWidth: number): string {
  // past the default, the deck lays it out wider (widenDiagram) and does not report doc-width; written so, check / build would, unless maxWidth goes with it
  const width = note.width ?? defaultWidth;
  const how = !source ? 'width を書かないと' : width > defaultWidth ? `width を ${width} にする(maxWidth も ${width} に。または書かない)と` : `width を ${width} にする(または書かない)と`;
  return `[${FILL_WIDTH_RULE}] ${how}、マスをもっと埋めて描ける(文字が約 ${note.gain.toFixed(1)} 倍)`;
}

/** ADR 0147 D8: the rule a 'full' slide's figure that could not be laid out as wide as its room is reported under. */
export const FULL_WIDTH_RULE = 'deck-full-width';

/** ADR 0147 D8: the warning when a slide that says `fit: 'full'` keeps its figure at the width it found (`miss`: why it was not widened). */
export function fullWidthMessage(miss: StretchMiss): string {
  const why = miss.why === 'height' ? '高さが空きに入らない' : miss.why === 'flags' ? `新しい指摘(${miss.flags.join('、')})が出る` : '配置できない';
  return `[${FULL_WIDTH_RULE}] 幅いっぱいに広げると${why}ので、広げずに描いた`;
}
