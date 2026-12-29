// diagram() and the pure preparation the renderers share.
// Split from render.ts (which reads files and the slide budget) so the browser entry (lib/web.ts) draws a figure without any of that.
import {mapOf, checkTones, NO_TONES, THEMES, SLIDE_CANVAS, checkMinText} from '../tokens.ts';
import {paletteMaker} from '../brand-palette.ts';
import {checkPreset, presetDefaults} from '../preset.ts';
import type {SpotlightOpt} from '../types/core.ts';
import type {ConnectOpts} from '../types/containers.ts';
import type {BandInput, Diagram, DiagramData, DiagramOpts, Theme, Medium} from '../types/core.ts';
import type {DiagramInput} from '../strict.ts';
import {applyConnectDefaults, connectBand} from './defaults.ts';
import {applyWireframeDefaults} from './wireframe-numbering.ts';
import {fillAutoToday} from '../today-auto.ts';
import {walkAnyBands as walkBands} from '../full-definitions.ts';
import {rewrite} from './rewrite.ts';
import {captureHere, sourceOf, withSource} from '../source-ref.ts';
import type {SourceRef} from '../source-ref.ts';
import {cloneData} from '../clone-data.ts';
import {sourceCaptureEnabled} from '../source-capture.ts';

export {layoutFitted} from '../layout-fit-width.ts';

// Compile time (lib/strict.ts): the result remembers the anchor ids add() has seen, so a connect() ref to an id
// that is declared neither in the same add() call (before OR after the connect) nor earlier in a chained
// `.add().add()` is a type error. Forward refs across separate add() calls are therefore rejected by the types
// although the runtime allows them; and in the statement style `d.add(x); d.add(connect(...))` (the result is not
// assigned back) the type cannot see the earlier ids, so a call that declares nothing is not checked.
// diagram({theme | day | palette}) is required; fill: true requires `slide`.
export function diagram(opts: DiagramInput): Diagram<never>;
export function diagram(opts: DiagramOpts = {}): Diagram {
  if (opts.spotlight !== undefined && typeof opts.spotlight !== 'string' && !Array.isArray(opts.spotlight) && (typeof opts.spotlight !== 'object' || opts.spotlight === null || !('ids' in opts.spotlight))) throw new Error("diagram({spotlight}) takes an id, a list of ids, or {ids: [...], edges, dim, mutedOk}");
  const spot = Array.isArray(opts.spotlight) ? undefined : opts.spotlight as SpotlightOpt | undefined;
  // `theme` (name from tokens.ts PALETTE) is the general form; `day` (1|2) is the
  // training deck's legacy spelling of the same thing. Stored as d.day internally.
  const palette = opts.palette === undefined || opts.palette === false ? undefined : paletteMaker(opts.palette, opts.appearance, opts.theme ?? opts.day);
  const theme = opts.theme ?? opts.day ?? (palette && 'blue');
  const medium: Medium = opts.medium ?? (opts.theme !== undefined || palette ? 'doc' : 'slide');
  if (theme === undefined) throw new Error('diagram() に theme、day、または palette を指定してください。');
  if (!THEMES.map(String).includes(String(theme))) throw new Error(`diagram({theme}) must be one of ${THEMES.join(', ')} (or legacy day: 1|2)`);
  if (opts.lang !== undefined && opts.lang !== 'ja' && opts.lang !== 'en') throw new Error(`diagram({lang}) に ${JSON.stringify(opts.lang)} は使えない。'ja' または 'en' を指定する`);
  if (typeof spot === 'object' && spot.mutedOk !== undefined && typeof spot.mutedOk !== 'boolean') throw new Error(`diagram({spotlight: {mutedOk}}) must be true or false (got ${String(spot.mutedOk)})`);
  if (typeof spot === 'object' && spot.dim !== undefined && !['outline', 'fill'].includes(spot.dim)) throw new Error(`diagram({spotlight: {dim}}) must be 'outline' or 'fill' (got ${String(spot.dim)})`);
  if (opts.appearance !== undefined && !['light', 'dark', 'auto'].includes(opts.appearance as string) && !(typeof opts.appearance === 'object' && opts.appearance && typeof opts.appearance.dark === 'object')) throw new Error(`diagram({appearance}) must be 'light', 'dark', 'auto' or {dark: {bg, text, ...}} (got ${JSON.stringify(opts.appearance)})`);
  if (opts.keepWords !== undefined && typeof opts.keepWords !== 'boolean') throw new Error(`diagram({keepWords}) must be true or false (got ${JSON.stringify(opts.keepWords)})`);
  if (opts.density !== undefined && opts.density !== 'normal' && opts.density !== 'compact') throw new Error(`diagram({density}) must be 'normal' or 'compact' (got ${JSON.stringify(opts.density)})`);
  if (opts.wrap !== undefined && opts.wrap !== 'phrase' && opts.wrap !== 'char' && opts.wrap !== 'bunsetsu' && opts.wrap !== 'bunsetsu-soft') throw new Error(`diagram({wrap}) must be 'phrase', 'char', 'bunsetsu' or 'bunsetsu-soft' (got ${JSON.stringify(opts.wrap)})`);
  mapOf(NO_TONES, opts.appearance); // a custom dark set is validated here
  if (opts.sourceLine !== undefined && (typeof opts.sourceLine !== 'string' || !opts.sourceLine.trim() || /[\r\n]/.test(opts.sourceLine))) throw new Error('diagram({sourceLine}) must be a non-empty single-line string (e.g. "出典: 総務省 2025")');
  if (opts.showTitle !== undefined && typeof opts.showTitle !== 'boolean') throw new Error(`diagram({showTitle}) must be true or false (got ${JSON.stringify(opts.showTitle)})`);
  if (opts.showTitle && (typeof opts.title !== 'string' || !opts.title.trim())) throw new Error('diagram({showTitle: true}) needs a title: diagram({title: "...", showTitle: true})');
  if (opts.status !== undefined && opts.status !== 'draft') throw new Error(`diagram({status}) must be 'draft' (got ${JSON.stringify(opts.status)})`);
  if (opts.statusLabel !== undefined && (opts.status === undefined || typeof opts.statusLabel !== 'string' || !opts.statusLabel.trim() || /[\r\n]/.test(opts.statusLabel))) throw new Error('diagram({statusLabel}) must be a non-empty single-line string and goes with diagram({status}) (e.g. "仮説")');
  if (opts.layoutCheck === 'strict' && medium === 'slide') throw new Error("diagram({layoutCheck: 'strict'}) needs a document figure (theme: ...): slide figures (day: ...) are not given the layout-* checks, so it would never warn");
  if (opts.layoutCheck !== undefined && opts.layoutCheck !== 'info' && opts.layoutCheck !== 'strict') throw new Error(`diagram({layoutCheck}) must be 'info' or 'strict' (got ${JSON.stringify(opts.layoutCheck)})`);
  if (opts.tocCheck !== undefined && opts.tocCheck !== 'info' && opts.tocCheck !== 'strict') throw new Error(`diagram({tocCheck}) must be 'info' or 'strict' (got ${JSON.stringify(opts.tocCheck)})`);
  if (opts.rcaCheck !== undefined && opts.rcaCheck !== 'info' && opts.rcaCheck !== 'strict') throw new Error(`diagram({rcaCheck}) must be 'info' or 'strict' (got ${JSON.stringify(opts.rcaCheck)})`);
  if (opts.evidenceCheck !== undefined && opts.evidenceCheck !== 'info' && opts.evidenceCheck !== 'strict') throw new Error(`diagram({evidenceCheck}) must be 'info' or 'strict' (got ${JSON.stringify(opts.evidenceCheck)})`);
  if (opts.pad !== undefined && !(typeof opts.pad === 'number' || (typeof opts.pad === 'object' && opts.pad !== null && !Array.isArray(opts.pad) && Object.keys(opts.pad).every(k => k === 'x' || k === 'y')))) throw new Error(`diagram({pad}) must be a number (all four sides) or {x, y} (x: left and right, y: top and bottom), e.g. pad: {x: 0} (got ${JSON.stringify(opts.pad)})`);
  if (opts.maxWidth !== undefined && !(typeof opts.maxWidth === 'number' && Number.isFinite(opts.maxWidth) && opts.maxWidth > 0)) throw new Error(`diagram({maxWidth}) must be a positive number (got ${JSON.stringify(opts.maxWidth)})`);
  if (opts.legend !== undefined && opts.legend !== 'auto' && opts.legend !== false) throw new Error(`diagram({legend}) must be 'auto' or false (got ${JSON.stringify(opts.legend)})`);
  if (opts.canvas !== undefined && (opts.slide || opts.fill)) throw new Error('diagram({canvas}) is a whole slide drawn 1:1; it cannot be combined with `slide` / `fill` (those fit a figure into a measured slot of a Slidev slide)');
  if (opts.width !== undefined && opts.width !== 'fit' && !(typeof opts.width === 'number' && Number.isFinite(opts.width) && opts.width > 0)) throw new Error(`diagram({width}) must be a positive number or 'fit' (got ${JSON.stringify(opts.width)})`);
  if (opts.width === 'fit' && (opts.canvas !== undefined || opts.fill || opts.slide)) throw new Error("diagram({width: 'fit'}) is for a document figure: a `canvas` is drawn 1:1, and `fill` / `slide` fit a measured slot");
  if (opts.canvas !== undefined && opts.canvas !== 'slide' && opts.canvas.minText !== undefined) checkMinText(opts.canvas.minText, 'diagram({canvas: {minText}})');
  if (opts.canvas !== undefined && opts.canvas !== 'slide' && opts.canvas.fit !== undefined && opts.canvas.fit !== 'content') throw new Error(`diagram({canvas: {fit}}) must be 'content' (the canvas shrinks to its content, up to height) or left out (got ${JSON.stringify(opts.canvas.fit)})`);
  const preset = checkPreset(opts.preset, 'diagram({preset})');
  const given = presetDefaults(preset, {...opts, medium}); // the figure's own preset, under what it wrote (ADR 0144 D2)
  const textScale = opts.textScale ?? given.textScale;
  if (opts.textScale !== undefined) {
    if (typeof opts.textScale !== 'number' || !Number.isFinite(opts.textScale) || opts.textScale < 1 || opts.textScale > 1.5) throw new Error(`diagram({textScale}) は 1 以上 1.5 以下の数にする(${JSON.stringify(opts.textScale)} は使えない)`);
    if (opts.canvas !== undefined || opts.slide || opts.fill || medium !== 'doc') throw new Error("diagram({textScale}) は文書の図(medium が doc)の文字の倍率。canvas・slide・fill・medium: 'slide'(day の図の既定)とは一緒に書けない(canvas の文字は minText で決める)");
  }
  const canvas = opts.canvas === undefined ? undefined : {...SLIDE_CANVAS, ...(opts.canvas === 'slide' ? {} : opts.canvas)};
  const d: DiagramData = {
    ...(opts.lang === undefined ? {} : {lang: opts.lang}),
    day: theme as Theme,
    ...(palette ? {palette} : {}),
    appearance: opts.appearance, transparent: opts.transparent,
    // 'slide' (legacy day: 1|2 diagrams) gets slide-fit warnings; 'doc' (theme: ...) does not.
    medium,
    title: opts.title, desc: opts.desc,            // exposed as the SVG's <title> / <desc> (doc medium)
    terms: opts.terms,
    accept: opts.accept, // {'rule-id': 'why this finding is fine'} — shown as info instead of a warning
    wrap: opts.wrap,
    keepWords: opts.keepWords,
    ...(opts.density === undefined ? {} : {density: opts.density}),
    tones: opts.tones === undefined ? undefined : checkTones(opts.tones, 'diagram({tones})'),
    frameStyles: opts.frameStyles, // stored raw; a used style is validated at resolve time (lib/frame-styles.ts)
    legend: opts.legend, legendLabels: opts.legendLabels, // legend: 'auto' adds entries for every notation used but not listed
    width: opts.width === 'fit' ? 940 : opts.width ?? canvas?.width ?? given.width ?? 940,
    ...(opts.width === 'fit' ? {fitWidth: true} : {}),
    ...(opts.width !== undefined || opts.canvas !== undefined || opts.fill || opts.slide ? {widthSet: true as const} : {}), // ADR 0106 D1
    ...(opts.maxWidth === undefined ? {} : {maxWidth: opts.maxWidth}), // the doc-width threshold (not the layout width), the project's maxWidth is used only when this is left out
    canvas,
    ...(textScale === undefined ? {} : {textScale}),
    ...(preset === undefined ? {} : {preset}),
    padX: typeof opts.pad === 'object' ? opts.pad.x ?? 20 : opts.pad ?? 20,
    padY: typeof opts.pad === 'object' ? opts.pad.y ?? 20 : opts.pad ?? 20,
    gap: opts.gap ?? 16,
    maxDisplayHeight: opts.maxDisplayHeight, // slide room for the <img> (see fit.ts)
    minEffectiveFont: opts.minEffectiveFont,
    slide: opts.slide, // {page, heading}: measure the real budget from this slide (slide-budget.ts)
    connectDefaults: opts.connectDefaults, wireframeDefaults: opts.wireframeDefaults,
    spotlight: Array.isArray(opts.spotlight) ? {ids: [...opts.spotlight as readonly string[]]} : opts.spotlight as SpotlightOpt | undefined,
    sourceLine: opts.sourceLine,
    ...(opts.showTitle ? {showTitle: true} : {}), // a figure without it is unchanged
    ...(opts.status === undefined ? {} : {status: opts.status, ...(opts.statusLabel === undefined ? {} : {statusLabel: opts.statusLabel})}), // a figure without a status is unchanged
    layoutCheck: opts.layoutCheck, // check only: the severity of the layout-* findings; never reaches the drawing
    tocCheck: opts.tocCheck, // check only: the severity of the toc-* findings; never reaches the drawing
    rcaCheck: opts.rcaCheck, // check only: the severity of the cause-analysis findings (fta-* etc.); never reaches the drawing
    evidenceCheck: opts.evidenceCheck, // check only: turns on stat-no-source; never reaches the drawing
    fill: !!opts.fill, // fit-figure slide: build to the measured width/height, growing fonts to use the slack (see build())
    bands: [],
  };
  return withSource({
    ...d,
    add: function add(this: Diagram, ...bands: BandInput[]) {
      let flat = bands.flat();
      if (d.connectDefaults) flat = applyConnectDefaults(flat, d.connectDefaults);
      if (d.wireframeDefaults) flat = applyWireframeDefaults(flat, d.wireframeDefaults);
      for (const rule of [opts.transform ?? []].flat()) flat = rewrite(flat, rule);
      if (sourceCaptureEnabled()) {
        let source: SourceRef | undefined;
        for (const band of walkBands(flat)) {
          if (sourceOf(band) === undefined) withSource(band, source ??= captureHere(add));
        }
      }
      d.bands.push(...flat);
      return this;
    },
    connect: function connect(this: Diagram, from: string, to: string, opts: ConnectOpts = {}) {
      return this.add(withSource(connectBand(from, to, opts), captureHere(connect)));
    },
    get bands() { return d.bands; },
  }, captureHere(diagram)) as Diagram;
}
/** What the passes may write into: the bands are copied, so a band shared by two diagrams (or drawn twice) is never changed by a render. */
export function detachData<D extends DiagramData>(d: D): D {
  const out = {...d, bands: cloneData(d.bands)};
  // gantt({today: 'auto'}) takes the day the caller gave (never the clock); only then does the day go in the metadata
  if (fillAutoToday(walkBands(out.bands), out.today) && out.source) out.source = {...out.source, today: out.today};
  return out;
}
