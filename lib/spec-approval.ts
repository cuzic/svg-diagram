// A spec part's approval chip (ADR 0096 D4): the schema of `{label, icon, by, tone}` (the text checks of the spec refuse a line break).
// The DSL checks the rest and draws it (lib/approval.ts). Only the parts that take a chip import this.
import {APPROVAL_MAX} from './approval.ts';
import {BOX_TONE, object, text} from './spec-kit.ts';
import type {Json, JsonSchema, SpecIssue} from './spec-kit.ts';
import {iconField, withIconGlyphs} from './spec-icon.ts';
import {byField} from './spec-owners.ts';

/** The properties of an approval chip (a part adds where it sits, as steps' `after`). */
export const approvalProps = (): Record<string, JsonSchema> => ({
  label: text('What the chip says, one line, such as "人が確認".', APPROVAL_MAX),
  icon: iconField('before the label (default gate)'),
  by: byField(),
  tone: BOX_TONE,
});

/** The schema of an arrow's `approval` (flowchart edges, swimlane flows, sequence messages). */
export const approvalField = (): JsonSchema => ({...object(approvalProps(), ['label']), description: 'An approval chip ("a person checks here", ADR 0096 D4) on the arrow, in place of its label: a gate icon and one short line.'});

/** The arrows with the glyph of each one's approval icon beside it (as withIconGlyphs does for an item's `icon`). */
export function withApprovalGlyphs(list: unknown): unknown {
  if (!Array.isArray(list)) return list;
  return list.map((it: unknown) => {
    const a = typeof it === 'object' && it !== null ? (it as Json)['approval'] : undefined;
    return a === undefined ? it : {...(it as Json), approval: (withIconGlyphs([a]) as unknown[])[0]};
  });
}

/** An arrow with a label and an approval is an error (the chip says it); returns the `by` of its approval, for checkOwners. */
export function checkApprovalArrow(arrow: Json, path: string, issues: SpecIssue[]): {by: unknown; path: string} | undefined {
  const a = arrow['approval'];
  if (typeof a !== 'object' || a === null) return undefined;
  if (arrow['label'] !== undefined) issues.push({path: `${path}.approval`, message: 'goes with no label: the chip says it (keep one)'});
  return {by: (a as Json)['by'], path: `${path}.approval.by`};
}
