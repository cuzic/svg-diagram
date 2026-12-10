import type { GroupBand, RowBand, GridBand } from './types/containers.ts';
import type { Roles, WidthOf, Rect } from './types/core.ts';
import type { CaptionBand } from './types/text-bands.ts';
/** The chip that names a swimlane boundary: one line of `note` text, 3px above and below. */
export declare const boundaryChipH: (note: number) => number;
export declare const LINE_HEIGHT_EM = 1.4;
export declare const BOX_PAD_X = 20;
export declare const BOX_PAD_Y = 16;
export declare const BOX_INNER_GAP = 8;
export declare const STEP_BADGE_R = 15;
export declare const STEP_BADGE_GAP = 10;
export declare const STEP_BADGE_BASELINE_OFFSET = 6;
export declare const STEP_INDENT: number;
/** How much a canvas diagram scales the step badge with its text (the canvas sets `roles.tag`; a document figure: 1, so its output is unchanged). */
export declare const stepBadgeScale: (roles: Roles) => number;
/** The step badge at the diagram's scale. A document figure keeps the fixed geometry above. A canvas grows it with the title, but no
 *  further than its line: the box's gaps do not scale, so a badge scaled whole would reach into the body line under the title. */
export declare function stepBadgeGeom(roles: Roles): {
    r: number;
    offset: number;
    indent: number;
    size: number;
};
/** The title indent that clears the badge, at the diagram's scale. */
export declare const stepIndent: (roles: Roles) => number;
export declare const TITLE_ICON_GAP = 6;
export declare const ICON_SIZE = 32;
export declare const ICON_INDENT: number;
export declare const ICON_H = 32;
export declare const TOP_ICON_SIZE = 48;
export declare const TOP_ICON_GAP = 8;
export declare const topIcon: (band: {
    icon?: string;
    iconAt?: string;
}) => boolean;
/** What connect() joins to: the box — but for a node (icon above its text) the icon, so an arrow meets the picture, not its label. */
export declare function anchorRect(c: Rect & {
    type?: string;
    icon?: string;
    iconAt?: string;
    iconSize?: number;
    padY?: number;
}, h?: number): Rect;
export declare const TAG_H = 24;
export declare const TAG_PAD_X = 8;
/** The narrowest a canvas() region may be (px): below it a title breaks a character or two per line. */
export declare const CANVAS_MIN_REGION_W = 96;
export declare const STAMP_H = 24, STAMP_GAP = 6;
export declare const stampChipW: (widthOf: WidthOf, text: string, roles: Roles) => number;
/** The line pitch of a two-line stamp chip (the same 1.4 em as any wrapped text). */
export declare const stampLineH: (roles: Roles) => number;
/** What a laid-out stamp carries beyond `stamp` / `stampW`, only when it is not the plain one-line chip (so a fitting stamp is unchanged). */
export interface StampFit {
    w: number;
    h: number;
    lines?: string[];
    over?: {
        width: number;
        avail: number;
        lines: number;
    };
}
/**
 * The chip for `text` in `avail` px (the frame's width less its 8px margins): one line when it fits (24px high, as ever); else wrapped into as many
 * lines as it takes, the chip growing one line at a time (`note` is already the smallest text, so it is never shrunk). `over` is set (stamp-too-wide) when
 * that is more than two lines, or when one unbreakable word is still wider than the chip. The figure is always drawn, every line kept.
 */
export declare function fitStamp(widthOf: WidthOf, text: string, roles: Roles, avail: number): StampFit;
/** The verify message for a stamp that needs more than two lines (or has a character wider than its chip). */
export declare const stampTooWideMessage: (text: string, avail: number, over: {
    width: number;
    avail: number;
    lines: number;
}) => string;
export declare const LEGEND_SWATCH_W = 36, LEGEND_ITEM_GAP = 28, LEGEND_ROW_H = 24;
export declare function groupTitleBand(band: GroupBand): CaptionBand;
type SlotSizing = {
    span?: number;
    col?: number;
};
/** 1-based column and span of each row child on an N-column grid: `col` defaults to the column after the previous child. */
export declare function colSlots(children: SlotSizing[]): {
    col: number;
    span: number;
}[];
/** swimlane({fit: 'shrink'}) leaves the lane label / gap sizes alone while every column is at least this wide. */
export declare const SWIMLANE_COMFY_COL = 112;
/** The grid the emitter snaps box and group edges to (snap4 in emit-common.ts). */
export declare const GRID = 4;
declare const roundGrid: (n: number) => number;
/** The nearest 4px grid line: where a band / box top is placed (ADR 0014 D1, U1b), so the emitter's snap never moves it. */
export declare const snapGrid: typeof roundGrid;
export declare function gridColumns(contentWidth: number, n: number, gap: number, opts?: {
    fixedGap?: boolean;
    centerGutter?: boolean;
    anyGap?: boolean;
}): {
    x: number[];
    w: number[];
} | null;
export declare function rowChildGeometry(band: Pick<RowBand, 'cols' | 'gap' | 'justify' | 'itemWidth'> & {
    children: {
        span?: number;
        col?: number;
        flex?: number;
        width?: number;
        title?: string;
        id?: string;
    }[];
}, contentWidth: number): {
    widths: number[];
    xOffsets: number[];
};
export declare function gridChildGeometry(band: GridBand, contentWidth: number): {
    xs: number[];
    ws: number[];
};
/** decisionLadder() (ADR 0083 U4): the figure room of a 16:9 slide is about 0.47 to 0.5 of its width, so a figure whose diagram (the band and its 40px margins) is taller than that is drawn by its height:
 *  a wider figure does not give larger text. The ladder packs its row gaps toward a floor until it is not, and the `ladder-height-bound` finding names what is left. */
export declare const LADDER_SLIDE_ASPECT = 0.47;
export declare const tooTall: (bandH: number, bandW: number) => boolean;
export {};
