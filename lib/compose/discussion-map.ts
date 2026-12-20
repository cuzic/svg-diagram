import {discussionForms, discussionModel} from '../discussion-map.ts';
import type {DiscussionBand, DiscussionEdge, DiscussionMapOptions, DiscussionNode} from '../types/discussion.ts';

/**
 * A meeting's issues, proposals, reasons for and against, and what was decided (ADR 0107), as one band for diagram().add().
 * Drawn as a graph (a flowchart, left to right) when it fits the figure, otherwise as a tree (a mind map; shared reasons repeated in each branch).
 *   discussionMap([{id: 'I1', kind: 'issue', label: '...'}, {id: 'P1', kind: 'position', label: '...'}, {id: 'D1', kind: 'decision', label: '...'}],
 *                 [{from: 'P1', to: 'I1', kind: 'responds_to'}, {from: 'D1', to: 'P1', kind: 'adopts'}])
 */
export function discussionMap(nodes: readonly DiscussionNode[], edges: readonly DiscussionEdge[], opts: DiscussionMapOptions = {}): DiscussionBand[] {
  if (!opts || typeof opts !== 'object') throw new Error('discussionMap(): options must be an object ({form, contentWidth})');
  const extra = Object.keys(opts).filter(k => k !== 'form' && k !== 'contentWidth');
  if (extra.length) throw new Error(`discussionMap(): unknown option ${extra.map(k => `'${k}'`).join(', ')} (form, contentWidth)`);
  const {form, contentWidth} = opts;
  if (contentWidth !== undefined && (typeof contentWidth !== 'number' || !Number.isFinite(contentWidth) || contentWidth <= 0)) throw new Error('discussionMap(): contentWidth must be a positive number');
  discussionModel(nodes, edges);
  discussionForms(form, nodes.length);
  const copyNode = (n: DiscussionNode): DiscussionNode => ({id: n.id, kind: n.kind, label: n.label, ...(n.evidence ? {evidence: n.evidence.map(e => ({...e}))} : {}), ...(n.recommended === undefined ? {} : {recommended: n.recommended})});
  return [{type: 'discussion', nodes: nodes.map(copyNode), edges: edges.map(e => ({...e})), ...(form === undefined ? {} : {form})}];
}
