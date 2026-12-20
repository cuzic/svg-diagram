// A spec part's `owners` and its nodes' `by` (ADR 0096 D4): the schema, and the checks the schema cannot make (each `by` names an owner,
// two owners never share a tone, one id is one owner across the figure). The DSL draws them (lib/owners.ts).
import {OWNER_TONES, toneLook} from './owners.ts';
import {id, items, list, object, oneOf, text} from './spec-kit.ts';
import type {Json, JsonSchema, SpecIssue} from './spec-kit.ts';

/** The schema of a part's `owners`. */
export const ownersField = (nodes: string): JsonSchema => ({
  ...list(object({id: id('The owner\'s id, for `by` (no \':\').'), label: text('What the legend says for this owner, such as "AI の作業".', 16), tone: oneOf(...OWNER_TONES)}, ['id', 'label', 'tone']), 4, 2),
  description: `Who does the work (2 to 4 owners, each its own tone): ${nodes} with \`by\` take the owner's tone (their own \`tone\` wins), and legend: 'auto' lists each owner under its label.`,
});
/** The schema of a node's `by`. */
export const byField = (): JsonSchema => id('The owner (an id of the part\'s `owners`) who does this: drawn in that owner\'s tone.');

/** The ids and tones of `owners` are distinct, and each `by` of `nodes` (by path) names one of them. */
export function checkOwners(part: Json, at: string, issues: SpecIssue[], nodes: readonly {by: unknown; path: string}[]): void {
  const owners = items(part, 'owners'), ids = new Set<string>(), tones = new Map<string, string>();
  owners.forEach((o, i) => {
    const oid = o['id'], tone = o['tone'];
    if (typeof oid === 'string') {
      if (ids.has(oid)) issues.push({path: `${at}.owners[${i}].id`, message: `"${oid}" is listed twice`});
      if (oid.includes(':')) issues.push({path: `${at}.owners[${i}].id`, message: `"${oid}" must not contain ':'`});
      ids.add(oid);
    }
    if (typeof tone === 'string') {
      const twin = tones.get(toneLook(tone));
      if (twin !== undefined) issues.push({path: `${at}.owners[${i}].tone`, message: `is ${tone}, which looks the same as owner "${twin}"'s colour (accent and new are drawn alike): give each owner a colour of its own`});
      else tones.set(toneLook(tone), String(oid));
    }
  });
  for (const n of nodes) {
    if (typeof n.by !== 'string' || ids.has(n.by)) continue;
    issues.push({path: n.path, message: owners.length ? `"${n.by}" is not an owner (owners: ${[...ids].join(', ')})` : `"${n.by}" names an owner, but the part has no owners`});
  }
}

/** One owner id across the figure is one owner: the same label and tone in every part that lists it (the legend shows it once). A bars
 *  part's `groups` (ADR 0113) share the ids: the legend shows a group as it shows an owner. */
export function checkOwnersAcross(parts: readonly Json[], issues: SpecIssue[]): void {
  const first = new Map<string, {label: unknown; tone: unknown; part: number}>();
  parts.forEach((part, i) => (part['type'] === 'bars' ? ['owners', 'groups'] as const : ['owners'] as const).forEach(key => items(part, key).forEach((o, j) => {
    if (typeof o['id'] !== 'string') return;
    const was = first.get(o['id']);
    if (!was) first.set(o['id'], {label: o['label'], tone: o['tone'], part: i});
    else if (was.part !== i && (was.label !== o['label'] || was.tone !== o['tone'])) issues.push({path: `parts[${i}].${key}[${j}]`, message: key === 'owners' ? `owner "${o['id']}" is "${String(was.label)}" (${String(was.tone)}) in parts[${was.part}]: one id is one owner in the figure, so give it the same label and tone, or another id` : `group "${o['id']}" is "${String(was.label)}" (${String(was.tone)}) in parts[${was.part}]: one id is one owner or group in the figure (one legend row), so give it the same label and tone, or another id`});
  })));
}
