import {band} from '../band-def.ts';
import type {BandDef} from '../band-def.ts';
import {TREE_LIST_BELOW, discussionForms, discussionGraph, discussionModel, discussionTrees} from '../discussion-map.ts';
import type {DiscussionModel} from '../discussion-map.ts';
import {restoreCtx, snapshotCtx} from '../layout-ctx.ts';
import type {LayoutCtx} from '../layout-ctx.ts';
import {layoutFitRules} from '../verify-layout-fit.ts';
import {densityRestorationFindings} from '../verify-density.ts';
import {edgeBendFindings} from '../verify-edge-bends.ts';
import {statesProblems} from '../verify-base.ts';
import type {FlowEdge, FlowNode, LaidOutStates, LaidOutTree, MindmapLayout, StatesBand, TreeBand, TreeItem} from '../types/diagrams.ts';
import type {Band} from '../types/index.ts';
import type {DiscussionBand} from '../types/discussion.ts';
import {statesDefinition} from './states.ts';
import {treeDefinition} from './tree.ts';

// ADR 0107: a discussion map is laid out as a graph (flowchart, left to right); when the graph cannot be drawn at this width, it is taken
// back (snapshotCtx / restoreCtx, as a tree measures its band nodes, ADR 0049 D2) and the tree (mindmap) is laid out in its place.
// The placed band is the flowchart's or the mind map's own ('states' / 'tree'): outputDefinitions gives it their hooks.

/** The node widths the graph is tried at, widest first: the first one that fits the figure is drawn. */
const GRAPH_NODE_W = [200, 170, 140] as const;
/** The tree's tries: branches to the right (a wide figure only), then an indented list, narrower nodes last. */
const TREE_TRIES = [{layout: 'right', maxNodeW: 240}, {layout: 'right', maxNodeW: 180}, {layout: 'list', maxNodeW: 300}, {layout: 'list', maxNodeW: 220}, {layout: 'list', maxNodeW: 160}] as const;

type Try = {form: 'graph' | 'tree'; make: () => Band[]};

// The flowchart and mind map data, written here rather than through flowchart() / mindmap(): the input is already checked (discussionModel), and the
// builders would bring their checks, focus and icon lookup into every bundle with the full renderer.
const flowchart = (nodes: readonly FlowNode[], edges: readonly FlowEdge[], maxNodeW?: number) => band<StatesBand, LaidOutStates>(statesDefinition, {
  type: 'states', flavor: 'flowchart', states: nodes.map(n => ({...n})), transitions: edges.map(e => ({...e})), dir: 'right', ...(maxNodeW === undefined ? {} : {maxNodeW}),
});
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
      for (const maxNodeW of GRAPH_NODE_W) out.push({form, make: () => [flowchart(nodes, edges, maxNodeW)]});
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
      try {
        ctx.stack(bands, x, w);
      } catch (e) {
        if (e instanceof Error) {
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
      if (placed.every(b => b.type !== 'states' || statesProblems(b).length === 0)) return;
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      if (attempt.form === 'graph') graphError = e;
    }
    restoreCtx(ctx, before);
  }
}

const definition = {
  type: 'discussion',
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
