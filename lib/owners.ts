// Who does each step (ADR 0096 D4): a part lists its owners ({id, label, tone}) and a node names its owner with `by`. The node is drawn in
// its owner's tone (a node's own `tone` wins), and legend: 'auto' lists each owner a node uses under its label (key `owner:<id>`).
import type {BoxTone} from './types/text-bands.ts';
import {BOX_TONES, TONES} from './tokens.ts';

/** An owner's colour: a box tone other than plain (two owners of one part never share one). */
export type OwnerTone = Exclude<BoxTone, 'plain'>;
/** One owner of a part's steps: `label` is what the legend says (in the figure's words). */
export interface Owner {id: string; label: string; tone: OwnerTone}

export const OWNER_TONES: readonly OwnerTone[] = BOX_TONES.filter((t): t is OwnerTone => t !== 'plain');
/** How a tone looks (its fill, outline and dash): two owners must look apart, and accent and new look the same. */
export const toneLook = (t: string): string => { const s = TONES[t as OwnerTone]; return s ? `${s.fill}/${s.stroke}/${s.dashed}` : t; };

/**
 * Checks a part's owners and the `by` of its nodes (`what` names the part, `node(i)` a node in messages), and returns the tone of each
 * node (its own tone, else its owner's) and the owners that colour some node (for the legend), in the order they are listed.
 */
export function resolveOwners(what: string, owners: readonly Owner[] | undefined, nodes: readonly {by?: string; tone?: string}[], node: (i: number) => string): {tones: (string | undefined)[]; used: Owner[]} {
  if (owners !== undefined) {
    if (!Array.isArray(owners) || owners.length < 2 || owners.length > 4) throw new Error(`${what}: owners lists 2 to 4 owners ({id, label, tone}), got ${Array.isArray(owners) ? owners.length : String(owners)}`);
    const ids = new Set<string>(), tones = new Map<string, string>();
    for (const o of owners) {
      if (typeof o?.id !== 'string' || !o.id) throw new Error(`${what}: an owner needs an id`);
      if (o.id.includes(':')) throw new Error(`${what}: owner "${o.id}" must not contain ':'`);
      if (ids.has(o.id)) throw new Error(`${what}: owner "${o.id}" is listed twice`);
      ids.add(o.id);
      if (typeof o.label !== 'string' || !o.label.trim()) throw new Error(`${what}: owner "${o.id}" needs a label (the legend shows it)`);
      if (!OWNER_TONES.includes(o.tone)) throw new Error(`${what}: owner "${o.id}" has tone ${String(o.tone)} (use ${OWNER_TONES.join(', ')})`);
      const twin = tones.get(toneLook(o.tone));
      if (twin) throw new Error(`${what}: owners "${twin}" and "${o.id}" look the same (tone ${o.tone}${o.tone === owners.find(x => x.id === twin)?.tone ? '' : `, drawn as ${owners.find(x => x.id === twin)?.tone} is`}): give each owner a colour of its own`);
      tones.set(toneLook(o.tone), o.id);
    }
  }
  const byId = new Map((owners ?? []).map(o => [o.id, o]));
  const used = new Set<Owner>();
  const tones = nodes.map((n, i) => {
    if (n.by === undefined) return n.tone;
    const o = byId.get(n.by);
    if (!o) throw new Error(`${what}: ${node(i)} has by "${n.by}", ${owners ? `which is not an owner (owners: ${owners.map(x => x.id).join(', ')})` : 'but the part lists no owners'}`);
    if (n.tone !== undefined) return n.tone; // its own tone wins
    used.add(o);
    return o.tone;
  });
  return {tones, used: (owners ?? []).filter(o => used.has(o))};
}

/**
 * The owners the figure's bands colour nodes with, by id; an id two parts give different labels or tones is an error (the legend shows one
 * row per id).
 */
export function figureOwners(lists: readonly (readonly Owner[])[]): Map<string, Owner> {
  const out = new Map<string, Owner>();
  for (const list of lists) for (const o of list) {
    const was = out.get(o.id);
    if (was && (was.label !== o.label || was.tone !== o.tone)) throw new Error(`owner "${o.id}" is "${was.label}" (${was.tone}) in one part and "${o.label}" (${o.tone}) in another: one id is one owner in the figure (the legend shows it once)`);
    if (!was) out.set(o.id, o);
  }
  return out;
}
