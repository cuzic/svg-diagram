export declare const FONT = 18;
export declare const LINE_H = 26;
export declare const PAD_X = 12;
export declare const PAD_Y = 10;
/** The inner width of a bubble: nine full-width characters. */
export declare const INNER_MAX = 162;
/** The most full-width characters a blank may take (a product limit: a blank always fits on one line). */
export declare const SLOT_MAX = 9;
export declare const SLOT_FONT = 14;
export declare const HEAD_R = 36;
/** The head's centre is this far above the bottom of its panel (the body is cut by the frame). */
export declare const HEAD_FROM_BOTTOM = 76;
export declare const STAGE_X = 104;
export declare const PANEL_W = 420;
export declare const PANEL_W_2X2 = 360;
/** The band width a row layout (2x1 / 3x1 / 4x1) is sized for when the width is not known: the content width of canvas: 'slide' (1280 less its padding). The panels share the width the diagram gives the band. */
export declare const ROW_FALLBACK_W = 1212;
/** The narrowest a row panel is drawn: two heads (stage x at least HEAD_R + 4, 4px apart) and a one-line bubble fit in it. */
export declare const ROW_PANEL_MIN = 200;
/** Left, centre and right heads keep apart in a row panel this wide or wider (stage x of 40 at the narrowest: 2 x 40 + 2 x 72 + 2 x 4). */
export declare const ROW_CENTER_MIN = 232;
/** The people of a row panel keep their heads this far from each other (and at least HEAD_R + 4 from the side). */
export declare const HEAD_GAP = 4;
export declare const GUTTER = 16;
export declare const MARGIN = 16;
export declare const bandWidth: (cols: number, panelWidth: number) => number;
export declare const BADGE = 24;
export declare const BADGE_OVERHANG = 8;
export declare const FRAME = 3;
/** The bubbles keep this far from the sides of a panel (they start below the badge: `zoneTop` of the metrics; a narration starts right of it: `narrationLeft`). */
export declare const SIDE_KEEP = 8;
export declare const STACK_GAP = 6;
export declare const HEAD_KEEP = 4;
/** The tail tip stops this far outside the head circle. */
export declare const TAIL_STOP = 6;
export declare const TAIL_MIN = 10;
/** The tail tip never comes closer than this to the head circle, whatever TAIL_MIN says. */
export declare const TAIL_CLEAR = 1;
export declare const TAIL_HALF = 8;
export declare const TAIL_TOLERANCE = 0.17;
/**
 * The comic keeps its paper and ink whatever the diagram's appearance (ADR 0074 D6: it is for print and export). The colours are the light
 * tokens, written as rgb() so that the dark recolouring (a hex-for-hex map, lib/tokens.ts recolor) does not touch them.
 */
export declare const rgb: (hex: string) => string;
export declare const COLOR: {
    readonly ink: string;
    readonly prompt: string;
    readonly filled: string;
    readonly paper: string;
    readonly warm: string;
    readonly cool: string;
    readonly bubble: string;
    readonly skin: string;
};
export declare const f1: (n: number) => number;
/** The dialogue text size range a comic accepts (px). */
export declare const FONT_SIZE_MIN = 14;
export declare const FONT_SIZE_MAX = 28;
/** The sizes that follow the dialogue text size `font`: everything is the default's, scaled by font / 18 (the default's own numbers are kept as they are). */
/** `badge` is the number badge's side, `badgeText` its text size and `badgeBase` the text's baseline from the badge top; `zoneTop` and `narrationLeft` keep the bubbles clear of it. */
export interface ComicMetrics {
    font: number;
    lineH: number;
    padX: number;
    padY: number;
    inner: number;
    slotFont: number;
    baseline: number;
    badge: number;
    badgeText: number;
    badgeBase: number;
    zoneTop: number;
    narrationLeft: number;
}
export declare const metricsOf: (font?: number) => ComicMetrics;
