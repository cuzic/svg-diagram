import type { ConnXfrm } from './geom.ts';
/** One step of a freeform path: move, line, quadratic curve (control, end), cubic curve (two controls, end), or close. */
export interface PathStep {
    op: 'M' | 'L' | 'Q' | 'C' | 'Z';
    pts: {
        x: number;
        y: number;
    }[];
}
/** The text body PowerPoint saves with a shape that has no text. */
export declare const EMPTY_TEXT_BODY = "<a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang=\"en-US\"/></a:p>";
/**
 * The line `steps` drawn with `ln` (its `<a:ln>` element), not glued: a straight segment or an orthogonal 3-segment elbow is a p:cxnSp with
 * PowerPoint's straightConnector1 / bentConnector3 (presetLine); anything else (curves, diagonals, a U, longer polylines) a p:sp with the
 * path (fill="none") and an empty text body, and nothing only a connector has.
 */
export declare function unglued(id: number, name: string, steps: readonly PathStep[], ln: string): string;
/**
 * The connector preset of a path of straight steps that is one segment, or an orthogonal 3-segment elbow whose ends differ in both x and y,
 * as PowerPoint saves them; null for any other path (a U, a curve, a diagonal elbow, a longer polyline). A V-H-V elbow is a bentConnector3
 * turned 90deg clockwise: its box is the pre-rotation one (ext = |E.y-S.y| by |E.x-S.x|, centred between the ends), flipH when the end is above
 * the start, flipV when it is right of the start. geom.ts evalConnector draws these back onto the same points (test/pptx-lines.test.ts).
 */
export declare function presetLine(steps: readonly PathStep[]): ConnXfrm | null;
/** The DrawingML of a path's steps, its points mapped by `pt`. */
export declare const pathXml: (steps: readonly PathStep[], pt: (p: {
    x: number;
    y: number;
}) => string) => string;
