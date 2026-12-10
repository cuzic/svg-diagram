import { type DrawnFigure } from './deck-layout.ts';
import type { Config } from './types/project.ts';
import type { RenderResult } from './types/verdicts.ts';
/**
 * A figure drawn (a .ts source from `source`, else the spec `spec`), or the problems with it, each with its place: slide i's figure, or
 * with `column` the figure of its column j. With `columnPx` (the column's width), a spec that gives no width of its own is laid out at the
 * column's width; when it does not fit there, it is drawn at the document's width and `fallback` says so (ADR 0059).
 */
export declare function renderDeckFigure(i: number, spec: unknown, source: string | undefined, cfg: Config, opts?: {
    fresh?: boolean;
    column?: number;
    columnPx?: number;
    fill?: {
        box: {
            w: number;
            h: number;
        };
        cap: number;
    }; /** ADR 0085 D2: the slide's room for this figure, to draw its labels larger when that makes them larger on the slide (also when it is not 'fill'). */
    grow?: {
        box: {
            w: number;
            h: number;
        };
        cap: number;
    }; /** ADR 0085 D2: draw the labels of the parts that can use it up to this size (the second drawing). */
    textSize?: number;
}): Promise<{
    ok: true;
    result: RenderResult;
    fallback?: string;
} | {
    ok: false;
    errors: string[];
}>;
/**
 * Column j's figure laid out at `width` for choosing the columns' shares (ADR 0061): a spec without a width of its own at that width; a spec
 * with one, or a .ts figure, only as it is (a narrower width "fails", so the search does not draw the same figure again).
 */
export declare function drawColumnFigure(i: number, j: number, spec: unknown, source: string | undefined, cfg: Config, width: number | null, measureMinPt: (laidOut: RenderResult['laidOut']) => number | null, fresh?: boolean): Promise<DrawnFigure<RenderResult> & {
    errors?: string[];
}>;
/**
 * A column's figure that `chooseColumns` drew (ADR 0061), drawn again at the same layout width with larger labels when that makes its text
 * larger on the slide (ADR 0085 D2). `room`: the column's room once the shares are chosen.
 */
export declare function growColumnFigure(i: number, j: number, spec: unknown, source: string | undefined, cfg: Config, drawn: RenderResult, room: {
    w: number;
    h: number;
} | null, cap: number, fresh?: boolean): Promise<RenderResult>;
