import type { LaidOutConnect } from './types/containers.ts';
import type { LaidOutDiagram } from './types/index.ts';
import type { CheckRect, Issue } from './types/verdicts.ts';
/**
 * The gap between the two end cells of a left/right connect (ADR 0088 m1): what widening the row gap grows.
 * Undefined when an end has no cell among the check rects (a group id, a figure anchor), faces another way
 * or is not apart in x (backward, same x, overlap), or stops on a frame (via: the line spans to the frame,
 * not between the cells). Top/bottom ends are left out on purpose: a label shifted along a vertical line
 * cannot clear its end cells once the gap leaves the room (the room always exceeds twice the label's reach),
 * so they keep the widen advice.
 */
export declare function endGap(c: LaidOutConnect, rects: CheckRect[]): number | undefined;
export declare function checkConnectionGeometry(diagram: LaidOutDiagram, rects: CheckRect[]): Issue[];
