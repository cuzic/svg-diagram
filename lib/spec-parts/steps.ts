import {BOX_TONE, LINE, count, items, list, object, oneOf, text, withoutType} from '../spec-kit.ts';
import type {PartDef} from '../spec-kit.ts';
import {iconField, withIconGlyphs} from '../spec-icon.ts';
import {byField, checkOwners, checkOwnersAcross, ownersField} from '../spec-owners.ts';
import {approvalProps} from '../spec-approval.ts';

export function defineStepsPart<Result>(builder: (items: never, opts: never) => Result): PartDef<Result> {
  return {
    type: 'steps',
    description: 'Things done in order, with no dates: a row of boxes (title, body, tag) joined by arrows, numbered if wanted, one of them emphasised, and arrows back to earlier steps (loopBack) for rework.',
    schema: object({
      type: {const: 'steps'},
      items: list(object({title: text('The step.', 30), body: text('A second, smaller line.', 80), tag: text('A short tag on the corner.', 12), tone: BOX_TONE, icon: iconField('before the title'), by: byField()}, ['title']), 6, 2),
      owners: ownersField('steps'),
      numbered: {type: 'boolean', description: 'true: number the steps 1, 2, 3.'},
      highlight: count('The step to emphasise, from 1.', 6),
      highlightTone: oneOf('danger', 'accent'),
      approvals: {...list(object({after: count('The step the arrow leaves, from 1: the chip sits on the arrow to the next step.', 5), ...approvalProps()}, ['after', 'label']), 5), description: 'Approval chips ("a person checks here", ADR 0096 D4): a gate icon and one short line on the arrow after a step. Only the gap with a chip widens to fit it; the other gaps keep theirs.'},
      iconPosition: {...oneOf('auto', 'left', 'top'), description: "Where the items' icons go: 'left' of the text, 'top' (above the title), or 'auto' (default): above the titles when beside the icons a title would break into 1 or 2 characters a line."},
      loopBack: list(object({from: count('The later step the arrow leaves, from 1.', 6), to: count('The earlier step it returns to, from 1.', 6), label: text('The text on the arrow.', 20), line: LINE}, ['from', 'to']), 3),
    }, ['type', 'items']),
    example: {type: 'steps', numbered: true, items: [{title: '申請'}, {title: '審査'}, {title: '承認'}, {title: '実行'}], loopBack: [{from: 3, to: 1, label: '差し戻し'}]},
    acrossParts: checkOwnersAcross,
    check(part, at, issues) {
      const n = items(part, 'items').length;
      checkOwners(part, at, issues, [...items(part, 'items').map((it, i) => ({by: it['by'], path: `${at}.items[${i}].by`})), ...items(part, 'approvals').map((a, i) => ({by: a['by'], path: `${at}.approvals[${i}].by`}))]);
      const after = new Set<unknown>();
      items(part, 'approvals').forEach((a, i) => {
        if (typeof a['after'] === 'number' && a['after'] >= n) issues.push({path: `${at}.approvals[${i}].after`, message: `is step ${a['after']}, but the last arrow leaves step ${n - 1} (there are ${n} steps)`});
        if (after.has(a['after'])) issues.push({path: `${at}.approvals[${i}].after`, message: `the arrow after step ${String(a['after'])} already has an approval (one chip per arrow)`});
        after.add(a['after']);
      });
      if (typeof part['highlight'] === 'number' && part['highlight'] > n) issues.push({path: `${at}.highlight`, message: `is step ${part['highlight']}, but there are ${n} steps`});
      items(part, 'loopBack').forEach((l, i) => {
        for (const k of ['from', 'to']) if ((l[k] as number) > n) issues.push({path: `${at}.loopBack[${i}].${k}`, message: `is step ${String(l[k])}, but there are ${n} steps`});
        if ((l['from'] as number) <= (l['to'] as number)) issues.push({path: `${at}.loopBack[${i}]`, message: 'goes back: from must be a later step than to'});
      });
    },
    build(part) {
      const {items: list, approvals, ...opts} = withoutType(part);
      return builder(withIconGlyphs(list) as never, {...opts, ...(approvals === undefined ? {} : {approvals: withIconGlyphs(approvals)})} as never);
    },
    en: {stepWord: 'Step'},
  };
}
