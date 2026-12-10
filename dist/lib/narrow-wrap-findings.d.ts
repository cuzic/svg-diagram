import type { LaidOutDiagram } from './types/index.ts';
import type { Finding } from './types/verdicts.ts';
/** A wrapped run reads as vertical text when it has at least this many lines and fewer than this many characters per line on average. */
export declare const NARROW_WRAP_MIN_LINES = 3;
export declare const NARROW_WRAP_MAX_AVG = 4;
/** text-narrow-wrap: a box whose text the layout wrapped into 3 or more lines of under 4 characters each on average (a column too narrow for it). One finding per box. */
export declare function narrowWrapFindings(d: Partial<Pick<LaidOutDiagram, 'laidOut'>>): Finding[];
