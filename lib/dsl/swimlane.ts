import {MAX_LANES_TO_ORDER, bestLaneOrder} from '../lane-order.ts';
import {resolveIcon} from '../icon-registry.ts';
import {assertSolidText, richBoxFields} from '../rich.ts';
import type {ConnectBand} from '../types/containers.ts';
import type {EmphasisTone} from '../types/core.ts';
import type {SwimlaneAutoBand, SwimlaneAutoFlow, SwimlaneAutoNode, SwimlaneBand, SwimlaneFlow, SwimlaneLane, SwimlaneOpts, SwimlaneStep, SwimlaneStepBand, SwimlaneStepKind, SwimlaneTimedBand} from '../types/sequence-table-swimlane.ts';
import type {AnchorsOf, Declares, FlowCheck, FlowIn, LaneCheck, StepCheck, StepIds, SwimlaneStepIn} from '../strict.ts';
import {must} from '../must.ts';
import {connectBand} from './defaults.ts';
import {graphTones, litLink, resolveFocus} from '../focus.ts';
import {assertFontSize, assertFrameTone, revealOf, scopeOpt, TREE_TONES, withAnchors} from './shared.ts';
import {resolveOwners} from '../owners.ts';
import {APPROVAL_ROOM, approvalChip} from '../approval.ts';

// Swimlane diagram: who does what, in what order, and where the hand-offs are.
//   lanes: [{id, label, tone?, fixed?}]  (fixed: svg-diagram check never suggests moving this lane)  — horizontal bands, top to bottom (an actor, a team, a system)
//   steps: [{id, lane, title, body?, col?, span?, row?, tone?, tag?, ...any box() field}]
//          Columns are time. Listed in order, each step takes the column after the previous one;
//          give `col` to line up work that happens in parallel in different lanes.
//          `row` (0, 1, ...) stacks overlapping work of the SAME lane into sub-rows.
//   opts.flows:  [{from, to, label?, chip?, line?, arrow?, bend?}]  — step ids, or 'id:side[@t]' to choose the side.
//                Sides are picked from the lanes/columns: right->left across columns (the vertical leg sits
//                just before the target, so it never crosses a box in between), bottom<->top within a column.
//                A way back along ONE lane (same lane and row, to an earlier column) that ends on 'id:bottom' (the start side left out or ':bottom'), or that has no sides
//                and passes a box in between, runs UNDER the row's boxes (route 'loop-under'): the lane grows for the line and its label, and ways back that overlap
//                or nest each run at a depth of their own (the outer one deeper). An explicit start side other than bottom, or `bend` / `bendOffset`, keeps the elbow.
//   opts.phases: [{label, from, to}]  — column groups named across the top (a stage, a sprint)
//   opts.boundaries: [{after: laneId, label?} | {between: [laneId, laneId], label?}]  — a heavy dashed line across that lane boundary, named in a chip on the
//                label column (a service blueprint's line of interaction / of visibility / of internal interaction). `between` throws when the two
//                lanes are not next to each other, and is the form to use with laneOrder.
//   opts.labelW: width of the lane-label column (default 128; 'fit' = the longest lane name on one line, the default on a canvas diagram)
//   opts.laneOrder: 'auto' puts the lanes in the order that makes the hand-offs (opts.flows) shortest; `fixed: true` lanes stay put (lib/lane-order.ts)
// Returns an array (the lane block followed by its flows); d.add() accepts it directly.
//
// A step with `kind: 'start' | 'end' | 'xor' | 'and' | 'or'` is an event / gateway: a circle / diamond in its cell (ADR 0089); it takes id, lane, kind, title, col, row, tone, reveal, until only.
//   A gateway's branch into another lane leaves its top / bottom vertex and turns once into the target's left side; a second flow into an event / gateway's left side turns into the vertex facing its lane.
// Types: at most 6 lanes (rule swimlane-lanes); every step.lane is a declared lane id; step ids are unique; flows'
// from / to are step ids (optionally ':side[@t]'); chip / labelAt need a label. The step ids are exposed to add().
/** focus on a swimlane: the steps' tones (solid / accent / muted) and the flows' (lit: accent, the rest muted). A flow end may be 'id:side@t'. */
function focusSwimlane(steps: SwimlaneStep[], opts: SwimlaneOpts): {steps: SwimlaneStep[]; opts: SwimlaneOpts} {
  const ids = steps.map(s => s.id), hit = resolveFocus(must(opts.focus), ids, 'swimlane()');
  const at = (end: string): number => ids.indexOf(must(end.split(':')[0]));
  const flows = opts.flows ?? [];
  const tones = graphTones(ids.length, flows.map(f => [at(f.from), at(f.to)] as const), hit);
  return {
    // a focused step is filled: its own text tones would not show on the fill (and would be refused), so they give way to the white text
    steps: steps.map((s, i) => {
      if (tones[i] !== 'solid') return {...s, tone: must(tones[i])};
      const {titleTone: _t, bodyTone: _b, iconTone: _i, ...rest} = s as SwimlaneStep & {titleTone?: unknown; bodyTone?: unknown; iconTone?: unknown};
      return {...rest, tone: 'solid' as const} as SwimlaneStep;
    }),
    opts: {...opts, flows: flows.map(f => ({...f, tone: litLink(at(f.from), at(f.to), hit) ? 'accent' as const : 'muted' as const}))},
  };
}
// the ways back under a lane's boxes: the first runs UNDER_FIRST (UNDER_FIRST_LABELLED when one in its row has a label, so the chip clears the boxes) below the row's lowest box,
// the next ones UNDER_STEP (UNDER_STEP_LABELLED) deeper each; the chip is 24px high, half of it below its line
const UNDER_FIRST = 8, UNDER_FIRST_LABELLED = 14, UNDER_STEP = 10, UNDER_STEP_LABELLED = 28, UNDER_CHIP_HALF = 12, UNDER_MARGIN = 6;
const underOffset = (labelled: boolean, level: number): number => (labelled ? UNDER_FIRST_LABELLED + level * UNDER_STEP_LABELLED : UNDER_FIRST + level * UNDER_STEP);
export function swimlane<
  const L extends SwimlaneLane[], const S extends SwimlaneStepIn[], const F extends FlowIn[] = [], const Id extends string = never, const O extends object = object,
>(lanes: L & LaneCheck<L, O>, steps: S & StepCheck<L, S>, opts?: O & Omit<SwimlaneOpts, 'flows' | 'id'> & {id?: Id; flows?: F & FlowCheck<StepIds<S>, F>}): (SwimlaneBand & Declares<StepIds<S> | Id> | ConnectBand)[] & AnchorsOf<StepIds<S> | Id>;
export function swimlane(lanesIn: SwimlaneLane[], stepsOwned: SwimlaneStep[], optsOwned: SwimlaneOpts = {}): (SwimlaneBand | ConnectBand)[] {
  // owners (ADR 0096 D4): a step's `by` becomes its tone (its own tone wins; focus colours every step itself, so owners colour none)
  const {owners, ...optsIn} = optsOwned;
  const owned = resolveOwners('swimlane()', owners, stepsOwned.map(s => optsIn.focus === undefined ? s : {...s, tone: 'plain'}), i => `step "${stepsOwned[i]?.id ?? stepsOwned[i]?.title}"`);
  const stepsIn = stepsOwned.map((s, i): SwimlaneStep => {
    if (s.by === undefined) return s;
    const {by, ...rest} = s, tone = s.tone ?? owned.tones[i] as SwimlaneStep['tone'];
    // a step coloured by its owner keeps `by`, so the legend lists the owner and not the tone
    return {...rest, ...(tone === undefined ? {} : {tone}), ...(s.tone === undefined ? {by} : {})};
  });
  // a flow's approval chip (ADR 0096 D4), checked: with cols 'auto' it stays on the flow; with explicit columns the flow's connector carries
  // it as a chip label (the chip's text after the icon's room, so the connector code places and checks it like any chip)
  const chips = (optsIn.flows ?? []).map(f => {
    if (f.approval === undefined) return undefined;
    const what = `swimlane(): flow ${f.from} -> ${f.to}`;
    if (f.label !== undefined) throw new Error(`${what} has a label and an approval: the chip says it (keep one)`);
    if (f.chip !== undefined) throw new Error(`${what}: an approval is always a chip (leave chip out)`);
    if (String(f.from).split(':')[0] === String(f.to).split(':')[0]) throw new Error(`${what}: an approval does not go on a flow back to the same step`);
    return approvalChip(what, f.approval, owners, resolveIcon);
  });
  const flowsIn = optsIn.flows?.map((f, i) => {
    const c = chips[i];
    if (!c) return f;
    const {approval: _a, ...rest} = f;
    return optsIn.cols === 'auto' ? {...rest, approval: c} as unknown as SwimlaneFlow : {...rest, label: APPROVAL_ROOM + c.label, chip: true};
  });
  const bands = swimlaneOwnedOf(lanesIn, stepsIn, flowsIn === undefined ? optsIn : {...optsIn, flows: flowsIn});
  // the connectors come in the order of the flows, one each
  if (optsIn.cols !== 'auto') bands.filter((b): b is ConnectBand => !('lanes' in b)).forEach((c, i) => { if (chips[i]) Object.assign(c, {approval: chips[i]}); });
  const band = bands.find((b): b is SwimlaneBand => 'lanes' in b); // the swimlane band (the rest are its flows)
  // an owner only an approval chip takes its colour from is in the legend too
  const used = (owners ?? []).filter(o => owned.used.includes(o) || (optsIn.flows ?? []).some(f => f.approval?.by === o.id && f.approval.tone === undefined));
  if (band && used.length) band.owners = used;
  return bands;
}
function swimlaneOwnedOf(lanesIn: SwimlaneLane[], stepsIn: SwimlaneStep[], optsIn: SwimlaneOpts): (SwimlaneBand | ConnectBand)[] {
  // `cols: 'auto'`: the columns follow the flow; the flows stay in the band (no connect bands) and focus runs on the nodes
  if (optsIn.cols === 'auto') return swimlaneAutoOf(lanesIn, stepsIn, optsIn);
  if (optsIn.cols !== undefined) throw new Error(`swimlane(): cols must be 'auto' (got ${JSON.stringify(optsIn.cols)})`);
  const {steps, opts} = optsIn.focus === undefined ? {steps: stepsIn, opts: optsIn} : focusSwimlane(stepsIn, optsIn);
  if (optsIn.focus !== undefined) {
    try { return swimlaneOf(lanesIn, steps, opts); } catch (e) {
      // what is left to refuse on a focused step is a coloured span of its text: say that focus made it solid
      throw e instanceof Error && /tone 'solid'/.test(e.message) ? new Error(`swimlane(): focus fills the step (tone 'solid', white text): ${e.message}`) : e;
    }
  }
  return swimlaneOf(lanesIn, steps, opts);
}
function swimlaneOf(lanesIn: SwimlaneLane[], steps: SwimlaneStep[], opts: SwimlaneOpts): (SwimlaneTimedBand | ConnectBand)[] {
  // dir: 'h' is the documented default: a no-op on explicit columns (only 'v' needs cols: 'auto', ADR 0086 D1)
  if (opts.dir !== undefined && opts.dir !== 'h' && opts.dir !== 'v') throw new Error(`swimlane(): dir must be 'h' or 'v' (got ${String(opts.dir)})`);
  if (opts.dir === 'v') throw new Error(`swimlane(): dir needs cols: 'auto' (got dir: 'v' on explicit columns)`);
  for (const st of steps) if (isMark(st.kind)) checkMarkStep(st);
  if (opts.labelW !== undefined && opts.labelW !== 'fit' && !(typeof opts.labelW === 'number' && Number.isFinite(opts.labelW) && opts.labelW > 0)) throw new Error(`swimlane(): labelW must be a positive number or 'fit' (got ${JSON.stringify(opts.labelW)})`);
  const lanes = opts.laneOrder === undefined ? lanesIn : orderLanes(lanesIn, steps, opts);
  for (const l of lanes) assertFrameTone(l.tone, `swimlane() lane "${l.id}"`, true);
  let boundaries: {after: string; label?: string}[] | undefined;
  if (opts.boundaries !== undefined) {
    if (!Array.isArray(opts.boundaries)) throw new Error('swimlane(): boundaries must be a list, e.g. [{after: \'cust\', label: \'相互作用線\'}]');
    const seenB = new Set<string>();
    boundaries = opts.boundaries.map(b => {
      if (b === null || typeof b !== 'object') throw new Error('swimlane(): boundaries: each one is {after: laneId, label?} or {between: [laneId, laneId], label?}');
      if (b.label !== undefined && (typeof b.label !== 'string' || !b.label.trim())) throw new Error('swimlane(): boundaries: a label must be a non-empty string');
      if ((b.after === undefined) === (b.between === undefined)) throw new Error('swimlane(): boundaries: write either `after` or `between` (exactly one)');
      let upper: string;
      if (b.between !== undefined) {
        if (!Array.isArray(b.between) || b.between.length !== 2) throw new Error('swimlane(): boundaries: `between` is two lane ids, e.g. between: [\'cust\', \'front\']');
        const [x, y] = b.between, i = lanes.findIndex(l => l.id === x), j = lanes.findIndex(l => l.id === y);
        if (x === y) throw new Error(`swimlane(): boundaries: between [${x}, ${y}] names the same lane twice`);
        if (i < 0 || j < 0) throw new Error(`swimlane(): boundaries: between [${x}, ${y}]: "${i < 0 ? x : y}" is not a lane id`);
        if (Math.abs(i - j) !== 1) throw new Error(`swimlane(): boundaries: lanes "${x}" and "${y}" are not next to each other${opts.laneOrder !== undefined ? ' (laneOrder moved them apart: put fixed: true on the lanes either side of the boundary, or drop laneOrder)' : ' (a lane was added between them; move the boundary)'}`);
        upper = must(lanes[Math.min(i, j)]).id;
      } else {
        if (opts.laneOrder !== undefined) throw new Error('swimlane(): with laneOrder the lanes move, so write boundaries as {between: [a, b]}, not {after}');
        const at = lanes.findIndex(l => l.id === b.after);
        if (at < 0) throw new Error(`swimlane(): boundaries: "${b.after}" is not a lane id`);
        if (at === lanes.length - 1) throw new Error(`swimlane(): boundaries: "${b.after}" is the last lane, so there is no boundary after it`);
        upper = b.after as string;
      }
      if (seenB.has(upper)) throw new Error(`swimlane(): boundaries: two lines on the boundary after lane "${upper}"`);
      seenB.add(upper);
      return {after: upper, ...(b.label === undefined ? {} : {label: b.label})};
    });
  }
  const laneIdx = new Map(lanes.map((l, i) => [l.id, i]));
  let next = 1, cols = 0;
  const placed = steps.map(st => {
    if (isMark(st.kind)) { // ADR 0089: an event / gateway takes a cell of its own (a circle / diamond), one column wide
      if (!laneIdx.has(st.lane)) throw new Error(`swimlane(): step "${st.id}" uses unknown lane "${st.lane}"`);
      const col = st.col ?? next;
      next = col + 1;
      cols = Math.max(cols, col);
      return {...st, type: 'box' as const, title: st.title ?? '', col, span: 1} as SwimlaneStepBand;
    }
    const rich = richBoxFields(st, 'swimlane() step');
    if (!laneIdx.has(st.lane)) throw new Error(`swimlane(): step "${st.id ?? ('title' in rich ? rich.title : st.title)}" uses unknown lane "${st.lane}"`);
    const span = st.span ?? 1;
    const col = st.col ?? next;
    next = col + span;
    cols = Math.max(cols, col + span - 1);
    if (st.size !== undefined) assertFontSize(st.size);
    const step = {...st, ...rich, type: 'box' as const, col, span} as SwimlaneStepBand;
    assertSolidText(step, 'swimlane() step');
    if (step.icon !== undefined) step.iconGlyph ??= resolveIcon(step.icon, 'swimlane() step icon');
    if ((step.iconAt !== undefined || step.iconSize !== undefined) && step.icon === undefined) throw new Error('swimlane() step: iconAt / iconSize need an icon');
    return step;
  });
  const byId = new Map(placed.map(st => [st.id, st]));
  // 1) pick sides, 2) spread flows that share a side of one step along that side, 3) stagger the
  // vertical legs that enter the same column so parallel arrows stay distinguishable.
  const specs = (opts.flows ?? []).map(f => {
    const [fid, fside] = String(f.from).split(':'), [tid, tside] = String(f.to).split(':');
    const a = byId.get(fid), b = byId.get(tid);
    if (!a || !b) throw new Error(`swimlane(): flow ${f.from} -> ${f.to} refers to an unknown step id`);
    checkMarkEnds(f, a, b);
    let from = f.from, to = f.to, auto = false, under = false;
    // a way back along one lane, to the bottom of an earlier step (or past a step in between): run it under the lane's boxes, never through them
    const sameRow = a.lane === b.lane && (a.row ?? 0) === (b.row ?? 0) && a.col > b.col + b.span - 1;
    const blocked = sameRow && placed.some(o => o !== a && o !== b && o.lane === a.lane && (o.row ?? 0) === (a.row ?? 0) && o.col + o.span - 1 > b.col && o.col < a.col);
    // an explicit bend / bendOffset is a request for the elbow: it keeps the old route
    const plain = f.bend === undefined && f.bendOffset === undefined;
    if (plain && (sameRow && tside === 'bottom' && (!fside || fside === 'bottom') || (sameRow && blocked && !fside && !tside))) {
      under = true; from = `${fid}:bottom`; to = `${tid}:bottom`;
    } else if (!fside && !tside) {
      auto = true;
      const la = must(laneIdx.get(a.lane)), lb = must(laneIdx.get(b.lane)); // every step's lane was checked against `laneIdx` above
      if (b.col > a.col + a.span - 1) { from = `${fid}:right`; to = `${tid}:left`; }
      else if (a.col > b.col + b.span - 1) { from = `${fid}:left`; to = `${tid}:right`; }
      else if (lb > la || (lb === la && (b.row ?? 0) > (a.row ?? 0))) { from = `${fid}:bottom`; to = `${tid}:top`; }
      else { from = `${fid}:top`; to = `${tid}:bottom`; }
    }
    return {f, a, b, from, to, auto, under, shaped: false};
  });
  const shared = placed.some(st => isMark(st.kind)) ? routeMarks(specs, placed, lanes.map(l => l.id)) : [];
  // each way back under a lane's boxes gets a depth of its own (the outer one of two that nest runs deeper; ones that only partly overlap differ too), so no two share a line or a label slot
  type Spec = typeof specs[number];
  const underAt = new Map<Spec, {group: string; level: number}>();
  const groups = new Map<string, {lane: string; row: number; label: boolean; levels: number}>();
  const reach = (sp: Spec): [number, number] => [sp.b.col + (sp.b.span - 1) / 2, sp.a.col + (sp.a.span - 1) / 2];
  for (const sp of [...specs.filter(x => x.under)].sort((x, y) => (reach(x)[1] - reach(x)[0]) - (reach(y)[1] - reach(y)[0]))) {
    const row = sp.a.row ?? 0, group = `${sp.a.lane}|${row}`, [lo, hi] = reach(sp);
    let level = 0;
    for (const [o, at] of underAt) if (at.group === group) { const [olo, ohi] = reach(o); if (lo < ohi && olo < hi) level = Math.max(level, at.level + 1); }
    underAt.set(sp, {group, level});
    const g = groups.get(group) ?? {lane: sp.a.lane, row, label: false, levels: 0};
    g.label ||= !!sp.f.label; g.levels = Math.max(g.levels, level + 1);
    groups.set(group, g);
  }
  // the ends that share a side of one step are spread along it. By the routes, not by the order written: along a bottom, the ends of ways back that leave to the left
  // come first (the deeper one nearer the middle), then the ends that go straight down, then the ends of ways back that come in from the right (the deeper one nearer the middle too);
  // so that nested and outer ways back from one box never cross, and two that meet at one box never share a run
  const ends = new Map<string, {sp: Spec; role: 'from' | 'to'; g: number; depth: number}[]>();
  for (const sp of specs) if (sp.auto || sp.under || sp.shaped) for (const role of ['from', 'to'] as const) {
    if (isMark(sp[role === 'from' ? 'a' : 'b'].kind)) continue; // ADR 0089: an event / gateway is met at the middle of its side (the circle's edge, the diamond's vertex)
    const list = ends.get(sp[role]) ?? [];
    list.push({sp, role, g: !sp.under ? 1 : role === 'from' ? 0 : 2, depth: sp.under ? must(underAt.get(sp)).level : 0});
    ends.set(sp[role], list);
  }
  const slotRef = new Map<Spec, {from: string; to: string}>(specs.map(sp => [sp, {from: sp.from, to: sp.to}]));
  for (const [ref, list] of ends) {
    if (list.length < 2) continue;
    list.sort((x, y) => x.g - y.g || (x.g === 0 ? x.depth - y.depth : x.g === 2 ? y.depth - x.depth : 0));
    list.forEach((e, k) => { must(slotRef.get(e.sp))[e.role] = `${ref}@${((k + 1) / (list.length + 1)).toFixed(2)}`; });
  }
  const slot = new Map();
  const underFlows: NonNullable<SwimlaneTimedBand['underFlows']> = [];
  const flows = specs.flatMap(sp => {
    const {f, b, under} = sp, ref = must(slotRef.get(sp));
    if (under) {
      const at = must(underAt.get(sp)), g = must(groups.get(at.group));
      underFlows.push({from: ref.from, to: ref.to, ...(f.label === undefined ? {} : {label: f.label}), group: at.group, off: underOffset(g.label, at.level), moveLabel: f.labelAt === undefined});
      return [Object.assign(connectBand(ref.from, ref.to, {route: 'loop-under', label: f.label, chip: f.chip ?? !!f.label, labelAt: f.labelAt ?? 0.5, line: f.line, arrow: f.arrow, tone: f.tone}, false), {under: underFlows.length})];
    }
    const k = slot.get(b.col) ?? 0; slot.set(b.col, k + 1);
    return [connectBand(ref.from, ref.to, {route: 'elbow', bend: sp.f.bend ?? 'auto', bendOffset: f.bendOffset ?? 6 + (k % 3) * 7, label: f.label, chip: f.chip ?? !!f.label, labelAt: f.labelAt ?? 0.4, line: f.line, arrow: f.arrow, tone: f.tone}, false)];
  });
  if (opts.fit !== undefined && opts.fit !== 'shrink') throw new Error(`swimlane(): fit must be 'shrink' (got ${String(opts.fit)})`);
  // the room each row of a lane needs below its boxes for the ways back that run there
  const underNeed = [...groups.values()].map(g => ({lane: g.lane, row: g.row, need: underOffset(g.label, g.levels - 1) + (g.label ? UNDER_CHIP_HALF : 0) + UNDER_MARGIN}));
  const block: SwimlaneTimedBand = {type: 'swimlane', lanes, steps: placed, cols, ...(shared.length ? {sharedEnds: shared} : {}), ...(underNeed.length ? {underNeed, underFlows, otherFlows: flows.filter(c => !c.under).map(c => ({from: c.from, to: c.to, ...(c.label === undefined ? {} : {label: c.label})}))} : {}), phases: opts.phases, ...(boundaries?.length ? {boundaries} : {}), labelW: opts.labelW, colGap: opts.colGap, ...(opts.fit === undefined ? {} : {fit: opts.fit}), id: opts.id, ...scopeOpt(opts, 'swimlane()'), ...revealOf(opts)};
  return withAnchors([block, ...flows], placed.map(st => st.id));
}

// ADR 0089: an event / gateway step on explicit columns. It takes these keys only (the rest of a box's fields are never drawn on a circle / diamond).
const MARK_STEP_KEYS = ['id', 'lane', 'kind', 'title', 'col', 'row', 'tone', 'reveal', 'until', 'by'];
const isMark = (k: SwimlaneStepKind | undefined): boolean => k !== undefined && k !== 'task';
const isGate = (k: SwimlaneStepKind | undefined): boolean => k === 'xor' || k === 'and' || k === 'or';
const AUTO_STEP_KINDS = ['task', 'start', 'end', 'xor', 'and', 'or'];
function checkMarkStep(st: SwimlaneStep): void {
  const rec = st as unknown as Record<string, unknown>, id = String(rec['id'] ?? ''), bad = Object.keys(rec).find(k => !MARK_STEP_KEYS.includes(k)), t = rec['tone'];
  const why = !AUTO_STEP_KINDS.includes(st.kind as string) ? `has kind ${String(st.kind)} (use ${AUTO_STEP_KINDS.join(' | ')})` : !id ? `needs an id (a ${st.kind} event/gateway)`
    : bad ? `is a ${st.kind} event/gateway; it takes ${MARK_STEP_KEYS.join(', ')} only (not ${bad})` : rec['title'] !== undefined && typeof rec['title'] !== 'string' ? 'title must be a plain string on an event/gateway'
    : t !== undefined && !TREE_TONES.includes(t as string) ? `has tone ${String(t)} (use ${TREE_TONES.join(', ')})` : '';
  if (why) throw new Error(`swimlane(): step "${id}" ${why}`);
}
/** The checks `cols: 'auto'` makes in checkSwimlaneAutoInput, and a flow end on an event / gateway: it is met at the middle of a side, so no `@t` but `@0.5`. */
function checkMarkEnds(f: SwimlaneFlow, a: SwimlaneStepBand, b: SwimlaneStepBand): void {
  const at = [f.from, f.to].find((r, i) => isMark([a, b][i]?.kind) && Number(String(r).split('@')[1] ?? 0.5) !== 0.5);
  const why = b.kind === 'start' ? 'a start event takes no flow into it (a message start event is not drawn; start from a task instead)' : a.kind === 'end' ? 'an end event has no flow out of it' : at ? `"${at}" is on an event/gateway: only @0.5 (it is met at the middle of a side)` : '';
  if (why) throw new Error(`swimlane(): flow ${f.from} -> ${f.to}: ${why}`);
}

type MarkLabel = NonNullable<SwimlaneStepBand['markLabel']>;
interface MarkSpec {f: SwimlaneFlow; a: SwimlaneStepBand; b: SwimlaneStepBand; from: string; to: string; auto: boolean; under: boolean; shaped: boolean}
const sideOfRef = (ref: string): string | undefined => ref.split(':')[1]?.split('@')[0];
/**
 * ADR 0089 D4 / D3: the sides the flows meet an event / gateway on (at most one end per side), then where each one's title goes.
 * Order: (i) the sides the author wrote, (ii) same-lane flows, (iii) a gateway's branch into another lane (out of the top / bottom vertex, one turn into the target's left side),
 * (iv) a merge (the nearest lane keeps the left side, the others turn into the vertex facing their lane), (v) the rest keep the usual side. Where the L's legs would run through
 * another step, or the side is taken, the flow keeps the usual side (`bend: 'auto'` finds its way round).
 */
function routeMarks(specs: MarkSpec[], placed: SwimlaneStepBand[], laneIds: string[]): string[] {
  const key = (st: SwimlaneStepBand): number => laneIds.indexOf(st.lane) * 1e3 + (st.row ?? 0); // the order of the rows, top to bottom
  // the ends on a side of a shape (`except` this flow's own)
  const holders = (m: SwimlaneStepBand, side: string, except?: MarkSpec): {sp: MarkSpec; from: boolean}[] => specs.flatMap(sp => sp === except ? [] : [{sp, from: true}, {sp, from: false}].filter(e => (e.from ? sp.a : sp.b) === m && sideOfRef(e.from ? sp.from : sp.to) === side));
  // another step in columns c0..c1 on the rows from k0 to k1 (the run's cells)
  const busy = (c0: number, c1: number, k0: number, k1: number, skip: SwimlaneStepBand[]): boolean => placed.some(o => !skip.includes(o) && o.col <= c1 && o.col + o.span > c0 && key(o) >= Math.min(k0, k1) && key(o) <= Math.max(k0, k1));
  // an L out of / into the vertex of `m` that faces the other end `o`: vertical in m's column, then horizontal on o's row to o's near side. Only when the flow is plain (an author's bend or side stays as written),
  // the vertex and o's side are free and no other step stands on either leg.
  const via = (sp: MarkSpec, m: SwimlaneStepBand): boolean => {
    const out = sp.a === m, o = out ? sp.b : sp.a, v = key(o) > key(m) ? 'bottom' : 'top', right = o.col > m.col, oSide = right ? 'left' : 'right';
    if (!sp.auto || sp.f.bend !== undefined || sp.f.bendOffset !== undefined || key(o) === key(m) || o.col === m.col || holders(m, v, sp).length || (isMark(o.kind) && holders(o, oSide, sp).some(h => !h.sp.auto))
      || busy(m.col, m.col, key(m), key(o), [m, o]) || (right ? busy(m.col, o.col - 1, key(o), key(o), [m, o]) : busy(o.col + o.span, m.col, key(o), key(o), [m, o]))) return false;
    sp.from = `${(out ? m : o).id}:${out ? v : oSide}`; sp.to = `${(out ? o : m).id}:${out ? oSide : v}`;
    sp.shaped = true; sp.auto = false; sp.f = {...sp.f, bend: 1};
    return true;
  };
  const marked = specs.filter(sp => isMark(sp.a.kind) || isMark(sp.b.kind));
  for (const sp of marked) if (sp.under) for (const st of [sp.a, sp.b]) if (isMark(st.kind) && holders(st, 'bottom', sp).some(h => !h.sp.auto)) throw new Error(`swimlane(): step "${st.id}" is an event/gateway: only one way back can meet its bottom; write another side with 'id:side'`);
  for (const sp of marked) if (sp.auto && isGate(sp.a.kind) && sp.a.lane !== sp.b.lane && sp.b.col > sp.a.col) via(sp, sp.a); // (iii) a gateway's branch into another lane
  // (iv) one end per side: the author's (a way back, a written side) first, then the nearest row; the others turn into the vertex facing their row, or stay (swimlane-shared-end reports the sides that still have two)
  for (const m of placed) if (isMark(m.kind)) for (const side of ['left', 'right', 'top', 'bottom']) {
    const rank = (h: {sp: MarkSpec; from: boolean}): number => (h.sp.auto ? 1e4 : 0) + Math.abs(key(h.from ? h.sp.b : h.sp.a) - key(m));
    for (const h of holders(m, side).sort((x, y) => rank(x) - rank(y)).slice(1)) via(h.sp, m);
  }
  // where each title goes, after the sides: a title never sits on a side an arrow meets, nor across the last vertical leg of one that comes into the side from the title's row
  const comes = (m: SwimlaneStepBand, side: string, dir: string): boolean => specs.some(sp => sp.b === m && !sp.under && sideOfRef(sp.to) === side && (key(sp.a) - key(m)) * (dir === 'above' ? -1 : 1) > 0);
  const free = (m: SwimlaneStepBand, side: string): boolean => !holders(m, side).length;
  const title = (m: SwimlaneStepBand): [MarkLabel, boolean][] => {
    const gate = isGate(m.kind), ways = (gate ? ['above', 'below'] as const : ['below', 'above'] as const).flatMap(v => (['right', 'left'] as const).map((h): [MarkLabel, boolean] => gate ? [`${v}-${h}`, !comes(m, h, v)] : [v, h === 'right' && free(m, v === 'above' ? 'top' : 'bottom') && !comes(m, 'left', v) && !comes(m, 'right', v)]));
    const [pref, other] = m.kind === 'end' ? ['right', 'left'] as const : ['left', 'right'] as const; // an event: below, above, else beside on a free side, else below
    return gate ? ways : [...ways, [pref, free(m, pref)], [other, free(m, other)], ['below', true]] as [MarkLabel, boolean][];
  };
  for (const m of placed) if (isMark(m.kind)) {
    // no room for an event's title: a flow that comes into its left side from another row turns into the vertex facing that row, which frees the side
    if (!isGate(m.kind) && !title(m).slice(0, -1).some(([, ok]) => ok)) for (const sp of specs) if (sp.b === m && sideOfRef(sp.to) === 'left') via(sp, m);
    const opts = title(m);
    m.markLabel = (opts.find(([, ok]) => ok) ?? must(opts[0]))[0];
  }
  // the sides that two or more ends still share (an author's bend, or more flows than vertices): the check reports them (swimlane-shared-end)
  return placed.flatMap(m => isMark(m.kind) ? ['left', 'right', 'top', 'bottom'].filter(side => holders(m, side).length > 1).map(side => `${m.id}:${side}`) : []);
}

/** `swimlane()` with `cols: 'auto'`: steps carry `kind` / `title` / `body`, the columns follow the flow, and the flows stay in the band. */
const AUTO_STEP_KEYS = ['id', 'lane', 'kind', 'title', 'body', 'icon', 'iconTone', 'tone', 'by'];
function swimlaneAutoOf(lanesIn: SwimlaneLane[], stepsIn: SwimlaneStep[], opts: SwimlaneOpts): SwimlaneAutoBand[] {
  if (!Array.isArray(lanesIn) || lanesIn.length === 0) throw new Error('swimlane(lanes, steps) needs at least one lane');
  if (!Array.isArray(stepsIn) || stepsIn.length === 0) throw new Error('swimlane(lanes, steps) needs at least one step');
  for (const key of ['phases', 'boundaries', 'labelW', 'colGap'] as const) {
    if (opts[key] !== undefined) throw new Error(`swimlane(): ${key} needs explicit columns; drop ${key} or drop cols: 'auto'`);
  }
  if (opts.dir !== undefined && opts.dir !== 'h' && opts.dir !== 'v') throw new Error(`swimlane(): dir must be 'h' or 'v' (got ${String(opts.dir)})`);
  if (opts.fit !== undefined && opts.fit !== 'shrink') throw new Error(`swimlane(): fit must be 'shrink' (got ${String(opts.fit)})`);
  if (opts.dir === 'v' && opts.fit !== undefined) throw new Error("swimlane(): fit: 'shrink' is for the horizontal figure; a vertical one (dir: 'v') takes its column width from the lanes");
  const lanes = opts.laneOrder === undefined ? lanesIn : orderLanes(lanesIn, stepsIn, opts);
  for (const l of lanes) assertFrameTone(l.tone, `swimlane() lane "${l.id}"`, true);
  const nodes: SwimlaneAutoNode[] = stepsIn.map(st => {
    const rec = st as unknown as Record<string, unknown>;
    const id = typeof rec['id'] === 'string' ? rec['id'] : '(missing id)';
    for (const key of ['col', 'span', 'row', 'reveal', 'until']) {
      if (rec[key] !== undefined) throw new Error(`swimlane(): step "${id}" has ${key}, which needs explicit columns; drop ${key} or drop cols: 'auto'${key === 'col' ? " (to set the columns yourself, drop cols: 'auto': kind works with explicit columns too, ADR 0089)" : ''}`);
    }
    for (const key of Object.keys(rec)) {
      // (iconGlyph: internal, the glyph a spec gives with its bundled icon, ADR 0096 D2)
      if (!AUTO_STEP_KEYS.includes(key) && key !== 'iconGlyph') throw new Error(`swimlane(): step "${id}" has ${key}; with cols: 'auto' a step takes ${AUTO_STEP_KEYS.join(', ')} only`);
    }
    const kind = (rec['kind'] ?? 'task') as string;
    if (!AUTO_STEP_KINDS.includes(kind)) throw new Error(`swimlane(): step "${id}" has kind ${String(rec['kind'])} (use ${AUTO_STEP_KINDS.join(' | ')})`);
    if (rec['title'] !== undefined && typeof rec['title'] !== 'string') throw new Error(`swimlane(): step "${id}" title must be a plain string with cols: 'auto'`);
    if (rec['body'] !== undefined && typeof rec['body'] !== 'string') throw new Error(`swimlane(): step "${id}" body must be a plain string with cols: 'auto'`);
    if (rec['tone'] !== undefined && !TREE_TONES.includes(rec['tone'] as string)) throw new Error(`swimlane(): step "${id}" has tone ${String(rec['tone'])} (use ${TREE_TONES.join(', ')})`);
    if ((rec['icon'] !== undefined || rec['iconTone'] !== undefined) && kind !== 'task') throw new Error(`swimlane(): step "${id}" is a ${kind} event/gateway; only a task takes an icon`);
    if (rec['iconTone'] !== undefined && rec['icon'] === undefined) throw new Error(`swimlane(): step "${id}" has iconTone but no icon`);
    return {
      id: st.id as string, lane: st.lane,
      ...(kind === 'task' ? {} : {kind: kind as SwimlaneStepKind}),
      ...(typeof rec['title'] === 'string' ? {label: rec['title']} : {}),
      ...(typeof rec['body'] === 'string' ? {sub: rec['body']} : {}),
      ...(typeof rec['tone'] === 'string' ? {tone: rec['tone'] as EmphasisTone} : {}),
      ...(typeof rec['by'] === 'string' ? {by: rec['by']} : {}),
      ...(st.icon === undefined ? {} : {icon: st.icon, iconGlyph: st.iconGlyph ?? resolveIcon(st.icon, `swimlane() step "${id}" icon`)}),
      ...(st.iconTone === undefined ? {} : {iconTone: st.iconTone}),
    };
  });
  const flows: SwimlaneAutoFlow[] = (opts.flows ?? []).map(f => {
    // a key neither loop names is dropped silently, like the explicit path (which reads only the fields it knows)
    const rec = f as unknown as Record<string, unknown>;
    for (const key of ['chip', 'labelAt', 'bend', 'bendOffset', 'arrow', 'tone']) {
      if (rec[key] !== undefined) throw new Error(`swimlane(): flow ${String(rec['from'])} -> ${String(rec['to'])} has ${key}; with cols: 'auto' a flow takes from, to, label, line only`);
    }
    for (const end of [rec['from'], rec['to']]) {
      if (typeof end === 'string' && end.includes(':')) throw new Error(`swimlane(): flow ${String(rec['from'])} -> ${String(rec['to'])}: 'id:side@t' needs explicit columns; name plain step ids`);
    }
    if (rec['line'] !== undefined && rec['line'] !== 'solid' && rec['line'] !== 'dashed') throw new Error(`swimlane(): flow ${String(rec['from'])} -> ${String(rec['to'])} has line ${String(rec['line'])} (use solid | dashed)`);
    return {from: f.from, to: f.to, ...(f.label === undefined ? {} : {label: f.label}), ...(f.line === undefined ? {} : {line: f.line as 'solid' | 'dashed'}), ...(rec['approval'] === undefined ? {} : {approval: rec['approval'] as SwimlaneAutoFlow['approval']})};
  });
  const focused = opts.focus === undefined ? undefined : resolveFocus(opts.focus, nodes.map(n => n.id), 'swimlane()');
  const toned = focused === undefined ? nodes : (() => {
    const ids = nodes.map(n => n.id), tones = graphTones(ids.length, flows.map(f => [ids.indexOf(f.from), ids.indexOf(f.to)] as const), focused);
    return nodes.map((n, i) => ({...n, tone: must(tones[i])}));
  })();
  const band: SwimlaneAutoBand = {type: 'swimlane', arrange: 'auto', lanes: [...lanes], nodes: toned, flows, ...(focused === undefined ? {} : {focused: [...focused].map(i => must(nodes[i]).id)}), ...(opts.id === undefined ? {} : {id: opts.id}), ...(opts.fit === undefined ? {} : {fit: opts.fit}), ...(opts.dir === 'v' ? {dir: 'v' as const} : {}), ...scopeOpt(opts, 'swimlane()'), ...revealOf(opts)};
  return withAnchors([band], nodes.map(n => n.id));
}

/** swimlane({laneOrder: 'auto'}): the lanes in the order with the shortest hand-offs between them, by the flows swimlane() was given. */
function orderLanes(lanes: SwimlaneLane[], steps: SwimlaneStep[], opts: SwimlaneOpts): SwimlaneLane[] {
  if (opts.laneOrder !== 'auto') throw new Error(`swimlane(): laneOrder must be 'auto' (got ${String(opts.laneOrder)})`);
  if (lanes.length > MAX_LANES_TO_ORDER) throw new Error(`swimlane(): laneOrder: 'auto' orders up to ${MAX_LANES_TO_ORDER} lanes (got ${lanes.length}) — split the figure, or drop laneOrder and order them by hand`);
  const laneOf = new Map(steps.filter(st => st.id !== undefined).map((st): [string, string] => [st.id as string, st.lane]));
  const idx = new Map(lanes.map((l, i) => [l.id, i]));
  // a flow that names an unknown step or lane is reported by the loops below; here it just does not count
  const pairs = (opts.flows ?? []).flatMap((f): [number, number][] => {
    const a = idx.get(laneOf.get(String(f.from).split(':')[0] as string) as string), b = idx.get(laneOf.get(String(f.to).split(':')[0] as string) as string);
    return a === undefined || b === undefined ? [] : [[a, b]];
  });
  const fixed = new Set(lanes.flatMap((l, i) => (l.fixed ? [i] : [])));
  return bestLaneOrder(lanes.length, fixed, pairs).map(i => lanes[i] as SwimlaneLane);
}
