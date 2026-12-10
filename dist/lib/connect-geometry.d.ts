import type { ConnectBand, LaidOutConnect } from './types/containers.ts';
import type { ConnectRef, Point, Rect, Roles, WidthOf } from './types/core.ts';
import type { CheckRect } from './types/verdicts.ts';
/** The side a connect ref names (`'p:right@0.5'` → `'right'`; missing or bare → `'center'`). */
export declare const sideOf: (ref: string) => string;
export declare function parseRef(ref: string): ConnectRef;
/** The width of a connect's label text (the chip, if any, is 16px wider). */
export declare const connectLabelWidth: (label: string, roles: Roles, widthOf: WidthOf) => number;
/**
 * The rectangle a connect's label takes, its text baseline at (labelX, labelY): the text itself, or, for a chip, the 24px-high pill 16px
 * wider than the text (then `labelBox` is the chip too). One formula for the layout and for labelRoom() (lib/connect-rules.ts, ADR 0069 D1).
 */
export declare function labelRects(labelWidth: number, roles: Roles, chip: boolean, labelX?: number, labelY?: number): {
    labelBox: Rect;
    chipBox?: Rect;
};
/** An elbow's polyline on its own (ADR 0088 D2): the retouch pass needs only this, without the loop routes. */
export declare function elbowPoints(bend: ConnectBand['bend'], bendOffset: number | undefined, from: Point, to: Point, fromSide: string): Point[];
export declare function routePoints(band: Pick<ConnectBand, 'route' | 'bend' | 'bendOffset' | 'dip'>, from: Point, to: Point, fromSide: string): Point[];
/** The label anchor for a straight connect at t (resolveConnect's formula, shared with the U5 shift search): plain labels ride above the point, chips on it; a plain label on a vertical line sits beside it. */
export declare function straightLabelPoint(from: Point, to: Point, t: number, chip: boolean, labelWidth: number, roles: Roles): {
    labelX: number;
    labelY: number;
};
/** The point at share f of a polyline's length (past either end reads the endpoint). */
export declare function pathPointAt(points: readonly Point[], f: number): {
    x: number;
    y: number;
    vertical: boolean;
};
/** The label anchor at share f of an elbow's path length (a written labelAt, ADR 0088 U5): plain labels ride above the point, chips on it; on a vertical leg a plain label sits beside it, as on a vertical straight. */
export declare function elbowLabelAt(points: readonly Point[], f: number, chip: boolean, labelWidth: number, roles: Roles): {
    labelX: number;
    labelY: number;
};
/**
 * Where an elbow's label sits, shared by resolveConnect and the retouch pass (ADR 0088 D2).
 * 4 points: the middle of the first leg (the middle, horizontal leg for a vertical-first elbow); a chip goes to the first spot on the longest leg where the pill touches neither endpoint box.
 * 3 points (an L, ADR 0089 D4-6): the labelAt spot on the from-to diagonal stays when it lies on the line (within 6px of a leg), so figures that were fine do not move. Off the line, a chip takes the longest-leg search above, and a plain label the middle of the horizontal leg, else beside the vertical leg (on the outer side of the L; `size` is the label font size, as labelRects uses), else the diagonal spot, whichever first clears both endpoint boxes. `labelAt` matters only for that diagonal spot.
 */
export declare function placeElbowLabel(chip: boolean, points: readonly Point[], labelWidth: number, ends: {
    from: Rect;
    to: Rect;
}, labelAt?: number, size?: number): {
    labelX: number;
    labelY: number;
};
export declare function pathSegments(points: Point[]): Rect[];
export declare function isOwnConnectEnd(c: Pick<LaidOutConnect, 'fromId' | 'toId' | 'fromArea' | 'toArea' | 'fromVia' | 'toVia'>, r: CheckRect): boolean;
/**
 * Shared by checkConnects and the retouch pass (ADR 0088 D2/M1): the overlap of path segment seg with rect r,
 * unless r is one of c's own ends. The 0.5px tolerance comes from rectOverlap (and from within() above).
 */
export declare function connectSegmentHits(c: Pick<LaidOutConnect, 'fromId' | 'toId' | 'fromArea' | 'toArea' | 'fromVia' | 'toVia'>, seg: Rect, r: CheckRect): {
    dx: number;
    dy: number;
} | null;
/**
 * The ends face left/right with the target cell apart on the facing side (ADR 0088 D2 condition 3):
 * `right → left` with the to cell right of the from cell, or the mirror. The elbow's middle leg
 * fits between the cells only then; a backward line, or cells at the same x, keep the loop guidance.
 */
export declare function across(c: LaidOutConnect, from: Rect, to: Rect): boolean;
/** The two end cells of a connect (id lookup, else the row/column/areas end): undefined when an end has none. */
export declare function endCells(c: LaidOutConnect, rects: CheckRect[]): readonly [Rect, Rect] | undefined;
