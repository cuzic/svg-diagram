/** The band's width: 480px by default; `chat(sheet, {width})` takes 480 to 880 in steps of 4. */
export declare const CHAT_W = 480;
export declare const CHAT_W_MAX = 880;
export declare const CHAT_MARGIN = 16;
export declare const AVATAR_D = 40;
export declare const AVATAR_GAP = 8;
/**
 * The widths that follow from the band's width. The column is the width a bubble may take, from its edge: the content width less the avatar's side (both sides keep it,
 * so a right bubble is as wide as a left one). The inner width a bubble wraps at is 70% of the column (D7), or the widest blank with its bound hiragana when that is wider.
 */
export declare function chatDims(width: number): {
    w: number;
    column: number;
    inner: number;
};
export declare const NAME_H = 20;
export declare const NAME_FONT = 14;
export declare const GAP_SAME = 4;
export declare const GAP_RUN = 12;
export declare const GAP_SEPARATOR = 24;
export declare const TAIL_W = 8;
export declare const BUBBLE_R = 14;
export declare const INPUT_H = 48;
export declare const INPUT_GAP = 16;
export declare const INPUT_FONT = 16;
export declare const SEND_R = 12;
