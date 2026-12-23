import {withSource} from './source-ref.ts';
import {must} from './must.ts';
import type {SourceRef} from './source-ref.ts';
// The mutable state a band handler works on while layoutBands() walks the stack top-to-bottom, and the handler type itself.
// Handlers (lib/layout-handlers.ts) take the band, this context and the x / width they are placed at; they push what they lay
// out to `ctx.laidOut`, register anchors, and advance `ctx.y`.

import type {RouteMemo} from './layered-route.ts';
import type {LayoutWork} from './layout-work-budget.ts';
import type {ScopeTable} from './anchor-scope.ts';
import type {AreasBand, LaidOutConnect, ConnectBand} from './types/containers.ts';
import type {DiagramData, Rect, Roles, WidthOf, WrapEnv} from './types/core.ts';
import type {Band, LaidOutBand} from './types/index.ts';
import type {BannerBand, BoxBand, CaptionBand, WrappedRun} from './types/text-bands.ts';
import type {ToneEnv} from './tokens.ts';

/** A band after placeBoxLike(): its own fields plus geometry, wrapped text and (maybe) the tag pill. */
export type Placed<B> = B & Rect & {wrappedRuns: WrappedRun[]; tagBox?: Rect; inkBox?: Rect};

/** What setBox() reads off a box to make its anchor (a frameless node's anchor is its icon). */
export type AnchorSource = Rect & {type?: string; icon?: string; iconAt?: string; iconSize?: number; padY?: number; frame?: false};

/** What row / grouprow need to know about their children when sharing gaps and column slots. */
export type RowLike = {gap: number; cols?: number; justify?: string; children: (Band & {span?: number; col?: number})[]};

/** `wrap` / `keepWords` (WrapEnv): diagram({wrap}) (unset: 'bunsetsu-soft', its tree-like boxes 'phrase' as `nodeWrap`) and diagram({keepWords}), resolved by layoutWith (ADR 0031 §2). */
export interface LayoutCtx extends WrapEnv {
  readonly d: DiagramData;
  readonly roles: Roles;
  readonly widthOf: WidthOf;
  /** The diagram's tone overrides, resolved once by layoutWith (ADR 0031 §2). */
  readonly tones: ToneEnv;
  /** Lazily allocated by the cause handler and shared by the layout's retries. */
  readonly routing: {memo?: RouteMemo; work?: LayoutWork | undefined};
  /** ADR 0070 D7 (U5): the cause bands that took the scaled lines (`seen`, in the order they are laid out); the first `drop` of them are laid with the old lines (see `fitLineScale`). `exchange` (ADR 0073 D1 (g)): whether the order search may take a taller order that crosses less; `taller`: some band took one (set while laying out). */
  readonly lines: {seen: number; drop: number; exchange: boolean; taller: boolean};
  /** The cursor: the y the next band is placed at. */
  y: number;
  readonly laidOut: LaidOutBand[];
  /** id -> {x,y,w,h} */
  readonly anchors: Map<string, Rect>;
  /** a node's anchor is its icon; an arrow leaving its bottom starts under the label */
  readonly nodeBottoms: Map<string, number>;
  /** ids of rows and row columns: anchors that hold other boxes */
  readonly areaIds: Set<string>;
  readonly connects: LaidOutConnect[];
  /** connect()s that came before the boxes they name */
  readonly deferred: ConnectBand[];
  /** Every scoped item of the figure (ADR 0012); empty when no band has a `scope`. */
  readonly scopes: ScopeTable;
  setBox(id: string, c: AnchorSource, h: number): void;
  /** Throws the duplicate-id error. */
  claimed(id: string, what: string): never;
  /** anchors.set(name, rect), after throwing claimed(name, what) when the name is taken. `scope`: the band's own (the name is `scope.id`). */
  register(id: string, rect: Rect, what: string, scope?: string): void;
  placeBoxLike<B extends CaptionBand | BoxBand | BannerBand>(band: B, x: number, y: number, w: number, isBoxLike: boolean, scope?: string): Placed<B>;
  /** Lays `bands` out one after the other at x / width, from the cursor on. */
  originOf(band: Band, y: number): number;
  stack(bands: Band[], x: number, w: number): void;
  /** The gap a row's children are laid out with (grown to fit labelled connectors between them). */
  gapForLabels(band: RowLike, cw: number): number;
  /** The column and row gaps an areas() `cw` wide is laid out with (the same ones the pre-pass walked its cells at). */
  areasGapFor(band: AreasBand, cw: number): {gap: number; rowGap: number};
}

export type BandLayoutHandler<B> = (band: B, ctx: LayoutCtx, x: number, w: number) => void;

/** One handler per band type, each checked against its own band type. */
export type BandLayoutHandlers = {[T in Band['type']]?: BandLayoutHandler<Extract<Band, {type: T}>>};

/** What laying bands out writes into the layout context, copied so that a layout can be taken back (ADR 0049; layoutGroupRow does the same). A new piece of state in LayoutCtx belongs here. */
export function snapshotCtx(ctx: LayoutCtx) {
  return {n: ctx.laidOut.length, y: ctx.y, seen: ctx.lines.seen, anchors: new Map(ctx.anchors), nodeBottoms: new Map(ctx.nodeBottoms), areaIds: new Set(ctx.areaIds), connects: ctx.connects.length, deferred: ctx.deferred.length, scopes: new Map([...ctx.scopes.byBare].map(([k, v]) => [k, [...v]]))};
}
export function restoreCtx(ctx: LayoutCtx, s: ReturnType<typeof snapshotCtx>): void {
  ctx.laidOut.length = s.n; ctx.y = s.y; ctx.lines.seen = s.seen;
  ctx.anchors.clear(); for (const [k, v] of s.anchors) ctx.anchors.set(k, v);
  ctx.nodeBottoms.clear(); for (const [k, v] of s.nodeBottoms) ctx.nodeBottoms.set(k, v);
  ctx.areaIds.clear(); for (const k of s.areaIds) ctx.areaIds.add(k);
  ctx.connects.length = s.connects; ctx.deferred.length = s.deferred;
  ctx.scopes.byBare.clear(); for (const [k, v] of s.scopes) ctx.scopes.byBare.set(k, v);
}

/** Propagate a band's source to its output without replacing more specific child sources. */
export function markPlacedSource(laidOut: LaidOutBand[], start: number, source: SourceRef | undefined): void {
  if (!source) return;
  for (let i = start; i < laidOut.length; i++) {
    const placed = must(laidOut[i]);
    withSource(placed, source);
    if ('children' in placed) for (const child of placed.children) withSource(child, source);
  }
}
