// discussionMap() (ADR 0107): the input checked once, and the two drawings made from it, as plain flowchart() / mindmap() input.
// Every edge is drawn in reading order (parent -> child): issue -> proposal -> reason -> rebuttal / question, proposal -> decision ->
// condition / action. Pure: no layout here; the band (lib/bands/discussion.ts) lays the graph out and falls back to the tree.
import {must} from './must.ts';
import type {FlowEdge, FlowNode, TreeItem} from './types/diagrams.ts';
import type {EmphasisTone} from './types/core.ts';
import type {DiscussionEdge, DiscussionEvidence, DiscussionForm, DiscussionNode, DiscussionNodeKind, DiscussionRelation} from './types/discussion.ts';

const WHO = 'discussionMap()';

const KIND_NAMES = {
  issue: 'an issue', position: 'a position', argument: 'an argument', decision: 'a decision', action: 'an action',
  condition: 'a condition', question: 'a question',
} satisfies Record<DiscussionNodeKind, string>;

/** Which node kinds a relation may join: from -> the kinds it may point to. */
const ALLOWED: Record<DiscussionRelation, Partial<Record<DiscussionNodeKind, readonly DiscussionNodeKind[]>>> = {
  responds_to: {
    position: ['issue', 'question'],
    question: ['issue', 'position', 'argument', 'decision', 'condition', 'action', 'question'],
    argument: ['position', 'argument', 'decision', 'question'],
    condition: ['decision', 'position'],
    action: ['decision'],
  },
  supports: {argument: ['position', 'argument', 'decision', 'condition', 'action']},
  objects_to: {argument: ['position', 'argument', 'decision', 'condition', 'action']},
  resolves: {decision: ['issue', 'question']},
  adopts: {decision: ['position']},
  assigns: {decision: ['action']},
  sub_issue_of: {issue: ['issue']},
};

/** An edge as it is drawn: from the parent (what is answered, supported, adopted ...) to the child. */
export interface DiscussionLink {
  parent: string;
  child: string;
  kind: DiscussionRelation;
}

export interface DiscussionModel {
  nodes: readonly DiscussionNode[];
  byId: ReadonlyMap<string, DiscussionNode>;
  /** The drawn links, parent -> child, children in reading order (see CHILD_ORDER). */
  links: readonly DiscussionLink[];
  /** The issues no other issue holds: the roots of the trees. */
  roots: readonly DiscussionNode[];
  /** Positions a decision adopts, and the other positions of the issues those decisions settle. */
  adopted: ReadonlySet<string>;
  passed: ReadonlySet<string>;
  /** Evidence text per node (`id（label）` or `id`), without duplicates. */
  evidence: ReadonlyMap<string, readonly string[]>;
}

const reference = ({id, label}: DiscussionEvidence): string => label && label !== id ? `${id}（${label}）` : id;
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const article = (kind: DiscussionNodeKind): string => KIND_NAMES[kind];
const list = (kinds: readonly DiscussionNodeKind[]): string => kinds.length === 1 ? article(must(kinds[0])) : `${kinds.slice(0, -1).map(article).join(', ')} or ${article(must(kinds.at(-1)))}`;

/** The order of a node's children: the decision that adopts it, then reasons for, reasons against, replies and questions, conditions, actions, sub-issues. */
const CHILD_ORDER = (link: DiscussionLink, child: DiscussionNode): number =>
  link.kind === 'adopts' ? 0 : link.kind === 'resolves' ? 1 : link.kind === 'responds_to' && child.kind === 'position' ? 2
    : link.kind === 'supports' ? 3 : link.kind === 'objects_to' ? 4 : child.kind === 'question' ? 6
      : child.kind === 'condition' ? 7 : child.kind === 'action' ? 8 : link.kind === 'sub_issue_of' ? 9 : 5;

/**
 * Check the nodes and edges and read them as drawn links. Throws on: an empty / duplicate id, an unknown kind or relation, an edge to an
 * unknown node, a relation between the wrong kinds of node, a node no issue reaches, and a cycle.
 */
export function discussionModel(nodes: readonly DiscussionNode[], edges: readonly DiscussionEdge[]): DiscussionModel {
  if (!Array.isArray(nodes) || nodes.length === 0) throw new Error(`${WHO}: needs at least one node (and one of them an issue)`);
  if (!Array.isArray(edges)) throw new Error(`${WHO}: edges must be an array (pass [] for none)`);
  const byId = new Map<string, DiscussionNode>();
  const evidence = new Map<string, string[]>();
  for (const [i, node] of nodes.entries()) {
    if (!node || typeof node !== 'object') throw new Error(`${WHO}: nodes[${i}] is not a node ({id, kind, label})`);
    if (!nonEmpty(node.id)) throw new Error(`${WHO}: nodes[${i}] needs an id`);
    if (!Object.hasOwn(KIND_NAMES, node.kind)) throw new Error(`${WHO}: node "${node.id}" has kind ${JSON.stringify(node.kind)} (use ${Object.keys(KIND_NAMES).join(', ')})`);
    if (!nonEmpty(node.label)) throw new Error(`${WHO}: node "${node.id}" needs a label`);
    if (byId.has(node.id)) throw new Error(`${WHO}: duplicate id "${node.id}"`);
    if (node.evidence !== undefined && !Array.isArray(node.evidence)) throw new Error(`${WHO}: node "${node.id}": evidence must be an array of {id, label?}`);
    for (const ref of node.evidence ?? []) {
      if (!ref || !nonEmpty(ref.id)) throw new Error(`${WHO}: node "${node.id}": every evidence needs an id`);
      if (ref.label !== undefined && typeof ref.label !== 'string') throw new Error(`${WHO}: node "${node.id}": evidence "${ref.id}" has a label that is not a string`);
    }
    if (node.recommended !== undefined && typeof node.recommended !== 'boolean') throw new Error(`${WHO}: node "${node.id}": recommended must be true or false`);
    if (node.recommended === true && node.kind !== 'position') throw new Error(`${WHO}: node "${node.id}" is ${article(node.kind)}: recommended marks a position (the option the proposer prefers)`);
    byId.set(node.id, node);
    evidence.set(node.id, (node.evidence ?? []).map(reference));
  }
  if (!nodes.some(n => n.kind === 'issue')) throw new Error(`${WHO}: at least one issue is required (a node of kind 'issue')`);

  const lookup = (id: unknown, edge: string): DiscussionNode => {
    const node = typeof id === 'string' ? byId.get(id) : undefined;
    if (!node) throw new Error(`${WHO}: edge ${edge} names an unknown node ${JSON.stringify(id)}`);
    return node;
  };
  const raw: DiscussionLink[] = [];
  const seen = new Map<string, number>();
  const stance = (k: DiscussionRelation): boolean => k === 'supports' || k === 'objects_to';
  for (const [i, edge] of edges.entries()) {
    if (!edge || typeof edge !== 'object') throw new Error(`${WHO}: edges[${i}] is not an edge ({from, to, kind})`);
    const name = `${String(edge.from)} -${String(edge.kind)}-> ${String(edge.to)}`;
    const from = lookup(edge.from, name);
    if (edge.kind === 'evidence') {
      if (!nonEmpty(edge.to)) throw new Error(`${WHO}: evidence edge from "${from.id}" needs the reference id in \`to\``);
      if (edge.label !== undefined && typeof edge.label !== 'string') throw new Error(`${WHO}: edge ${name}: label must be a string`);
      evidence.get(from.id)?.push(reference({id: edge.to, ...(edge.label === undefined ? {} : {label: edge.label})}));
      continue;
    }
    const kind = edge.kind as DiscussionRelation;
    if (!Object.hasOwn(ALLOWED, kind)) throw new Error(`${WHO}: edge ${name} has an unknown kind (use ${Object.keys(ALLOWED).join(', ')} or evidence)`);
    const to = lookup(edge.to, name);
    if (from.id === to.id) throw new Error(`${WHO}: edge ${name} joins a node to itself`);
    const targets = ALLOWED[kind][from.kind];
    if (!targets) {
      const sources = Object.keys(ALLOWED[kind]) as DiscussionNodeKind[];
      throw new Error(`${WHO}: edge ${name}: ${kind} goes from ${list(sources)}, but "${from.id}" is ${article(from.kind)}`);
    }
    if (!targets.includes(to.kind)) throw new Error(`${WHO}: edge ${name}: ${kind} from ${article(from.kind)} goes to ${list(targets)}, but "${to.id}" is ${article(to.kind)}`);
    const link: DiscussionLink = kind === 'assigns' ? {parent: from.id, child: to.id, kind} : {parent: to.id, child: from.id, kind};
    // one link per pair: a repeated edge, or the same pair said twice (an action that responds_to the decision that assigns it), is drawn once.
    // supports / objects_to say more than responds_to, so they win whichever edge comes first; otherwise the first edge stays
    const key = `${link.parent}\u0000${link.child}`;
    const at = seen.get(key);
    if (at !== undefined) {
      const earlier = must(raw[at]).kind;
      if (earlier !== kind && stance(earlier) && stance(kind)) {
        throw new Error(`${WHO}: edge ${name}: "${from.id}" both supports and objects_to "${to.id}" (keep one of the two edges)`);
      }
      if (earlier === 'responds_to' && stance(kind)) raw[at] = link;
      continue;
    }
    seen.set(key, raw.length);
    raw.push(link);
  }

  // adoption: a decision that adopts a position settles that position's issues; a position is passed over only when every issue it
  // answers is settled by another position (one answering two issues, of which only one is decided, stays open)
  const issueOf = (position: string): string[] => raw.filter(l => l.child === position && l.kind === 'responds_to').map(l => l.parent);
  const adopted = new Set(raw.filter(l => l.kind === 'adopts').map(l => l.parent));
  const settled = new Set([...adopted].flatMap(issueOf));
  const passed = new Set(nodes.filter(n => n.kind === 'position' && !adopted.has(n.id) && issueOf(n.id).length > 0 && issueOf(n.id).every(i => settled.has(i))).map(n => n.id));
  // a decision drawn under the position it adopts does not repeat the issue it resolves when that position answers that issue
  const adopts = (decision: string): string[] => raw.filter(l => l.child === decision && l.kind === 'adopts').map(l => l.parent);
  const drawn = raw.filter(l => !(l.kind === 'resolves' && adopts(l.child).some(p => issueOf(p).includes(l.parent))));
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  const links = drawn.map((l, i) => ({l, i})).sort((a, b) => {
    const pa = must(order.get(a.l.parent)), pb = must(order.get(b.l.parent));
    if (pa !== pb) return pa - pb;
    const ca = CHILD_ORDER(a.l, must(byId.get(a.l.child))), cb = CHILD_ORDER(b.l, must(byId.get(b.l.child)));
    return ca !== cb ? ca - cb : must(order.get(a.l.child)) - must(order.get(b.l.child)) || a.i - b.i;
  }).map(({l}) => l);

  const children = new Map<string, string[]>();
  for (const l of links) children.set(l.parent, [...(children.get(l.parent) ?? []), l.child]);
  // a cycle: a node that is its own descendant (R1 objects to R2, R2 objects to R1)
  const state = new Map<string, 'open' | 'done'>();
  const path: string[] = [];
  const visit = (id: string): void => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'open') {
      const loop = [...path.slice(path.indexOf(id)), id];
      throw new Error(`${WHO}: the edges form a cycle (${loop.join(' -> ')}): a reason cannot answer itself, directly or through others`);
    }
    state.set(id, 'open');
    path.push(id);
    for (const c of children.get(id) ?? []) visit(c);
    path.pop();
    state.set(id, 'done');
  };
  for (const n of nodes) visit(n.id);

  const held = new Set(links.map(l => l.child));
  const roots = nodes.filter(n => n.kind === 'issue' && !held.has(n.id));
  const reached = new Set<string>();
  const reach = (id: string): void => { if (reached.has(id)) return; reached.add(id); for (const c of children.get(id) ?? []) reach(c); };
  for (const r of roots) reach(r.id);
  const lost = nodes.filter(n => !reached.has(n.id));
  if (lost.length) {
    throw new Error(`${WHO}: ${lost.map(n => `"${n.id}"`).join(', ')} ${lost.length === 1 ? 'is' : 'are'} not connected to any issue (add an edge: a position responds_to an issue, an argument supports / objects_to a position, a decision adopts a position or resolves an issue ...)`);
  }
  return {nodes, byId, links, roots, adopted, passed, evidence: new Map([...evidence].map(([k, v]) => [k, [...new Set(v)]]))};
}

const MARK = {issue: '論点', position: '案', decision: '■ 決定', condition: '◇ 条件', action: '→ 対応', question: '？ 未解決の問い'} as const;

/** What an argument says to one parent: 賛成 (supports), 懸念 (objects to a position), 反論 (objects to anything else), 応答 (responds). */
function stance(model: DiscussionModel, link: DiscussionLink): {mark: string; word: string} {
  if (link.kind === 'supports') return {mark: '＋ 賛成', word: '賛成'};
  if (link.kind === 'objects_to') return nodeOf(model, link.parent).kind === 'position' ? {mark: '− 懸念', word: '懸念'} : {mark: '− 反論', word: '反論'};
  return {mark: '応答', word: '応答'};
}

const nodeOf = (model: DiscussionModel, id: string): DiscussionNode => must(model.byId.get(id), `node "${id}"`);
const parentsOf = (model: DiscussionModel, id: string): DiscussionLink[] => model.links.filter(l => l.child === id);
const objected = (model: DiscussionModel, id: string): boolean => model.links.some(l => l.parent === id && l.kind === 'objects_to');

/**
 * An argument's sub line. In the graph (one box): its stance and every parent; one stance for all is `＋ 賛成 R1（P1・P2 共通）`, mixed stances are
 * `理由 R1（P1 に賛成・P2 に懸念）`. In the tree (one copy per parent, `via`): the stance to this parent and the other parents, `（P2 と共通）` for the same stance,
 * `（P2 には懸念）` for another. A single parent that is an argument is named: `− 反論 R3（R1 へ）`.
 */
function argumentSub(model: DiscussionModel, node: DiscussionNode, via: DiscussionLink | undefined): string {
  const parents = parentsOf(model, node.id);
  const here = via ?? parents[0];
  if (!here) return `理由 ${node.id}`;
  const own = stance(model, here);
  const others = via ? parents.filter(l => l !== via) : parents.slice(1);
  const same = others.filter(l => stance(model, l).mark === own.mark), other = others.filter(l => stance(model, l).mark !== own.mark);
  let text: string;
  if (!via && other.length) text = `理由 ${node.id}（${parents.map(l => `${l.parent} に${stance(model, l).word}`).join('・')}）`;
  else if (!via && same.length) text = `${own.mark} ${node.id}（${parents.map(l => l.parent).join('・')} 共通）`;
  else if (via && others.length) text = `${own.mark} ${node.id}（${[...(same.length ? [`${same.map(l => l.parent).join('・')} と共通`] : []), ...other.map(l => `${l.parent} には${stance(model, l).word}`)].join('、')}）`;
  else text = `${own.mark} ${node.id}${nodeOf(model, here.parent).kind === 'argument' ? `（${here.parent} へ）` : ''}`;
  const supportsOnly = via ? via.kind === 'supports' : parents.every(l => l.kind === 'supports');
  if (supportsOnly && !objected(model, node.id)) text += ' ・ 反論なし';
  return text;
}

/** What the sub line says of a node: its kind in words with a mark, its id, what it answers, and (for one with several parents) the others. */
function subOf(model: DiscussionModel, node: DiscussionNode, via: DiscussionLink | undefined, form: 'graph' | 'tree'): string {
  let text: string;
  if (node.kind === 'argument') {
    text = argumentSub(model, node, form === 'tree' ? via : undefined);
  } else {
    const parents = parentsOf(model, node.id);
    const others = via ? parents.filter(l => l !== via) : [];
    text = `${MARK[node.kind]} ${node.id}`;
    if (form === 'graph' && parents.length > 1) text += `（${parents.map(l => l.parent).join('・')} 共通）`;
    else if (form === 'tree' && others.length) text += `（${others.map(l => l.parent).join('・')} と共通）`;
    if (node.kind === 'position' && model.adopted.has(node.id)) text += ' ・ 採用';
    if (node.kind === 'position' && model.passed.has(node.id)) text += ' ・ 見送り';
    if (node.kind === 'position' && node.recommended === true) text += ' ・ 推す案'; // after the outcome: what was decided reads first (ADR 0115 D1)
  }
  const refs = model.evidence.get(node.id) ?? [];
  if (refs.length) text += `\n参照 ${refs.join('、')}`;
  return text;
}

function toneOf(model: DiscussionModel, node: DiscussionNode, via: DiscussionLink | undefined): EmphasisTone | undefined {
  switch (node.kind) {
    case 'issue': return 'solid';
    case 'decision': return 'solid';
    case 'question': return 'muted';
    // the outcome wins the look; a recommended position still open is outlined in the accent colour ('changed': page fill, accent outline, ADR 0115 D1)
    case 'position': return model.adopted.has(node.id) ? 'accent' : model.passed.has(node.id) ? 'muted' : node.recommended === true ? 'changed' : undefined;
    case 'argument': {
      const links = via ? [via] : parentsOf(model, node.id);
      return links.length > 0 && links.every(l => l.kind === 'objects_to') ? 'danger' : undefined;
    }
    default: return undefined;
  }
}

/** The words, colour and line of a drawn link. */
function edgeLook(model: DiscussionModel, link: DiscussionLink): Pick<FlowEdge, 'label' | 'tone' | 'line' | 'strong'> {
  const child = nodeOf(model, link.child), parent = nodeOf(model, link.parent);
  switch (link.kind) {
    case 'supports': return {label: '賛成', tone: 'accent'};
    case 'objects_to': return {label: parent.kind === 'position' ? '懸念' : '反論', tone: 'danger', line: 'dashed'};
    case 'adopts': return {label: '採用', strong: true};
    case 'resolves': return {label: '決定'};
    case 'assigns': return {label: '対応'};
    case 'sub_issue_of': return {label: '下位論点'};
    case 'responds_to':
      if (child.kind === 'position') return {label: '案', ...(model.passed.has(child.id) ? {tone: 'muted' as const} : {})};
      if (child.kind === 'question') return {label: '問い', line: 'dotted'};
      if (child.kind === 'condition') return {label: '条件'};
      if (child.kind === 'action') return {label: '対応'};
      return {label: '応答'};
  }
}

/** The graph form: one node per input node (a shared reason is one node), the links in reading order. */
export function discussionGraph(model: DiscussionModel): {nodes: FlowNode[]; edges: FlowEdge[]} {
  // nodes in the order a reader meets them: breadth first from the issues
  const order: string[] = [];
  const queue = model.roots.map(r => r.id);
  const placed = new Set(queue);
  while (queue.length) {
    const id = must(queue.shift());
    order.push(id);
    for (const l of model.links) if (l.parent === id && !placed.has(l.child)) { placed.add(l.child); queue.push(l.child); }
  }
  const rank = new Map(order.map((id, i) => [id, i]));
  const nodes = order.map(id => {
    const node = nodeOf(model, id);
    const tone = toneOf(model, node, undefined);
    return {id, label: node.label, sub: subOf(model, node, undefined, 'graph'), ...(tone ? {tone} : {})};
  });
  const edges = [...model.links].sort((a, b) => must(rank.get(a.parent)) - must(rank.get(b.parent)))
    .map(l => ({from: l.parent, to: l.child, ...edgeLook(model, l)}));
  return {nodes, edges};
}

/** More nodes than this, and a whole tree is copied for a shared branch: a guard against a map that would not end. */
const MAX_TREE_ITEMS = 500;

/**
 * The tree form: one tree per root issue. A node with several parents (a shared reason) is repeated under each, with everything under it,
 * and its sub line names the other parents. Ids go on the first copy only (a mind map's ids are anchors, and must be unique).
 */
export function discussionTrees(model: DiscussionModel): TreeItem[] {
  const named = new Set<string>();
  let count = 0;
  const item = (id: string, via: DiscussionLink | undefined): TreeItem => {
    if (++count > MAX_TREE_ITEMS) throw new Error(`${WHO}: the tree form would repeat shared reasons into more than ${MAX_TREE_ITEMS} boxes; split the map, or draw it with form: 'graph'`);
    const node = nodeOf(model, id);
    const tone = toneOf(model, node, via);
    const kids = model.links.filter(l => l.parent === id).map(l => item(l.child, l));
    const first = !named.has(id);
    named.add(id);
    return {label: node.label, sub: subOf(model, node, via, 'tree'), ...(first ? {id} : {}), ...(tone ? {tone} : {}), ...(kids.length ? {children: kids} : {})};
  };
  return model.roots.map(r => item(r.id, undefined));
}

/** The form 'auto' draws as a tree without trying the graph: more nodes than this read better as an outline. */
export const GRAPH_MAX_NODES = 20;
/** Below this width the tree is an indented list (layout 'list'); at or above, branches run to the right. */
export const TREE_LIST_BELOW = 720;

/** Which forms to try, in order, for a map of `count` nodes. */
export function discussionForms(form: DiscussionForm | undefined, count: number): readonly ('graph' | 'tree')[] {
  if (form !== undefined && form !== 'auto' && form !== 'graph' && form !== 'tree') throw new Error(`${WHO}: form must be 'auto', 'graph' or 'tree' (got ${JSON.stringify(form)})`);
  if (form === 'graph') return ['graph'];
  if (form === 'tree' || count > GRAPH_MAX_NODES) return ['tree'];
  return ['graph', 'tree'];
}

/** The widest a box of the graph grows to when the figure has spare width (ADR 0115 D3): past it the spare is left on the right. */
export const GRAPH_MAX_BOX_W = 360;

/**
 * The columns of a graph laid out left to right (ADR 0115 D3): the boxes whose spans across overlap (a layer's boxes share its centre; layers are
 * apart by the gap between them), left to right, each as the ids of its boxes.
 */
export function graphColumns(boxes: readonly {id: string; x: number; w: number}[]): string[][] {
  const sorted = [...boxes].sort((a, b) => a.x - b.x);
  const out: {right: number; ids: string[]}[] = [];
  for (const b of sorted) {
    const last = out.at(-1);
    if (last && b.x < last.right) { last.ids.push(b.id); last.right = Math.max(last.right, b.x + b.w); }
    else out.push({right: b.x + b.w, ids: [b.id]});
  }
  return out.map(c => c.ids);
}

/**
 * The columns' widths with `spare` shared out (ADR 0115 D3), in proportion to `weights` (the height of each column's boxes stacked: the column that
 * stacks highest sets the figure's height, and wider boxes there save the most). No column grows past its cap in `caps` (the width its text needs on
 * one line, at most GRAPH_MAX_BOX_W): what a capped column cannot take goes to the others, and what none can take is left. A column already as wide
 * as its cap keeps its width. Whole pixels, rounded down.
 */
export function spreadColumns(widths: readonly number[], weights: readonly number[], spare: number, caps: readonly number[]): number[] {
  const out = [...widths];
  const capOf = (i: number): number => caps[i] ?? 0;
  let left = Math.max(0, spare);
  for (;;) {
    const open = out.map((w, i) => ({w, i, k: Math.max(0, weights[i] ?? 0)})).filter(c => c.w < capOf(c.i) && c.k > 0);
    const total = open.reduce((sum, c) => sum + c.k, 0);
    if (!open.length || left < 1 || total <= 0) break;
    let given = 0;
    for (const c of open) { const add = Math.min(left * c.k / total, capOf(c.i) - c.w); out[c.i] = c.w + add; given += add; }
    left -= given;
    if (given < 1e-6) break;
  }
  return out.map(Math.floor);
}
