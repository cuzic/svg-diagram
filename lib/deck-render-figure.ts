import {applyConfig} from './config.ts';
import {renderDeckSpec} from './deck-render-spec.ts';
import {SpecError} from './spec-kit.ts';
import {layoutIssue} from './spec-result.ts';
import {columnFallbackWarning, columnFigurePath, columnSpec, figurePath, padless, sourceLabel} from './deck-spec-core.ts';
import {contentWidth, DOC_LAYOUT_WIDTH, fillFlags, fillSearch, stretchColumns, stretchToRoom, widenDiagram, type DrawnFigure} from './deck-layout.ts';
import path from 'node:path';
import {configureMeasure} from './measure.ts';
import {growFigure} from './deck-grow.ts';
import {FILL_WIDTH_RULE, FULL_WIDTH_RULE, fillWidthMessage, fillWidthNote, fullWidthMessage} from './deck-fill-width.ts';
import {PAD_FLOOR} from './tokens.ts';
import {askTextSize} from './flow-grow.ts';
import {definitionFor} from './full-definitions.ts';
import {formatBuildError} from './error-format.ts';
import type {Diagram} from './types/core.ts';
import {videoDiagram, type DeckVideo} from './deck-video.ts';
import type {Config} from './types/project.ts';
import type {RenderResult} from './types/verdicts.ts';

/** A drawing as `fillSearch` takes it: its size (without its `inset` on either side, ADR 0147 D2) and the rules it raised. */
const measured = (r: RenderResult, inset = 0) => ({ok: true as const, w: contentWidth(Math.max(96, r.laidOut.width), inset), h: Math.max(96, r.laidOut.canvasHeight), value: r, flags: fillFlags(r.verdict)});
/** A drawing as `growFigure` takes it: its size on the slide, the rules it raised, whether it has no problem (ADR 0085 D2). */
const sized = (r: RenderResult, inset = 0) => ({...measured(r, inset), clean: r.verdict.problems.length === 0, r});

const isSpecObject = (spec: unknown): boolean => typeof spec === 'object' && spec !== null && !Array.isArray(spec);

/** The diagram with larger labels asked of the parts that can use them (ADR 0085 D2); as it is without a size. */
const askedDiagram = (d: Diagram, size?: number): Diagram => { askTextSize(d.bands, size, definitionFor); return d; };

/** A figure drawn as a deck slide's figure is sized to its slot, not to a document's text column: `doc-width` does not apply to it. */
function forSlide(r: RenderResult): RenderResult {
  const v = r.verdict;
  if (!v.findings.some(f => f.rule === 'doc-width')) return r;
  return {...r, verdict: {...v, findings: v.findings.filter(f => f.rule !== 'doc-width'), warnings: v.warnings.filter(w => !w.startsWith('[doc-width] '))}};
}

/**
 * A figure drawn (a .ts source from `source`, else the spec `spec`), or the problems with it, each with its place: slide i's figure, or
 * with `column` the figure of its column j. With `columnPx` (the column's width), a spec that gives no width of its own is laid out at the
 * column's width; when it does not fit there, it is drawn at the document's width and `fallback` says so (ADR 0059).
 */
export async function renderDeckFigure(i: number, spec: unknown, source: string | undefined, cfg: Config, opts: {fresh?: boolean; /** ADR 0148: the named export `source` draws (its default export when left out). */ name?: string; column?: number; columnPx?: number; /** ADR 0106 D1: a .ts figure laid out at this width (its own when left out). */ sourceWidth?: number; /** ADR 0106 D1: the .ts figures already read in this render, by path (each is read once, then laid out at each width from a copy). */ loaded?: Map<string, Promise<Diagram>>; fill?: {box: {w: number; h: number}; cap: number}; /** ADR 0106 D5: a spec laid out at this width past 940 (the search for the `deck-fill-width` warning). */ wide?: number; /** ADR 0085 D2: the slide's room for this figure, to draw its labels larger when that makes them larger on the slide (also when it is not 'fill'). */ grow?: {box: {w: number; h: number}; cap: number}; /** ADR 0085 D2: draw the labels of the parts that can use it up to this size (the second drawing). */ textSize?: number; /** ADR 0147: a figure under 'full': drawn with no margin left and right, then (the slide's one figure, with `fill`) laid out as wide as its room (a column's: widenColumnFigures, D7); `warn` when the slide says 'full' itself (D8). */ full?: {warn: boolean}} = {}): Promise<{ok: true; result: RenderResult; fallback?: string; /** ADR 0106 D5: the `deck-fill-width` warning. */ fillWidth?: string; /** ADR 0147 D8: the `deck-full-width` warning. */ fullWidth?: string; /** ADR 0147 D2: the margin left and right inside the figure that may go into the slide's (0 when left out). */ inset?: number; /** ADR 0085 D2: the label size it was drawn with, when larger (ADR 0147 D7 widens a column's figure with it). */ textSize?: number} | {ok: false; errors: string[]}> {
  const j = opts.column, at = (p: string | null) => j === undefined ? figurePath(i, p) : columnFigurePath(i, j, p);
  /** The .ts figure, read once (ADR 0106 D1): a watcher's fresh read makes a new copy of its modules each time. */
  const loaded = opts.loaded ?? new Map<string, Promise<Diagram>>(), load = loadOnce(loaded, cfg, opts.fresh);
  // ADR 0147 D2: a figure whose width the deck can choose loses its margin left and right once, here, so every drawing below is of the same figure
  const inset = opts.full ? await insetOf(spec, source, load, opts.name) : 0, bare = inset > 0;
  if (bare && !source) spec = padless(spec);
  /** The .ts figure at layout width `width` (its own when undefined), from a copy: the figure read is never changed. */
  const sourceAt = async (src: string, width: number | undefined): Promise<Diagram> => {
    const d = {...await load(src, opts.name)};
    if (bare) d.padX = 0;
    if (width !== undefined) delete d.fitWidth; // ADR 0106 D5: a figure's width: 'fit' left out with its width
    return width === undefined ? d : width > DOC_LAYOUT_WIDTH ? widenDiagram(d, width) : Object.assign(d, {width});
  };
  /** `sourceWidth`: a .ts figure's layout width, null for its own; left out, `opts.sourceWidth`. */
  const draw = async (s: unknown, wide?: number, textSize?: number, sourceWidth: number | null | undefined = opts.sourceWidth): Promise<{ok: true; result: RenderResult} | {ok: false; errors: string[]; why: string}> => {
    try {
      if (!source) {
        const selected = await renderDeckSpec(s, cfg, wide, textSize);
        if (selected) return {ok: true, result: forSlide(selected)};
      }
      const {renderSlideFigure} = await import('./dsl/render.ts');
      const d: Diagram = source ? await sourceAt(source, sourceWidth ?? undefined)
        : applyConfig(askedDiagram(widenDiagram((await import('./spec.ts')).specToDiagram(s), wide), textSize), cfg);
      return {ok: true, result: forSlide(await renderSlideFigure(d, {name: `slide${i + 1}${j === undefined ? '' : `-${j + 1}`}.svg`, budget: 'cacheOnly'}))};
    } catch (e) {
      if (e instanceof SpecError) return {ok: false, errors: e.issues.map(x => `${at(x.path)}: ${x.message}`), why: e.issues[0]?.message ?? ''};
      return {ok: false, errors: [formatBuildError(source ? sourceLabel(source, opts.name) : at(''), source ? e : new Error(layoutIssue(s, e).message))], why: e instanceof Error ? e.message : String(e)};
    }
  };
  /** ADR 0085 D2: `result` (drawn at layout width `at`, or the spec's own) drawn again with larger labels when that comes out larger on the slide. */
  const grown = async (s: unknown, result: RenderResult, room: {box: {w: number; h: number}; cap: number} | undefined, at: number | undefined): Promise<{result: RenderResult; textSize?: number}> => {
    if (source || !room) return {result};
    let asked: number | undefined;
    const out = await growFigure(s, sized(result, inset), room.box, room.cap, async size => {
      asked = size;
      const again = await draw(at === undefined || at > DOC_LAYOUT_WIDTH ? s : {...(s as object), width: at}, at !== undefined && at > DOC_LAYOUT_WIDTH ? at : undefined, size);
      return again.ok ? sized(again.result, inset) : null;
    });
    return out.r === result ? {result} : {result: out.r, textSize: asked};
  };
  /** ADR 0147 D3 (2., 3.): the slide's one figure under 'full' (`result`, with the larger labels `textSize` when it was drawn so) laid out again as wide as its room; a column's is widened once all are drawn (D7). */
  const widened = async (s: unknown, result: RenderResult, textSize: number | undefined): Promise<{result: RenderResult; fullWidth?: string}> => {
    if (!bare || !opts.fill || j !== undefined || result.verdict.problems.length) return {result};
    const {box, cap} = opts.fill, from = measured(result, inset), k = Math.min(box.w / from.w, box.h / from.h, cap);
    const out = await stretchToRoom(box, k, from, async width => {
      const r = await (source ? draw(s, undefined, textSize, width) : width > DOC_LAYOUT_WIDTH ? draw(s, width, textSize) : draw({...s as object, width}, undefined, textSize));
      return r.ok ? measured(r.result, inset) : {ok: false, why: r.why};
    }, inset, cap);
    const said = out.miss && opts.full?.warn && !cfg.accept?.[FULL_WIDTH_RULE] ? fullWidthMessage(out.miss) : undefined;
    return {result: out.value, ...(said ? {fullWidth: said} : {})};
  };
  // 'fill' (ADR 0060): a spec that gives no width of its own is laid out at the width that draws it largest in its room, and so is a .ts
  // figure whose diagram() gives none (ADR 0106 D1)
  const searchable = opts.fill && (source ? await sourceSearchable(load, source, opts.name) : typeof spec === 'object' && spec !== null && !Array.isArray(spec) && (spec as {width?: unknown}).width === undefined);
  if (opts.fill && searchable) {
    let errors: string[] = [];
    const found = await fillSearch(opts.fill.box, opts.fill.cap, async width => {
      const r = await (source ? draw(spec, undefined, undefined, width) : width === null ? draw(spec) : width > DOC_LAYOUT_WIDTH ? draw(spec, width) : draw({...spec as object, width}));
      if (!r.ok) { if (width === null || width > DOC_LAYOUT_WIDTH) errors = r.errors; // the widest width tried names what the slide could not hold (B6)
         return {ok: false, why: r.why}; }
      return measured(r.result, inset);
    }, undefined, false, inset);
    if (!found.ok) return {ok: false, errors};
    const said = j !== undefined && found.width === null && found.narrower ? columnFallbackWarning(found.narrower.width, found.narrower.why) : undefined;
    const g = await grown(spec, found.value, opts.fill, found.width === null ? undefined : found.width);
    const wide = await widened(spec, g.result, g.textSize);
    return {ok: true, result: wide.result, ...(said ? {fallback: said} : {}), ...(wide.fullWidth ? {fullWidth: wide.fullWidth} : {}), ...(inset ? {inset} : {}), ...(g.textSize ? {textSize: g.textSize} : {})};
  }
  const narrow = j !== undefined && !source && opts.columnPx !== undefined ? columnSpec(spec, opts.columnPx) : {spec, auto: null};
  const first = await draw(narrow.spec, opts.wide, opts.textSize);
  if (narrow.auto === null) {
    if (!first.ok) return {ok: false, errors: first.errors};
    // ADR 0106 D5: a 'fill' figure that keeps the width it gives, told when leaving that out would fill its room better (compared as
    // drawn, before ADR 0085's larger labels)
    const said = opts.fill && !first.result.verdict.problems.length ? await fillWidthWarning(i, spec, source, cfg, first.result, opts.fill, {fresh: opts.fresh, column: j, loaded, ...(opts.full ? {full: opts.full} : {}), ...(opts.name ? {name: opts.name} : {})}) : undefined;
    // ADR 0147 D4: a figure that gives its own width is laid out at it first, then widened as one the deck searched
    const g = await grown(narrow.spec, first.result, opts.grow, undefined);
    const wide = await widened(narrow.spec, g.result, g.textSize);
    return {ok: true, result: wide.result, ...(said ? {fillWidth: said} : {}), ...(wide.fullWidth ? {fullWidth: wide.fullWidth} : {}), ...(inset ? {inset} : {}), ...(g.textSize ? {textSize: g.textSize} : {})};
  }
  // a problem that only the deck's own choice of width brings is like a spec error at that width: draw at the document's width and say so (ADR 0059 D3, never an error)
  const firstProblem = first.ok ? first.result.verdict.problems[0] : undefined;
  if (first.ok && firstProblem === undefined) return {ok: true, result: (await grown(narrow.spec, first.result, opts.grow, undefined)).result};
  const wide = await draw(spec);
  if (!wide.ok) return {ok: false, errors: wide.errors};
  // both have problems: report the figure's own (at the width it would have without the column)
  return {...wide, fallback: columnFallbackWarning(narrow.auto, first.ok ? firstProblem as string : first.why)};
}

/** ADR 0124: the video figures as diagrams in `loaded` (by their video file, as `sources` names them), so they are drawn as .ts figures are. */
export function seedVideos(loaded: Map<string, Promise<Diagram>>, videos: ReadonlyMap<string, DeckVideo> | undefined, cfg: Config): Map<string, Promise<Diagram>> {
  for (const v of videos?.values() ?? []) if (!loaded.has(v.src)) loaded.set(v.src, Promise.resolve(applyConfig(videoDiagram(v), cfg)));
  return loaded;
}

/** ADR 0148 D3: each file's module, imported once per render (`read`, the render's map of figures): two exports of one file share its values. */
const modules = new WeakMap<Map<string, Promise<Diagram>>, Map<string, Promise<Record<string, unknown>>>>();

/** A reader of .ts figures that reads each (a file's default export, or `name`) once into `loaded` (ADR 0106 D1): a watcher's fresh read makes a new copy of its modules each time. */
function loadOnce(loaded: Map<string, Promise<Diagram>>, cfg: Config, fresh?: boolean): (src: string, name?: string) => Promise<Diagram> {
  return (src, name) => {
    const key = sourceLabel(src, name), known = loaded.get(key);
    if (known) return known;
    let mods = modules.get(loaded);
    if (!mods) modules.set(loaded, mods = new Map());
    configureMeasure(cfg);
    const ls = import('./load-source.ts');
    let mod = mods.get(src);
    if (!mod) mods.set(src, mod = ls.then(m => m.importModule(src, {fresh})));
    const read = Promise.all([ls, mod]).then(([m, got]) => {
      const d = applyConfig(m.deckExport(got, src, name), cfg);
      d.sourceDir ??= path.dirname(src); // image() reads a relative path next to the source (resolveImages)
      return d;
    });
    loaded.set(key, read);
    return read;
  };
}

/**
 * ADR 0106 D5: the `deck-fill-width` warning for figure `spec` / `source` on a 'fill' slide, drawn at the width it gives (`written`) in
 * `room`; undefined when it gives none (the deck searched it), when the search is not worth it or finds too little, and when it is accepted:
 * by the .ts figure's diagram({accept}), or by the project's `accept` (the only way for a spec). Each width is drawn with the figure's own
 * width left out (a .ts figure's `canvas`, `fill` or `slide` is more than a width: such a figure is not searched).
 */
export async function fillWidthWarning(i: number, spec: unknown, source: string | undefined, cfg: Config, written: RenderResult, room: {box: {w: number; h: number}; cap: number}, opts: {fresh?: boolean; column?: number; loaded?: Map<string, Promise<Diagram>>; /** ADR 0148 */ name?: string; /** ADR 0147 D2: drawn as a 'full' slide's figure (no margin left and right), its widths compared without the inset. */ full?: {warn: boolean}} = {}): Promise<string | undefined> {
  if (cfg.accept?.[FILL_WIDTH_RULE]) return undefined;
  const loaded = opts.loaded ?? new Map<string, Promise<Diagram>>(), base = {fresh: opts.fresh, loaded, ...(opts.column === undefined ? {} : {column: opts.column}), ...(opts.full ? {full: opts.full} : {}), ...(opts.name ? {name: opts.name} : {})};
  let inset = 0;
  let own: Record<string, unknown> = {}, sameAsDefault = false;
  if (source) {
    let d: Diagram;
    try { d = await loadOnce(loaded, cfg, opts.fresh)(source, opts.name); } catch { return undefined; }
    // canvas, fill and slide size the figure in more ways than its width: leaving them out is not the deck's to suggest
    if (!d.widthSet || d.accept?.[FILL_WIDTH_RULE] || d.canvas || d.fill || d.slide) return undefined;
    sameAsDefault = d.width === DOC_LAYOUT_WIDTH && !d.fitWidth; // drawn at its own width, it is already the search's first drawing
  } else {
    if (typeof spec !== 'object' || spec === null || Array.isArray(spec) || (spec as {width?: unknown}).width === undefined) return undefined;
    const {width: _own, ...rest} = spec as Record<string, unknown>;
    own = rest;
  }
  if (opts.full) inset = await insetOf(spec, source, loadOnce(loaded, cfg, opts.fresh), opts.name);
  // ADR 0147 amendment 2026-12-29: a 'full' figure (inset) is not told: widened, its scale is picked again to the same with its width or
  // without it; one that could not be widened is told by deck-full-width where the slide says 'full'.
  // shortcut: a figure under a deck-level 'full' kept as it was gets neither warning; tell it from the stretch's miss if one turns up
  if (inset) return undefined;
  const note = await fillWidthNote(room.box, room.cap, measured(written, inset), async width => {
    const r = source ? await renderDeckFigure(i, spec, source, cfg, {...base, sourceWidth: width ?? DOC_LAYOUT_WIDTH})
      : await renderDeckFigure(i, width === null || width > DOC_LAYOUT_WIDTH ? own : {...own, width}, undefined, cfg, {...base, ...(width !== null && width > DOC_LAYOUT_WIDTH ? {wide: width} : {})});
    if (!r.ok) return {ok: false, why: r.errors[0] ?? ''};
    return {...measured(r.result, inset), value: null};
  }, sameAsDefault, inset);
  return note ? fillWidthMessage(note, !!source, DOC_LAYOUT_WIDTH) : undefined;
}

/** ADR 0147 D2: the inset of a figure under 'full', PAD_FLOOR where it is drawn without its margin left and right: a spec, or a .ts figure sized by its width alone (no `canvas`, `fill` or `slide`); else 0. */
async function insetOf(spec: unknown, source: string | undefined, load: (src: string, name?: string) => Promise<Diagram>, name: string | undefined): Promise<number> {
  if (!source) return isSpecObject(spec) ? PAD_FLOOR : 0;
  try { const d = await load(source, name); return d.canvas || d.fill || d.slide ? 0 : PAD_FLOOR; } catch { return 0; }
}

/** Whether a .ts figure leaves its layout width to the deck (ADR 0106 D1): its diagram() gives no `width`, `canvas`, `fill` or `slide`; false when it cannot be read (the drawing says why). */
async function sourceSearchable(load: (src: string, name?: string) => Promise<Diagram>, source: string, name: string | undefined): Promise<boolean> {
  try { return !(await load(source, name)).widthSet; } catch { return false; }
}

/**
 * Column j's figure laid out at `width` for choosing the columns' shares (ADR 0061): a spec without a width of its own, or a .ts figure
 * whose diagram() gives none (ADR 0106 D1), at that width; any other only as it is (a narrower width "fails", so the search does not draw
 * the same figure again). `loaded`: the .ts figures read in this render (each read once).
 */
export async function drawColumnFigure(i: number, j: number, spec: unknown, source: string | undefined, cfg: Config, width: number | null, measureMinPt: (laidOut: RenderResult['laidOut']) => number | null, fresh?: boolean, loaded: Map<string, Promise<Diagram>> = new Map(), /** ADR 0148 */ name?: string, /** ADR 0147 D7: drawn as a 'full' slide's (no margin left and right). */ full?: {warn: boolean}): Promise<DrawnFigure<RenderResult> & {errors?: string[]}> {
  const searchable = source ? await sourceSearchable(loadOnce(loaded, cfg, fresh), source, name) : typeof spec === 'object' && spec !== null && !Array.isArray(spec) && (spec as {width?: unknown}).width === undefined;
  if (width !== null && !searchable) return {ok: false, why: 'the figure has a width of its own'};
  const r = await renderDeckFigure(i, width === null || source ? spec : {...(spec as object), width}, source, cfg, {column: j, fresh, loaded, ...(name ? {name} : {}), ...(full ? {full} : {}), ...(source && width !== null ? {sourceWidth: width} : {})});
  if (!r.ok) return {ok: false, why: r.errors[0] ?? '', errors: r.errors};
  const lo = r.result.laidOut;
  return {ok: true, w: Math.max(96, lo.width), h: Math.max(96, lo.canvasHeight), value: r.result, flags: fillFlags(r.result.verdict), minPt: measureMinPt(lo)};
}

/**
 * A column's figure that `chooseColumns` drew (ADR 0061), drawn again at the same layout width with larger labels when that makes its text
 * larger on the slide (ADR 0085 D2). `room`: the column's room once the shares are chosen.
 */
export async function growColumnFigure(i: number, j: number, spec: unknown, source: string | undefined, cfg: Config, drawn: RenderResult, room: {w: number; h: number} | null, cap: number, fresh?: boolean, /** ADR 0147 D7: drawn as a 'full' slide's; `loaded` and `name` read a .ts figure's inset. */ more: {full?: {warn: boolean}; loaded?: Map<string, Promise<Diagram>>; name?: string} = {}): Promise<{result: RenderResult; textSize?: number; inset: number}> {
  const inset = more.full ? await insetOf(spec, source, loadOnce(more.loaded ?? new Map(), cfg, fresh), more.name) : 0;
  if (source) return {result: drawn, inset};
  let asked: number | undefined;
  const out = await growFigure(spec, sized(drawn, inset), room, cap, async size => {
    asked = size;
    const again = await renderDeckFigure(i, {...(spec as object), width: drawn.laidOut.width}, undefined, cfg, {column: j, fresh, textSize: size, ...(more.full ? {full: more.full} : {})});
    return again.ok ? sized(again.result, inset) : null;
  });
  return out.r === drawn ? {result: drawn, inset} : {result: out.r, textSize: asked, inset};
}

/** A column's figure as drawn for widenColumnFigures: what it was drawn from and with, and its inset (ADR 0147 D2). */
export interface ColumnDrawing {spec: unknown; source?: string; name?: string; result: RenderResult; textSize?: number; inset: number}

/**
 * ADR 0147 D7: a 'full' slide's column (or cell) figures laid out again as wide as their rooms (`rooms[j]`), each at its own scale picked
 * again up to `cap` (with `same`, columnScale 'same', then at the least any came to: stretchColumns), with the larger labels it was drawn with. Each comes back with the
 * `deck-full-width` warning when it was kept as it was and `warn` (the slide says 'full' itself), unless the deck accepts it.
 */
export async function widenColumnFigures(i: number, cols: readonly (ColumnDrawing | undefined)[], rooms: readonly ({w: number; h: number} | null | undefined)[], cap: number, same: boolean, cfg: Config, opts: {fresh?: boolean; loaded?: Map<string, Promise<Diagram>>; warn: boolean}): Promise<({result: RenderResult; fullWidth?: string} | undefined)[]> {
  const out = await stretchColumns(rooms, cap, same, cols.map(c => c && !c.result.verdict.problems.length ? {...measured(c.result, c.inset), inset: c.inset} : undefined), async (j, width) => {
    const c = cols[j] as ColumnDrawing, base = {column: j, fresh: opts.fresh, loaded: opts.loaded, full: {warn: false}, ...(c.name ? {name: c.name} : {}), ...(c.textSize ? {textSize: c.textSize} : {})};
    const r = await (c.source ? renderDeckFigure(i, c.spec, c.source, cfg, {...base, sourceWidth: width})
      : width > DOC_LAYOUT_WIDTH ? renderDeckFigure(i, c.spec, undefined, cfg, {...base, wide: width}) : renderDeckFigure(i, {...c.spec as object, width}, undefined, cfg, base));
    return r.ok ? measured(r.result, c.inset) : {ok: false, why: r.errors[0] ?? ''};
  });
  return out.map((o, j) => {
    const c = cols[j];
    if (!o || !c) return undefined;
    const said = o.miss && opts.warn && !cfg.accept?.[FULL_WIDTH_RULE] ? fullWidthMessage(o.miss) : undefined;
    return {result: o.value, ...(said ? {fullWidth: said} : {})};
  });
}
