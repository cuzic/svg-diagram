// Slide-fit estimate for a laid-out diagram: how large will it really be on
// the slide, and is the text still readable when projected?
//
// The slide shows the SVG via <img style="max-height:Npx">, so the on-slide
// scale is min(N / canvasHeight, SLIDE_USABLE_WIDTH / canvasWidth, 1). Text
// that is 14px in the SVG is 14 * scale px on the slide — the 14px floor in
// tokens.ts is only meaningful at scale 1. This turns that into numbers
// before any export: a recommended max-height, and warnings when the
// diagram (banner included) can't fit its height budget without shrinking
// text below `minEffectiveFont`.
//
// When the diagram names its slide (diagram({slide:{page,heading}})), build()
// fills maxDisplayHeight/usableWidth from slide-budget.ts's measurement and
// the defaults below are not used.
//
// `maxDisplayHeight` is the room the slide leaves for the image under its
// badge/breadcrumb/text. The five day2 prototypes needed 270-300px, so 300
// is the default; override per diagram when the slide has less body text.

import type {LaidOutBand, LaidOutDiagram} from './types/index.ts';
import type {FitReport} from './types/verdicts.ts';

export const SLIDE_USABLE_WIDTH = 860; // docs/diagram-tone-and-manner.md section 5
export const SLIDE_MAX_DISPLAY_HEIGHT = 300;

type BandTextSizes = (band: LaidOutBand) => Iterable<number>;

/** The smallest text size (px, in the SVG's own units) the diagram draws. */
export function minTextSize(d: {laidOut?: LaidOutDiagram['laidOut']; connects?: LaidOutDiagram['connects']; roles?: LaidOutDiagram['roles']}, textSizes: BandTextSizes): number {
  let minSize = Infinity;
  for (const band of d.laidOut ?? []) for (const size of textSizes(band)) minSize = Math.min(minSize, size);
  // no band reports its sizes (e.g. pyramid, legend): they draw with the roles, so assume the smallest
  if (!Number.isFinite(minSize)) minSize = d.roles ? Math.min(...Object.values(d.roles)) : 14;
  if ((d.connects ?? []).some(c => c.label)) minSize = Math.min(minSize, d.roles?.connectLabel ?? 14);
  return minSize;
}

/** What draws text smaller than `below`: each band's type (and id) with its smallest size, and the connector labels, without repeats. For slide-min-text. */
export function smallTextSources(d: {laidOut?: LaidOutDiagram['laidOut']; connects?: LaidOutDiagram['connects']; roles?: LaidOutDiagram['roles']}, textSizes: BandTextSizes, below: number): string[] {
  const out = new Set<string>();
  for (const band of d.laidOut ?? []) {
    const min = Math.min(...textSizes(band));
    if (min < below) out.add(`${band.type}${'id' in band && band.id ? `「${band.id}」` : ' '}の ${min}px`);
  }
  const label = d.roles?.connectLabel ?? 14;
  if (label < below && (d.connects ?? []).some(c => c.label)) out.add(`connect のラベルの ${label}px`);
  return [...out];
}

function fitTextMetrics(d: LaidOutDiagram, textSizes: BandTextSizes) {
  const minSize = minTextSize(d, textSizes);
  let bannerH = 0;
  for (const band of d.laidOut) if (band.type === 'banner') bannerH += band.h + d.gap;
  return {minSize, bannerH};
}

/** Documents and fixed canvases are displayed at their drawn size. */
export function analyzeDocumentFit(d: LaidOutDiagram, textSizes: BandTextSizes): FitReport {
  const {minSize, bannerH} = fitTextMetrics(d, textSizes);
  return {scale: 1, effectiveFont: minSize, recommendedMaxHeight: d.canvasHeight, imgStyle: '', bannerHeight: bannerH, warnings: [], doc: true};
}

export function analyzeFit(d: LaidOutDiagram, textSizes: BandTextSizes): FitReport {
  if (d.medium === 'doc' || d.canvas) return analyzeDocumentFit(d, textSizes);
  const maxH = d.maxDisplayHeight ?? SLIDE_MAX_DISPLAY_HEIGHT;
  const minEff = d.minEffectiveFont ?? 12;
  const w = d.width, h = d.canvasHeight;

  const widthScale = Math.min(1, (d.usableWidth ?? SLIDE_USABLE_WIDTH) / w);
  const scaleAt = (hh: number): number => Math.min(widthScale, maxH / hh);
  const scale = scaleAt(h);

  const {minSize, bannerH} = fitTextMetrics(d, textSizes);

  const recommendedMaxHeight = Math.floor(Math.min(maxH, h * widthScale));
  const effectiveFont = Math.round(minSize * scale * 10) / 10;
  const warnings: string[] = [];
  if (effectiveFont < minEff) {
    let msg = `on-slide text is ~${effectiveFont}px (< ${minEff}px): the ${w}x${h} canvas must shrink to ${recommendedMaxHeight}px high`;
    if (bannerH > 0) {
      const eff2 = Math.round(minSize * scaleAt(h - bannerH) * 10) / 10;
      msg += `; the banner costs ${Math.round(bannerH)}px of that (without it: ~${eff2}px)`;
    }
    msg += '. Cut text/rows, widen boxes, or raise maxDisplayHeight if the slide has room.';
    warnings.push(msg);
  } else if (h * widthScale > maxH) {
    warnings.push(`canvas is ${h}px high but the slide budget is ${maxH}px — the image will be scaled to ${Math.round(scale * 100)}% (text ~${effectiveFont}px).`);
  }
  return {scale, effectiveFont, recommendedMaxHeight, imgStyle: `max-height:${recommendedMaxHeight}px`, bannerHeight: bannerH, warnings};
}
