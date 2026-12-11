// A spec part's approval chip (ADR 0096 D4): the schema of `{label, icon, by, tone}` (the text checks of the spec refuse a line break).
// The DSL checks the rest and draws it (lib/approval.ts). Only the parts that take a chip import this.
import {APPROVAL_MAX} from './approval.ts';
import {BOX_TONE, text} from './spec-kit.ts';
import type {JsonSchema} from './spec-kit.ts';
import {iconField} from './spec-icon.ts';
import {byField} from './spec-owners.ts';

/** The properties of an approval chip (a part adds where it sits, as steps' `after`). */
export const approvalProps = (): Record<string, JsonSchema> => ({
  label: text('What the chip says, one line, such as "人が確認".', APPROVAL_MAX),
  icon: iconField('before the label (default gate)'),
  by: byField(),
  tone: BOX_TONE,
});
