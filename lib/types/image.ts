// Types: image.
import type {Anchor, Dimmed, EmphasisTone, LabelRole, Rect, RevealOpts, ScopeOpts} from './core.ts';
import type {Band} from './index.ts';

/** A position as fractions of the picture: [0, 0] is its top-left corner, [1, 1] its bottom-right. */
export type ImagePoint = readonly [x: number, y: number];
/** A region as fractions of the picture: [x, y, w, h]. */
export type ImageRect = readonly [x: number, y: number, w: number, h: number];
/** Where a mark's `label` (its number) sits: on the outline's top-left corner inside it (default), outside one of its sides, or 'auto' (of eight places outside the outline's corners that stay in the picture and clear of the other marks and the plates before it, the one that hides least of the picture's text; else inside). */
export type ImageBadge = 'inside' | 'auto' | 'outside-left' | 'outside-top' | 'outside-right' | 'outside-bottom';
/** Which side of its mark a note (or a zoom) goes to. 'auto' tries right, left, below, above and takes the nearest free place. */
export type ImageSide = 'auto' | 'right' | 'left' | 'below' | 'above';
/** A note on an opaque plate, tied to its mark by a leader line. Placed in free space of the picture (clear of every mark, plate and other note), or in a column beside it (`notes: 'right' | 'left'` on the picture). */
export interface ImageNote {
  text: string;
  /** Which side of the mark to try first (when it has no clear room, the others are tried too). Default 'auto'. A note with a side or `at`
   *  goes over the picture even when the picture's `notes` puts the others in a column. */
  side?: ImageSide;
  /** Put the note's top-left corner here instead (in the picture's units). The leader line still runs to the mark. */
  at?: ImagePoint;
  /** The plate's tone. Default 'solid' ('solid-danger' when the mark's tone is 'danger'). */
  tone?: EmphasisTone;
  /** The text size (a role). Default: the picture's `labelRole`. */
  role?: LabelRole;
  /** Wrap the text at this width in px. Default 240 (over the picture) or the column's width. */
  maxWidth?: number;
}
/** An outline round a region of the picture. Its `id` is a spotlight target and a connect() endpoint. */
export interface ImageMark {
  /** Unique across the diagram, like every anchor id. */
  id?: string;
  rect: ImageRect;
  /** The outline's colour (and the label plate's tone). Default 'accent'. */
  tone?: EmphasisTone;
  /** A word on a plate at the outline's top-left corner. With the picture's `numbers`: this text instead of the next number (it takes none),
   *  or `false` for no plate at all. */
  label?: string | false;
  /** The label's text size (a role: 'note' 14px, 'banner' 16px, 'stat' 34px). Default: the picture's `labelRole`. The plate grows with it. */
  role?: LabelRole;
  /** Where the label sits (default: the picture's `badge`, else 'inside'). */
  badge?: ImageBadge;
  /** A note tied to the outline by a leader line: a string, or {text, side, at, tone, role, maxWidth}. */
  note?: string | ImageNote;
  /** Never earlier than the picture's own reveal (the later of the two); `until` likewise never later than the picture's. */
  reveal?: number;
  until?: number;
}
/** A loupe: a region of the picture drawn enlarged in a framed window, tied to where it comes from by a leader line. */
export interface ImageZoom {
  /** A spotlight target and a connect() endpoint (the window). */
  id?: string;
  /** The region to enlarge (in the picture's units). */
  rect: ImageRect;
  /** How much larger than the picture draws it. Default 2. */
  scale?: number;
  side?: ImageSide;
  /** Put the window's top-left corner here instead (in the picture's units). */
  at?: ImagePoint;
  /** The frame's and the line's colour. Default 'accent'. */
  tone?: EmphasisTone;
  reveal?: number;
  until?: number;
}
/** A region covered on the picture: 'fill' paints it opaque, 'blur' blurs it, 'pixelate' turns it into coarse squares. Baked into the embedded picture when it is read (ADR 0129): the covered pixels are in no output. A file that cannot be baked (WebP) keeps them (warning `image-redact-embedded`). */
export interface ImageRedact {
  rect: ImageRect;
  /** Default 'fill'. */
  style?: 'fill' | 'blur' | 'pixelate';
  /** 'fill' only: the colour. Default 'muted' (grey). */
  tone?: EmphasisTone;
}
/** A click: a pointer and a ripple at a point of the picture ("press here"). */
export interface ImageClick {
  at: ImagePoint;
  /** Default 'danger'. */
  tone?: EmphasisTone;
  reveal?: number;
  until?: number;
}
/** A word on an opaque plate at a point of the picture. There is no way to put text on the bare picture: its pixels are not known to the contrast check. */
export interface ImageLabel {
  text: string;
  at: ImagePoint;
  /** Which end of the plate sits on `at`. Default 'start'. */
  anchor?: 'start' | 'middle' | 'end';
  /** The plate's tone (its fill, outline and text). Default 'plain' (white plate, dark text). */
  tone?: EmphasisTone;
  /** The text size (a role: 'note' 14px, 'banner' 16px, 'stat' 34px). Default: the picture's `labelRole`. The plate grows with it. */
  role?: LabelRole;
  reveal?: number;
  until?: number;
}
export interface ImageOpts extends RevealOpts, ScopeOpts {
  /** A spotlight target and a connect() endpoint (the whole picture). May not repeat a mark's id. */
  id?: string;
  /** What the picture shows, for readers who cannot see it (the SVG's <desc> and the <image>'s label). Required: pass `decorative: true` instead when it adds nothing. */
  alt?: string;
  decorative?: boolean;
  /** The picture's width in px (at most the content width; default: the content width). Its height follows the file's aspect ratio. Not together with `height`. */
  width?: number;
  /** The picture's height in px (the width follows the aspect ratio, and is capped at the content width). Not together with `width`. */
  height?: number;
  /** Where a picture narrower than the content sits. Default 'center'. */
  align?: 'left' | 'center' | 'right';
  /** The text size of every label plate that has no `role` of its own. Default 'note' (14px). */
  labelRole?: LabelRole;
  marks?: readonly ImageMark[];
  labels?: readonly ImageLabel[];
  /** Where each mark's label sits, unless the mark says (see ImageMark.badge). Default 'inside'. */
  badge?: ImageBadge;
  /** Number the marks: each mark without a `label` gets the next number, in the order written, from 1 (`true`) or from `start`
   *  (an integer >= 0, e.g. 5 for the figure of step 5); `false` numbers none (as when left out). A mark's own `label` text ('5-1', 'A') or `label: false` takes no number. */
  numbers?: boolean | {start: number};
  /** Where the marks' notes go: 'over' the picture (default: in free space next to their marks), or a column to its 'right' / 'left' (the picture narrows to make room). Zooms follow. */
  notes?: 'over' | 'right' | 'left';
  /** The column's width with notes: 'right' | 'left' (default: 30% of the content width, 160 to 280px). */
  notesWidth?: number;
  /** Show only this region of the file, [x, y, w, h] (in `units`: with 'px', pixels of the file). The whole file is still embedded. */
  crop?: ImageRect;
  /** What the numbers in `crop`, `marks[].rect`, `labels[].at`, notes' `at`, `zooms`, `redact` and `clicks` count: 'fraction' of the picture (default) or 'px' of the file (counted from its top-left corner, crop or not). */
  units?: 'fraction' | 'px';
  zooms?: readonly ImageZoom[];
  redact?: readonly ImageRedact[];
  clicks?: readonly ImageClick[];
  /** Regions of the picture that notes and zooms placed automatically keep off (in `units`), besides the marks. */
  avoid?: readonly ImageRect[];
  /** Draw the picture at this many px per pixel of the file (1: as on the screen). Not with width / height; a picture wider than the room is an error that says how much wider the diagram must be. */
  scale?: number;
  /** A mark (or redact) rect that reaches past the picture's edge is cut to the picture with a warning (image-mark-clamped), instead of an error. */
  clamp?: boolean;
  /** When given, the check warns (`image-text-small`) if the picture is drawn at less than this share of its pixels (drawn width / the file's or the crop's width, e.g. 0.8). */
  minScale?: number;
  /** The height of the text in the file, in its pixels (e.g. 15 for a screen shot at 100%, 30 at 200%). When given, the check warns (`image-text-small`) if the picture is drawn so small that this text comes out under 10px. */
  textPx?: number;
  /**
   * Parts laid over the picture, stacked from its top like the children of a group(): the picture is their backdrop. Their text must
   * be checkable: a box / banner is (opaque), a caption or a group title is bare text on the picture and fails the post-render lint.
   * connect() stays a top-level band; it may point at their ids. They must fit in the picture's height (verify says by how much they do not).
   */
  over?: Band | readonly Band[];
  /** Space between the picture's edge and `over` (default 16). */
  pad?: number;
}
export interface ImageBand {
  type: 'image';
  id?: string;
  /** What image() was given, as text: a path (relative: from the diagram source), a file: URL or a `data:` URI. */
  src: string;
  /** Set while the picture is not read yet (a file on disk is read when the diagram is drawn or checked, from its source folder: resolveImages()). */
  unresolved?: true;
  /** The file as a `data:` URI (empty until read). */
  href: string;
  naturalW: number;
  naturalH: number;
  bytes: number;
  alt: string;
  width?: number;
  height?: number;
  align?: 'left' | 'center' | 'right';
  labelRole?: LabelRole;
  marks?: ImageMark[];
  labels?: ImageLabel[];
  badge?: ImageBadge;
  notes?: 'over' | 'right' | 'left';
  notesWidth?: number;
  crop?: ImageRect;
  units?: 'fraction' | 'px';
  zooms?: ImageZoom[];
  redact?: ImageRedact[];
  clicks?: ImageClick[];
  avoid?: ImageRect[];
  minScale?: number;
  textPx?: number;
  scale?: number;
  clamp?: boolean;
  /** Set when the file was cut to `crop` when it was read: the cut's top-left corner in the original file's pixels, and the original's size. */
  cut?: {x: number; y: number; fileW: number; fileH: number};
  /** Set when `redact` was baked into `href` when the file was read: the covered pixels are gone from it (ADR 0129). */
  baked?: true;
  /** Where the picture has content (text, lines, edges), read from its pixels when the file is read: cells of `cell` x `cell` px of the
   *  shown region, row by row, each the share (0 to 1) of its pixels on a sharp edge. Notes, zooms and badges keep off such cells. */
  content?: {cell: number; cols: number; rows: number; cells: number[]};
  /** The `over` parts (named like a group's so the walkers that follow `children` see them). */
  children?: Band[];
  pad?: number;
  reveal?: number;
  until?: number;
}
/** A mark placed (px); `dim` is set by spotlight. */
export interface LaidOutImageMark extends Rect, Dimmed {id?: string; tone: EmphasisTone; reveal?: number; until?: number}
/** A label plate placed (px). `mark`: index of the mark it belongs to. */
export interface LaidOutImagePlate extends Rect, Dimmed {text: string; size: number; tone: EmphasisTone; reveal?: number; until?: number; mark?: number}
/** A note placed (px): its plate, its wrapped lines, and its leader line from the plate's edge (x1, y1) to the mark's (x2, y2). `clash`: it could not be placed clear of the marks / plates. */
export interface LaidOutImageNote extends Rect, Dimmed {lines: string[]; size: number; tone: EmphasisTone; ink: EmphasisTone; line: [x1: number, y1: number, x2: number, y2: number]; mark: number; reveal?: number; until?: number; clash?: string; /** The share of the note that covers the picture's own content (text, lines), when that is large. */ covers?: number}
/** A zoom placed (px): the window, the region of the drawn picture it enlarges, and its leader line. */
export interface LaidOutImageZoom extends Rect, Dimmed {id?: string; src: Rect; tone: EmphasisTone; line: [x1: number, y1: number, x2: number, y2: number]; reveal?: number; until?: number; clash?: string}
export interface LaidOutImageRedact extends Rect {style: 'fill' | 'blur' | 'pixelate'; tone: EmphasisTone}
export interface LaidOutImageClick extends Dimmed {x: number; y: number; tone: EmphasisTone; reveal?: number; until?: number}
export interface LaidOutImage extends Rect, Dimmed {
  type: 'image';
  id?: string;
  href: string;
  alt: string;
  bytes: number;
  reveal?: number;
  until?: number;
  marks: LaidOutImageMark[];
  plates: LaidOutImagePlate[];
  notes: LaidOutImageNote[];
  zooms: LaidOutImageZoom[];
  redact: LaidOutImageRedact[];
  clicks: LaidOutImageClick[];
  /** `redact` is baked into `href` (ADR 0129). */
  baked?: true;
  /** With crop: where the whole file is drawn (px), so that only the picture's rectangle of it shows. */
  file?: Rect;
  /** The drawn width over the file's (or the crop's) width in its pixels. */
  scale: number;
  textPx?: number;
  minScale?: number;
  /** Rects cut to the picture (clamp: true). */
  clamped?: string[];
  /** Mark labels (badges) that cover the picture's own content; `free`: for one placed by hand, the place badge 'auto' finds that hides nothing. */
  badgesCover?: {text: string; free?: string}[];
  /** The whole part's extent: the picture and the notes' column. */
  outer?: Rect;
  anchors: Anchor[];
  /** Parts are laid over this picture: it is their backdrop, so the overlap and connector checks leave it out. */
  backdrop?: boolean;
  /** Set by spotlight: regions of the picture that stay clear while the rest is veiled (a focused mark). */
  holes?: Rect[];
}
