// bars({groups}) and a bar's `group` (ADR 0113): the check, and the tone each grouped bar takes. Not public: bars() calls it.
import {COLOUR_TONES, isColourTone} from './tokens.ts';
import type {BarDatum, BarGroup} from './types/bars.ts';

/**
 * bars({groups}) and a bar's `group` (ADR 0113): checks them and gives each grouped bar its group's tone; `used` are the groups some bar
 * names, in the order listed (the legend's rows).
 */
export function barGroups(data: readonly BarDatum[], groups: readonly BarGroup[] | undefined): {data: readonly BarDatum[]; used: BarGroup[]} {
  if (groups !== undefined) {
    if (!Array.isArray(groups) || groups.length < 1 || groups.length > 6) throw new Error(`bars(): groups lists 1 to 6 groups ({id, label, tone}), got ${Array.isArray(groups) ? groups.length : String(groups)}`);
    const ids = new Set<string>(), tones = new Map<string, string>();
    for (const g of groups) {
      if (typeof g?.id !== 'string' || !g.id) throw new Error('bars(): a group needs an id');
      if (g.id.includes(':')) throw new Error(`bars(): group "${g.id}" must not contain ':'`);
      if (ids.has(g.id)) throw new Error(`bars(): group "${g.id}" is listed twice`);
      ids.add(g.id);
      if (typeof g.label !== 'string' || !g.label.trim()) throw new Error(`bars(): group "${g.id}" needs a label (the legend shows it)`);
      if (!isColourTone(g.tone)) throw new Error(`bars(): group "${g.id}" has tone ${String(g.tone)} (use ${COLOUR_TONES.join(', ')}: the legend draws a group as a box of its tone, as the bar is drawn)`);
      const twin = tones.get(g.tone);
      if (twin) throw new Error(`bars(): groups "${twin}" and "${g.id}" both have tone ${g.tone}: give each group a colour of its own`);
      tones.set(g.tone, g.id);
    }
  }
  const byId = new Map((groups ?? []).map(g => [g.id, g]));
  const used = new Set<BarGroup>();
  const out = data.map(d => {
    if (d.group === undefined) return d;
    const g = byId.get(d.group);
    if (!g) throw new Error(`bars(): "${d.label}" has group "${d.group}", ${groups ? `which is not a group (groups: ${groups.map(x => x.id).join(', ')})` : 'but bars() lists no groups'}`);
    if (d.tone !== undefined || d.series !== undefined) throw new Error(`bars(): "${d.label}" has group and ${d.tone !== undefined ? 'tone' : 'series'}; the group gives the colour (write one)`);
    used.add(g);
    return {...d, tone: g.tone};
  });
  // a bar outside the groups in a group's tone would read, by the legend, as one of the group
  for (const d of data) if (d.group === undefined && d.tone !== undefined) {
    const g = (groups ?? []).find(x => x.tone === d.tone);
    if (g) throw new Error(`bars(): "${d.label}" has tone ${d.tone}, the tone of group "${g.id}", but is not in it: the legend would put it in the group (give it group: '${g.id}', or another tone)`);
  }
  return {data: out, used: (groups ?? []).filter(g => used.has(g))};
}
