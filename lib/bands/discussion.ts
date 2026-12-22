import {band} from '../band-def.ts';
import type {BandDef} from '../band-def.ts';
import {GRAPH_MAX_BOX_W, TREE_LIST_BELOW, discussionForms, discussionGraph, discussionModel, discussionTrees, graphColumns, spreadColumns} from '../discussion-map.ts';
import type {DiscussionModel} from '../discussion-map.ts';
import {restoreCtx, snapshotCtx} from '../layout-ctx.ts';
import type {LayoutCtx} from '../layout-ctx.ts';
import type {Frame} from '../fit-width.ts';
import {layoutFitRules} from '../verify-layout-fit.ts';
import {densityRestorationFindings} from '../verify-density.ts';
import {edgeBendFindings} from '../verify-edge-bends.ts';
import {statesProblems} from '../verify-base.ts';
import type {FlowEdge, FlowNode, LaidOutStates, LaidOutTree, MindmapLayout, StatesBand, TreeBand, TreeItem} from '../types/diagrams.ts';
import type {Band} from '../types/index.ts';
import type {DiscussionBand} from '../types/discussion.ts';
import {statesDefinition} from './states.ts';
import {treeDefinition} from './tree.ts';
import {measureNode} from '../tree.ts';

// ADR 0107: a discussion map is laid out as a graph (flowchart, left to right); when the graph cannot be drawn at this width, it is taken
// back (snapshotCtx / restoreCtx, as a tree measures its band nodes, ADR 0049 D2) and the tree (mindmap) is laid out in its place.
// The placed band is the flowchart's or the mind map's own ('states' / 'tree'): outputDefinitions gives it their hooks.

/** The node widths the graph is tried at, widest first: the first one that fits the figure is drawn. */
const GRAPH_NODE_W = [200, 170, 140] as const;
/** The tree's tries: branches to the right (a wide figure only), then an indented list, narrower nodes last. */
const TREE_TRIES = [{layout: 'right', maxNodeW: 240}, {layout: 'right', maxNodeW: 180}, {layout: 'list', maxNodeW: 300}, {layout: 'list', maxNodeW: 220}, {layout: 'list', maxNodeW: 160}] as const;

type Try = {form: 'graph' | 'tree'; make: () => Band[]; /** The graph again, its columns sharing `share` of the figure's spare width (ADR 0115 D3); undefined: nothing to share. */ widen?: (laid: LaidOutStates, w: number, share: number, ctx: LayoutCtx) => Band[] | undefined};

/** Less spare width than this is left as it is. */
const MIN_SPARE = 8;

// The flowchart and mind map data, written here rather than through flowchart() / mindmap(): the input is already checked (discussionModel), and the
// builders would bring their checks, focus and icon lookup into every bundle with the full renderer.
const flowchart = (nodes: readonly FlowNode[], edges: readonly FlowEdge[], maxNodeW?: number, nodeW?: Readonly<Record<string, number>>) => band<StatesBand, LaidOutStates>(statesDefinition, {
  type: 'states', flavor: 'flowchart', states: nodes.map(n => ({...n})), transitions: edges.map(({approval: _approval, ...e}) => ({...e})), dir: 'right', ...(maxNodeW === undefined ? {} : {maxNodeW}),
  ...(nodeW ? {nodeW} : {}),
});

/**
 * ADR 0115 D3: the graph laid out once leaves the figure's spare width beside it (its boxes are no wider than maxNodeW). `share` of the spare is shared
 * out to its columns by how high their boxes stack, each column at most as wide as its widest text needs on one line (GRAPH_MAX_BOX_W at most), every
 * box of a column at least as wide as the column: wider boxes wrap less, so the figure is lower. A column whose text already fits gets nothing.
 * Undefined: nothing to share.
 */
function widenGraph(nodes: readonly FlowNode[], edges: readonly FlowEdge[], maxNodeW: number, laid: LaidOutStates, w: number, share: number, ctx: LayoutCtx): Band[] | undefined {
  const byId = new Map(laid.anchors.map(a => [a.id, a]));
  const boxes = nodes.flatMap(n => { const a = byId.get(n.id); return a ? [{...a, id: n.id, node: n}] : []; });
  if (!boxes.length) return undefined;
  const left = Math.min(...boxes.map(b => b.x)), right = Math.max(...boxes.map(b => b.x + b.w));
  const spare = Math.floor((w - (right - left)) * share);
  if (spare < MIN_SPARE) return undefined;
  const of = new Map(boxes.map(b => [b.id, b]));
  const columns = graphColumns(boxes).map(c => c.flatMap(id => { const b = of.get(id); return b ? [b] : []; }));
  // the width a box's text needs unwrapped (up to the cap): a column grows no wider than its widest such box
  const natural = (n: FlowNode): number => Math.min(GRAPH_MAX_BOX_W, Math.ceil(measureNode(n.label, n.sub, GRAPH_MAX_BOX_W, ctx.widthOf, ctx.roles, ctx.nodeWrap ?? ctx.wrap, false).w));
  const widths = columns.map(c => Math.max(...c.map(b => b.w)));
  const caps = columns.map((c, i) => Math.max(widths[i] ?? 0, ...c.map(b => natural(b.node))));
  if (caps.every((cap, i) => cap <= (widths[i] ?? 0) + 1)) return undefined;
  const wider = spreadColumns(widths, columns.map(c => c.reduce((sum, b) => sum + b.h, 0)), spare, caps);
  // own properties only: an id such as "__proto__" is a key like any other
  const nodeW = Object.fromEntries(columns.flatMap((c, i) => c.map(b => [b.id, wider[i] ?? b.w] as const)));
  return [flowchart(nodes, edges, maxNodeW, nodeW)];
}

const mindmap = (root: TreeItem, layout: MindmapLayout, maxNodeW: number) => band<TreeBand, LaidOutTree>(treeDefinition, {type: 'tree', root, balanced: true, layout, maxNodeW});

/** The trees, or (when a shared branch repeats into too many boxes) the error, so that a map the graph can draw is not stopped by its tree. */
function treesOrError(model: DiscussionModel): TreeItem[] | Error {
  try { return discussionTrees(model); } catch (e) { if (e instanceof Error) return e; throw e; }
}

function tries(data: DiscussionBand, w: number): Try[] {
  const model = discussionModel(data.nodes, data.edges);
  const forms = discussionForms(data.form, data.nodes.length);
  const out: Try[] = [];
  for (const form of forms) {
    if (form === 'graph') {
      const {nodes, edges} = discussionGraph(model);
      for (const maxNodeW of GRAPH_NODE_W) out.push({form, make: () => [flowchart(nodes, edges, maxNodeW)], widen: (laid, w, share, ctx) => widenGraph(nodes, edges, maxNodeW, laid, w, share, ctx)});
      continue;
    }
    const trees = treesOrError(model);
    if (trees instanceof Error) {
      if (out.length) continue; // the graph's tries stand alone
      throw trees;
    }
    for (const t of TREE_TRIES) if (t.layout === 'list' || w >= TREE_LIST_BELOW) out.push({form, make: () => trees.map(root => mindmap(root, t.layout, t.maxNodeW))});
  }
  return out;
}

const firstLine = (e: Error): string => e.message.split('\n')[0] ?? '';

/**
 * A try that throws, or a graph the flowchart's own check would refuse (an arrow through a box, a label over one), is taken back. The last try is not taken
 * back: its error is the one the author sees, told what discussionMap() tried (the flowchart's own advice names options discussionMap() does not have).
 */
function layoutDiscussion(data: DiscussionBand, ctx: LayoutCtx, x: number, w: number): void {
  const all = tries(data, w);
  let graphError: Error | undefined;
  for (const [i, attempt] of all.entries()) {
    const bands = attempt.make();
    if (i === all.length - 1) {
      const before = snapshotCtx(ctx);
      try {
        ctx.stack(bands, x, w);
        spread(ctx, before, attempt, x, w);
      } catch (e) {
        if (e instanceof Error) {
          // the graph's fit failure is said again by core.ts with the diagram's margins, like a figure's own (the tree, a mindmap, has none of its own)
          const g = (graphError as {failure?: (frame?: Frame) => string} | undefined)?.failure;
          if (attempt.form !== 'graph' && g) Object.assign(e, {failure: (frame?: Frame) => g(frame).split('\n')[0] ?? ''});
          e.message = attempt.form === 'graph'
            ? `discussionMap(): the graph does not fit this figure (form: 'graph'): widen the figure, or write form: 'auto' (the tree when the graph does not fit) or form: 'tree'. ${e.message}`
            : graphError ? `discussionMap(): neither form could be drawn. The graph (at its narrowest boxes): ${firstLine(graphError)} The tree: ${e.message}`
              : `discussionMap(): the tree could not be drawn: ${e.message}`;
        }
        throw e;
      }
      return;
    }
    const before = snapshotCtx(ctx);
    try {
      ctx.stack(bands, x, w);
      const placed = ctx.laidOut.slice(before.n);
      if (placed.every(b => b.type !== 'states' || statesProblems(b).length === 0)) { spread(ctx, before, attempt, x, w); return; }
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      if (attempt.form === 'graph') graphError = e;
    }
    restoreCtx(ctx, before);
  }
}

/**
 * The shares of the spare width a widened graph is tried with, largest first (ADR 0115 D3): wider boxes change the heights, and so the lanes the arrows
 * need between the columns, so a graph given all of the spare can come out a lane wider than the figure.
 */
const WIDEN_SHARES = [1, 0.75, 0.5, 0.25] as const;

/**
 * A graph that was placed (laid out since `before`) is laid out again with its columns widened (ADR 0115 D3). The first widened graph that is placed,
 * is no taller, and that the flowchart's own check finds nothing in is kept; otherwise the graph as it was is placed again (the same input lays out the same).
 */
function spread(ctx: LayoutCtx, before: ReturnType<typeof snapshotCtx>, attempt: Try, x: number, w: number): void {
  const laid = ctx.laidOut.slice(before.n);
  const graph = laid.length === 1 && laid[0]?.type === 'states' ? laid[0] : undefined;
  if (!graph || !attempt.widen) return;
  let tried = false;
  for (const share of WIDEN_SHARES) {
    const wide = attempt.widen(graph, w, share, ctx);
    if (!wide) break;
    tried = true;
    restoreCtx(ctx, before);
    try {
      ctx.stack(wide, x, w);
      // kept only when no taller: wider boxes can reorder a column, and the arrows then need more room than the wrapping saved
      const placed = ctx.laidOut.slice(before.n);
      // and not when compact density was given up for it (layoutStatesBand re-lays a compact graph with problems at the normal gaps)
      if (placed.every(b => b.type !== 'states' || (statesProblems(b).length === 0 && b.h <= graph.h && (!b.densityRestored || graph.densityRestored === true)))) return;
    } catch (e) {
      if (!(e instanceof Error)) throw e;
    }
  }
  if (!tried) return;
  restoreCtx(ctx, before);
  ctx.stack(attempt.make(), x, w);
}

const definition = {
  type: 'discussion',
  nodeBoxes: true,
  internal: true,
  ids: data => data.nodes.map(n => n.id),
  measure(data, env) {
    // both forms: which one is drawn is known only at layout, and every text must be measured before it (the browser measures in one batch)
    const model = discussionModel(data.nodes, data.edges);
    const forms = discussionForms(data.form, data.nodes.length);
    if (forms.includes('graph')) {
      const {nodes, edges} = discussionGraph(model);
      statesDefinition.measure?.(flowchart(nodes, edges), env);
    }
    const trees = forms.includes('tree') ? treesOrError(model) : [];
    if (!(trees instanceof Error)) for (const root of trees) treeDefinition.measure?.(mindmap(root, 'list', 300), env);
  },
  layout: layoutDiscussion,
  outputDefinitions: {states: statesDefinition, tree: treeDefinition},
  emit(laid, env) {
    // never called: the placed band is a 'states' or a 'tree', drawn through outputDefinitions
    return laid.type === 'states' ? statesDefinition.emit(laid, env) : treeDefinition.emit(laid, env);
  },
  rules: layoutFitRules,
  verify: {
    diagramFindings: [densityRestorationFindings, edgeBendFindings],
  },
} satisfies BandDef<DiscussionBand, LaidOutStates | LaidOutTree>;

/** @internal Definition used by the full renderer. */
export const discussionDefinition: BandDef<DiscussionBand, LaidOutStates | LaidOutTree> = definition as BandDef<DiscussionBand, LaidOutStates | LaidOutTree>;
