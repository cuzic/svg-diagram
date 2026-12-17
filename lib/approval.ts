// The approval chip on an arrow (ADR 0096 D4): "a person checks here", a small rounded chip with a gate icon and one short line, sitting on
// the arrow between two steps. Its colour is its own `tone`, else the tone of the owner it names with `by`, else `changed`. This file is the
// pure part every figure shares: the checks, the chip's size and the tone; emit-approval.ts draws it, pptx/approval.ts writes it as shapes.
import {textWidth} from './atoms.ts';
import {inkBaseline} from './badge.ts';
import {GATE_GLYPH} from './icon-gate.ts';
import type {IconGlyph} from './icon-store.ts';
import type {IconName} from './icons.ts';
import type {Owner} from './owners.ts';
import {BOX_TONES} from './tokens.ts';
import type {Rect, Roles, WidthOf} from './types/core.ts';
import type {BoxTone} from './types/text-bands.ts';

/** An approval chip as the author writes it: `label` (one line, up to 16 characters), the icon (default `gate`), who approves, the colour. */
export interface Approval {
  label: string;
  /** The icon before the label (default `gate`; in the DSL a project icon of that name wins, in a spec only the bundled icons). */
  icon?: IconName;
  /** Internal (a spec's bundled icon, ADR 0096 D2): the glyph of `icon`, given so it is not looked up. */
  iconGlyph?: IconGlyph;
  /** The owner (an id of the part's `owners`) who approves: the chip takes that owner's tone unless it has its own. */
  by?: string;
  tone?: BoxTone;
}
/** An approval chip once it is checked: what it says, the icon it draws and its colour. */
export interface ApprovalChip {label: string; icon: string; glyph: IconGlyph; tone: BoxTone}
/** A chip where the layout put it. */
export interface LaidOutApproval extends ApprovalChip, Rect {
  /** The label's text size (the note size it was laid out with). */
  size: number;
}

/** The most characters a chip's label has (one line). */
export const APPROVAL_MAX = 16;
/** The padding and the gap between icon and text (px). */
export const APPROVAL_PAD_X = 8, APPROVAL_GAP = 4;
/** The icon's size: as tall as the label's capitals and a little more (16px at the 14px note size). */
export const approvalIcon = (note: number): number => Math.max(16, Math.round(note * 1.15));
/** The chip's default icon and tone. */
export const APPROVAL_DEFAULT_ICON = 'gate', APPROVAL_DEFAULT_TONE: BoxTone = 'changed';

/**
 * Checks one approval (`what` says where it is, as `steps(): approvals[0]`) and returns the chip: the icon's glyph (`resolve` looks up a
 * name the author gave, when no glyph came with it) and the tone (its own, else its owner's, else `changed`). `by` must name an owner.
 */
export function approvalChip(what: string, a: Approval, owners: readonly Owner[] | undefined, resolve: (name: string, where: string) => IconGlyph): ApprovalChip {
  if (typeof a !== 'object' || a === null) throw new Error(`${what}: an approval is {label, icon?, by?, tone?}`);
  if (typeof a.label !== 'string' || !a.label.trim()) throw new Error(`${what}: an approval needs a label (the chip's one line)`);
  if (/[\r\n]/.test(a.label)) throw new Error(`${what}: the approval label "${a.label}" is one line (no line break)`);
  if ([...a.label].length > APPROVAL_MAX) throw new Error(`${what}: the approval label "${a.label}" has ${[...a.label].length} characters; a chip holds ${APPROVAL_MAX} at most`);
  if (a.tone !== undefined && !BOX_TONES.includes(a.tone)) throw new Error(`${what}: approval tone ${String(a.tone)} (use ${BOX_TONES.join(', ')})`);
  let ownerTone: BoxTone | undefined;
  if (a.by !== undefined) {
    const o = owners?.find(x => x.id === a.by);
    if (!o) throw new Error(`${what}: approval by "${a.by}", ${owners?.length ? `which is not an owner (owners: ${owners.map(x => x.id).join(', ')})` : 'but the part lists no owners'}`);
    ownerTone = o.tone;
  }
  const icon = a.icon ?? APPROVAL_DEFAULT_ICON;
  const glyph = a.iconGlyph ?? (a.icon === undefined ? GATE_GLYPH : resolve(a.icon, `${what} approval icon`));
  return {label: a.label, icon, glyph, tone: a.tone ?? ownerTone ?? APPROVAL_DEFAULT_TONE};
}

/** In a label that the connector code lays out as a plain chip (a swimlane's flow with explicit columns): the room of the icon, the gap and
 *  the wider padding, before the chip's text (two ideographic spaces, measured like the text). */
export const APPROVAL_ROOM = '\u3000\u3000';

/** The chip's size: the icon, the gap and the label (bold, the note size) between the paddings; as tall as the icon or a line of text. */
export function approvalSize(label: string, roles: Roles, widthOf: WidthOf): {w: number; h: number} {
  const text = Math.ceil(textWidth(widthOf, label, roles.note, 700));
  const icon = approvalIcon(roles.note);
  return {w: Math.ceil((2 * APPROVAL_PAD_X + icon + APPROVAL_GAP + text) / 4) * 4, h: Math.ceil((Math.max(icon, Math.round(roles.note * 1.4)) + 10) / 4) * 4};
}

/** The chip centred on (cx, cy). */
export function approvalAt(chip: ApprovalChip, cx: number, cy: number, roles: Roles, widthOf: WidthOf): LaidOutApproval {
  const {w, h} = approvalSize(chip.label, roles, widthOf);
  return {...chip, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, size: roles.note};
}

/** Where the chip's icon and text go: the icon's top-left and the text's start and baseline. */
export function approvalParts(c: LaidOutApproval): {icon: {x: number; y: number; size: number}; text: {x: number; y: number; size: number}} {
  const size = approvalIcon(c.size), iy = c.y + (c.h - size) / 2;
  return {icon: {x: c.x + APPROVAL_PAD_X, y: iy, size}, text: {x: c.x + APPROVAL_PAD_X + size + APPROVAL_GAP, y: inkBaseline(c.y + c.h / 2, c.size), size: c.size}};
}
