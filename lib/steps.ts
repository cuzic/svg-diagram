import {box} from './dsl/text-bands.ts';
import {boxRow as row} from './dsl/box-row.ts';
import {assertBoxTone} from './dsl/shared.ts';
import type {LoopBack, RowBand} from './types/containers.ts';
import type {Focus, TagTone} from './types/core.ts';
import {resolveFocus, sequenceTones} from './focus.ts';
import type {BoxBand, BoxTone} from './types/text-bands.ts';
import type {IconName} from './icons.ts';
import type {IconGlyph} from './icon-store.ts';
import type {Declares, RowHandleOf} from './strict.ts';
import {resolveOwners, type Owner} from './owners.ts';
import {approvalChip, type Approval} from './approval.ts';
import {resolveIcon} from './icon-registry.ts';
import {ICON_SIZE} from './layout-util.ts';

/** One step of steps(): what happened, in a box with an optional icon, body and tag. */
export interface StepItem {
  title: string;
  body?: string;
  icon?: IconName;
  /** Internal (a spec's bundled icon, ADR 0096 D2): the glyph of `icon`, given so it is not looked up. */
  iconGlyph?: IconGlyph;
  tag?: string;
  tagTone?: TagTone;
  tone?: BoxTone;
  /** The owner (an id of `owners`) who does this step: the box takes the owner's tone unless it has its own (ADR 0096 D4). */
  by?: string;
}
/** An approval chip on the arrow after step `after` (1-based; ADR 0096 D4). */
export interface StepApproval extends Approval {after: number}
export interface StepsOpts {
  /** Number the steps 1, 2, 3 ... with a badge on each title (default false). */
  numbered?: boolean;
  /** The word a screen reader hears before a step's number (default 手順). */
  stepWord?: string;
  /** The 1-based step to emphasise (one only). */
  highlight?: number;
  /** The tone of the highlighted step (default 'danger'). */
  highlightTone?: 'danger' | 'accent';
  /** "You are here" (ADR 0051): the step(s) with these 1-based numbers are filled ('solid'), the others 'muted'. Not with `highlight`. */
  focus?: Focus;
  /** Arrows between the boxes (default true). */
  arrows?: boolean;
  gap?: number;
  /** Makes the row an anchor (`id#2` is the second step), like row({id}). */
  id?: string;
  /** The arrows back to earlier steps, drawn under the boxes: `{from: 4, to: 2, label: '差し戻し'}` (1-based step numbers). Several loops must nest. */
  loopBack?: LoopBack | readonly LoopBack[];
  /** Who does the steps (2 to 4, ADR 0096 D4): a step names its owner with `by` and takes the owner's tone; legend: 'auto' lists them. `focus` and `highlight` win over an owner's tone. */
  owners?: readonly Owner[];
  /**
   * "A person checks here" (ADR 0096 D4): a chip with a gate icon and one short line (16 characters at most) on the arrow after step
   * `after`: `{after: 2, label: '人が確認', by: 'human'}`. Only the gap with a chip widens to fit it (the others keep theirs); a row too narrow for that is an
   * error that says the width it needs. The chip takes its `tone`, else its owner's (`by`), else `changed`.
   */
  approvals?: readonly StepApproval[];
  /** Where a step's icon goes (ADR 0112): 'left' of the text, on 'top' of the title (centred), or 'auto' (default): on top for the
   *  whole row when beside the icon a title would break into 1 or 2 characters a line (text-narrow-wrap), else on the left. */
  iconPosition?: 'auto' | 'left' | 'top';
}

/**
 * Things that happened in order, with no dates: a row of boxes (number badge, icon, title, body, tag) joined by arrows, one of them
 * optionally emphasised. It is an ordinary row(), so connect() / spotlight / reveal-by-child work as for a row.
 *   steps([{title: '再発', body: '1回目'}, {title: '再発'}, {title: '遮断', icon: 'shield'}], {numbered: true, highlight: 3})
 */
export function steps<const Id extends string = never>(items: StepItem[], opts?: StepsOpts & {id?: Id}): RowBand & Declares<Id> & RowHandleOf<Id>;
export function steps(items: StepItem[], opts: StepsOpts = {}): RowBand {
  if (!Array.isArray(items) || items.length < 2) throw new Error('steps(): needs at least 2 items');
  if (opts.highlight !== undefined && (!Number.isInteger(opts.highlight) || opts.highlight < 1 || opts.highlight > items.length)) throw new Error(`steps(): highlight must be a step number 1..${items.length} (got ${String(opts.highlight)})`);
  if (opts.highlightTone !== undefined && opts.highlightTone !== 'danger' && opts.highlightTone !== 'accent') throw new Error(`steps(): highlightTone must be 'danger' or 'accent' (got ${String(opts.highlightTone)})`);
  if (opts.iconPosition !== undefined && !['auto', 'left', 'top'].includes(opts.iconPosition)) throw new Error(`steps(): iconPosition must be 'auto', 'left' or 'top' (got ${JSON.stringify(opts.iconPosition)})`);
  if (opts.focus !== undefined && opts.highlight !== undefined) throw new Error('steps(): highlight and focus both mark a step: keep focus (the step filled, the others muted) or highlight (the step in its tone)');
  if (opts.focus !== undefined && (Array.isArray(opts.focus) ? opts.focus : [opts.focus]).some(f => typeof f === 'string')) throw new Error(`steps(): a step has no id: focus names it by its number 1..${items.length}`);
  const focusTones = opts.focus === undefined ? undefined : sequenceTones(items.length, resolveFocus(opts.focus, items.map(() => undefined), 'steps()', true));
  // the tone each step would take from its owner; a focus or highlight tone wins (it is given as the step's tone here)
  const marked = (i: number) => focusTones ? focusTones[i] : opts.highlight === i + 1 ? opts.highlightTone ?? 'danger' : undefined;
  const owned = resolveOwners('steps()', opts.owners, items.map((it, i) => ({...(it?.by === undefined ? {} : {by: it.by}), ...((marked(i) ?? it?.tone) === undefined ? {} : {tone: marked(i) ?? it.tone})})), i => `item ${i + 1}`);
  const chips = stepApprovals(items.length, opts); // after resolveOwners: it checks `owners` first
  const boxes: BoxBand[] = items.map((it, i) => {
    if (typeof it?.title !== 'string' || !it.title.trim()) throw new Error(`steps(): item ${i + 1} needs a title`);
    assertBoxTone(it.tone, `steps() item ${i + 1}`); // a solid tone would put the title's dark text on a solid fill
    const hot = opts.highlight === i + 1;
    const tone = focusTones ? focusTones[i] : hot ? opts.highlightTone ?? 'danger' : it.tone ?? owned.tones[i] as BoxTone | undefined;
    return box({title: it.title, ...(it.body === undefined ? {} : {body: it.body}), ...(it.icon === undefined ? {} : {icon: it.icon, ...(it.iconGlyph ? {iconGlyph: it.iconGlyph} : {})}), ...(it.tag === undefined ? {} : {tag: it.tag, ...(it.tagTone ? {tagTone: it.tagTone} : {})}), ...(tone ? {tone} : {}), ...(opts.numbered ? {step: i + 1, ...(opts.stepWord === undefined ? {} : {stepWord: opts.stepWord})} : {})});
  });
  // a box coloured by its owner says so, for the legend (it lists the owner, not the tone)
  items.forEach((it, i) => { if (it.by !== undefined && marked(i) === undefined && it.tone === undefined) Object.assign(boxes[i] as BoxBand, {by: it.by}); });
  // the icon's place (ADR 0112): on top as box({iconAt: 'top'}) at the left icon's size; 'auto' is decided by layoutRow once the widths are known
  const at = opts.iconPosition ?? 'auto';
  if (at !== 'left') for (const b of boxes) if (b.icon !== undefined) Object.assign(b, at === 'top' ? {iconAt: 'top', iconSize: ICON_SIZE, align: 'center', stepIcon: true} : {stepIcon: 'auto'});
  if (opts.numbered) for (const b of boxes) Object.assign(b, {stepRow: true}); // for layoutRow: the badges of one steps row sit alike
  // an owner only an approval chip takes its colour from is in the legend too
  const used = (opts.owners ?? []).filter(o => owned.used.includes(o) || (opts.approvals ?? []).some(a => a.by === o.id && a.tone === undefined));
  const band = row(boxes, {arrows: opts.arrows === false ? 'none' : 'between', ...(opts.gap === undefined ? {} : {gap: opts.gap}), ...(opts.id === undefined ? {} : {id: opts.id}), ...(opts.loopBack === undefined ? {} : {loopBack: opts.loopBack})});
  if (chips.length) Object.assign(band, {approvals: chips});
  return used.length ? Object.assign(band, {owners: used}) : band;
}

/** steps({approvals}): each chip checked, on an arrow there is (after 1..n-1, one chip per arrow, the row has arrows). */
function stepApprovals(n: number, opts: StepsOpts) {
  if (opts.approvals === undefined) return [];
  if (!Array.isArray(opts.approvals)) throw new Error('steps(): approvals is a list of {after, label, icon?, by?, tone?}');
  if (opts.approvals.length && opts.arrows === false) throw new Error('steps(): approvals sit on the arrows between the steps, but arrows is false');
  const seen = new Set<number>();
  return opts.approvals.map((a, i) => {
    const what = `steps(): approvals[${i}]`;
    if (!Number.isInteger(a?.after) || a.after < 1 || a.after >= n) throw new Error(`${what}: after must be a step 1..${n - 1} (the chip sits on the arrow from that step to the next; got ${String(a?.after)})`);
    if (seen.has(a.after)) throw new Error(`${what}: the arrow after step ${a.after} already has an approval (one chip per arrow)`);
    seen.add(a.after);
    return {after: a.after, ...approvalChip(what, a, opts.owners, resolveIcon)};
  });
}
