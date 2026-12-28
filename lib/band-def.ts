import type {LayoutWorkBudget} from './layout-work-budget.ts';
import type {LaidOutConnect} from './types/containers.ts';
import type {connectorSvgDefs} from './emit-connect.ts';
import type {checkConnectionGeometry} from './verify-connect-geometry.ts';
import type {layoutBoxLike} from './layout-box-like.ts';
import type {fitLineScale} from './layout-cause-fit.ts';
import type {prepareConnectorGaps} from './layout-connect-gaps.ts';
import type {areasPrelayout} from './layout-areas-gaps.ts';
import type {loopBackConnectors} from './loop-back-connectors.ts';
import type {LoopBackSource} from './loop-back-source.ts';
import type {connectorInventory, refreshConnectorItems} from './inventory-lines.ts';
import type {retouchConnects} from './connect-retouch.ts';
import type {InventoryContext} from './inventory-core.ts';
import type {BandDescription} from './diagram-description.ts';
import type {LegendNotationBand} from './legend-notation.ts';
import type {ValueAxis} from './axis-comparison.ts';
import type {SvgBandDefs} from './emit-svg-core.ts';
import {BandError} from './band-error.ts';
import type {resolveConnect} from './layout-connect.ts';
import type {BandLayoutHandler} from './layout-ctx.ts';
import type {RevealHandler} from './reveal-warnings.ts';
import type {ToneEnv, ToneOverrides} from './tokens.ts';
import type {Anchor, Appearance, ColorKey, DiagramData, FontFamily, FontWeight, Rect, RevealOpts, Roles, ScopeOpts, SlideCanvas, TextTone, Theme, WidthOf, WrapMode} from './types/core.ts';
import type {Band, LaidOutBand, LaidOutDiagram} from './types/index.ts';
import type {InventoryItem} from './types/inventory.ts';
import type {CheckRect, Finding} from './types/verdicts.ts';
import {must} from './must.ts';

export type DiagramFindings = (diagram: LaidOutDiagram, stage?: number) => Finding[];

export const DEF_API = '0.1';
const DEF_PREFIX = 'svg-diagram.def/';
export const DEF: unique symbol = Symbol.for(`${DEF_PREFIX}${DEF_API}`);
export const EXTERNAL: unique symbol = Symbol.for('svg-diagram.external');

export interface PublicEnv extends Pick<Rect, 'x' | 'y' | 'w'> {
  /** @internal */
  budget?: LayoutWorkBudget | undefined;
  widthOf: WidthOf;
  roles: Roles;
  theme: Theme;
  tones: ToneEnv;
  appearance?: Appearance;
  wrap: WrapMode;
  keepWords?: boolean;
  space?: number;
  today?: string;
  canvas?: SlideCanvas;
  geometryScale?: number;
  /** The diagram's outer margins: left and right (padX), top and bottom (padY), as laid out (scaled on a canvas, at least 4px). */
  padX?: number;
  padY?: number;
}

export interface TextItem {
  x: number;
  y: number;
  text: string;
  size: number;
  weight?: FontWeight;
  font?: FontFamily;
  anchor?: 'start' | 'middle' | 'end';
  tone?: TextTone;
  lines?: string[];
  w?: number;
  part?: string;
  reveal?: number;
}

interface MeasureEnv {
  readonly roles: Roles;
  readonly today?: string;
  atoms(text: string, size: number, weight: number, font?: FontFamily): void;
}

interface EmitEnv {
  readonly stage?: number;
  readonly dimFill?: boolean;
  readonly theme: Theme;
  readonly roles: Roles;
  readonly tones: ToneEnv;
  color(key: ColorKey): string;
}

export interface VerifyCtx {
  readonly theme: Theme;
  readonly tones: ToneEnv;
  readonly appearance?: Appearance;
  readonly rcaCheck?: DiagramData['rcaCheck'];
  readonly dimFill?: boolean;
  /** The whole picture (0, 0, width, height). */
  readonly canvas: Readonly<Rect>;
  readonly connects: readonly {
    readonly fromId: string;
    readonly toId: string;
    readonly segments: readonly Readonly<Rect>[];
  }[];
}

interface BandFinding {
  rule: string;
  severity: 'problem' | 'warn' | 'info';
  message: string;
  where?: string;
}

interface SpotlightFocus {
  readonly ids: ReadonlySet<string>;
  contains(rect: Rect): boolean;
}

export interface SpotlightHooks<D, L extends object> {
  /** A placed band's own id is scoped, like the steps in a swimlane. */
  scopedId?: true;
  /** Placed parts addressed by an id, optionally restricted to connector endpoints. */
  targets?(laid: L, id: string, endpoint: boolean): readonly Rect[];
  /** Apply the spotlight to a placed band's internal parts. */
  dim?(laid: L, focus: SpotlightFocus): void;
  /** Pre-layout connector endpoints for the automatic legend. */
  endpoints?(data: D): readonly [string, string];
}

interface BandHooks<D, L extends object> {
  type: string;
  readonly [EXTERNAL]?: true;
  emit(laid: L, env: EmitEnv): string;
  /** The emitter draws its own dim state. */
  /** Its boxes are a tree-like or flow figure's (measureNode): with no `wrap` on the diagram they wrap 'phrase', as they did before the
   *  default became 'bunsetsu-soft' for text (WrapEnv.nodeWrap). Read by lib/core.ts for a band laid out through `layout`; an internal
   *  band (its layout takes the LayoutCtx) reads `ctx.nodeWrap` itself. */
  nodeBoxes?: true;
  selfDimming?: true;
  spotlight?: SpotlightHooks<D, L>;
  svgDefs?(laid: L): SvgBandDefs;
  loopBackSource?(data: D): LoopBackSource | undefined;
  measure?(data: D, env: MeasureEnv): void;
  textSizes?(laid: L): Iterable<number>;
  /** Largest unscaled text size opted into the extended role range. */
  fillTextSize?(data: D, unscaledRoles: Roles): number;
  valueAxis?(data: D): ValueAxis | undefined;
  verify?: {
    /** @internal Authored samples for the diagram-wide grayscale comparison. */
    tones?(data: D): readonly string[];
    /** @internal What else tells this sample apart from another tone: its own outline (`dashed`, when it overrides the tone's). Read only by the grayscale comparison. */
    toneMarks?(data: D): {readonly dashed?: boolean; readonly outlined?: boolean};
    /** @internal Placed samples for the diagram-wide grayscale comparison. */
    layoutTones?(laid: L): readonly string[];
    /** @internal A frame colour written on the band itself (group({stroke})): collected into the diagram's tone env. */
    frameStroke?(data: D): {readonly light: string; readonly dark?: string} | undefined;
    /** @internal A participant in the diagram-wide legend completeness check. */
    legendNotation?(data: D): LegendNotationBand;
    /** @internal Children whose visible labels already explain their notation. */
    wordedChildren?(data: D): readonly Band[];
    figureExtent?(laid: L): Rect | null;
    targets?(laid: L): readonly Extract<LaidOutBand, Rect>[];
    rects?(laid: L): CheckRect[];
    findings?(data: D, ctx: VerifyCtx): Finding[];
    layoutFindings?(laid: L, ctx: VerifyCtx): Finding[];
    diagramFindings?: DiagramFindings | readonly DiagramFindings[];
    check?(laid: L, ctx: VerifyCtx): BandFinding[];
    contrast?(laid: L, ctx: VerifyCtx): string[];
    acceptHint?(rule: string): string | undefined;
  };
  /** @internal The tone env with this band kind's own colours registered (group({stroke})): the shared emit paths call it through the definition, so a bundle without this band pays nothing for it. */
  strokeEnv?(tones: ToneOverrides | undefined, bands: readonly Band[], palette?: DiagramData['palette']): ToneEnv;
  /** @internal Fill this band kind's named options before layout (group({frameStyle})): core calls it through the definition, so a bundle without this band leaves the resolver out. `selective` names renderBands({frameStyles}) in messages instead of diagram({frameStyles}). */
  resolveFrameStyles?(bands: readonly Band[], styles: unknown, selective: boolean): void;
  /** @internal This placed band as a connect-routing frame (a framed group): the retouch pass (ADR 0088 D2) routes elbow legs through frame gaps. Nothing else implements it. */
  connectFrame?(laid: L): Rect | null;
  /** An inferred SVG title, with headlines before group headings and figure labels. */
  title?(data: D): readonly [priority: 0 | 1 | 2, text: string | undefined] | undefined;
  describe?(data: D, stage?: number): BandDescription | undefined;
  ids?(data: D): string[];
  /** A line of steps joined by its own arrows (steps / any `row({arrows: 'between'})` / chevron, ADR 0146 U1): the names a connect may give its steps (`prefix#n` too). The graph rules count them as one connected line. */
  mainLine?(data: D): {names: readonly string[]; prefix?: string} | undefined;
  reveal?: RevealHandler<D>;
  revealElements?(data: D, start: number, end?: number): {last: number; warnings: string[]; items?: readonly {id?: string; reveal?: number; until?: number}[]};
  inventory?(laid: L, ctx: InventoryContext): InventoryItem[];
  /** What the HTML layer of serve / site can copy (ADR 0137 D6): each command as copied, its slots, its number, and the gap for its button. */
  copyTargets?(laid: L): readonly {text: string; slots: readonly string[]; n?: number; rect: Rect}[];
  rules?: Record<string, {doc: string; scope: 'band' | 'band-grouped' | 'diagram'}>;
  docs?: {summary: string; usage: string; example: unknown};
  children?(data: D): Band[];
  generated?(data: D): Band[];
  stackWidth?(data: D, width: number): number;
  nodeIds?: 'host' | 'self';
  /** Trusted only: the placed band with `dataNode` on each node it draws as a plain frame (emitSvg({nodeIds: true})); a band without the hook names none. */
  nameNodes?(laid: L): object;
  /** Trusted only: how the location map (ADR 0072 D6) reads a placed band. */
  locations?: {
    /** Whether the band (`item` undefined) or one of its items is drawn as a frame, which the map insets. Default: no. */
    drawsFrame?(laid: L, item?: number): boolean;
    /** The drawn geometry of the item whose anchor is `rect`; undefined keeps the anchor's own (framed or not). */
    itemRect?(laid: L, rect: Rect, index: number): Rect | undefined;
    /** An anchor the maker named itself: no source node belongs to it. */
    synthetic?(laid: L, id: string): boolean;
  };
  rectsQualified?: boolean;
  offGrid?: boolean;
}

interface PublicLayout<D, L extends object> {
  internal?: never;
  layout(data: D, env: PublicEnv): {h: number; anchors?: Anchor[]; texts?: TextItem[]; paper?: boolean; laid: L & Rect};
}

interface InternalLayout<D> {
  internal: true;
  layoutBoxLike?: typeof layoutBoxLike;
  fitLineScale?: typeof fitLineScale;
  decorateCaptions?(data: DiagramData): Band[];
  areasPrelayout?: typeof areasPrelayout;
  /** The bands this one lays out as placed bands of another type, by that type: a placed band of the type is handled by this definition (its own type's one). */
  // biome-ignore lint/suspicious/noExplicitAny: a definition of another type, whatever its data and placed types
  outputDefinitions?: Readonly<Record<string, BandDef<any, any>>>;
  revealConnector?(placed: LaidOutConnect, ids: ReadonlyMap<string, {start: number; end?: number}>): LaidOutConnect;
  resolveConnect?: typeof resolveConnect;
  checkConnectionGeometry?: typeof checkConnectionGeometry;
  connectorDefs?: typeof connectorSvgDefs;
  connectorGaps?: typeof prepareConnectorGaps;
  connectorInventory?: typeof connectorInventory;
  refreshConnectorItems?: typeof refreshConnectorItems;
  retouchConnects?: typeof retouchConnects;
  loopBackConnectors?: typeof loopBackConnectors;
  mapLoopBackChildren?(data: D, expand: (children: Band[]) => Band[]): void;
  layout(...args: Parameters<BandLayoutHandler<D>>): void;
}

export type BandDef<D = unknown, L extends object = Rect> = BandHooks<D, L> & (PublicLayout<D, L> | InternalLayout<D>);
type ExternalType = `${string}:${string}`;
type ExternalBand<T> = T extends ExternalType ? {type: T; id?: string} & ScopeOpts & RevealOpts : never;

export type BandValue<T extends Band['type'] | ExternalType> =
  (Extract<Band, {type: T}> | ExternalBand<T>) & {readonly [DEF]: BandDef};

export function assertTrustedBandFields(def: Pick<BandDef, 'type' | 'internal' | 'nodeIds' | 'rectsQualified' | typeof EXTERNAL> & {nameNodes?: unknown; locations?: unknown}): void {
  const separator = def.type.indexOf(':');
  if (!def[EXTERNAL] && separator < 0) return;
  const field = def.internal === true ? 'internal'
    : def.nodeIds === 'self' ? 'nodeIds'
    : def.nameNodes !== undefined ? 'nameNodes'
    : def.locations !== undefined ? 'locations'
    : def.rectsQualified === true ? 'rectsQualified' : undefined;
  if (field) {
    const plugin = separator < 0 ? def.type : def.type.slice(0, separator);
    const kind = separator < 0 ? def.type : def.type.slice(separator + 1);
    throw new BandError(plugin, kind, 'definition', `外部の帯の定義では ${field} を使えません。定義から削除してください`);
  }
}

export type WithBandDef<D, L extends object> = D & {readonly [DEF]: BandDef<D, L>};

export function band<D extends {type: string}, L extends object>(def: BandDef<D, L>, data: D): WithBandDef<D, L> {
  if (def.type !== data.type) throw new Error(`帯の定義の型 "${def.type}" とデータの型 "${data.type}" が一致しません。同じ型の定義とデータを渡してください`);
  assertTrustedBandFields(def);
  return Object.defineProperty(copyBand(data), DEF, {value: def, enumerable: true, writable: true, configurable: true}) as WithBandDef<D, L>;
}

export const isDefKey = (key: PropertyKey): boolean => typeof key === 'symbol' && key.description?.startsWith(DEF_PREFIX) === true;

export function defOf(b: object): BandDef | undefined {
  for (const key of Object.getOwnPropertySymbols(b)) {
    if (key !== DEF && isDefKey(key)) {
      throw new Error(`帯の定義の API の版が一致しません（${key.description} と ${DEF.description}）。同じ API 版の入口から帯を作ってください`);
    }
  }
  return (b as {[DEF]?: BandDef})[DEF];
}

export function definedNestedBandsOf(band: Band): readonly Band[] {
  return band.type === 'swimlane' ? (band.arrange === 'auto' ? [] : band.steps) : defOf(band)?.children?.(band) ?? [];
}

/** Visit selected bands and their nested content in input order. */
export function walkDefinedBands(bands: readonly Band[], out: Band[] = []): Band[] {
  for (const band of bands) {
    out.push(band);
    walkDefinedBands(definedNestedBandsOf(band), out);
  }
  return out;
}

/** The first definition among these bands (nested included) that extends the tone env with its own colours, if any. */
export function strokeEnvDefOf(bands: readonly Band[]): BandDef | undefined {
  for (const b of walkDefinedBands(bands)) {
    const d = defOf(b);
    if (d?.strokeEnv) return d;
  }
  return undefined;
}

/** Copy a band with its prototype, definition and non-enumerable handles. */
export function copyBand<T extends object>(b: T): T {
  return Object.create(Object.getPrototypeOf(b), Object.getOwnPropertyDescriptors(b)) as T;
}

/**
 * Recursively strip definition keys from arrays and plain objects for comparisons.
 * Other objects are returned by reference. Accessors are preserved without stripping their getter results.
 */
export function plain<T>(v: T): T {
  const seen = new WeakMap<object, object>();
  const strip = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    const proto = Object.getPrototypeOf(value);
    const array = Array.isArray(value);
    if (!array && proto !== Object.prototype && proto !== null) return value;

    const previous = seen.get(value);
    if (previous) return previous;
    const out: object = array ? [] : Object.create(proto);
    seen.set(value, out);
    for (const key of Reflect.ownKeys(value)) {
      if (isDefKey(key)) continue;
      const descriptor = must(Object.getOwnPropertyDescriptor(value, key));
      if ('value' in descriptor) descriptor.value = strip(descriptor.value);
      Object.defineProperty(out, key, descriptor);
    }
    return out;
  };
  return strip(v) as T;
}
