// Types: sequence, table and swimlane.
import type {IconGlyph} from '../icon-store.ts';
import type {Approval, ApprovalChip, LaidOutApproval} from '../approval.ts';
import type {IconName} from '../icons.ts';
import type {Align, Arrow, Bend, Dimmed, LineStyle, Rect, RevealOpts, RcaInfo, ScopeOpts, TextTone, FocusOpts} from './core.ts';
import type {BpmnFlow, BpmnNode} from './diagrams.ts';
import type {BoxBand, BoxOpts, BoxTone, CellText, LaidOutBox, Span} from './text-bands.ts';
import type {Owner} from '../owners.ts';

export interface SequenceActor {
  id: string; label: string; tone?: BoxTone;
  /** The owner (an id of `owners`) this participant is: its header takes the owner's tone unless it has its own (ADR 0096 D4). */
  by?: string;
  /** An installed SVG icon (see `icon`) above the label in the header, 20px (on a canvas, scaled with the text), in `iconTone` (default: the label's text colour). The label carries the meaning, so the icon is `aria-hidden`. */
  icon?: IconName;
  iconTone?: TextTone;
  /** Internal: the installed path of `icon`, resolved by sequence(). */
  iconGlyph?: IconGlyph;
}
/** A message between two participants. */
export interface SeqMessage {
  from: string;
  to: string;
  /** The message (it may be left out when `approval` says it). */
  label?: string;
  /** An approval chip ("a person checks here", ADR 0096 D4) on the arrow, in place of its label; its number goes before the chip's text. Not with `label`. */
  approval?: Approval;
  /** Internal: the checked approval chip (sequence() fills it in). */
  chip?: ApprovalChip;
  line?: LineStyle;
  arrow?: Arrow;
  tone?: TextTone;
  /** false: do not number this message. */
  number?: false;
  self?: never; note?: never; divider?: never;
}
/** A call to the same participant. */
export interface SeqSelf {
  self: string;
  label: string;
  line?: LineStyle;
  tone?: TextTone;
  number?: false;
  from?: never; to?: never; note?: never; divider?: never;
}
/** A note box over one or more participants. */
export interface SeqNote {
  note: string;
  over: string | string[];
  tone?: BoxTone;
  from?: never; to?: never; self?: never; divider?: never;
}
/** A phase separator across the whole width. */
export interface SeqDivider {
  divider: string;
  from?: never; to?: never; self?: never; note?: never;
}
export type SequenceStep = SeqMessage | SeqSelf | SeqNote | SeqDivider;
export interface SequenceOpts extends RevealOpts {
  /** false: do not auto-number messages. */
  numbered?: boolean;
  id?: string;
  /** Who the participants are (2 to 4, ADR 0096 D4): a participant names its owner with `by` and takes the owner's tone; legend: 'auto' lists them. */
  owners?: readonly Owner[];
}
export interface SequenceBand {
  type: 'sequence';
  /** The owners whose tones colour its participants (ADR 0096 D4): legend: 'auto' lists them. */
  owners?: readonly Owner[];
  actors: SequenceActor[];
  steps: SequenceStep[];
  numbered?: boolean;
  id?: string;
  reveal?: number;
  until?: number;
}
/** prepareSequence(): a step with its kind resolved, `text` = the (numbered) label, note.over always an array. */
export type PreparedStep =
  | (SeqMessage & {kind: 'msg'; text: string})
  | (SeqSelf & {kind: 'self'; text: string})
  | (Omit<SeqNote, 'over'> & {kind: 'note'; text: string; over: string[]})
  | (SeqDivider & {kind: 'divider'; text: string});
export interface PreparedSequence extends Omit<SequenceBand, 'steps'> {steps: PreparedStep[]}
export interface TableColumn {
  /** Header text. A table with no labelled column has no header row. */
  label?: string;
  flex?: number;
  mono?: boolean;
  bold?: boolean;
  align?: Align;
}
/** A status symbol that goes in front of a table cell's text: ok ○ | mid △ | ng × | best ◎ (the symbol carries the meaning, the tone only reinforces it). */
export type CellMark = 'ok' | 'mid' | 'ng' | 'best';
export interface TableCellSpec {
  text?: string; tone?: TextTone; bold?: boolean; mono?: boolean; align?: Align;
  /** Internal: the inline code of `text` (ADR 0138), set by table() from an array text; concatenates to `text`. */
  spans?: Span[];
  /** Vertical alignment in a fixed-height row. The default is center. */
  vAlign?: 'top' | 'center';
  /** Draws the symbol + a default tone before `text` (an explicit `tone` / `bold` wins); without `text` the cell is the symbol alone. */
  mark?: CellMark;
  /** An installed SVG icon (see `icon`) before the text, 18px, in the text's tone (or `iconTone`). Alone (no text) it is the cell's content: it gets `role="img"`. */
  icon?: IconName;
  iconTone?: TextTone;
  /** Internal: the installed path of `icon`, resolved by table(). */
  iconGlyph?: IconGlyph;
}
/** A status badge (ADR 0114): a short word in a small rounded box of a box tone, alone in its cell: `{badge: '承認済', tone: 'new'}`. */
export interface TableBadgeCell {
  badge: string;
  /** A box tone (default plain); the badge is drawn as a box of it (fill, outline, text colour). */
  tone?: BoxTone;
  align?: Align;
  /** Vertical alignment in a fixed-height row. The default is center. */
  vAlign?: 'top' | 'center';
}
export type TableCell = string | number | TableCellSpec | TableBadgeCell;
/** A cell as written: its text may hold em.code() parts (ADR 0138). */
export type TableCellSpecIn = Omit<TableCellSpec, 'text' | 'spans'> & {text?: CellText};
export type TableCellIn = string | number | TableCellSpecIn | TableBadgeCell;
/** A note across all the columns (ADR 0138): one line of muted text on a `code` ground, or the row's tone. */
export interface TableNoteRow {note: string; tone?: BoxTone; /** Internal: its inline code, set by table(). */ spans?: Span[]}
/** `h`: this row's fixed height (wins over `cellH`; text centred vertically; throws when a cell needs more). */
export type TableRow = readonly TableCell[] | {cells: readonly TableCell[]; tone?: BoxTone; h?: number} | TableNoteRow;
/** A row as written: cells (or `{note}`) whose text may hold em.code() parts. */
export type TableRowIn = readonly TableCellIn[] | {cells: readonly TableCellIn[]; tone?: BoxTone; h?: number} | {note: CellText; tone?: BoxTone};
export interface TableOpts extends RevealOpts {
  /** Accent bar on top (an ER entity name, a caption). */
  title?: string;
  /** false hides the column-label row. */
  header?: boolean;
  /** Narrows the table (centred). */
  width?: number;
  tone?: BoxTone;
  /** Fixed height of every row (header included), text centred vertically. Throws when a cell's text needs more. */
  cellH?: number;
  /** Fixed height of the header row (wins over `cellH`). */
  headerH?: number;
  /** Top and bottom padding of a row 4px instead of 8px (text stays 14px). `cellH` / `h` / `headerH` still win; the height a row needs is computed with the dense padding. */
  dense?: boolean;
  /** The left column is a row heading: its body cells are bold on a `soft` fill, with a heavy rule on their right (the top-left cell stays a header cell). Warns (`rowheader-tone-collides`) when a row's own tone also fills `soft`. */
  rowHeader?: boolean;
  id?: string;
}
export interface TableBand {
  type: 'table';
  columns: TableColumn[];
  rows: TableRow[];
  title?: string;
  header?: boolean;
  width?: number;
  tone?: BoxTone;
  cellH?: number;
  headerH?: number;
  dense?: boolean;
  rowHeader?: boolean;
  id?: string;
  reveal?: number;
  until?: number;
  /** Domain warnings attached by a semantic table constructor and reported by svg-diagram check. */
  semanticWarnings?: readonly string[];
  /** The findings of a cause-analysis table (isIsNot, whyWhyTable), worked out when it was built. Read by the checks only; never drawn. */
  rca?: RcaInfo;
  /** A small score curve drawn in the lower part of one body row (used by journeyMap's emotion lane). */
  rowCurve?: {row: number; values: readonly number[]; min: number; max: number};
}
/** cellOf(): a cell with column defaults applied. */
export interface ResolvedCell {text: string; spans?: Span[]; tone?: TextTone; bold: boolean; mono: boolean; align: Align; vAlign?: 'top' | 'center'; icon?: CellIcon; /** A badge cell (ADR 0114): `text` is the badge's word, drawn in the badge, not as lines. */ badge?: {tone: BoxTone}}
/** The icon of a table cell: what to draw and in which tone. */
export interface CellIcon {name: string; glyph: IconGlyph; tone?: TextTone}
export interface SwimlaneLane {
  id: string;
  label: string;
  tone?: BoxTone;
  /** `svg-diagram check` never suggests moving this lane. */
  fixed?: boolean;
}
/** What a step of a `cols: 'auto'` figure is: 'task' (default) | 'start' / 'end' event | 'xor' exclusive, 'and' parallel, 'or' inclusive gateway. */
export type SwimlaneStepKind = 'task' | 'start' | 'end' | 'xor' | 'and' | 'or';
/** Where the title of an event (below / above / left / right of the circle) or a gateway (a corner of the diamond) sits. */
type SwimlaneMarkLabel = 'below' | 'above' | 'left' | 'right' | 'above-right' | 'above-left' | 'below-right' | 'below-left';
/** A step: any box() field, plus the lane it sits in. Columns are time; `row` stacks overlapping work of one lane. */
export interface SwimlaneStep extends Omit<BoxOpts, 'fit'> {
  lane: string;
  /** The owner (an id of `owners`) who does this step: it takes the owner's tone unless it has its own (ADR 0096 D4). */
  by?: string;
  row?: number;
  /** 'task' (default) draws the step as a box. A start / end event or a gateway (any other kind) is drawn as a circle / diamond in its cell, on explicit columns too (ADR 0089); it takes `id` / `lane` / `kind` / `title` / `col` / `row` / `tone` / `reveal` / `until` only. */
  kind?: SwimlaneStepKind;
}
export interface SwimlaneFlow {
  /** Step id, or 'id:side[@t]'. */
  from: string;
  to: string;
  label?: string;
  chip?: boolean;
  line?: LineStyle;
  arrow?: Arrow;
  bend?: Bend;
  bendOffset?: number;
  labelAt?: number;
  tone?: TextTone;
  /** An approval chip ("a person checks here", ADR 0096 D4) on the flow, in place of its label. Not with `label` or `chip`. */
  approval?: Approval;
}
/** A heavy dashed line across the boundary after lane `after`, or between two lanes that must be next to each other (`between`: it throws when a lane was added or moved between them), optionally named in a chip on the label column (a service blueprint's line of interaction / visibility). */
export type SwimlaneBoundary = {label?: string} & ({after: string; between?: undefined} | {between: readonly [string, string]; after?: undefined});
/** Column group named across the top (a stage, a sprint). */
export interface SwimlanePhase {label: string; from: number; to: number}
export interface SwimlaneOpts extends RevealOpts, ScopeOpts, FocusOpts {
  flows?: SwimlaneFlow[];
  /** Who does the work (2 to 4, ADR 0096 D4): a step names its owner with `by` and takes the owner's tone; legend: 'auto' lists them. `focus` wins over an owner's tone. */
  owners?: readonly Owner[];
  phases?: SwimlanePhase[];
  /** Lines across lane boundaries. With `laneOrder` only `between` can be used (the lanes move). */
  boundaries?: SwimlaneBoundary[];
  /** Width of the lane-label column (default 128; on a `canvas` diagram 'fit'). 'fit': as wide as the longest lane name on one line, up to 30% of the width (never narrower than 128). */
  labelW?: number | 'fit';
  colGap?: number;
  /** 'shrink': when the columns come out narrower than ~112px, narrow the lane-label column and the column gaps (down to 88 / 12px) to give them room. Default: the sizes above, as given. */
  fit?: 'shrink';
  /** 'auto': put the lanes in the order that makes the hand-offs shortest (the sum of the distances between the lanes each of `flows` joins). A lane with `fixed: true` keeps its place; a tie keeps the order given. Default: the order given. Up to 8 lanes. */
  laneOrder?: 'auto';
  /** 'auto': the columns follow the flow (tasks, events and gateways joined by flows) instead of explicit time columns. Steps then take `id` / `lane` / `kind` / `title` / `body` / `icon` / `iconTone` / `tone` only, and flows stay in the band with `from` / `to` / `label` / `line` only. Without it the columns are explicit time. */
  cols?: 'auto';
  /** 'v' needs `cols: 'auto'`: the lanes are columns and the flow runs down (default 'h': the lanes are rows and the flow runs right). A vertical figure takes its column width from the lanes, so it has no `fit`. */
  dir?: 'h' | 'v';
  id?: string;
}
/** A step after swimlane() placed it in a column. */
export interface SwimlaneStepBand extends BoxBand {
  lane: string;
  /** ADR 0089: an event / gateway step on explicit columns (drawn as a circle / diamond in its cell, not as a box). */
  kind?: SwimlaneStepKind;
  /** ADR 0089: where an event / gateway's title goes, decided by swimlane() from the flows (default: an event's below, a gateway's above-right). */
  markLabel?: SwimlaneMarkLabel;
  row?: number;
  col: number;
  span: number;
}
export interface SwimlaneTimedBand {
  type: 'swimlane';
  /** The owners whose tones colour its steps (ADR 0096 D4): legend: 'auto' lists them. */
  owners?: readonly Owner[];
  arrange?: undefined;
  /** ADR 0089: the sides of an event / gateway ('id:side') that two or more arrows still share (set by swimlane(); the check warns). */
  sharedEnds?: string[];
  lanes: SwimlaneLane[];
  steps: SwimlaneStepBand[];
  /** Number of columns used. */
  cols: number;
  phases?: SwimlanePhase[];
  /** As placed by swimlane(): the lane each line sits below. */
  boundaries?: {after: string; label?: string}[];
  /** As placed by swimlane(): the flows that run back under the boxes of a row. The swimlane's layout works out the depth and the label place of each (`underFlows`; `underNeed`: the room (px) each such row needs below its boxes) and hands them to the connects that follow; the labels keep clear of the other flows (`otherFlows`). */
  /** Each way back under the boxes of one row (its connect band follows the swimlane): `group` is 'lane|row', `off` how far below the row's lowest box the line runs; `moveLabel`: the chip may slide along the line to clear other flows. */
  underFlows?: {from: string; to: string; label?: string; group: string; off: number; moveLabel: boolean}[];
  otherFlows?: {from: string; to: string; label?: string}[];
  underNeed?: {lane: string; row: number; need: number}[];
  labelW?: number | 'fit';
  colGap?: number;
  fit?: 'shrink';
  id?: string;
  reveal?: number;
  until?: number;
}
/** A node of a `cols: 'auto'` figure: the shape of a bpmn node, without a band `type`. */
export type SwimlaneAutoNode = BpmnNode;
/** A flow of a `cols: 'auto'` figure: from / to, an optional label, solid or dashed. */
export type SwimlaneAutoFlow = BpmnFlow;
/** A swimlane figure whose columns follow the flow (`cols: 'auto'`): the auto engine lays it out and the placed figure keeps the `bpmn` laid-out shape. It holds `nodes`, not `steps`, so the walkers that follow nested bands skip its content like a bpmn figure's. */
export interface SwimlaneAutoBand extends RevealOpts, ScopeOpts {
  type: 'swimlane';
  /** The owners whose tones colour its steps (ADR 0096 D4): legend: 'auto' lists them. */
  owners?: readonly Owner[];
  arrange: 'auto';
  lanes: SwimlaneLane[];
  nodes: SwimlaneAutoNode[];
  flows: SwimlaneAutoFlow[];
  focused?: string[];
  dir?: 'v';
  fit?: 'shrink';
  id?: string;
  /** Set when built through the deprecated `bpmn()` alias: the figure is described and counted like a bpmn figure. */
  via?: 'bpmn';
}
export type SwimlaneBand = SwimlaneTimedBand | SwimlaneAutoBand;
/** The swimlane frame (lane backgrounds, labels, phases); its steps follow as separate LaidOutStep bands. */
export interface LaidOutLane {
  y: number; h: number;
  labelLines: string[];
  labelTop: number;
  tone?: BoxTone;
  /** Tallest step of this lane. */
  maxStep: number;
  blockTop: number;
  /** Top of each row of steps, from `blockTop` (rows can have different gaps below them). */
  rowTops?: number[];
}
export interface LaidOutPhase {x: number; w: number; lines: string[]}
export interface LaidOutSwimlane extends Rect, Dimmed {
  /** How many of the bands after it are its steps (ADR 0054 D9.2: the PowerPoint export groups them with the lanes). */
  span?: number;
  type: 'swimlane';
  labelW: number;
  bodyX: number;
  phaseH: number;
  phases: LaidOutPhase[];
  lanes: LaidOutLane[];
  /** The lines across lane boundaries: y, and the chip's text (a line of the label column's width). */
  boundaries?: {y: number; label?: string}[];
  /** With `fit: 'shrink'`: the steps whose text broke into lines of 2.5 characters or fewer on average (the shrink-narrow-text rule reads it). */
  narrow?: string[];
  id?: string;
  reveal?: number;
  until?: number;
}
/** A swimlane step as laid out: a box that remembers its lane. */
export interface LaidOutStep extends LaidOutBox {lane: string; row?: number; col: number; span: number}
export interface LaidOutSeqHead extends Rect {
  id: string; tone?: BoxTone; lines: string[]; cx: number;
  /** Top of the label's first line, relative to the head's top (an icon above it, or the label centred in a head that is taller than its text). */
  textDy: number;
  icon?: {name: string; glyph: IconGlyph; x: number; y: number; size: number; tone?: TextTone};
}
export interface LaidOutSeqMsg {kind: 'msg'; x1: number; x2: number; y: number; lines: string[]; labelTop: number; lx: number; line: LineStyle; arrow: Arrow; tone?: TextTone; /** The approval chip over the arrow in place of the label (ADR 0096 D4); its label holds the number. */ approval?: LaidOutApproval}
export interface LaidOutSeqSelf {kind: 'self'; cx: number; y: number; loopH: number; lines: string[]; lx: number; side: 'left' | 'right'; labelTop: number; line: LineStyle; tone?: TextTone}
export interface LaidOutSeqNote extends Rect {kind: 'note'; lines: string[]; tone: BoxTone}
export interface LaidOutSeqDivider {kind: 'divider'; y: number; x1: number; x2: number; cx: number; chipW: number; text: string}
export type LaidOutSeqStep = LaidOutSeqMsg | LaidOutSeqSelf | LaidOutSeqNote | LaidOutSeqDivider;
export interface LaidOutSequence extends Rect {
  type: 'sequence';
  id?: string;
  reveal?: number;
  until?: number;
  heads: LaidOutSeqHead[];
  steps: LaidOutSeqStep[];
  lifeTop: number;
  lifeBottom: number;
  /** The participant names' and the steps' text sizes (what it was laid out with), for the slide-fit and canvas checks. */
  titleSize: number;
  size: number;
}
export interface LaidOutTableCell {text: string; tone?: TextTone; bold: boolean; mono: boolean; align: Align; vAlign?: 'top' | 'center'; lines: string[]; /** With inline code (ADR 0138): each line's pieces; a code piece's `x` is its glyphs' left edge from the line's start. */ lineSpans?: (Span & {x: number; w: number})[][]; /** The width of each line (with lineSpans). */ lineWs?: number[]; /** The code pieces sit on a `code` ground: only on the page's own fill (a plain body cell), where the ground shows and keeps the cell's text colour readable. */ codeGround?: true; x: number; w: number; top: number; icon?: CellIcon; /** A badge cell (ADR 0114): its rounded box and the baseline of its word. */ badge?: TableBadgeBox; /** With an icon and centred / right-aligned text: the first line's width (the icon goes just before it). */ lineW?: number}
/** Where a table cell's badge is drawn (ADR 0114). */
export interface TableBadgeBox extends Rect {
  tone: BoxTone; /** Its word, wrapped when the column is narrower than it; drawn at the cell's `top`, as a cell's text. */ lines: string[]; size: number;
  /** The cell's `top` (its lines' first baseline is `top + size`, rounded as drawn), and the highest the box's top may go (1px below the
   *  row's rule, its outline included): what `tableBadgeRect` places the drawn box from (ADR 0118 D4). */
  top: number; minY: number;
}
export interface LaidOutTableRow {y: number; h: number; cells: LaidOutTableCell[]; header?: boolean; tone?: BoxTone; /** A note row (ADR 0138): its one cell spans every column. */ note?: true}
export interface LaidOutTable extends Rect, Dimmed {
  type: 'table';
  id?: string;
  titleBar: {y: number; h: number; lines: string[]} | null;
  rows: LaidOutTableRow[];
  /** Left edge of every column. */
  colX: number[];
  colW: number[];
  tone?: BoxTone;
  /** The left column of the body rows is a row heading (see TableOpts.rowHeader). */
  rowHeader?: boolean;
  reveal?: number;
  until?: number;
  /** font-size of the cell text at layout time (the smallest text of the table; fit.ts counts it). */
  bodySize: number;
  /** Curve points and its neutral-score guide (the middle of the range, where the marks switch), wholly inside a reserved table row. */
  rowCurve?: {points: {x: number; y: number}[]; midY: number; top: number; bottom: number};
}
