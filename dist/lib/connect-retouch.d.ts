import type { BandDef } from './band-def.ts';
import type { LaidOutConnect } from './types/containers.ts';
import type { Rect, Roles } from './types/core.ts';
import type { LaidOutBand } from './types/index.ts';
import type { CheckRect } from './types/verdicts.ts';
/**
 * D2 conditions 1-4 (eligibility): a plain connect(), route straight and unwritten, facing left/right apart,
 * whose laid-out path crosses a group title. The facing test reuses U1's endCells()/across(), and the crossing
 * test the shared connectSegmentHits(), so every switched line is one the U1 advice fires on.
 */
export declare function canAutoElbow(c: LaidOutConnect, rects: CheckRect[]): boolean;
/**
 * D2's frame-gap bend: the outermost framed group holding the from end but not the to end (or, when the from
 * end is bare, the to end's), and the middle of the gap between the from box's facing edge and the frame's
 * facing edge, as a bend fraction. Undefined when there is no such frame, the gap is under 16px, or the
 * fraction would fall outside the line.
 */
export declare function gapBend(c: LaidOutConnect, rects: CheckRect[], frames: readonly Rect[]): number | undefined;
/** D3 trigger: the label the layout left fails check (its box hits a solid rect, own ends included). */
export declare function labelFails(c: LaidOutConnect, rects: CheckRect[]): boolean;
/**
 * D3: slide a failing label along the line to the first tried spot that clears every rect without hiding
 * the arrow. Null keeps the current spot. Written labelAt, annots, loops and chips on elbows never move.
 */
export declare function shiftLabel(c: LaidOutConnect, rects: CheckRect[], roles: Roles): LaidOutConnect | null;
/**
 * Run after layout (once, on the final geometry), before verify: straight title-crossers become elbows (D2),
 * erroring bend-autos are re-picked (R2), failing labels slide along the line (D3). Only figures that error
 * today can change: anything already clear keeps its path and its label spot.
 */
export declare function retouchConnects(connects: readonly LaidOutConnect[], laidOut: readonly LaidOutBand[], rects: CheckRect[], roles: Roles, definitionOf: (band: LaidOutBand) => BandDef | undefined): LaidOutConnect[];
