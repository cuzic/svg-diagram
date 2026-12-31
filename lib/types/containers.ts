// Types: group / legend / spacer / raw, row / grid / connect.
import type {BoardLink} from '../board-link.ts';
import type {IconGlyph} from '../icon-store.ts';
import type {IconName} from '../icons.ts';
import type {Align, Arrow, DiagramStatus, ArrowWeight, Bend, Dimmed, EmphasisTone, LineStyle, PlainColorKey, Point, Rect, RevealOpts, Route, TextTone, Theme} from './core.ts';
import type {CauseRole} from './diagrams.ts';
import type {Band} from './index.ts';
import type {BoxBand, BoxTone, CaptionTitleIcon, LaidOutBox, RichSpans, RichText} from './text-bands.ts';
import type {Owner} from '../owners.ts';
import type {ApprovalChip, LaidOutApproval} from '../approval.ts';

/** A group frame's outline colour: one #rrggbb, or a light/dark pair (ADR 0088 D1). */
export type GroupStroke = string | {light: string; dark: string};
/** A named group frame (ADR 0088 D1): the icon, outline colour, tone, dash and title ink a style gives. */
export interface FrameStyle {
  icon?: IconName;
  stroke?: GroupStroke;
  tone?: BoxTone;
  dashed?: boolean;
  titleTone?: TextTone;
  header?: 'text' | 'band';
}
/** Named group frames, by name: diagram({frameStyles}) or .svg-diagram.json "frameStyles". */
export type FrameStyles = Record<string, FrameStyle>;
export interface GroupOpts extends RevealOpts {
  title?: RichText;
  titleTone?: TextTone;
  titleAlign?: Align;
  /** 'band' (ADR 0143): the title on a strip filled with the frame colour across the top, in white or the body colour, whichever reads better. Needs a title and a frame. Default 'text'. */
  header?: 'text' | 'band';
  /** An SVG pictogram left of the title's first line (title-sized square, 6px gap). Needs `title`. */
  icon?: IconName;
  /** The frame's outline colour (fill, width, dash and title ink stay the tone's). Registered in the diagram's colours, so the lint accepts it. */
  stroke?: GroupStroke;
  /** A named frame from diagram({frameStyles}) or .svg-diagram.json "frameStyles": its icon/stroke/tone/dashed/titleTone, with values written here winning. */
  frameStyle?: string;
  /** Default 'muted'. */
  tone?: BoxTone;
  /** Default true for tone 'plain'. */
  dashed?: boolean;
  /** Inner padding (default 16; 0 with `frame: false`). */
  pad?: number;
  /** Chip at the bottom-right corner inside the frame (see box({stamp})). */
  stamp?: string;
  /**
   * Where the content sits when a row() stretches the frame taller than it (ADR 0014): 'center' (default) puts the content
   * below the title in the middle of the room (the gaps between its parts grow by up to 16px first); 'top' keeps it at the top;
   * 'stretch' makes a single box fill the room. Under 16px of room nothing moves. No effect outside a row. With `frame: false` the default is 'top' (give `valign` to move the content).
   */
  valign?: 'top' | 'center' | 'stretch';
  /** false draws no frame (and takes no title): a plain container, so a table / plane / banner can sit in a row() without a doubled outline. */
  frame?: false;
  id?: string;
  /** Sizing when the group is a child of row(): the same fields as a box (flex / width for justify, span / col for cols). */
  flex?: number;
  width?: number;
  span?: number;
  col?: number;
}
export interface GroupBand {
  type: 'group';
  children: Band[];
  title?: string;
  /** Internal: see BoxBand. */
  spans?: RichSpans;
  titleTone?: TextTone;
  titleAlign?: Align;
  header?: 'text' | 'band';
  /** Internal: the tallest band of the row this group sits in (a row / areas() sets it on a copy, ADR 0143 D1). */
  bandH?: number;
  icon?: IconName;
  /** Internal: the installed path of `icon`, resolved by group(). */
  iconGlyph?: IconGlyph;
  /** The frame's outline colour as drawn in the light scheme (lower-case #rrggbb). */
  stroke?: string;
  /** What `stroke` becomes under appearance 'dark' (unset: it stays as is). */
  strokeDark?: string;
  /** The frameStyle name while unresolved (deleted once resolved, before layout). */
  frameStyle?: string;
  /** The frame tone. Left unset when frameStyle is written and no tone is (resolved before layout). */
  tone?: BoxTone;
  dashed?: boolean;
  pad?: number;
  frame?: false;
  stamp?: string;
  /** See GroupOpts. */
  valign?: 'top' | 'center' | 'stretch';
  id?: string;
  flex?: number;
  width?: number;
  span?: number;
  col?: number;
  reveal?: number;
  until?: number;
}
/** A row() whose children include groups: they sit side by side and their frames are stretched to the tallest one. */
export interface GroupRowBand {
  type: 'grouprow';
  id?: string;
  cols?: number;
  children: (BoxBand | GroupBand)[];
  gap: number;
  justify: RowJustify;
  itemWidth?: number;
  reveal?: number;
  until?: number;
}
/** A legend entry: a line sample ({line, arrow?}) or a tone swatch ({tone, dashed?}). */
export interface LegendItem {
  label: string;
  line?: LineStyle;
  arrow?: Arrow;
  /** A thick line sample; needs `line` (legend() fills in 'solid'). */
  weight?: ArrowWeight;
  tone?: EmphasisTone;
  dashed?: boolean;
  /** A cause-tree entity sample: the box of that role (colour, double outline, hexagon). legend: 'auto' writes these for a causeTree(). */
  role?: CauseRole;
  /** A cause-tree arrow sample: 'and' = arrows joined by an arc (together sufficient), 'back' = a declared return (bold), 'blocks' = a cutting arrow (dashed, ends in a bar). */
  edge?: 'and' | 'back' | 'blocks';
  /** A cause-tree mark sample: 'core' = the thick frame of the core driver. */
  mark?: 'core';
  /** A fault-tree event symbol sample (circle, diamond, house, ellipse). legend: 'auto' writes these for a faultTree(). */
  ftaEvent?: 'basic' | 'undeveloped' | 'house' | 'condition';
  /** A fault-tree gate symbol sample. */
  ftaGate?: 'and' | 'or' | 'vote' | 'inhibit';
  /** An owner's row (ADR 0096 D4): the id of the owner it stands for, drawn as a box of its `tone`. legend: 'auto' writes these. */
  owner?: string;
}
export interface LegendOpts {align?: 'left' | 'center'}
export interface LegendBand {
  type: 'legend';
  items: LegendItem[];
  align: 'left' | 'center';
}
export interface SpacerBand {type: 'spacer'; h: number}
/** blockArrow() (ADR 0150): a notched chevron pointing down, between two tiers of a stack. */
export interface BlockArrowOpts extends RevealOpts {
  /** Filled with this tone's frame colour, so it matches a tier of the same tone. Default 'muted'. */
  tone?: EmphasisTone;
  /** A multiple of 4, at least 48, at most the stack's content width. Default 1/4 of the content width, held to 96..240px and capped at the content width (only a written width that is too wide throws; a column under 48px throws). */
  width?: number;
  /** For the spotlight: an arrow between two lit tiers is dimmed unless its id is named too. */
  id?: string;
}
export interface BlockArrowBand extends BlockArrowOpts {type: 'blockArrow'}
export interface LaidOutBlockArrow extends Rect, Dimmed {type: 'blockArrow'; tone: EmphasisTone; points: readonly (readonly [number, number])[]; id?: string; reveal?: number; until?: number}
/** The strip with the status badge. Automatically prepended by diagram({status}). */
export interface StatusBand {type: 'status'; status: DiagramStatus; text: string}
/** What draw(ctx) of raw() receives. */
export interface RawContext extends Rect {
  day: Theme;
  /** Token colour: 'accent' | 'accent-soft' | a PlainColorKey (anything else falls back to 'text'). */
  color(tone: RawColorTone): string;
}
export type RawColorTone = 'accent' | 'accent-soft' | PlainColorKey;
export interface RawOpts {
  /** Height reserved for the fragment (default 0). */
  h?: number;
  /** Returns a raw SVG fragment string. */
  draw: (ctx: RawContext) => string;
}
export interface RawBand {
  type: 'raw';
  h: number;
  draw: (ctx: RawContext) => string;
  /** Read by layout.ts as an anchor id, but raw() does not currently forward one, so it is always undefined. */
  id?: string;
}
export type RowArrows = 'between' | 'none';
export type RowJustify = 'stretch' | 'center' | 'start';
/** A line back to an earlier step, under the boxes of a `steps()` / `row()` of boxes / horizontal `chevron()` (ADR 0029 D4). */
export interface LoopBack {
  /** The step the loop leaves and the one it returns to: 1-based numbers (a chevron's item id also works). `from` comes after `to`. */
  from: number | string;
  to: number | string;
  /** One line of text on the loop. */
  label?: string;
  /** The label in a bordered pill sitting on the line (default: beside it). */
  chip?: boolean;
  tone?: TextTone;
  /** Default 'solid'; 'dashed' for an exceptional path. */
  line?: 'solid' | 'dashed' | 'dotted';
}
export interface RowOpts {
  /** The arrows back to earlier boxes, drawn under the row (a row of boxes only). Several loops must nest (one span inside the other). */
  loopBack?: LoopBack | readonly LoopBack[];
  /** N: shared N-column grid (children take `span` columns, and `col` follows the previous child's span).
   *  [6, 6]: the same grid declared as one span per child (N = their sum; no `span` / `col` on the children). */
  cols?: number | number[];
  gap?: number;
  arrows?: RowArrows;
  justify?: RowJustify;
  /** Fixed width per child for justify 'center' | 'start' (default 160). */
  width?: number;
  /** Makes the row an anchor, and its columns ones: `r.col(5).top` (see RowHandle). */
  id?: string;
}
export interface RowBand {
  type: 'row';
  /** The owners whose tones colour its boxes (steps({owners}), ADR 0096 D4): legend: 'auto' lists them. */
  owners?: readonly Owner[];
  /** Approval chips on the arrows between its boxes (steps({approvals}), ADR 0096 D4): `after` is the 1-based box the arrow leaves. Only the gap with a chip widens to fit it. */
  approvals?: readonly (ApprovalChip & {after: number})[];
  loopBack?: LoopBack | readonly LoopBack[];
  id?: string;
  cols?: number;
  children: BoxBand[];
  gap: number;
  arrows: RowArrows;
  justify: RowJustify;
  itemWidth?: number;
}
export interface GridOpts {
  cols: number;
  gap?: number;
}
/** What makes a grid a canvas() (lib/canvas.ts): where each child sits, and how the template's columns and rows share the space. */
export interface CanvasLayout {
  template: string;
  /** One per child: the column / row it starts in and the columns / rows it spans. */
  place: TrackPlace[];
  colW: number[];
  rowW: number[];
  /** Least height / width of the canvas (only with fit 'aspect'). */
  aspect: number;
  /** 'content': every row is as tall as its regions need; 'aspect': the template's height / width is a floor. */
  fit: 'content' | 'aspect';
  /** The least height (px) the user asked for: more content than fits throws. */
  h?: number;
  title?: string;
  /** One per child: its tone (if any) is said in words by its pill, so it needs no legend entry. */
  worded: boolean[];
  /** One per child: it is meant to be filled, so it is at least CANVAS_MIN_ROW_H tall (a label cell and an optional region left empty are not). */
  floor: boolean[];
  /** Regions without content, and whether the author wanted every one filled (rule canvas-region-empty). */
  empty: string[];
  requireAll: boolean;
}
export interface GridBand {
  type: 'grid';
  children: BoxBand[];
  cols: number;
  gap: number;
  canvas?: CanvasLayout;
}
/** The cell an area covers in a track grid (0-based column / row, columns / rows spanned). */
export interface TrackPlace {col: number; row: number; cs: number; rs: number}
/** What canvasRowHeights reads of a track grid (a canvas() or an areas()): the column / row weights and where each cell sits. */
export type TrackGrid = Pick<CanvasLayout, 'colW' | 'rowW' | 'place'>;
export interface AreasOpts {
  /** Width ratio of each column (default: equal). One per column of the template. */
  cols?: number[];
  /** Gap between the columns (px, default 16, rounded up to a multiple of 4). */
  gap?: number;
  /** Gap between the rows (px, default `gap`, rounded up to a multiple of 4). */
  rowGap?: number;
  /** Makes the whole areas() an anchor (the boxes in it count as its end, as with row({id})). */
  id?: string;
}
/** areas(): cells placed by the named areas of a template (ADR 0069 D3). `children[i]` sits at `place[i]` and has the area's name as its id. */
export interface AreasBand {
  type: 'areas';
  id?: string;
  /** The content of every named area, in the order the names first appear in the template (row by row). */
  children: (BoxBand | GroupBand)[];
  /** One per child: its area's name (the child's id, except for a wrapped band that carries the name as its own id). */
  names: string[];
  /** One per child: the cell it covers. */
  place: TrackPlace[];
  colW: number[];
  /** One per template row; all 1 (a row is as tall as its content). */
  rowW: number[];
  gap: number;
  rowGap: number;
}
/**
 * connect({via}) (ADR 0069 D2): an end inside a framed group stops on that group's frame (the outermost framed group around it that does
 * not hold the other end), on the side its ref names, within the box's span. 'group': every end that sits in a framed group;
 * {from: 'group'} / {to: 'group'}: that end only (it must sit in one).
 */
export type ConnectVia = 'group' | {from?: 'group'; to?: 'group'};
export interface ConnectOpts extends RevealOpts {
  route?: Route;
  /** Stop an end on the frame of the group around it, not on its box (ADR 0069 D2): 'group', or {from: 'group'} / {to: 'group'}. Straight and elbow routes only. */
  via?: ConnectVia;
  /** loop-under: how far below the lower anchor the return path runs (default 32). loop-side: how far outside the two anchors' side (default 32). */
  dip?: number;
  bend?: Bend;
  /** Distance of an elbow's middle leg from the endpoint for bend 'start' | 'end'. */
  bendOffset?: number;
  arrow?: Arrow;
  line?: LineStyle;
  weight?: ArrowWeight;
  /** Label in a bordered pill sitting ON the line. */
  chip?: boolean;
  /** 0..1 along a straight/loop-under connector where the label sits (on a 4-point elbow, the share of the path length, ADR 0088 U5; on a 3-point L it only picks the diagonal spot, ADR 0089 D4-6). */
  labelAt?: number;
  tone?: TextTone;
  label?: string;
  /** Legacy: `marker: false` = arrow 'none'. */
  marker?: boolean;
  /** Legacy: `dashed: true` = line 'dashed'. */
  dashed?: boolean;
}
export interface ConnectBand {
  type: 'connect';
  /** @internal The board spec link and its template placement. */
  boardLink?: BoardLink;
  /** Set by swimlane() (ADR 0096 D4): the approval chip drawn in the place of the label's chip; the label holds APPROVAL_ROOM before the chip's text, the room of its icon. */
  approval?: ApprovalChip;
  /** Set by swimlane(): a way back under the boxes of a row (its number among the swimlane's ways back, from 1). Its depth and label place come from the swimlane's layout (resolveConnect throws without them), and it reserves no space of its own. */
  under?: number;
  /** Set by the loopBack pass: this is the arrow back of a row of steps, not an edge of a graph (graph-orphan-node / graph-disconnected leave it out). */
  loopBack?: true;
  /** Made by branch(): one of several arrows leaving the same point of the source, so levelling (layout-connect.ts) moves only the target end. */
  fan?: true;
  /** 'id', 'id:side' or 'id:side@t'. */
  from: string;
  to: string;
  route: Route;
  dip: number;
  bend: Bend;
  bendOffset?: number;
  arrow: Arrow;
  line: LineStyle;
  weight?: ArrowWeight;
  chip: boolean;
  labelAt: number;
  tone?: TextTone;
  label?: string;
  /** bracket() / callout(): an annotation connector (the path is a bracket under / over a span, or a leader line to a bubble). */
  annot?: {kind: 'bracket' | 'callout'; side: 'below' | 'above' | 'left' | 'right'};
  reveal?: number;
  until?: number;
  /** Internal (versus()): the end on a top / bottom side takes the start's x (kept inside that side), so the line drops plumb. */
  plumb?: boolean;
  /** See ConnectOpts.via. A connect with it is always resolved after every band is placed (the frames are read off the laid-out groups). */
  via?: ConnectVia;
  /** What the author wrote (or diagram({connectDefaults}) set): route and labelAt survive cloning (unlike GIVEN), so later passes can tell written from defaulted. Set by connectBand() for connect()/branch() (+defaults) only. */
  written?: {route?: true; labelAt?: true};
}
/** branch() target: connect() options plus the target ref. */
export interface BranchTarget extends ConnectOpts {to: string}
/** The frame of a group; its children are laid out as separate bands after it. */
export interface LaidOutGroup extends Rect, Dimmed {type: 'group'; tone: BoxTone; dashed?: boolean; frame?: false; /** group({valign}) as the author gave it (the layout checks leave the room under a 'top' group alone). */ valign?: 'top' | 'center' | 'stretch'; /** A column of a row laid out as equal columns (evenSplit). */ evenSplit?: true; /** group({stroke}): the frame's outline colour (the light #rrggbb; the dark side repaints it). */ stroke?: string; /** group({icon}) titles only: the icon's glyph and geometry (the same object the title caption carries for HTML fallback detection). Set by layoutGroup, drawn by renderGroup. */ titleIcon?: CaptionTitleIcon; stamp?: string; stampW?: number; stampLines?: string[]; stampH?: number; stampOver?: {width: number; avail: number; lines: number}; id?: string; reveal?: number; /** How many of the bands after it are its title and contents (ADR 0054 D5: the PowerPoint export groups them with the frame). */ span?: number; /** Its title's plain text, when it has one (the group's name in the PowerPoint export). */ title?: string; /** header: 'band' (ADR 0143 D1): the strip from the frame top, `h` tall, painted `fill` (a light colour; the dark side repaints it). */ band?: {y: number; h: number; fill: string}}
export interface LaidOutLegendItem extends LegendItem {textW: number; w: number; x: number; y: number; /** a `role` item's box, resolved by layout */ swatch?: {tone: EmphasisTone; double?: boolean; hex?: boolean; dashed?: boolean}}
export interface LaidOutLegend extends Rect {type: 'legend'; items: LaidOutLegendItem[]}
export interface RowArrow {x1: number; y1: number; x2: number; y2: number}
export interface LaidOutRow extends Rect, Dimmed {type: 'row'; id?: string; /** Laid out as equal columns (evenSplit): the layout checks take its grid rounding as its own. */ evenSplit?: true; children: LaidOutBox[]; arrows: RowArrow[]; /** The approval chips on its arrows (ADR 0096 D4), each centred on the arrow after box `after`. */ approvals?: (LaidOutApproval & {after: number})[]}
/** Grids have no `h` of their own (children carry the geometry). */
export interface LaidOutGrid extends Dimmed {type: 'grid'; x: number; y: number; w: number; children: LaidOutBox[]}
export interface LaidOutRaw extends RawBand, Rect {}
/** The strip across the top: the badge (`pill`, at the right end) and its text size. */
export interface LaidOutStatus extends StatusBand, Rect {pill: Rect; size: number}
/** A connect() once its endpoints are known. `from` / `to` are resolved points; the original refs live in fromLabel / toLabel. */
export interface LaidOutConnect extends Omit<ConnectBand, 'from' | 'to'> {
  dim?: boolean;
  from: Point;
  to: Point;
  fromId: string;
  toId: string;
  /** Set when an end is a row or a column of a row (row({id})): the boxes in this area (even partly) count as that end. */
  fromArea?: Rect;
  toArea?: Rect;
  /** Set when an end stops on a group's frame (connect({via}), ADR 0069 D2): that frame. The boxes in it count as that end for the
   *  bend: 'auto' obstacles and the overlap checks, but not for the graph rules (they read fromId / toId, the box's own id). */
  fromVia?: Rect;
  toVia?: Rect;
  /** The original 'id:side@t' strings (for error messages). */
  fromLabel: string;
  toLabel: string;
  /** The retouch pass (ADR 0088 D2) replaced this straight line with an elbow to route it around a group title. */
  autoRoute?: 'elbow';
  /** The polyline the connector follows (>= 2 points). */
  points: Point[];
  /** Thin rects covering the path's ink, for overlap checks. */
  pathSegments: Rect[];
  labelX?: number;
  labelY?: number;
  labelBox?: Rect;
  chipBox?: Rect;
}
