import {EMPHASIS_TONE, LINE, id, items, list, mustExist, object, oneOf, text, uniqueIds, withoutType} from '../spec-kit.ts';
import type {PartDef} from '../spec-kit.ts';
import {iconField, withIconGlyphs} from '../spec-icon.ts';
import {byField, checkOwners, checkOwnersAcross, ownersField} from '../spec-owners.ts';
import {approvalField, checkApprovalArrow, withApprovalGlyphs} from '../spec-approval.ts';

export function defineFlowchartPart<Result>(builder: (nodes: never, edges: never, opts: never) => Result): PartDef<Result> {
  return {
    type: 'flowchart',
    anchors: 'nodes',
    description: 'A flowchart: steps, decisions (a diamond holding the question) and start / end pills joined by arrows. Use for a process with branches or loops. Put Yes / No on the edges that leave a decision. When the decisions form one chain (the first yes decides), use decisionLadder: it is smaller and stays readable on a slide.',
    schema: object({
      type: {const: 'flowchart'},
      nodes: list(object({
        id: id('Referred to by edges.'),
        label: text('The text of the node.'),
        sub: text('A second, muted line.'),
        kind: {...oneOf('process', 'decision', 'terminator'), description: 'process: a step (default). decision: a diamond. terminator: a start / end pill.'},
        tone: EMPHASIS_TONE,
        icon: iconField('above the label of a process node (not on a decision or a start / end pill)'),
        by: byField(),
      }, ['id', 'label']), 40, 1),
      owners: ownersField('nodes'),
      edges: list(object({
        from: id('A node id.'),
        to: id('A node id.'),
        label: text('The condition on the arrow.', 60),
        line: LINE,
        tone: oneOf('danger', 'accent', 'muted'),
        strong: {type: 'boolean', description: 'A thick arrow.'},
        approval: approvalField(),
      }, ['from', 'to']), 60),
      dir: {...oneOf('right', 'down', 'auto'), description: 'The direction of the flow (default: down, turning when it does not fit).'},
    }, ['type', 'nodes', 'edges']),
    example: {type: 'flowchart', nodes: [{id: 'start', kind: 'terminator', label: '受付'}, {id: 'q', kind: 'decision', label: '在庫はある？'}, {id: 'ship', label: '発送する'}, {id: 'order', label: '取り寄せる'}], edges: [{from: 'start', to: 'q'}, {from: 'q', to: 'ship', label: 'Yes'}, {from: 'q', to: 'order', label: 'No'}]},
    acrossParts: checkOwnersAcross,
    check(part, at, issues) {
      const nodes = uniqueIds(part, 'nodes', at, issues);
      const chips = items(part, 'edges').flatMap((e, i) => checkApprovalArrow(e, `${at}.edges[${i}]`, issues) ?? []);
      checkOwners(part, at, issues, [...items(part, 'nodes').map((n, i) => ({by: n['by'], path: `${at}.nodes[${i}].by`})), ...chips]);
      items(part, 'nodes').forEach((n, i) => {
        if (n['icon'] !== undefined && n['kind'] !== undefined && n['kind'] !== 'process') issues.push({path: `${at}.nodes[${i}].icon`, message: `is drawn on a process node only (this one is a ${String(n['kind'])})`});
      });
      items(part, 'edges').forEach((e, i) => {
        mustExist(e['from'], nodes, `${at}.edges[${i}].from`, 'node id', issues);
        mustExist(e['to'], nodes, `${at}.edges[${i}].to`, 'node id', issues);
        if (e['approval'] !== undefined && e['from'] === e['to']) issues.push({path: `${at}.edges[${i}].approval`, message: 'does not go on an arrow back to the same node'});
      });
    },
    build(part) {
      const {nodes, edges, ...opts} = withoutType(part);
      return builder(withIconGlyphs(nodes) as never, withApprovalGlyphs(edges) as never, opts as never);
    },
  };
}
