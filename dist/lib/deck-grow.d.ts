/** The size (px) a figure's smallest text should come to on the slide: the figure's usual 14px text at the largest scale (1.5, ADR 0060 D2). */
export declare const TARGET_EFFECTIVE_PX = 21;
/** What a deck asks of these parts at figure scale `k`: `floor(21 / k)`, or undefined when 14px text already comes out at 21px or more. */
export declare const askedTextSize: (k: number) => number | undefined;
/** Whether a spec has a part that can use larger labels (no other figure is drawn a second time). */
export declare function growsText(spec: unknown): boolean;
/**
 * `first`, a figure drawn at its usual text size and placed in `room` (no larger than `cap` times), or the same figure drawn again with the
 * labels `redraw` is given the size of when that makes the text larger on the slide and the figure is not scaled down more for it. `redraw` returns
 * null when the second drawing is not acceptable (an error, a new problem).
 */
export declare function growFigure<R extends {
    w: number;
    h: number;
    flags: readonly string[];
    clean: boolean;
}>(spec: unknown, first: R, room: {
    w: number;
    h: number;
} | null, cap: number, redraw: (size: number) => Promise<R | null>): Promise<R>;
