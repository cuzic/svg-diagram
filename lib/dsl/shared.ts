import {copyBand} from '../band-def.ts';
import {EMPHASIS_TONES as TONE_EMPHASIS, MIN_FONT_SIZE, isColourTone, isSolidTone} from '../tokens.ts';
import {assertScope, scopeOf} from '../scope-name.ts';
import type {Band} from '../types/index.ts';
import type {TreeItem} from '../types/diagrams.ts';
import type {IdsOf} from '../strict.ts';

// `const list = box({id: 'list'})`: a band built with an id also works as a handle (`list.right`, `list.at('top', 0.25)`),
// so connect() can name it without typing the id again. The helpers are NON-enumerable properties: spreading or
// serialising a band, and every existing consumer of bands, sees exactly what it saw before.
export function handleFor(id: string) {
  const side = (s: string) => `${id}:${s}`;
  return {
    left: {value: side('left')}, right: {value: side('right')}, top: {value: side('top')}, bottom: {value: side('bottom')}, center: {value: side('center')},
    at: {value: (s: string, t: number) => `${id}:${s}@${t}`},
  };
}
export function withHandle<T extends object>(band: T, id: string | undefined): T {
  if (id) Object.defineProperties(band, handleFor(id));
  return band;
}
// screens() / swimlane(): `.anchors.<id>` is the handle of each item / step that has an id.
// A band built with {scope} registers its items as `<scope>.<id>` (ADR 0012), so the handle names the item that way: `.anchors.p0.right` is 'plan.p0:right'.
export function withAnchors<T extends object>(band: T, ids: (string | undefined)[]): T {
  const anchors: Record<string, object> = {};
  const scope = scopeOf(Array.isArray(band) ? band[0] ?? {} : band);
  for (const id of ids) if (id) { const name = scope ? `${scope}.${id}` : id; anchors[id] = Object.defineProperties({id: name}, handleFor(name)); }
  return Object.defineProperty(band, 'anchors', {value: anchors});
}
// `scope` goes onto a band only when it was given (ADR 0012), so a band built without it is byte-for-byte what it was.
export const scopeOpt = (opts: {scope?: string} | undefined, what: string): {scope?: string} => {
  assertScope(opts?.scope, what);
  return opts?.scope === undefined ? {} : {scope: opts.scope};
};
// `reveal` goes onto a band only when it was given, so a band built without it is byte-for-byte what it was.
export const revealOf = (opts: {reveal?: number; until?: number}): {reveal?: number; until?: number} => ({...(opts.reveal === undefined ? {} : {reveal: opts.reveal}), ...(opts.until === undefined ? {} : {until: opts.until})});
// A constructor with no `reveal` (legend, spacer, raw, ...) refuses one instead of dropping it: the types already do, a JS caller is told here.
export function assertNoReveal(opts: object | undefined, what: string): void {
  if (opts && (['reveal', 'until'] as const).some(k => k in opts && (opts as Record<string, unknown>)[k] !== undefined)) throw new Error(`${what}: takes no reveal — it is shown from the start (reveal goes on box, banner, stat, caption, group, row's children, table, sequence, swimlane, plane, bars and connect)`);
}
// group / table rows / sequence / swimlane lanes carry dark text (or white boxes) on their fill, which a solid fill would swallow:
// the types leave 'solid' / 'solid-danger' out (BoxTone), and this is the same rule for JS callers.
export function assertBoxTone(tone: string | undefined, what: string): void {
  if (isSolidTone(tone)) throw new Error(`${what}: tone '${tone}' is for a box (box() / banner() / stat() / a swimlane step / a legend item) or an item of a figure (a tree / cause / class / bpmn node, a state, a chevron / funnel / cycle / emblem / valueChain item) only — what sits on it would read dark on the fill; use 'accent' here`);
}
/** A frame (group) or a lane (`lane`) is drawn under dark text: a frame takes no c5 / c6, a lane no c1..c6 (ADR 0109). */
export function assertFrameTone(tone: string | undefined, what: string, lane = false): void {
  assertBoxTone(tone, what);
  if (lane ? isColourTone(tone) : tone === 'c5' || tone === 'c6') throw new Error(`${what}: tone '${tone}' is not for a ${lane ? 'lane; colour the steps' : 'frame; use c1..c4'}`);
}
// A JS caller (or a typo past the editor) can pass a value the types would refuse; a band built from it draws something other than what was
// written without a word. Same message shape as assertTextRole.
export function assertOneOf(value: unknown, allowed: readonly string[], what: string): void {
  if (value !== undefined && !allowed.includes(value as string)) throw new Error(`${what} must be ${allowed.map(r => `'${r}'`).join(' | ')} (got ${JSON.stringify(value)})`);
}
export const ALIGNS = ['left', 'center', 'right'] as const;
export const TEXT_TONES = ['text', 'accent', 'muted', 'danger'] as const;
export const EMPHASIS_TONES = TONE_EMPHASIS;
export function assertTextRole(role: string | undefined, allowed: readonly string[], what: string): void {
  if (role !== undefined && !allowed.includes(role)) throw new Error(`${what} must be ${allowed.map(r => `'${r}'`).join(' | ')} (got ${JSON.stringify(role)})`);
}
// A band copied with the same properties (including the non-enumerable handles) so a diagram's defaults never change the
// object the caller holds — the same band can be added to another diagram with other defaults (or none).
export {copyBand as cloneBand} from '../band-def.ts';
/** Maps a band list; a container is copied only when something inside it changed. */
export function mapBands(bands: Band[], fn: (b: Band) => Band | undefined): Band[] {
  return bands.map(b => {
    const changed = fn(b);
    if (changed) return changed;
    if ('children' in b && Array.isArray(b.children)) {
      const kids = mapBands(b.children as Band[], fn);
      if (kids.some((k, i) => k !== (b.children as Band[])[i])) return Object.assign(copyBand(b), {children: kids});
    }
    if (b.type === 'tree') { // the bands that are nodes of a tree (ADR 0049)
      const root = mapTreeBands(b.root, fn);
      if (root !== b.root) return Object.assign(copyBand(b), {root});
    }
    return b;
  });
}
/** A tree item with its band nodes mapped; the same item when nothing below it changed. */
function mapTreeBands(item: TreeItem, fn: (b: Band) => Band | undefined): TreeItem {
  const band = item.band ? mapBands([item.band], fn)[0] : undefined;
  const kids = item.children?.map(c => mapTreeBands(c, fn));
  const changed = (band !== undefined && band !== item.band) || (kids?.some((k, i) => k !== item.children?.[i]) ?? false);
  return changed ? {...item, ...(band ? {band} : {}), ...(kids ? {children: kids} : {})} : item;
}
/** The ids of a tree's nodes (its own, and every descendant's). */
export type TreeIds<T> = (T extends {readonly id: infer I extends string} ? I : never) | (T extends {readonly children: readonly (infer C)[]} ? TreeIds<C> : never)
  | (T extends {readonly band: infer B} ? IdsOf<B> : never); // a band node's own ids too (IdsOf drops the `unknown` of a band that declares none)
export function assertFontSize(size: number): void {
  if (size < MIN_FONT_SIZE) {
    throw new Error(`font-size ${size} is below the ${MIN_FONT_SIZE}px floor — this deck never uses smaller text. Reconsider the layout instead of shrinking the text.`);
  }
}

export const TREE_TONES: readonly string[] = TONE_EMPHASIS;
