// Types: discussionMap() (ADR 0107), a meeting's issues, proposals, reasons and decisions.

/** What a node of a discussion is: the question under discussion, a proposal, a reason, and what the meeting settled. */
export type DiscussionNodeKind = 'issue' | 'position' | 'argument' | 'decision' | 'action' | 'condition' | 'question';

/** A reference to where something was said (an utterance id, a minute line): shown as text, never opened by the figure. */
export interface DiscussionEvidence {
  id: string;
  label?: string;
}

export interface DiscussionNode {
  id: string;
  kind: DiscussionNodeKind;
  label: string;
  evidence?: readonly DiscussionEvidence[];
  /** A position only (ADR 0115): the proposer's preferred option, before anything is decided. Drawn with an accent outline and 「推す案」 on its second line; a decision's `adopts` still says what was taken. */
  recommended?: boolean;
}

/**
 * How two nodes relate, written from the node that refers to the other one:
 * responds_to (a proposal to its issue, a question / reply / condition to what it is about), supports / objects_to (a reason for / against a
 * proposal or another reason), resolves (a decision settles an issue), adopts (a decision takes a proposal: that proposal is the adopted one),
 * assigns (a decision gives an action), sub_issue_of (an issue under a wider one).
 */
export type DiscussionRelation = 'responds_to' | 'supports' | 'objects_to' | 'resolves' | 'adopts' | 'assigns' | 'sub_issue_of';

export type DiscussionEdge =
  | {from: string; to: string; kind: DiscussionRelation}
  /** `to` is the reference (an utterance id), not a node. */
  | {from: string; to: string; kind: 'evidence'; label?: string};

/** 'graph' (a flowchart left to right), 'tree' (a mind map, shared reasons repeated in every branch) or 'auto' (the graph, else the tree). */
export type DiscussionForm = 'auto' | 'graph' | 'tree';

export interface DiscussionMapOptions {
  /** Default 'auto': the graph when it can be drawn at the figure's width, otherwise the tree. */
  form?: DiscussionForm;
  /** Not needed: the form is chosen at the width the map is really laid out at. Accepted (and checked) for callers that pass it. */
  contentWidth?: number;
}

/** The band discussionMap() returns: the nodes and edges as given, drawn as a graph or a tree when the figure is laid out. */
export interface DiscussionBand {
  type: 'discussion';
  nodes: DiscussionNode[];
  edges: DiscussionEdge[];
  form?: DiscussionForm;
}
