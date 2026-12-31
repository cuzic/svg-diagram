import type {FontFamily, Point, Rect} from './core.ts';

/** One drawn line of framed text: its anchor point (the baseline), how it is anchored, and its pieces in their own weight and font. */
export interface FramedLine {x: number; y: number; anchor: 'start' | 'middle' | 'end'; size: number; runs: {text: string; weight: number; font: FontFamily}[]}

export type InventoryItem =
  /**
   * Wrapped lines extend 1.0 times the font size above the baseline and 0.3 below,
   * with 0.125 times the font size added to each side of the measured width.
   * Connector labels keep the layout's labelBox (or chipBox); a plain label's baseline is labelY, a chip's word is centred on the chip.
   */
  | {kind: 'text'; owner: string; rect: Rect; size: number}
  /** A box's fill and border, as a clockwise polygon. */
  | {kind: 'frame'; owner: string; poly: Point[]}
  | {kind: 'badge'; owner: string; rect: Rect; what: 'tag' | 'stamp' | 'quote'}
  | {kind: 'connector'; owner: string; points: Point[]}
  | {kind: 'arrowhead'; owner: string; rect: Rect}
  /**
   * ADR 0120 D5: text that must stay inside a frame, as it is drawn, with the frame's inside (the inner edge of its ink) and the sides
   * that are rules (a side that is no line is not checked). `check` measures the lines again and reports text-crosses-rule / text-near-rule.
   */
  | {kind: 'framed-text'; owner: string; size: number; lines: FramedLine[]; frame: Rect; ruled: {left: boolean; right: boolean; top: boolean; bottom: boolean}}
  /** Until a band type has a detailed inventory, its whole rectangle counts as content. */
  | {kind: 'whole'; owner: string; rect: Rect; band: string};

export interface ContentInventory {items: InventoryItem[]}
