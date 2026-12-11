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
}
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
  if (opts.focus !== undefined && opts.highlight !== undefined) throw new Error('steps(): highlight and focus both mark a step: keep focus (the step filled, the others muted) or highlight (the step in its tone)');
  if (opts.focus !== undefined && (Array.isArray(opts.focus) ? opts.focus : [opts.focus]).some(f => typeof f === 'string')) throw new Error(`steps(): a step has no id: focus names it by its number 1..${items.length}`);
  const focusTones = opts.focus === undefined ? undefined : sequenceTones(items.length, resolveFocus(opts.focus, items.map(() => undefined), 'steps()', true));
  const boxes: BoxBand[] = items.map((it, i) => {
    if (typeof it?.title !== 'string' || !it.title.trim()) throw new Error(`steps(): item ${i + 1} needs a title`);
    assertBoxTone(it.tone, `steps() item ${i + 1}`); // a solid tone would put the title's dark text on a solid fill
    const hot = opts.highlight === i + 1;
    const tone = focusTones ? focusTones[i] : hot ? opts.highlightTone ?? 'danger' : it.tone;
    return box({title: it.title, ...(it.body === undefined ? {} : {body: it.body}), ...(it.icon === undefined ? {} : {icon: it.icon, ...(it.iconGlyph ? {iconGlyph: it.iconGlyph} : {})}), ...(it.tag === undefined ? {} : {tag: it.tag, ...(it.tagTone ? {tagTone: it.tagTone} : {})}), ...(tone ? {tone} : {}), ...(opts.numbered ? {step: i + 1, ...(opts.stepWord === undefined ? {} : {stepWord: opts.stepWord})} : {})});
  });
  if (opts.numbered) for (const b of boxes) Object.assign(b, {stepRow: true}); // for layoutRow: the badges of one steps row sit alike
  return row(boxes, {arrows: opts.arrows === false ? 'none' : 'between', ...(opts.gap === undefined ? {} : {gap: opts.gap}), ...(opts.id === undefined ? {} : {id: opts.id}), ...(opts.loopBack === undefined ? {} : {loopBack: opts.loopBack})});
}
