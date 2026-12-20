import type {LaidOutDiagram} from './types/index.ts';
import type {CheckRect, Issue} from './types/verdicts.ts';
import type {TrackPlace} from './types/containers.ts';
import type {Arrow} from './types/core.ts';

export type LoopRoute = 'loop-under' | 'loop-side';
export type LoopSide = 'bottom' | 'left' | 'right';

export interface LoopSpan {
  side: LoopSide;
  edge: number;
  lo: number;
  hi: number;
  forward: boolean;
}

/** Geometry on the template's tracks, inclusive at each box's outermost track. */
export function loopSpan(side: LoopSide, from: TrackPlace, to: TrackPlace): LoopSpan | undefined {
  const along = (p: TrackPlace) => side === 'bottom' ? [p.col, p.col + p.cs - 1] as const : [p.row, p.row + p.rs - 1] as const;
  const edgeOf = (p: TrackPlace) => side === 'bottom' ? p.row + p.rs - 1 : side === 'left' ? p.col : p.col + p.cs - 1;
  const edge = edgeOf(from);
  if (edge !== edgeOf(to)) return undefined;
  const [a, b] = along(from), [c, d] = along(to);
  if (b < c) return {side, edge, lo: b, hi: c, forward: true};
  if (d < a) return {side, edge, lo: d, hi: a, forward: false};
  return undefined;
}

export interface BoardLoop extends LoopSpan {
  opposite: 'left' | 'right' | undefined;
  between: ReadonlySet<string>;
}

export interface BoardLink {
  part: string;
  index: number;
  loop?: BoardLoop;
  /** Installed by the board builder so other connector bundles do not carry the board checks. */
  verify?: (diagram: LaidOutDiagram, rects: readonly CheckRect[]) => Issue[];
}

export const headAt = (arrow: Arrow | undefined, end: 'from' | 'to'): boolean =>
  arrow === 'both' || (end === 'from' ? arrow === 'start' : (arrow ?? 'end') === 'end');

export const otherSide = (side: 'left' | 'right'): 'left' | 'right' => side === 'left' ? 'right' : 'left';
