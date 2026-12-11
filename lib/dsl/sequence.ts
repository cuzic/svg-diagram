
import {resolveIcon} from '../icon-registry.ts';
import type {SequenceActor, SequenceBand, SequenceOpts, SequenceStep} from '../types/sequence-table-swimlane.ts';
import type {Approval} from '../approval.ts';
import type {ActorIn, Declares, HandleOf, SeqStepIn} from '../strict.ts';
import {assertBoxTone, revealOf, withHandle} from './shared.ts';
import {resolveOwners} from '../owners.ts';
import {approvalChip} from '../approval.ts';

// UML-style sequence diagram. actors: [{id, label, tone?}]. steps (in time order):
//   {from, to, label, line?: 'solid'|'dashed'|'dotted'|'double', arrow?, tone?, number?: false}
//   {self: id, label}                      — a call to the same participant
//   {note: text, over: id | [id, id]}      — a note box over one or more participants
//   {divider: text}                        — a phase separator across the whole width
// Messages are auto-numbered 1, 2, ... (sequence(..., {numbered: false}) to turn off) so
// the picture lines up with a numbered list in the surrounding text.
// Types: every `from` / `to` / `self` / `over` must be a declared actor id, and `from` may not equal `to`
// (runtime: "unknown actor" / "use {self: id}"); an `id` in opts becomes a connect() anchor.
export function sequence<const A extends string, const Id extends string = never>(actors: ActorIn<A>[], steps: SeqStepIn<NoInfer<A>>[], opts?: SequenceOpts & {id?: Id}): SequenceBand & Declares<Id> & HandleOf<Id>;
export function sequence(actors: SequenceActor[], steps: SequenceStep[], opts: SequenceOpts = {}): SequenceBand {
  for (const a of actors) assertBoxTone(a.tone, `sequence() actor "${a.id}"`);
  // owners (ADR 0096 D4): a participant's `by` becomes its tone (its own tone wins)
  const owned = resolveOwners('sequence()', opts.owners, actors, i => `actor "${actors[i]?.id}"`);
  actors = actors.map((a, i) => { if (a.by === undefined) return a; const {by: _by, ...rest} = a, tone = owned.tones[i] as SequenceActor['tone']; return {...rest, ...(tone === undefined ? {} : {tone})}; });
  // an icon is resolved here (the shell) and carried on the actor, so layout and emit stay free of I/O
  if (actors.some(a => a.iconTone !== undefined && a.icon === undefined)) throw new Error('sequence(): an actor has iconTone but no icon');
  actors = actors.map(a => a.icon === undefined ? a : {...a, iconGlyph: a.iconGlyph ?? resolveIcon(a.icon, `sequence() actor "${a.id}" icon`)});
  for (const st of steps) if ('note' in st) assertBoxTone((st as {tone?: string}).tone, 'sequence() note');
  // a message's approval chip (ADR 0096 D4) in place of its label: checked, with its icon and colour; not on a self call
  steps = steps.map((st, i) => {
    const a = (st as {approval?: Approval}).approval;
    if (a === undefined) return st;
    const what = `sequence(): step ${i + 1}`;
    if (!('from' in st) || st.from === undefined) throw new Error(`${what}: an approval goes on a message between two participants (not on a self call, a note or a divider)`);
    if (st.label !== undefined) throw new Error(`${what} has a label and an approval: the chip says it (keep one)`);
    return {...st, chip: approvalChip(what, a, opts.owners, resolveIcon)};
  });
  for (const [i, st] of steps.entries()) if ('from' in st && st.from !== undefined && st.chip === undefined && (typeof st.label !== 'string' || !st.label)) throw new Error(`sequence(): step ${i + 1} (${st.from} -> ${st.to}) needs a label or an approval`);
  // an owner only an approval chip takes its colour from is in the legend too
  const used = (opts.owners ?? []).filter(o => owned.used.includes(o) || steps.some(st => (st as {approval?: Approval}).approval?.by === o.id && (st as {approval?: Approval}).approval?.tone === undefined));
  return withHandle({type: 'sequence', actors, steps, numbered: opts.numbered, id: opts.id, ...(used.length ? {owners: used} : {}), ...revealOf(opts)}, opts.id);
}
