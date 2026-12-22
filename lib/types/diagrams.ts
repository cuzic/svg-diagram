// Types: tree, states, cause / cloud (TOC), classes and bpmn.
import type {IconGlyph} from '../icon-store.ts';
import type {IconName} from '../icons.ts';
import type {Anchor, Dimmed, EmphasisTone, FocusOpts, ItemTag, RcaInfo, Rect, RevealOpts, ScopeOpts, TagTone, TextTone} from './core.ts';
import type {SwimlaneStepKind} from './sequence-table-swimlane.ts';
import type {BoxTone} from './text-bands.ts';
import type {Band} from './index.ts';
import type {GanttText} from './timeline.ts';
import type {Owner} from '../owners.ts';
import type {Approval, ApprovalChip} from '../approval.ts';

export interface TreeItem {
  label: string;
  /** A second, muted line (a title, a headcount). */
  sub?: string;
  /** Makes the node an anchor: connect() can start or end there. */
  id?: string;
  /** Default 'plain'. 'solid' / 'solid-danger' fill the node (white text): the one node the figure is about. */
  tone?: EmphasisTone;
  children?: TreeItem[];
  /** The node is this band (a chevron, a swimlane, a table ...) instead of a box with text: laid out at the width `w`, with the tree's lines to its edges. `label` is then only its name (errors, check). No `sub` or `tone`. */
  band?: Band;
  /** The width of a band node (required with `band`). */
  w?: number;
  /** Internal, set by `focus`: the node is on the lit part of the tree (focused, under one, or on the path to the root); the line to it is lit. */
  focusLit?: true;
  /** On a child of a band node: the id of a part inside the parent's band (a chevron's step ...). The line to this child leaves from that part: its two ends on the near side to the two ends of this node's near side (a funnel), instead of the middle of the parent's edge to the middle of the child's. */
  from?: string;
  /** ADR 0081: the look of the line that joins this item to its parent. Leaving it out keeps the plain muted solid line. Not on the root, a `from` child, or in the brace / fishbone / timeline layouts. */
  edge?: {tone?: TagTone; line?: 'solid' | 'dashed' | 'dotted'};
  /** ADR 0081: coloured tags in the node's top row (up to 3, 8 characters each). A string is an accent tag. Not on a band node. */
  tags?: readonly ItemTag[];
}
/** A tag as the layout places it in a tree node (ADR 0081 D4); `size` is the text's (its word is centred on the pill, ADR 0118 D4). */
export interface LaidOutTreeTag extends Rect {text: string; tone: TagTone; size: number}
export interface TreeOpts extends RevealOpts, ScopeOpts {
  /** 'down' (default): levels run top to bottom. 'right': left to right, which fits more siblings in a narrow figure.
   *  'auto' (and leaving it out) lets the layout narrow the nodes and turn to the other direction when the figure is wider than the diagram
   *  (a warning when left out, a note for 'auto'). Writing a direction fixes it: a figure that does not fit is an error that lists what was tried. */
  dir?: 'down' | 'right' | 'auto';
  /** The widest a node grows before its text wraps (default 200px). */
  maxNodeW?: number;
  /** `false` draws none of the tree's own lines (the nodes are joined by connect()s the caller draws); not with a node's `from`. */
  edges?: false;
  /** A spotlight target and a connect() endpoint (the whole figure). */
  id?: string;
  /** "You are here" inside the figure (diagram({spotlight}) lights a whole figure, not its nodes): the node(s) with these ids
   *  are filled ('solid'), the nodes under them and the path up to the root are 'accent', every other node is 'muted'.
   *  It decides every node's tone: a tone written on a node is replaced. A band node keeps its own look. */
  focus?: string | readonly string[];
}
export interface TreeBand extends Omit<TreeOpts, 'edges' | 'focus' | 'maxNodeW'> {
  type: 'tree';
  /** A number, or (mindmap() only) 'auto': the widest node width that fits the figure is looked for (ADR 0019 D2). */
  maxNodeW?: number | 'auto';
  root: TreeItem;
  /** mindmap(): the root in the middle, children split to both sides (the same band, laid out by layoutBalanced). */
  balanced?: boolean;
  /** mindmap(): the side of a root child, by its id (the rest are balanced by height). */
  sides?: Record<string, 'left' | 'right'>;
  /** mindmap(): how the branches are laid out (default 'radial'). */
  layout?: MindmapLayout;
  /** mindmap(): how a branch's line is drawn (tree-like layouts: radial / right / left / down / up). */
  edges?: 'elbow' | 'curve' | 'straight' | false;
  /** Set by `focus`: the lines to the lit nodes (the focused ones, their branch, the path to the root) are drawn in the accent colour. */
  focused?: true;
}
/**
 * radial: the root in the middle, branches to both sides | right / left: one side only (a logic chart) | down / up: a tree |
 * org: the root's children side by side, each with a list below | list: an outline, indented | brace: a brace map |
 * fishbone: cause and effect, the root is the head | timeline: children along an axis, alternately above and below.
 */
export type MindmapLayout = 'radial' | 'right' | 'left' | 'down' | 'up' | 'org' | 'list' | 'brace' | 'fishbone' | 'timeline';
export interface MindmapOpts extends RevealOpts, ScopeOpts {
  /** How the branches are laid out (default 'radial'): see MindmapLayout. */
  layout?: MindmapLayout;
  /** How a branch's line is drawn: 'elbow' (default), 'curve' or 'straight'. For radial / right / left / down / up. `false`: no lines. */
  edges?: 'elbow' | 'curve' | 'straight' | false;
  /** Pin a child of the root (by its id) to a side; the others are balanced by height. */
  sides?: Record<string, 'left' | 'right'>;
  /** The widest a node grows before its text wraps (default 200px). Left out, the nodes are narrowed (to 110) when the figure is wider than the diagram (a warning);
   *  'auto' looks for the widest width from 260 down to 100 that fits and says so as a note; a number is never narrowed (a figure that does not fit is an error). */
  maxNodeW?: number | 'auto';
  id?: string;
  /** "You are here": see TreeOpts.focus (the focused nodes filled, their branch and the path to the root accent, the rest muted). */
  focus?: string | readonly string[];
}
export interface StateItem {
  /** Required: the state is an anchor, and transitions name it. */
  id: string;
  label: string;
  /** A second, muted line (an entry action, a note). */
  sub?: string;
  /** Default 'plain'. 'solid' / 'solid-danger' fill the state (white text): the lead state of the figure / the failure. */
  tone?: EmphasisTone;
  /** An end state: drawn with a double outline. */
  final?: boolean;
  /** 'circle': a round node that holds a short text (an event of an arrow diagram). Default a rounded box. */
  shape?: 'box' | 'circle' | 'diamond' | 'pill';
  /** An installed SVG icon (see `icon`), 24px (on a canvas, scaled with the text), centred above the label. */
  icon?: IconName;
  /** Internal: the installed path of `icon`, resolved by stateDiagram(). */
  iconGlyph?: IconGlyph;
}
export interface Transition {
  from: string;
  to: string;
  /** The event / condition, on the arrow (a state may go to itself). */
  label?: string;
  line?: 'solid' | 'dashed' | 'dotted';
  /** The colour of the arrow and its head: danger (the critical path), accent, muted. Default the text colour. */
  tone?: 'danger' | 'accent' | 'muted';
  /** A thick arrow. */
  strong?: boolean;
  /** Internal (flowchart() edges' `approval`, ADR 0096 D4): the approval chip the arrow carries in place of a label. */
  approval?: ApprovalChip;
  /**
   * ADR 0123: 'outer' runs this arrow in a lane outside the states, from face to face: a forward arrow above them (dir 'down': to their left), a return below
   * (to their right), whatever layers it skips. 'inline' keeps a return inside even with `returns: 'outer'`. Not on a loop to the same state. Default: as `returns` says.
   */
  route?: 'inline' | 'outer';
}
/** What a flowchart() node is: a step (rounded box, the default), a decision (a diamond that holds the question) or a start / end (a pill). */
export type FlowKind = 'process' | 'decision' | 'terminator';
export interface FlowNode {
  /** Required: edges name it, and connect() can reach it. */
  id: string;
  label: string;
  /** A second, muted line. */
  sub?: string;
  kind?: FlowKind;
  /** Default 'plain'. */
  tone?: EmphasisTone;
  icon?: IconName;
  /** Internal (a spec's bundled icon, ADR 0096 D2): the glyph of `icon`, given so it is not looked up. */
  iconGlyph?: IconGlyph;
  /** The owner (an id of `owners`) who does this: the node takes the owner's tone unless it has its own (ADR 0096 D4). */
  by?: string;
}
/** An arrow of a flowchart: the same as a state diagram's transition (`label` is Yes / No on an arrow that leaves a decision). */
/** An arrow of a flowchart: a transition that may carry an approval chip ("a person checks here", ADR 0096 D4) in place of its label. */
export type FlowEdge = Omit<Transition, 'approval' | 'route'> & {approval?: Approval};
export interface FlowchartOpts extends Omit<StatesOpts, 'initial'> {
  /** Who does the work (2 to 4, ADR 0096 D4): a node names its owner with `by` and takes the owner's tone; legend: 'auto' lists them. `focus` wins over an owner's tone. */
  owners?: readonly Owner[];
}
/** A step of a decision ladder: the question, the answer its "yes" leads to (a box to the right; `sub` and `tone` are the box's), and the words on its two arrows when they differ from the figure's. */
export interface LadderStep {
  q: string;
  yes: string;
  sub?: string;
  tone?: EmphasisTone;
  /** The word on this step's "yes" arrow (default: the figure's `yes`). */
  yesLabel?: string;
  /** The word on this step's "no" arrow (default: the figure's `no`). */
  noLabel?: string;
}
/** Where the last "no" ends: a text, or a box with a second line and a tone. */
export type LadderEnd = string | {label: string; sub?: string; tone?: EmphasisTone};
export interface LadderOpts extends RevealOpts, ScopeOpts {
  /** The word on the arrow that goes right to the answer (default 'はい'). An empty text puts no word on it. */
  yes?: string;
  /** The word on the arrow that goes down to the next question (default 'いいえ'). An empty text puts no word on it. */
  no?: string;
  /** The shape of a question: 'box' (default: a rounded box, one line of text sets the row height) or 'diamond'. */
  question?: 'box' | 'diamond';
  /** Number the questions 1..N with the badge of box({step}) at the left of each (the answers and the final box are not numbered). Not with `question: 'diamond'`. Default false. */
  numbered?: boolean;
  /** 'center' (default): the two columns as wide as their text, in the middle of the band. 'stretch': the boxes widen to fill the band (ADR 0121 D2). The opposite default of row's `justify`. */
  justify?: 'center' | 'stretch';
  maxNodeW?: number;
  id?: string;
}
export interface StatesOpts extends RevealOpts, ScopeOpts, FocusOpts {
  /** 'right' (default): the flow runs left to right. 'down': top to bottom.
   *  'auto' (and leaving it out) lets the layout narrow the states and turn to the other direction when the figure is wider than the diagram
   *  (a warning when left out, a note for 'auto'). Writing a direction fixes it: a figure that does not fit is an error that lists what was tried. */
  dir?: 'right' | 'down' | 'auto';
  /** The state that starts: a filled dot with an arrow into it. */
  initial?: string;
  maxNodeW?: number;
  /** A transition back to an earlier layer that skips two layers or more: 'inline' (default, through the figure) or 'outer' (in a lane outside the figure). */
  returns?: 'inline' | 'outer';
  /** Lay the figure out with the plain coordinates only (default true: a straightened layout is used when it has strictly fewer crossings, then bends). `false` keeps the older picture. */
  straighten?: boolean;
  id?: string;
}
export interface StatesBand extends Omit<StatesOpts, 'focus'> {
  /** Set by `focus`: the tone of the arrow from the start dot (accent when it leads to a focused state, else muted). */
  initialTone?: 'accent' | 'muted';
  type: 'states';
  /** The owners whose tones colour its nodes (flowchart({owners}), ADR 0096 D4): legend: 'auto' lists them. */
  owners?: readonly Owner[];
  /** Internal: made by flowchart() (names in messages, the direction it starts from). */
  flavor?: 'flowchart';
  /** Internal: the direction a figure starts from when `dir` is left out (a flowchart runs down). Not an explicit `dir`. */
  defaultDir?: 'down';
  /** Internal: made by decisionLadder() (ADR 0083): the fixed two-column placement, questions down the left and each answer on its row. */
  arrange?: 'ladder';
  /** Internal: decisionLadder({numbered}). */
  numbered?: true;
  /** Internal: decisionLadder({justify: 'stretch'}). */
  stretch?: true;
  /** Internal (arrowDiagram, ADR 0123 D5): false = no `states-outer-hint` (the author writes no transitions, so cannot write `route`). */
  hint?: false;
  /** Internal (discussionMap, ADR 0115 D3): the outer width of these nodes (the text wraps to it; wider when the text cannot), so a column of the graph takes the figure's spare width. */
  nodeW?: Readonly<Record<string, number>>;
  states: StateItem[];
  transitions: Transition[];
}
/** What an entity is. It sets the default tone and, for the two that name the finding, a double outline. */
export type CauseRole = 'effect' | 'ude' | 'root' | 'de' | 'injection' | 'goal' | 'obstacle' | 'io' | 'action' | 'start' | 'step' | 'risk' | 'measure' | 'precondition' | 'tipping' | 'trim' | 'need';
export interface CauseNode {
  /** Required: links name it, and connect() can reach it. */
  id: string;
  label: string;
  /** A second, muted line (a measure, a note). */
  sub?: string;
  /** ude = undesirable effect (danger), root = root cause (accent, double outline), de = desirable effect, injection = the change put in,
   *  goal = the goal of a prerequisite tree (double outline), obstacle, io = intermediate objective, action = a step of a transition tree,
   *  precondition = a fact of the present nobody controls (grey, dashed box; AND it with an injection's result in a future reality tree).
   *  tipping = the tipping point of a negative branch (danger tone, double outline), trim = the injection that cuts a negative branch (dashed box; `kind: 'blocks'` to what it cuts),
   *  need = the need a transition tree's action answers (a filled box).
   *  For a PDPC (pdpc()): start, step, risk (what could go wrong: a danger hexagon), measure (what to do then), goal. */
  role?: CauseRole;
  /** Overrides the tone the role gives. 'solid' / 'solid-danger' fill the box (white text). */
  tone?: EmphasisTone;
  /** The core driver mark: a thick frame and a 中核 badge. causeTree({coreDriver: true}) sets it; it is not a role. */
  core?: boolean;
  /** For a `trim` entity of a negative branch tree: the injection it is folded into ("施策 1"). Drawn as a line under the label (→ 施策 1 に組み込む); the injection need not be in the figure. */
  foldsInto?: string;
  /** For a `de` or `goal` entity of a future reality tree given `mirrors` (see CauseOpts): the id of the undesirable effect of the current reality tree it answers. */
  mirrors?: string;
}
export interface CauseLink {
  /** The cause. An array is an AND: the causes together are sufficient (or needed), joined by an arc across their arrows. */
  from: string | readonly string[];
  /** The effect (or, in a prerequisite tree, what the cause is needed for). */
  to: string;
  line?: 'solid' | 'dashed' | 'dotted';
  /** 'cause' (default) or 'blocks': this entity cuts that one (trimming; the negative branch). Drawn dashed and ending in a bar instead of an
   *  arrowhead; `from` is one entity; it is not an AND, and it is not counted as a cause (coreDriver). */
  kind?: 'cause' | 'blocks';
  /** This arrow is the return of a loop (a vicious circle's UDE back to its root cause): it is laid out as the way back, so the layers do not
   *  depend on the order the entities are written in, and it is drawn bold. One cause only (not with an array `from`); one per cycle. */
  back?: true;
}
/** The roles `roleTags` writes in words: the ones drawn with the same double accent frame. */
export type RoleTagged = 'root' | 'goal' | 'injection' | 'start';
export interface CauseOpts extends RevealOpts, ScopeOpts, FocusOpts {
  /** Which way the arrows run: 'up' (default: causes at the bottom, effects at the top), 'down', 'right' or 'left'.
   *  'auto' (and leaving it out) lets the layout narrow the nodes when the figure is wider than the diagram (a warning when left out, a note for 'auto');
   *  a cause tree never changes its axis. Writing a direction fixes it: the figure that does not fit is an error that lists what was tried. */
  dir?: 'up' | 'down' | 'right' | 'left' | 'auto';
  /** The widest a node grows (default 200px). Written as a number, it is never narrowed to make the figure fit. 'auto' (ADR 0019 D2) looks for the widest value from 260 down to 100
   *  that fits the figure's width and the canvas height (also when `dir` is written; a layer that is still too wide is folded). The height is approximate: the band's top is taken off the canvas height. */
  maxNodeW?: number | 'auto';
  /** Mark the core driver: the starting entity (nothing causes it) whose arrows bring about the most `ude` entities, 2 or more (a tie: all).
   *  Every starting entity gets the number it reaches under its text (`到達 UDE n`) unless `counts` is false. `role` is not changed. */
  coreDriver?: boolean;
  /** Write what kind of entity each starting / goal / measure entity is in words under its label (`【根本原因】`, `【ゴール】`, `【施策】`, `【開始】`), so that the entities drawn alike (a double accent frame) are told apart without colour or a legend. `true` uses these words; an object replaces some of them. Default off: nothing changes for a figure that does not write it. On the band this is the resolved map. */
  roleTags?: true | Partial<Record<RoleTagged, string>>;
  /** Show where a line crosses another (ADR 0028, 0035): `true` makes a return arrow hop over the lines it crosses; `'all'` also makes any arrow's run across the layers hop over the lines that run along the flow. A crossing next to a corner, an arrowhead, an AND arc or another crossing gets no hop (so not every crossing has one). Default: off, but `all` for a figure that writes `tree` (ADR 0035 D7; write `hop: false` to turn it off). */
  hop?: boolean | 'all';
  /** Which Theory of Constraints tree this is: 'crt' (current reality), 'frt' (future reality), 'prt' (prerequisite), 'tt' (transition), 'nbr' (negative branch).
   *  Only a figure that says it is checked (the `toc-*` rules of `check`); not written, nothing is checked. It never changes the drawing. */
  tree?: 'crt' | 'frt' | 'prt' | 'tt' | 'nbr';
  /** Where an entity that nothing causes goes (ADR 0019 D1): 'asap' the first layer, 'alap' just before its nearest effect (a chain of such entities too; root, injection and start entities stay
   *  on the first layer). Default: 'alap' when `tree` is 'prt', 'frt', 'tt' or 'nbr'; for 'crt' (ADR 0070 D1) only the preconditions and the chains that
   *  start from them alone move (every other node keeps its asap layer; a CRT with no precondition is as it was); else 'asap' (the picture as it was).
   *  A written 'alap' on a CRT moves every entry but a root / injection / start entity, as above. */
  layer?: 'asap' | 'alap';
  /** The current reality tree (the band causeTree() returned for tree: 'crt') this future reality tree answers: its `de` / `goal` entities name the `ude` they mirror (node `mirrors`), and `check`
   *  finds an unknown or doubled one and a `ude` nothing answers (`toc-mirror`). Only its ids are kept; its text is not read as part of this figure. */
  mirrors?: CauseBand;
  /** What `mirrors` leaves in the band: the ids of the current reality tree and of its undesirable effects. Set by causeTree(), not by the author. */
  mirrorOf?: {ids: string[]; udes: string[]};
  /** With coreDriver: write how many undesirable effects each starting entity reaches under it (default true). */
  counts?: boolean;
  /** The wording of that line: `{n}` is the number reached, `{total}` the number of `ude` entities (default `{n}/{total} 件に届く`). */
  coreDriverLabel?: string;
  /** The word in the badge of a core driver (default 中核; 'Core' for English). Up to about 5 letters fit. */
  coreBadge?: string;
  /** Where a return (an arrow back to an earlier layer) that skips two layers or more runs: 'inline' (through the figure, over dummies) or 'outer' (in a lane
   *  outside the figure, 14px apart, the longest outermost). Default: the arrows written `back: true` run outside, the others inline; `pdpc` runs all of them outside
   *  (falling back to inline when that does not fit the width). Written explicitly, 'outer' that does not fit is an error. */
  returns?: 'inline' | 'outer';
  /** Lay the figure out with the plain coordinates only (default true: a straightened layout is used when it has strictly fewer crossings, then bends). `false` keeps the older picture. */
  straighten?: boolean;
  /** Cut a layer that is wider than the figure into rows, one above the other, and keep the direction (ADR 0010 D7). Only a figure that does not fit is changed.
   *  Default: tried last when `dir` is left out or 'auto' (after narrowing the nodes); `true` also when `dir` is written; `false` never. Only for 'up' and 'down'. */
  fold?: boolean;
  id?: string;
}
export interface CauseBand extends Omit<CauseOpts, 'focus'> {
  /** Set by `focus`: the focused items' ids. The arrows that touch one are drawn in the accent colour, the others muted. */
  focused?: string[];
  /** What a band's maker (`pdpc()`) wants when `returns` is not written; like an explicit 'outer', but it falls back to inline when the lanes do not fit. */
  returnsDefault?: 'outer';
  type: 'cause';
  nodes: CauseNode[];
  links: CauseLink[];
  /** The direction when `dir` is left out, if not 'up' (pdpc and relationDiagram run 'down'): they may also turn to 'right' to fit. Set by the DSL, not by the author. */
  base?: 'down';
  /** `dir` was left out and the DSL wrote `base` into it: it counts as left out (may change), not as written. */
  dirLeftOut?: true;
  /** The findings of a cause-analysis tree (whyWhyTree), worked out when it was built. Read by the checks only; never drawn. */
  rca?: RcaInfo;
  /** Layers count from the effect (ADR 0026 D3): every entity, root causes too, sits one layer from its nearest effect, so "why n" is the same layer in every branch. Set by whyWhyTree(), not by the author. */
  layerFrom?: 'effect';
  /** Entities that are not anchors (no connect() / spotlight / reveal can name them, and two figures may use the same ids). Set by whyWhyTree() for the entities it named itself, not by the author. */
  unanchored?: readonly string[];
  /** Which maker built this band, when it is not causeTree() (ADR 0070 D2): pdpc(), relationDiagram() or whyWhyTree(). Set by the DSL, not by the author; carried to `LaidOutCause.origin`. */
  origin?: CauseOrigin;
}
/** The makers of a cause band other than causeTree() (ADR 0070 D2). */
export type CauseOrigin = 'pdpc' | 'relation' | 'whywhy';
/** An answer to "なぜ?" in whyWhyTree(): what explains the node above it. `trueCause: true` marks the root cause; `measure` is what is done about it. */
export interface WhyNode {id?: string; why: string; because?: readonly WhyNode[]; trueCause?: true; measure?: string}
/** A threat or a consequence of a bow-tie, with the barriers between it and the top event, in the order the flow meets them. */
export interface BowtieSide {label: string; barriers?: readonly string[]}
export interface BowtieInput {
  /** What is controlled whose loss the top event is (drawn above the top event). */
  hazard?: string;
  /** The top event: the loss of control. (The band keeps it as `event`: a band with an id has the handle `.top`.) */
  top: string;
  /** Left of the top event: each with its preventive barriers, in the order the threat meets them. */
  threats: readonly BowtieSide[];
  /** Right of the top event: each with its mitigating barriers. */
  consequences: readonly BowtieSide[];
}
export interface BowtieOpts extends RevealOpts, ScopeOpts {
  /** The widest a box grows (default 200). Left out, it is narrowed (to 110) when the figure is wider than the diagram (a warning); 'auto' does the same as a note; a number is never narrowed. */
  maxNodeW?: number | 'auto';
  id?: string;
}
export interface BowtieBand extends BowtieOpts {
  type: 'bowtie';
  hazard?: string;
  event: string;
  threats: readonly BowtieSide[];
  consequences: readonly BowtieSide[];
}
export type BowtieRole = 'hazard' | 'threat' | 'barrier' | 'event' | 'consequence';
export interface LaidOutBowtie extends Rect, Dimmed {
  type: 'bowtie';
  id?: string;
  reveal?: number;
  until?: number;
  fitApplied?: FitApplied[];
  nodes: (Rect & {role: BowtieRole; /** ADR 0054: the knot's part (the hazard's box) */ part?: string})[];
  /** The flow, left to right: a line, with an arrowhead where `arrow` says. */
  edges: {points: {x: number; y: number}[]; arrow: boolean; /** ADR 0054: the knot's part (its stems) */ part?: string}[];
  /** The knot above the top event's box. */
  knot: {cx: number; cy: number; r: number; /** ADR 0054 */ part?: string};
  texts: TreeNodeText[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
export type CloudBox = string | {
  text: string; id?: string; tone?: BoxTone;
  /** ADR 0087: true draws the frame dashed, false solid (default: the tone's own: danger and removed are dashed). Same as box({dashed}). */
  dashed?: boolean;
  /** ADR 0087: tags in a row at the top of the box (at most 2, each at most 4 characters). */
  tags?: readonly ItemTag[];
};
/** The arrow an assumption sits on: ab = B to A, ac = C to A, bd = D to B, cd = D' to C, dd = the conflict between D and D'. */
export type CloudArrow = 'ab' | 'ac' | 'bd' | 'cd' | 'dd';
export interface CloudAssumption {
  on: CloudArrow;
  text: string;
  /** A change that makes the assumption false (drawn under it, in the accent colour). */
  injection?: string;
  /** ADR 0087: 'muted' draws the number, the text, the injection line and the number on the arrow in grey (default 'plain'). */
  tone?: 'plain' | 'muted';
  /** ADR 0087: up to 2 tags of up to 4 characters, in a column between the number and the text. */
  tags?: readonly ItemTag[];
}
export interface CloudOpts extends RevealOpts, ScopeOpts {
  assumptions?: CloudAssumption[];
  /** A word on the conflict arrow (default none). */
  conflictLabel?: string;
  /** What joins a box's letter to its text (default '：', a full-width colon; ': ' for English). */
  separator?: string;
  maxNodeW?: number;
  id?: string;
}
export interface CloudBand extends CloudOpts {
  type: 'cloud';
  a: CloudBox; b: CloudBox; c: CloudBox; d: CloudBox; d2: CloudBox;
}
export interface ClassItem {
  id: string;
  /** Shown name (default: the id). */
  name?: string;
  /** «interface», «enum» ... above the name. */
  stereotype?: string;
  /** Shorthand for the stereotype «abstract». */
  abstract?: boolean;
  /** One line each: '- id: number'. */
  attrs?: string[];
  methods?: string[];
  /** 'solid' / 'solid-danger' fill the class (white text). */
  tone?: EmphasisTone;
}
export type RelationKind = 'assoc' | 'arrow' | 'inherit' | 'implement' | 'compose' | 'aggregate' | 'depend';
export interface ClassRelation {
  from: string;
  to: string;
  /** 'assoc' a plain line (default) | 'arrow' directed association | 'inherit' from child to parent (hollow triangle at the parent) |
   *  'implement' dashed, triangle at the interface | 'compose' / 'aggregate' diamond (filled / hollow) on `from`, the whole | 'depend' dashed open arrow. */
  kind?: RelationKind;
  label?: string;
  /** Multiplicity near each end ('1', '0..*'). */
  fromMult?: string;
  toMult?: string;
}
export interface ClassesOpts extends RevealOpts, ScopeOpts, FocusOpts {
  /** 'down' (default): parents on top. 'right': left to right.
   *  'auto' (and leaving it out) lets the layout turn to the other direction when the figure is wider than the diagram (a warning when left out,
   *  a note for 'auto'). Writing a direction fixes it: a figure that does not fit is an error that lists what was tried. */
  dir?: 'down' | 'right' | 'auto';
  /** Lay the figure out with the plain coordinates only (default true: a straightened layout is used when it has strictly fewer crossings, then bends). `false` keeps the older picture. */
  straighten?: boolean;
  id?: string;
}
export interface ClassesBand extends Omit<ClassesOpts, 'focus'> {
  /** Set by `focus`: the focused items' ids. The arrows that touch one are drawn in the accent colour, the others muted. */
  focused?: string[];
  type: 'classes';
  classes: ClassItem[];
  relations: ClassRelation[];
}
/** The kind of a bpmn node: the swimlane step kinds (ADR 0086: `bpmn()` builds a `cols: 'auto'` swimlane figure). */
export type BpmnNodeKind = SwimlaneStepKind;
export interface BpmnLane {id: string; label: string; tone?: BoxTone}
export interface BpmnNode {
  id: string;
  lane: string;
  /** Internal (a swimlane step's owner, ADR 0096 D4): the node's tone is its owner's; legend: 'auto' lists the owner. */
  by?: string;
  /** A task needs one; an event or gateway may have one (drawn under the shape). */
  label?: string;
  /** A task's second, muted line. */
  sub?: string;
  /** 'task' (default) | 'start' / 'end' event | 'xor' exclusive, 'and' parallel, 'or' inclusive gateway. */
  kind?: BpmnNodeKind;
  /** 'solid' / 'solid-danger' fill the node (white text). */
  tone?: EmphasisTone;
  /** A task only: an installed SVG icon (see `icon`) above the label, 20px (on a canvas, scaled with the text), in the node's text tone (or `iconTone`). The label carries the meaning, so the icon is `aria-hidden`. */
  icon?: IconName;
  iconTone?: TextTone;
  /** Internal: the installed path of `icon`, resolved by bpmn(). */
  iconGlyph?: IconGlyph;
}
export interface BpmnFlow {
  from: string;
  to: string;
  /** A condition on a flow out of a gateway ('承認'). */
  label?: string;
  /** 'dashed': a message flow between lanes (default: a sequence flow, solid). */
  line?: 'solid' | 'dashed';
  /** Internal (swimlane() flows' `approval`, ADR 0096 D4): the approval chip on the flow in place of its label. */
  approval?: ApprovalChip;
}
export interface BpmnOpts extends RevealOpts, ScopeOpts, FocusOpts {
  id?: string;
  /** 'shrink': when the figure is wider than the diagram, narrow the lane-name column, the column gaps and the task boxes step by step until it fits (default: throw). */
  fit?: 'shrink';
  /** 'v': the lanes are columns and the flow runs down (default 'h': the lanes are rows and the flow runs right). A vertical figure takes its column width from the lanes, so it has no `fit`. ADR 0042 */
  dir?: 'h' | 'v';
}
/** Kept for the placed-definition slot and readers of laid-out figures; the DSL no longer builds it (`bpmn()` builds a `SwimlaneAutoBand`, and raw `{type: 'bpmn'}` data no longer draws). */
export interface BpmnBand extends Omit<BpmnOpts, 'focus'> {
  /** Set by `focus`: the focused items' ids. The arrows that touch one are drawn in the accent colour, the others muted. */
  focused?: string[];
  type: 'bpmn';
  lanes: BpmnLane[];
  nodes: BpmnNode[];
  flows: BpmnFlow[];
}
/** One thing the layout changed on its own to make a figure fit its width (ADR 0010); the `auto-fit-applied` rule reads it. */
export interface FitApplied {
  /** What changed: the direction, the node width, or a layer folded into rows. */
  what: 'dir' | 'maxNodeW' | 'fold';
  from: string | number;
  to: string | number;
  /** The figure's width before and after, in px. */
  wasW?: number;
  nowW?: number;
  /** How the author asked for it: `dir` left out (a warning) or `dir: 'auto'` (a note), or the change was asked for (`fold: true`). */
  mode: 'omitted' | 'auto' | 'written';
}
export interface TreeNodeText extends Dimmed {text: string; x: number; y: number; size: number; bold: boolean; muted: boolean; /** ADR 0054: the part it is grouped in */ part?: string}
export interface LaidOutTree extends Rect, Dimmed {
  type: 'tree';
  /** A mindmap(): it has no `dir`, so the auto-fit finding names maxNodeW only. */
  mindmap?: boolean | undefined;
  /** What the layout changed on its own to fit the width (none: the figure is as written). */
  fitApplied?: FitApplied[];
  id?: string;
  reveal?: number;
  until?: number;
  nodes: (Rect & {tone: EmphasisTone; id?: string; /** ADR 0034 */ dataNode?: string; /** A band node: the tree draws no box or text for it; the band is laid out in its rectangle. */ band?: true; /** ADR 0054: the index of its parent (none for the root) */ parent?: number; /** ADR 0081: the tags in the node's top row (not in `texts`) */ tags?: LaidOutTreeTag[]})[];
  /** Parent to child, each a polyline (centre line of the box edge to the child's box edge); `curve` draws it as a smooth S, `bold` as a spine. */
  edges: {points: {x: number; y: number}[]; curve?: 'x' | 'y'; bold?: boolean; /** ADR 0054: the indexes (into `nodes`) of its parent and child; the same for a node's own line (a bone, a brace's stub) */ from?: number; to?: number; /** A line to a lit node of a `focus` tree: drawn in the accent colour. */ lit?: true; /** The index (in treeItems order) of the child this line leads to; only in a tree that has a `from`. */ child?: number; /** ADR 0081: what the item's own last segment looks like, when it is not the plain muted solid line. */ style?: {tone: TagTone; line: 'solid' | 'dashed' | 'dotted'}; /** ADR 0081: what the segments shared with the siblings look like, when it differs from `style` (none: the same as `style`). */ trunk?: {tone: TagTone; line: 'solid' | 'dashed' | 'dotted'}; /** A funnel line comes with the later of its child band and its parent band. */ reveal?: number; until?: number}[];
  /** brace maps: a `{` over the children of one parent. */
  braces?: {x: number; y1: number; y2: number; ymid: number; tipX: number; side: 'right' | 'left'; /** ADR 0054: the index of the parent it gathers the children of */ of?: number}[];
  texts: TreeNodeText[];
  /** Nodes with an id: what connect() can reach. */
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
export interface LaidOutStates extends Rect, Dimmed {
  type: 'states';
  /** A flowchart(): its messages say flowchart / node / arrow. */
  flavor?: 'flowchart';
  /** A decisionLadder(): its messages say decisionLadder(). */
  arrange?: 'ladder';
  /** `density: 'compact'` was asked for, but the compact figure had more wrong in it, so this band is drawn at the normal gaps (ADR 0036 D6). */
  densityRestored?: boolean;
  /** What the layout changed on its own to fit the width (none: the figure is as written). */
  fitApplied?: FitApplied[];
  id?: string;
  reveal?: number;
  until?: number;
  nodes: (Rect & {tone: EmphasisTone; final?: boolean; circle?: boolean; shape?: 'diamond' | 'pill'})[];
  /** decisionLadder(), a figure too tall for a slide: the band width that draws it at least 3 % larger on a slide's figure room, with the heights and the gain (what `ladder-height-bound` names). */
  /** The number of layouts the width search for `betterW` made (a cost check). */
  searched?: number;
  betterW?: {w: number; fromH: number; toH: number; gain: number};
  /** decisionLadder(): the diagram's margins around the band that `ladder-height-bound` adds (left + right 2 * padX, top + bottom 2 * padY, ADR 0121 D2). Absent = 40 each. */
  margins?: {x: number; y: number};
  /** The step badges of a numbered decisionLadder(): the circle's centre and radius, the number and its size (as box({step}) draws it). */
  badges?: {cx: number; cy: number; r: number; size: number; label: string}[];
  initial?: {x: number; y: number; r: number};
  /** Orthogonal polylines from the tail state's box edge to the head's; the arrowhead is at the last point. */
  edges: {from: string; to: string; points: {x: number; y: number}[]; line: 'solid' | 'dashed' | 'dotted'; tone?: 'danger' | 'accent' | 'muted'; strong?: boolean; /** ADR 0123: an arrow in an outer lane of a band with `route: 'outer'` (its label must stay inside the band) */ outer?: true}[];
  /** ADR 0123 D5: a tangled state diagram that `route: 'outer'` on these transitions untangles (measured: crossings + runs on one line, now and after). Not drawn. */
  outerHint?: {crossings: number; runs: number; after: {crossings: number; runs: number}; edges: {index: number; from: string; to: string}[]};
  texts: TreeNodeText[];
  /** The icons of the states that have one (24px, above the label); `node` indexes `nodes`. */
  icons: {node: number; name: string; glyph: IconGlyph; x: number; y: number; size: number}[];
  /** Transition labels: a white chip (x, y, w, h) with its text baseline at (tx, ty), in `size` px. */
  labels: (Rect & {text: string; tx: number; ty: number; size: number; /** index of its arrow in `edges` */ edge: number; /** an approval chip drawn here in place of the white chip (ADR 0096 D4) */ approval?: ApprovalChip})[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
export interface LaidOutCause extends Rect, Dimmed {
  /** From the band's `coreBadge`. */
  coreBadge?: string;
  /** From the band's `focused`: the arrows that touch one of these items are lit (accent), the others muted. */
  focused?: string[];
  type: 'cause';
  /** `density: 'compact'` was asked for, but the compact figure had more wrong in it, so this band is drawn at the normal gaps (ADR 0036 D6). */
  densityRestored?: boolean;
  /** ADR 0070 D7 (U5): the canvas asked for scaled lines, but the figure fits only with the old ones, so this band is drawn with them (the `cause-line-scale-dropped` finding). */
  lineScaleDropped?: true;
  /** The ids no author name answers to (whyWhyTree's own): in `anchors`, but not in the registry or a spotlight scope. */
  unanchored?: readonly string[];
  /** What the layout changed on its own to fit the width (none: the figure is as written). */
  fitApplied?: FitApplied[];
  /** Which maker built the band, when it is not causeTree() (ADR 0070 D2); absent for a cause tree. The checks that only a cause tree gets (`edge-parallel`) read it. */
  origin?: CauseOrigin;
  /** A negative branch tree (`tree: 'nbr'`): whether its layers run top-bottom (false: left-right, `dir: 'right'`). Read by the crossing hint (ADR 0037). */
  nbr?: {vertical: boolean};
  id?: string;
  reveal?: number;
  until?: number;
  nodes: (Rect & {tone: EmphasisTone; /** ADR 0034: the name `data-node` carries on the frame */ dataNode?: string; double?: boolean; /** the core driver: a thick frame and a badge */ core?: boolean; /** an obstacle is a hexagon, as in a prerequisite tree */ hex?: boolean; /** a dashed frame (a trim) */ dashed?: boolean})[];
  /** Orthogonal polylines from the cause's box edge to the effect's; the arrowhead is at the last point. */
  edges: {from: string; to: string; points: {x: number; y: number}[]; line: 'solid' | 'dashed' | 'dotted'; /** a declared return (`back: true`): drawn bold */ back?: true; /** runs in a lane outside the figure (a return that skips two layers or more, see `returns`) */ outer?: true; /** only a cutting arrow has it */ kind?: 'blocks'; /** a return the layout turned around (`back`, an outer lane, or a cycle it cut), only with `hop` */ reversed?: true}[];
  /** Only with `hop` (ADR 0028): where a return crosses another line, by index into `edges`; `skipped` says why that one gets no hop. */
  crossings?: {over: number; under: number; x: number; y: number; side: {x: number; y: number}; skipped?: string}[];
  /** The arc across the arrows of an AND: a quadratic curve p0 - c - p1. */
  ands: {to: string; /** the causes it joins */ from: string[]; p0: {x: number; y: number}; c: {x: number; y: number}; p1: {x: number; y: number}}[];
  /** Effects whose AND arrows could not be joined by an arc (they do not arrive on one side of the effect). */
  loose: string[];
  texts: TreeNodeText[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
export interface LaidOutCloud extends Rect, Dimmed {
  type: 'cloud';
  id?: string;
  reveal?: number;
  until?: number;
  /** key: a b c d d2 */
  nodes: (Rect & {key: string; tone: BoxTone; id?: string; /** ADR 0087 */ dashed?: boolean; /** ADR 0087: the tags in the box's top row (not in `texts`) */ tags?: LaidOutTreeTag[]})[];
  /** Arrows of the needs (head at the last point) and, for 'dd', the double-headed conflict zigzag. */
  edges: {arrow: CloudArrow; points: {x: number; y: number}[]}[];
  /** The assumption numbers on an arrow: a white chip, text baseline at (tx, ty). */
  chips: (Rect & {text: string; tx: number; ty: number; size: number; arrow: CloudArrow; conflict?: boolean; /** ADR 0087: the numbers drawn in grey */ muted?: number[]})[];
  texts: (TreeNodeText & {anchor?: 'start' | 'middle' | 'end'; tone?: 'accent' | 'danger' | 'muted'})[];
  /** ADR 0087: the tags of the assumptions that have some (the list's column; not in `texts`) */
  listTags?: {tone: 'plain' | 'muted'; tags: LaidOutTreeTag[]}[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
export interface LaidOutClasses extends Rect, Dimmed {
  /** From the band's `focused`: the arrows that touch one of these items are lit (accent), the others muted. */
  focused?: string[];
  type: 'classes';
  /** What the layout changed on its own to fit the width (none: the figure is as written). */
  fitApplied?: FitApplied[];
  id?: string;
  reveal?: number;
  until?: number;
  /** `dividers`: the y of the lines between name / attributes / methods. */
  nodes: (Rect & {tone: EmphasisTone; dividers: number[]})[];
  /** Orthogonal polylines from `from`'s box to `to`'s (the end marks come from `kind`: at the end for inherit / implement / arrow / depend, at the start for compose / aggregate). */
  edges: {from: string; to: string; kind: RelationKind; line: 'solid' | 'dashed'; points: {x: number; y: number}[]}[];
  texts: GanttText[];
  /** Relation labels and multiplicities: a white chip with its text baseline at (tx, ty), in `size` px; `edge` is the index of its relation in `edges`. */
  labels: (Rect & {text: string; tx: number; ty: number; size: number; edge: number; /** an approval chip drawn here in place of the white chip (ADR 0096 D4) */ approval?: ApprovalChip})[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
export interface LaidOutBpmn extends Rect, Dimmed {
  /** From the band's `focused`: the arrows that touch one of these items are lit (accent), the others muted. */
  focused?: string[];
  type: 'bpmn';
  /** ADR 0089: one event / gateway placed in the cell of a swimlane with explicit columns (the problems then say "swimlane:" and name the columns, not the figure). */
  cell?: true;
  /** With `fit: 'shrink'`: the tasks whose label broke into lines of 2.5 characters or fewer on average (the shrink-narrow-text rule reads it). */
  narrow?: string[];
  id?: string;
  reveal?: number;
  until?: number;
  /** `labelW`: the lane-name column of a horizontal figure; `labelH`: the lane-name header of a vertical one (then `labelW` is 0). */
  lanes: (Rect & {labelW: number; labelH?: number; tone: BoxTone; /** ADR 0054: the lane's part (its band, header and name) */ part?: string})[];
  /** 'v' for a vertical figure (ADR 0042). */
  dir?: 'v';
  /** The shape of each node (a circle, a diamond or a rounded rectangle). */
  nodes: (Rect & {kind: BpmnNodeKind; tone: EmphasisTone; /** ADR 0034 */ dataNode?: string; /** ADR 0054: the node's part (a gateway's diamond, mark and question; an event's circle and name) */ part?: string})[];
  /** The icons of the tasks that have one (20px, above the label); `node` indexes `nodes`. */
  icons: {node: number; name: string; glyph: IconGlyph; x: number; y: number; size: number; tone?: TextTone}[];
  edges: {from: string; to: string; line: 'solid' | 'dashed'; points: {x: number; y: number}[]}[];
  texts: GanttText[];
  /** Flow conditions: a white chip with its text baseline at (tx, ty), in `size` px; `edge` is the index of its flow in `edges`. */
  labels: (Rect & {text: string; tx: number; ty: number; size: number; edge: number; /** an approval chip drawn here in place of the white chip (ADR 0096 D4) */ approval?: ApprovalChip})[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}

/** What a fault tree event is (ADR 0025 D2): the output of a gate (a rectangle, the default), a basic event (a circle), one left undeveloped (a diamond), a house event (a house), or the condition of an inhibit gate (an ellipse). */
export type FtaKind = 'event' | 'basic' | 'undeveloped' | 'house' | 'condition';
export type FtaGate = 'and' | 'or' | 'vote' | 'inhibit';
export interface FtaEvent {
  /** Names the event: another place can repeat it with `{ref: id}`, and connect() / spotlight / reveal can reach it. */
  id?: string;
  /** The text of the event (not for a `{ref}`). */
  label?: string;
  /** A second, muted line. */
  sub?: string;
  kind?: FtaKind;
  /** The gate under the event (`kind: 'event'` needs one, with `children`). */
  gate?: FtaGate;
  children?: FtaEvent[];
  /** `vote`: the event happens when `k` of the inputs do (1 <= k <= number of inputs). */
  k?: number;
  /** `inhibit`: the condition event (one input in `children`, one condition here). */
  condition?: FtaEvent;
  /** The probability of a basic / undeveloped / condition event, 0 to 1. */
  p?: number;
  /** A house event: true = it always happens, false = it never does. */
  state?: boolean;
  /** Draw the event that has this `id` again (a basic, undeveloped, house or condition event only); no other field. */
  ref?: string;
}
export interface FtaOpts extends RevealOpts, ScopeOpts {
  /** The widest an event box grows (default 200). Left out, it is narrowed (to 110) when the tree is wider than the diagram (a warning);
   *  'auto' does the same as a note; a number is never narrowed (a tree that does not fit is an error). */
  maxNodeW?: number | 'auto';
  /** Mark the events that alone bring the top event about (the minimal cut sets of size 1) with a heavy outline and a badge. Throws when the tree has too many cut sets to find them. */
  cutSets?: boolean;
  /** Work out the probability of the top event from the `p` of the events (independent events; every basic event needs `p`) and write it under the tree. */
  quant?: boolean;
  /** The period `p` is over, written in the note (`quant` only): '1 年間'. */
  quantPeriod?: string;
  /** The words the tree writes by itself (default Japanese): see FtaWords. */
  words?: FtaWords;
  id?: string;
}
/** The words a fault tree writes by itself. `{p}`, `{n}` and `{period}` are filled in. */
export interface FtaWords {
  /** The badge under a basic event that alone causes the top event (default 単一故障点). */
  singlePoint?: string;
  /** The same badge under an undeveloped event (default 未展開・単独で頂上へ). */
  undevelopedAlone?: string;
  /** What a house event with `state` assumes, when it has no sub (default 常に発生すると仮定 / 発生しないと仮定). */
  houseTrue?: string;
  houseFalse?: string;
  /** The quant note: the period (default 期間: {period}。), the probability (default 頂上事象の確率 {p}), the upper bound used when too many basic events are shared, and what it assumes (default 。基本事象は互いに独立と仮定). */
  period?: string;
  topP?: string;
  topBound?: string;
  assumption?: string;
}
export interface FtaBand extends FtaOpts {
  type: 'fta';
  /** The top event, with the tree under it (not `top`: a band with an id has the handle `.top`). */
  root: FtaEvent;
}
export interface LaidOutFta extends Rect, Dimmed {
  type: 'fta';
  id?: string;
  reveal?: number;
  until?: number;
  fitApplied?: FitApplied[];
  /** The box of each event drawn (a `ref` draws its event again; only the first has `id`). */
  nodes: (Rect & {kind: FtaKind; id?: string; /** ADR 0054: the event it belongs to */ part?: string})[];
  /** The symbol under a basic / undeveloped / house / condition event. */
  marks: (Rect & {kind: FtaKind; single?: true; /** ADR 0054: the event it belongs to */ part?: string})[];
  /** The note under the tree (opts `quant`): the probability of the top event and what it assumes. */
  note?: string;
  /** The label under a single point of failure (opts `cutSets`). */
  badges: (Rect & {text: string; size: number; /** ADR 0054: the event it belongs to */ part?: string})[];
  gates: (Rect & {gate: FtaGate; label?: {text: string; size: number}; /** ADR 0054: the event it belongs to */ part?: string})[];
  /** Gate output to event, gate input to its children, inhibit gate to its condition. */
  edges: {points: {x: number; y: number}[]; /** ADR 0054: the event it belongs to */ part?: string}[];
  texts: TreeNodeText[];
  anchors: Anchor[];
  labelBoxes: (Rect & {label: string})[];
}
