import type {LaidOutOf, LaidOutType} from '../band-table.ts';
import type {LaidOutBand, LaidOutDiagram} from '../types/index.ts';
import type {ToneEnv} from '../tokens.ts';
import type {Picture} from './image-band.ts';
import type {svgShapesXml} from './svg-shapes.ts';
import type {Fonts, Rect} from './xml.ts';

/** What the bands of one slide share: ids, the shapes connectors can glue to, and the pictures to rasterize. */
export interface Ctx {
  ld: LaidOutDiagram;
  /** The diagram's tone overrides (planSlide resolves them once from ld.tones). */
  tones: ToneEnv;
  fonts: Fonts;
  stage?: number;
  next(): number;
  /** `slot`: registered under a row's slot name (`row#2`), which spans more than the box: glued only where an end is on the box's edge. */
  glue: Map<string, {id: number; rect: Rect; slot?: true}>;
  pictures: Picture[];
  /** How many bands of each type have been named (bandName). */
  count: Map<string, number>;
  /**
   * How a band (or part of one) is drawn on its own as a picture, for what a native table leaves to shapes drawn over it: the slide
   * hands it in, so an adapter does not import the SVG renderer. Without it such an adapter returns undefined (the band falls back).
   */
  overlay: {
    picture(band: LaidOutBand, index: number): {picture: Picture; rect: Rect};
    /** Converts a picture's SVG to shapes (null: it cannot). */
    shapes: typeof svgShapesXml | undefined;
  } | undefined;
}
export type BandXml<B> = (band: B, ctx: Ctx, index: number) => string;
export type PptxAdapter<B> = (band: B, ctx: Ctx, index: number) => string | undefined;
export type PptxBands = {[T in LaidOutType]?: PptxAdapter<LaidOutOf<T>>};

/** Remember a DSL id so connectors can glue to this shape. */
export const register = (ctx: Ctx, dslId: string | undefined, id: number, rect: Rect, slot?: true): void => {
  if (dslId) ctx.glue.set(dslId, slot ? {id, rect, slot} : {id, rect});
};

export interface SpanEnv {
  readonly ctx: Ctx;
  readonly index: number;
  readonly following: readonly LaidOutBand[];
  drawBand(): string;
  drawChildren(count: number, nested: boolean): string;
}

export type PlanSpan<B> = (band: B, env: SpanEnv) => {xml: string; count: number} | undefined;
export type PptxSpans = {[T in LaidOutType]?: PlanSpan<LaidOutOf<T>>};
