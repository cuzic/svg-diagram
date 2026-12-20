// fitWidth: try the ways a layered figure can be made to fit its width, in order, and say what was tried when none does (ADR 0010).
// It wraps layeredAttempt (lib/layered-route.ts) and owns no placement or routing: each attempt is a function the caller supplies.
import type {FitApplied} from './types/diagrams.ts';
import type {LayeredLayout} from './graph-layout.ts';
import {must} from './must.ts';
import {splitByHeight, splitWidest} from './fit-split.ts';

/** What an attempt has to give back: the part of layeredAttempt's result that fitWidth reads. */
/** The layers a result's layout folded (a result with a `lay`), if any. */
const foldedOf = (r: FitResult): {layer: number; rows: number}[] => (r as {lay?: {folded?: {layer: number; rows: number}[]}}).lay?.folded ?? [];

export interface FitResult {
  size: {w: number; h: number};
  score: {crossings: number; bends: number};
}

export interface FitAttempt<R extends FitResult> {
  /** How the failure message names it, e.g. `dir 'up' (as written)`, `maxNodeW 130`. */
  label: string;
  run: () => R;
  /** What the attempt changed from the author's figure (recorded when it is the one chosen). The first attempt, as written, has none. */
  applied?: FitApplied[];
}

export interface FitOpts<R extends FitResult> {
  /** first: the first attempt that fits (a figure that already fits is never touched). best: of the attempts that fit (and are not too tall), the best score; a tie goes to the earlier one. */
  mode: 'first' | 'best';
  /** The tallest a figure may be (a canvas height or the slide's `maxDisplayHeight`; both modes skip an attempt taller than it). None: width only. */
  heightBudget?: number;
  /** The width an attempt takes up when that is not `size.w` (a state diagram's loops hang out beside it). */
  widthOf?: (r: R) => number;
}

/** `fitsWidth`: the unrounded width fit (`w` is rounded up, so it cannot tell an attempt 0.3px over from one that fit). */
export interface Tried {label: string; w: number; h: number; fitsWidth?: boolean}

export type Fitted<R extends FitResult> =
  | {ok: true; result: R; index: number; /** what the chosen attempt changed */ applied: FitApplied[]; tried: Tried[]}
  | {ok: false; tried: Tried[]; /** every attempt's result, in the order of `tried` */ results: R[]};

/** Half a pixel of slack, as the layouts themselves allow (`maxAcross: w + 0.5`). */
const SLACK = 0.5;

const lexLess = (a: FitResult['score'], b: FitResult['score']): boolean => a.crossings < b.crossings || (a.crossings === b.crossings && a.bends < b.bends);

/**
 * Runs the attempts in order. `first` stops at the first that fits `w` (the rest are not run); `best` runs them all and keeps the best of
 * those that fit `w` and the height budget. Every attempt that ran is in `tried`, with its width and height, whether or not it was chosen.
 */
export function fitWidth<R extends FitResult>(w: number, attempts: readonly FitAttempt<R>[], opts: FitOpts<R>): Fitted<R> {
  const widthOf = opts.widthOf ?? ((r: R) => r.size.w);
  const tried: Tried[] = [], results: R[] = [];
  let best: {result: R; index: number} | undefined;
  for (const [index, a] of attempts.entries()) {
    const result = a.run();
    results.push(result);
    const width = widthOf(result);
    tried.push({label: a.label, w: Math.ceil(width), h: Math.ceil(result.size.h), fitsWidth: width <= w + SLACK});
    if (width > w + SLACK) continue;
    if (opts.heightBudget !== undefined && result.size.h > opts.heightBudget + SLACK) continue;
    if (opts.mode === 'first') return {ok: true, result, index, applied: a.applied ?? [], tried};
    if (!best || lexLess(result.score, best.result.score)) best = {result, index};
  }
  if (!best) return {ok: false, tried, results};
  return {ok: true, result: best.result, index: best.index, applied: must(attempts[best.index]).applied ?? [], tried};
}

/**
 * The message for a figure no attempt fitted: what was tried with its width, what was not tried and why, and one fix.
 *   causeTree(): the figure does not fit 900px.
 *     tried: dir 'up' (as written) 1460px; dir 'right' 1180px
 *     not tried: dir 'right' (dir is explicit; write dir: 'auto' to let it change)
 *     fix: dir: 'auto', or widen the figure (diagram({width: 1100}))
 */
export function fitFailure(who: string, w: number, tried: readonly Tried[], fix: string, notTried: readonly string[] = [], heightBudget?: number, split?: string, frame?: Frame): string {
  // a figure that fits the width but is too tall is a height failure: say so (ADR 0019 D2)
  const tooTall = heightBudget !== undefined && tried.some(t => t.fitsWidth ?? t.w <= w + 0.5);
  const m = marginsOf(w, frame), least = Math.min(...tried.map(t => t.w));
  // the band fills the diagram: name the width it was given as what is left of the diagram's, and the diagram width the narrowest attempt needs
  const name = frame?.canvas ? 'canvas.width' : 'diagram width';
  const inside = m === undefined || !tried.length ? '' : `, the width inside the margins (${name} ${must(frame).width} − margins ${m}): the narrowest attempt needs ${name} ${Math.ceil(least + m)} or more`;
  const lines = [tooTall ? `${who}: the figure does not fit ${Math.round(w)}px wide by ${Math.round(heightBudget)}px tall (every attempt that fits the width is too tall).` : `${who}: the figure does not fit ${Math.round(w)}px${inside}.`];
  if (tried.length) lines.push(`  tried: ${tried.map(t => `${t.label} ${t.w}px wide, ${t.h}px tall`).join('; ')}`);
  if (notTried.length) lines.push(`  not tried: ${notTried.join('; ')}`);
  lines.push(`  fix: ${fix}`);
  if (split) lines.push(`  split: ${split}`);
  return lines.join('\n');
}

/** The diagram a band was laid out in (its width and both margins), told to a failure by the code that set the band's width. */
export interface Frame {width: number; margins: number; /** The width is the canvas's (`diagram({canvas})`). */ canvas?: boolean}
/** The diagram's margins when the band was given the whole width inside them (a band in a column or a group is not: undefined). */
export const marginsOf = (w: number, frame?: Frame): number | undefined => frame && Math.abs(frame.width - frame.margins - w) < 0.5 ? frame.margins : undefined;

/** The fix that widens the figure to `width`: the canvas's width on a canvas. */
export const widenTo = (width: number, frame?: Frame): string => frame?.canvas ? `widen the canvas (canvas.width ${width})` : `widen the figure (diagram({width: ${width}}))`;

/** A width to suggest in a fix: the narrowest tried figure, rounded up to the next 20px and plus the margins the caller gives. */
export function widerThan(tried: readonly Tried[], margins = 0): number {
  const least = Math.min(...tried.map(t => t.w));
  return Math.ceil((least + margins) / 20) * 20;
}

/** One phrase for the `auto-fit-applied` rule: what changed and what it did to the width. */
export function describeApplied(a: FitApplied): string {
  const was = a.wasW === undefined ? '' : `(${a.wasW}→${a.nowW ?? '?'}px)`;
  if (a.what === 'fold') return `層 ${a.to} を折り返した${was}`;
  if (a.what === 'maxNodeW') return `maxNodeW を ${a.from}→${a.to} に${Number(a.to) < Number(a.from) ? '縮めた' : '広げた'}${was}`;
  return `dir を ${a.from} から ${a.to} に変えた${was}`;
}

/** What an attempt changed, with the widths filled in: the figure as first tried (`tried[0]`) against the one chosen. */
export function withWidths(applied: readonly FitApplied[], tried: readonly Tried[], index: number): FitApplied[] {
  return applied.map(a => ({...a, wasW: must(tried[0]).w, nowW: must(tried[index]).w}));
}

/** The widths a node may grow to, widest first, when a figure has to be narrowed to fit (ADR 0010 D1). Below the last the text breaks into one or two characters a line. */
export const NARROWING = [200, 160, 130, 110];
const WIDEST = must(NARROWING[0]);
/** `maxNodeW: 'auto'` (ADR 0019 D2): widest first, 10px apart. The first that fits the width and the height budget is kept: fewer lines in a node, a shorter figure. */
export const AUTO_GRID = Array.from({length: 17}, (_, i) => 260 - i * 10);

export interface LayoutPlan<D extends string, R extends FitResult> {
  /** `causeTree()`, `stateDiagram()`: the start of the failure message. */
  who: string;
  /** The width the figure has. */
  w: number;
  /** The direction as laid out when nothing changes (the written one, or the default). */
  start: D;
  /** diagram({keepWords}) (ADR 0029 D3): every attempt is tried with the katakana floor first, then without; `build` gets which as `floor`. */
  keepWords: boolean;
  /** The other axis, tried when the author left `dir` out or wrote 'auto'. None: the axis is kept (a cause tree). */
  alt?: D;
  /** Said when `alt` is none: why. */
  axisKept?: string;
  /** `dir` is written as a direction: nothing is changed. */
  explicitDir: boolean;
  /** How `dir` was not written: left out (a warning) or 'auto' (a note). */
  mode: 'omitted' | 'auto';
  /** The component can fold a layer into rows (ADR 0010 D7; `build` takes the row limit as its fourth argument). Only a figure whose layers lie across its width. */
  foldable?: boolean;
  /** The author's `fold`: true allows folding also when `dir` is written, false forbids it. */
  fold?: boolean;
  /** A written maxNodeW is not narrowed. */
  maxNodeW?: number;
  /** Try this node width only, and fold only if `folded`: a search laying out other orders of a figure keeps the figure's frame, so any other width or fold would be set aside (ADR 0053). */
  sameFit?: {width: number; folded: boolean};
  /** `maxNodeW: 'auto'` (ADR 0019 D2): the widest node width that fits the width (and the height budget) is looked for, from AUTO_GRID, also when `dir` is written; folding is the last resort. */
  autoWidth?: boolean;
  /** false: the component has no node width to narrow (a class diagram). */
  narrow?: boolean;
  /** true: the figure has no `dir` (a mindmap): the labels leave it out. */
  noDir?: boolean;
  /** One attempt. `floor`: whether this attempt keeps katakana words whole (always false when the diagram did not ask for keepWords). */
  build: (dir: D, maxW: number, floor: boolean, fold?: number) => R;
  widthOf?: (r: R) => number;
  heightBudget?: number;
  /** The layout of a result (a layered figure's `lay`, whose layers lie along the height when `vertical`): the failure message then says where to split the figure. */
  layoutOf?: (r: R) => {lay: LayeredLayout; vertical: boolean};
  /** 'best' (dir: 'auto' with an axis to choose): the best score; otherwise the first that fits. */
  best?: boolean;
  /** More lines for "not tried". */
  notTried?: string[];
  /** The one fix to name when the figure is not given as an explicit dir; default: a wider figure, or splitting it when that is a lot wider. */
  fix?: string;
  /** Set when the figure carries tags: a tag row only widens a box, so the fix also names shortening them. Unset (no tags) leaves the message as it was. */
  tagsHint?: boolean;
}

/** The widths a folded figure is cut to, as shares of its width (the first that fits is kept): the settling of the rows between their neighbours can push it wider than one row. */
const FOLD_SHARES = [1, 0.85, 0.7, 0.55];

/**
 * Lays a figure out in the ways ADR 0010 D1 allows and returns the first (or best) that fits `w`, with what was changed to get there.
 * Throws, with what was tried and one fix, when none fits. A figure that fits as written is attempt 0 and changes nothing.
 */
export function fitLayout<D extends string, R extends FitResult>(plan: LayoutPlan<D, R>): {result: R; applied: FitApplied[]} {
  const got = planFit(plan);
  if (!got.ok) throw noFitError(got.failure);
  return {result: got.result, applied: got.applied};
}

/** What `planFit` found: the layout that fits, or why none does (the message is made when asked for: a search that drops the figure never builds it). */
export type FitOutcome<R> = {ok: true; result: R; applied: FitApplied[]} | {ok: false; failure: (frame?: Frame) => string};

/** A figure that fits none of the ways ADR 0010 D1 allows, as the layout of a band returns it to a search that sets it aside (`failure` says what was tried, as `fitLayout` throws it). Told from a layout by `noFit`. */
export type NoFit = {readonly noFit: true; readonly failure: (frame?: Frame) => string};
export const isNoFit = <T extends object>(r: T | NoFit): r is NoFit => 'noFit' in r;
/** The layout, or the error `fitLayout` would have thrown: where no search is left to set the figure aside. */
export const fitOrThrow = <T extends object>(r: T | NoFit): T => { if (isNoFit(r)) throw noFitError(r.failure); return r; };
/** The error keeps its `failure`, so the code that knows the diagram's width can say it again with the margins (lib/core.ts). */
const noFitError = (failure: (frame?: Frame) => string): Error => Object.assign(new Error(failure()), {failure});

/** `fitLayout` without the throw: a figure that fits none of the ways is an answer, not an error (a search that tries several figures sets it aside). */
export function planFit<D extends string, R extends FitResult>(plan: LayoutPlan<D, R>): FitOutcome<R> {
  const narrow = plan.narrow !== false;
  const alt = plan.alt !== plan.start ? plan.alt : undefined;
  const free = !plan.explicitDir;
  const dirs: D[] = free && alt !== undefined ? [plan.start, alt] : [plan.start];
  const allWidths = plan.autoWidth ? AUTO_GRID : narrow && free && plan.maxNodeW === undefined ? NARROWING : [plan.maxNodeW ?? WIDEST];
  // a search that lays the same figure out again and again starts where the first layout fitted: the wider widths did not fit it (ADR 0053)
  const same = plan.sameFit;
  const widths = same && allWidths.includes(same.width) ? [same.width] : allWidths;
  const widthMode = plan.autoWidth ? 'auto' as const : plan.mode, from0 = plan.autoWidth ? WIDEST : must(allWidths[0]); // what the figure would have had: the default node width
  // keepWords (ADR 0029 D3): every attempt is tried with the floor (no katakana word broken) first; only when none fits, without it. The order keeps what a figure
  // looked like without the option: narrower with the floor, narrower without, then folded with, folded without (a fold is the last resort in both).
  const floors = plan.keepWords ? [true, false] : [false];
  const suffix = (floor: boolean): string => plan.keepWords && !floor ? ', words may break' : '';
  const narrowing = (floor: boolean): FitAttempt<R>[] => {
    const list: FitAttempt<R>[] = [];
    for (const mw of widths) for (const d of dirs) {
      const applied: FitApplied[] = [];
      if (d !== plan.start) applied.push({what: 'dir', from: plan.start, to: d, mode: plan.mode});
      if (mw !== from0) applied.push({what: 'maxNodeW', from: from0, to: mw, mode: widthMode});
      const note = list.length || plan.autoWidth ? '' : plan.explicitDir || plan.maxNodeW !== undefined ? ' (as written)' : ' (default)';
      list.push({label: `${plan.noDir ? '' : `dir '${d}'`}${narrow ? `${plan.noDir ? '' : ', '}maxNodeW ${mw}` : ''}${note}${suffix(floor)}`, run: () => plan.build(d, mw, floor), applied});
    }
    return list;
  };
  // Folding (ADR 0010 D7), the last attempt: a layer wider than the figure is cut into rows, at the narrowest node width, the axis kept. `fold: true` also when `dir` is written.
  const canFold = plan.foldable === true && plan.fold !== false && (same === undefined || same.folded);
  const folding = (floor: boolean): FitAttempt<R>[] => {
    const list: FitAttempt<R>[] = [];
    if (canFold && (plan.fold === true || free || plan.autoWidth)) {
      const mw = must(widths[widths.length - 1]), d = plan.start;
      for (const share of FOLD_SHARES) {
        const applied: FitApplied[] = [];
        if (mw !== from0) applied.push({what: 'maxNodeW', from: from0, to: mw, mode: widthMode});
        list.push({label: `dir '${d}', maxNodeW ${mw}, fold${share < 1 ? ` ${Math.round(share * 100)}%` : ''}${suffix(floor)}`, applied, run: () => {
          const r = plan.build(d, mw, floor, plan.w * share + 0.5);
          for (const f of foldedOf(r)) applied.push({what: 'fold', from: f.rows, to: f.layer + 1, mode: plan.autoWidth ? 'auto' : plan.explicitDir ? 'written' : plan.mode});
          return r;
        }});
      }
    }
    return list;
  };
  // without the option there is one stage (as before); with it, four, each only when the one before found nothing that fits
  const stages: FitAttempt<R>[][] = floors.length === 1 ? [[...narrowing(false), ...folding(false)]] : [narrowing(true), narrowing(false), folding(true), folding(false)];
  const fitOpts = {mode: plan.best ? 'best' as const : 'first' as const, ...(plan.heightBudget === undefined ? {} : {heightBudget: plan.heightBudget}), ...(plan.widthOf ? {widthOf: plan.widthOf} : {})};
  const allTried: Fitted<R>['tried'] = [], allResults: R[] = [];
  for (const stage of stages.filter(s => s.length)) {
    const got = fitWidth(plan.w, stage, fitOpts);
    if (got.ok) return {ok: true, result: got.result, applied: withWidths(got.applied, [...allTried, ...got.tried], allTried.length + got.index)};
    allTried.push(...got.tried); allResults.push(...got.results);
  }
  return {ok: false, failure: (frame?: Frame) => {
    const fitted = {ok: false as const, tried: allTried, results: allResults};
    const notTried: string[] = [];
    if (plan.explicitDir) notTried.push(`${alt !== undefined ? `dir '${alt}'${narrow ? ' and ' : ''}` : ''}${narrow ? 'narrower nodes' : ''} (dir is explicit; write dir: 'auto' to let ${alt !== undefined || narrow ? 'them' : 'it'} change)`);
    else if (narrow && !plan.autoWidth && plan.maxNodeW !== undefined) notTried.push(`narrower nodes (maxNodeW is explicit: ${plan.maxNodeW})`);
    if (!plan.explicitDir && alt === undefined && plan.axisKept) notTried.push(plan.axisKept);
    if (plan.foldable && plan.fold === false) notTried.push('folding a layer into rows (fold is written: false)');
    notTried.push(...(plan.notTried ?? []));
    const tooTall = plan.heightBudget !== undefined && fitted.tried.some(t => t.fitsWidth ?? t.w <= plan.w + 0.5);
    const wider = widerThan(fitted.tried, marginsOf(plan.w, frame) ?? 40);
    const fix = tooTall ? 'split the figure in two (fewer entities or fewer layers), or give the canvas more height' : plan.explicitDir ? `dir: 'auto', ${canFold && plan.fold === undefined ? 'or fold: true (a layer wider than the figure is cut into rows, the direction stays), ' : ''}or ${widenTo(wider, frame)}` : plan.fix ?? (wider > 1400 ? 'split the figure in two (fewer entities on one level)' : widenTo(wider, frame));
    // where to split (ADR 0019 D3): a height failure by the first attempt that fits the width, a width failure by the narrowest one that did not fold
    let split: string | undefined;
    if (plan.layoutOf) {
      const results = fitted.results, lays = results.map(plan.layoutOf);
      if (tooTall) {
        const i = fitted.tried.findIndex(t => t.fitsWidth ?? t.w <= plan.w + 0.5); // the test `tooTall` made: the width as measured, not as rounded up
        const at = must(lays[i]);
        if (at.vertical && plan.heightBudget !== undefined) split = splitByHeight(at.lay, plan.heightBudget);
      } else {
        const unfolded = results.map((r, i) => ({r, i})).filter(({i}) => !must(fitted.tried[i]).label.includes('fold'));
        const narrowest = unfolded.sort((a, b) => must(fitted.tried[a.i]).w - must(fitted.tried[b.i]).w)[0];
        if (narrowest) split = splitWidest(must(lays[narrowest.i]).lay);
      }
    }
    return fitFailure(plan.who, plan.w, fitted.tried, plan.tagsHint && !tooTall ? `${fix}, or shorten / drop the tags` : fix, notTried, plan.heightBudget, split, frame);
  }};
}
