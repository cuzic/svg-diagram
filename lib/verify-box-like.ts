import {at} from './finding-rules.ts';
import type {Band, LaidOutBand, LaidOutDiagram} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';
import {resolveBoxStyle, resolveTextColor} from './emit-common.ts';
import {isColourTone, luminance as lightLuminance, paintOf, PALETTE, runColorOf} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Appearance, EmphasisTone, Theme} from './types/core.ts';
import type {LaidOutBanner, LaidOutBox, LaidOutCaption} from './types/text-bands.ts';
import {stampTooWideMessage} from './layout-util.ts';
import {CONTRAST_THRESHOLD, labelOf} from './verify-base.ts';

export function nowrapProblems(b: LaidOutBox): string[] {
  return (b.nowrapOverflow ?? []).map(o => `stat: value "${o.value}" does not fit its box even at the smallest size (${o.min}px: needs ${Math.ceil(o.width)}px, the box has ${Math.floor(o.avail)}px).\n  fix: widen the box (span / flex / width), shorten the value, or put the unit in the label.`);
}

/** stamp-too-wide: a stamp that needs more than two lines, or has a word wider than its chip (it is drawn in full, the chip grown to fit). */
export function stampProblems(b: {stamp?: string; stampOver?: {width: number; avail: number; lines: number}; w: number}): string[] {
  return b.stamp && b.stampOver ? [stampTooWideMessage(b.stamp, b.w - 16, b.stampOver)] : [];
}

/** How to fix a band title that neither ink reads on (ADR 0143): the band is the frame colour, painted on each side. */
const BAND_FIX = ". fix: give the group's stroke a dark side ({light, dark}) so the band reads on both sides, or write titleTone";

export function boxLikeContrastProblems(band: LaidOutBox | LaidOutBanner | LaidOutCaption, boxTone: EmphasisTone | null, theme: Theme, tones: ToneEnv, appearance?: Appearance): string[] {
  const problems: string[] = [];
  const paint = paintOf(tones, appearance);
  const luminance = (hex: string) => lightLuminance(paint(hex));
  // a banded group title (ADR 0143 D3): its ink on the band; a written titleTone only warns (a11y-text-contrast), so it is not an issue here
  const ink = 'ink' in band && !band.dim ? band.ink : undefined;
  if (ink && 'inkWritten' in band && band.inkWritten) return [];
  const boxFill = band.dim ? PALETTE.bg : ink && 'bandFill' in band && band.bandFill ? band.bandFill : boxTone ? resolveBoxStyle(tones, boxTone, theme).fill : PALETTE.bg;
  for (const run of band.wrappedRuns ?? []) {
    const fg = band.dim ? PALETTE.muted : ink ?? runColorOf(tones, run.tone, boxTone ?? undefined, theme); // dim first: a dimmed solid box is white
    const delta = Math.abs(luminance(fg) - luminance(boxFill));
    if (delta < CONTRAST_THRESHOLD) {
      problems.push(`"${run.text.slice(0, 20)}" (${fg} on ${boxFill}, in "${labelOf(band)}") has low contrast (delta=${delta.toFixed(0)}, want >= ${CONTRAST_THRESHOLD})${ink ? BAND_FIX : ''}`);
    }
    // a coloured piece of the run is its own text colour on the same fill (a dimmed box paints every piece muted: the run's check covers it)
    if (!band.dim && !ink && !isColourTone(boxTone ?? undefined)) for (const sp of run.spans ?? []) { // on c1..c6 a coloured piece is drawn in the fill's text colour
      if (!sp.tone) continue;
      const spanFg = resolveTextColor(tones, sp.tone, theme), spanDelta = Math.abs(luminance(spanFg) - luminance(boxFill));
      if (spanDelta < CONTRAST_THRESHOLD) problems.push(`"${sp.text.slice(0, 20)}" (${spanFg} on ${boxFill}, in "${labelOf(band)}") has low contrast (delta=${spanDelta.toFixed(0)}, want >= ${CONTRAST_THRESHOLD})`);
    }
  }
  return problems;
}

/** The text on the filled boxes of a sequence (participant heads and notes) against their fills: the same reading as a box's runs. */
export function fillTextContrastProblems(items: readonly {lines: readonly string[]; tone?: EmphasisTone}[], theme: Theme, tones: ToneEnv, appearance?: Appearance): string[] {
  const paint = paintOf(tones, appearance);
  return items.flatMap(({lines, tone}) => {
    const fg = runColorOf(tones, undefined, tone, theme), bg = resolveBoxStyle(tones, tone ?? 'plain', theme).fill;
    return Math.abs(lightLuminance(paint(fg)) - lightLuminance(paint(bg))) < CONTRAST_THRESHOLD ? [`"${lines.join('')}" (${fg} on ${bg}) has low contrast`] : [];
  });
}

/** box-size-ignored: box({size}) is read by neither layout nor emit (said once per figure; the band keeps what the author wrote). */
export function boxSizeFindings(bands: readonly Band[]): Finding[] {
  const hit = bands.filter(b => b.type === 'box' && b.size !== undefined);
  return hit.length ? [{...at(hit[0], ...hit.slice(1)), rule: 'box-size-ignored', severity: 'warn', message: `box({size}) は効果がない(${hit.length} 個の箱)。大きい文字は役割を使う: stat() / stat({size: 'display'})・caption({role: 'display'})・banner({headlineRole})・bars / plane({labelRole})。次の版で throw する`}] : [];
}

/** stat-fit-shrunk (ADR 0024 D5): a stat() value drawn smaller than its role's size to fit its box. Info: shrinking is the specified behaviour. */
export function statFitFindings(d: Partial<Pick<LaidOutDiagram, 'laidOut'>>): Finding[] {
  const out: Finding[] = [];
  const boxes: LaidOutBand[] = [];
  for (const b of d.laidOut ?? []) { if (b.type === 'row' || b.type === 'grid') boxes.push(...b.children); else boxes.push(b); }
  for (const b of boxes) if (b.type === 'box') for (const s of b.statShrunk ?? []) {
    out.push({...at(b), rule: 'stat-fit-shrunk', severity: 'info', message: `stat の値 "${s.value}" を ${s.from}px から ${s.to}px に縮めた(箱の幅 ${Math.round(b.w)}px に収めるため)。同じ列の stat と大きさがそろわない。箱を広げるか、値を短くすると、そろう`});
  }
  return out;
}

export const boxLikeRules = /* @__PURE__ */ Object.freeze({
  'box-size-ignored': {doc: 'box({size}) は効果がない(レイアウトも描画も読まない)。大きい文字は役割で書く: stat() / stat({size: "display"})・caption({role: "display"})・banner({headlineRole})・bars / plane({labelRole})。次の版で throw する', scope: 'band-grouped'},
  'stat-fit-shrunk': {doc: 'stat() の値が箱の幅に収まらないので、自動で小さい文字にした(隣の stat と大きさがそろわない。箱を広げるか、値を短くするとそろう)', scope: 'band'},
} as const);
