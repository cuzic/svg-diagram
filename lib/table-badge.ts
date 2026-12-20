// A table cell's badge (ADR 0114): its colours, shared by the SVG, the HTML table, PowerPoint and the contrast check.
import {resolveBoxStyle} from './box-style.ts';
import {INK_MID} from './badge.ts';
import {LH_EM, snap4} from './emit-common.ts';
import {colorOf, runColorOf, toneStyle, type ToneEnv} from './tokens.ts';
import type {Rect, Theme} from './types/core.ts';
import type {TableBadgeBox} from './types/sequence-table-swimlane.ts';
import type {BoxTone} from './types/text-bands.ts';

/** The longest word a table cell's badge takes: a badge is a short status, a sentence is a cell's text. */
export const BADGE_MAX_CHARS = 12;

/** The colours of a table cell's badge: a box of its tone (fill, outline and dash, and the colour of a box's title on it). */
export function tableBadgeColors(tone: BoxTone, day: Theme, tones: ToneEnv): {fill: string; stroke: string | null; dashed: boolean; text: string} {
  // a small pill's outline: the tone's chip outline where it has one (plain and muted: lighter than a box's), as the wireframe's chips
  const box = resolveBoxStyle(tones, tone, day), chip = toneStyle(tones, tone).chipStroke;
  // the text: a box title's colour on this tone (the body colour on danger / muted / accent / new, white on c5 / c6)
  return {fill: box.fill, stroke: chip ? colorOf(chip, day) : box.stroke, dashed: box.dashed, text: runColorOf(tones, undefined, tone, day)};
}

/**
 * Where a badge is drawn, the same in the SVG, the HTML and PowerPoint: x and width on the 4px grid; y a whole pixel, the box centred on
 * the ink of the row's text line as it is drawn (its first baseline rounded, as `textLines` rounds it), so a one-line badge's word, centred
 * on the box, stays within half a pixel of the row's other cells (ADR 0118 D4).
 */
export function tableBadgeRect(b: TableBadgeBox): Rect {
  const x = snap4(b.x), lift = (b.lines.length - 1) * b.size * LH_EM / 2, first = Math.round(b.top + b.size);
  // never above minY (a large text in a dense row: the box would touch the row's rule), so 1px stays clear of it
  return {x, y: Math.max(Math.ceil(b.minY), Math.round(first + lift - b.size * INK_MID - b.h / 2)), w: snap4(b.x + b.w) - x, h: b.h};
}
