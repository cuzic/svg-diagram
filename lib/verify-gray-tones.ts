import {resolveBoxStyle} from './emit-common.ts';
import {fromSources} from './finding-rules.ts';
import {must} from './must.ts';
import {sourceOf} from './source-ref.ts';
import {paintOf, relativeLuminance, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {DiagramData, EmphasisTone} from './types/core.ts';
import type {Finding} from './types/verdicts.ts';

// In grayscale (a mono print, a colour-blind reader) only lightness is left. The fill of every tone a diagram uses (boxes, table rows),
// in the diagram's own theme and appearance, goes to CIE L* (0 black .. 100 white); two fills closer than GRAY_MIN_DL cannot be told apart.
// 10 is about where two flat greys stop reading as "different" on paper: soft (L* ~93) next to plain white (100) is under it (the outline cue below then decides), and it passes accent-soft against solid (~50). The de-emphasis tones (muted / removed: the pale code fill, grey text) are meant to sit back and are left out. Tones that differ in their dashed outline are told apart by shape; tones
// with the same fill (new / accent, changed / plain) are not told apart by their fill in colour either (the outline or nothing does it), so that is not this rule's matter.
// A pair whose fills still differ a little (>= GRAY_FILL_WITH_OUTLINE_DL) is told apart when every part using either tone draws the tone's
// outline and the outlines differ enough (>= GRAY_OUTLINE_MIN_DL): plain (white, near-black outline) next to accent (soft, accent outline) on the light themes (ADR 0141).
export const GRAY_MIN_DL = 10;
export const GRAY_FILL_WITH_OUTLINE_DL = 5;
export const GRAY_OUTLINE_MIN_DL = 20;
const lightnessOf = (hex: string): number => { const y = relativeLuminance(hex); return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; };

/** What else tells one sample apart: its own outline, when it overrides the tone's. */
export type ToneMarks = {readonly dashed?: boolean; /** the part draws the tone's outline (a framed box, an emblem) */ readonly outlined?: boolean};

export function grayToneFindings(d: Pick<DiagramData, 'day' | 'appearance'>, tones: ToneEnv, samples: Iterable<readonly [object, readonly string[]]>, marks: ReadonlyMap<object, ToneMarks> = new Map()): Finding[] {
  const used = new Map<string, Set<object>>();
  const use = (name: string, band: object): void => {
    const parts = used.get(name) ?? new Set();
    parts.add(band);
    used.set(name, parts);
  };
  for (const [band, names] of samples) for (const name of names) use(name, band);
  const p = paintOf(tones, d.appearance);
  const fills = [...used].map(([name, parts]) => {
    const t = toneStyle(tones, name), box = resolveBoxStyle(tones, name as EmphasisTone, d.day);
    // the outlines this tone is drawn with (a box may override the tone's own)
    // (a tone with no stroke of its own, solid / solid-danger, draws the dashes in the fill colour: the edge still looks solid, so a box's `dashed` is no cue there)
    const visible = p(box.stroke).toLowerCase() !== p(box.fill).toLowerCase();
    const outlines = new Set([...parts].map(b => (visible ? marks.get(b)?.dashed : undefined) ?? box.dashed));
    const outlined = visible && [...parts].every(b => marks.get(b)?.outlined === true);
    return {name, parts, fill: p(box.fill).toLowerCase(), dashed: box.dashed, outlines, l: lightnessOf(p(box.fill)), quiet: t.fill === 'code', outlined, sl: lightnessOf(p(box.stroke))};
  });
  const hits = new Map<string, string>(), parts = new Set<object>();
  for (let i = 0; i < fills.length; i++) for (let j = i + 1; j < fills.length; j++) {
    const a = must(fills[i]), b = must(fills[j]);
    if (a.fill === b.fill || a.quiet || b.quiet || a.dashed !== b.dashed || Math.abs(a.l - b.l) >= GRAY_MIN_DL) continue;
    // told apart by the outline: no outline in common (one tone's boxes all dashed, the other's all solid)
    if (![...a.outlines].some(o => b.outlines.has(o))) continue;
    // told apart by the outline's lightness (ADR 0141)
    if (a.outlined && b.outlined && Math.abs(a.l - b.l) >= GRAY_FILL_WITH_OUTLINE_DL && Math.abs(a.sl - b.sl) >= GRAY_OUTLINE_MIN_DL) continue;
    const pair = `${a.name}・${b.name}`;
    if (!hits.has(pair)) hits.set(pair, `${pair}（L* ${Math.round(a.l)} と ${Math.round(b.l)}）`);
    for (const part of [...a.parts, ...b.parts]) parts.add(part);
  }
  return hits.size ? [{...fromSources([...parts].map(b => sourceOf(b))), rule: 'gray-tone-collision', severity: 'warn', message: `白黒にすると塗りの明度が近く、見分けにくいトーンの組: ${[...hits.values()].join('、')}。直し方は 2 つ: (1) トーンの塗りの明度差を L* 10 以上にする（diagram({tones: {accent: {fill: '#…'}}}) か .svg-diagram.json の "tones" で色を変える。または片方を solid / muted にする）、(2) 破線・太字・ラベルなど色以外の手がかりを足し、accept: {'gray-tone-collision': '理由'} で許容する（確認は preview --gray）`}] : [];
}

/** The header bands a laid-out figure draws (ADR 0143; a dimmed group draws none): the group, its label (`帯 c1`, or `帯 #rrggbb` for a written stroke) and its fill. */
export function headerBandSamples(laidOut: readonly object[]): [object, string, string][] {
  return laidOut.flatMap(l => {
    const g = l as {band?: {fill: string}; tone?: string; stroke?: string; dim?: boolean};
    return g.band && !g.dim ? [[l, `帯 ${g.stroke ?? g.tone ?? 'muted'}`, g.band.fill] as [object, string, string]] : [];
  });
}

/**
 * gray-tone-collision for header bands (ADR 0143 D3): the bands' fills, as painted on the side drawn, against each other only (not the
 * boxes' fills); no quiet tone and no outline cue (a band is a mid grey strip with no frame of its own). Bands of one label are one sample.
 */
export function bandGrayFindings(d: Pick<DiagramData, 'appearance'>, tones: ToneEnv, bands: Iterable<readonly [object, string, string]>): Finding[] {
  const p = paintOf(tones, d.appearance);
  const byLabel = new Map<string, {fill: string; l: number; parts: object[]}>();
  for (const [part, label, fill] of bands) {
    const s = byLabel.get(label) ?? {fill: p(fill).toLowerCase(), l: lightnessOf(p(fill)), parts: []};
    s.parts.push(part);
    byLabel.set(label, s);
  }
  const samples = [...byLabel], hits: string[] = [], parts = new Set<object>();
  for (let i = 0; i < samples.length; i++) for (let j = i + 1; j < samples.length; j++) {
    const [na, a] = must(samples[i]), [nb, b] = must(samples[j]);
    if (a.fill === b.fill || Math.abs(a.l - b.l) >= GRAY_MIN_DL) continue;
    hits.push(`${na}・${nb}（L* ${Math.round(a.l)} と ${Math.round(b.l)}）`);
    for (const part of [...a.parts, ...b.parts]) parts.add(part);
  }
  return hits.length ? [{...fromSources([...parts].map(b => sourceOf(b))), rule: 'gray-tone-collision', severity: 'warn', message: `白黒にすると明度が近く、見分けにくい見出し帯の組: ${hits.join('、')}。帯は枠の色で塗るので、直し方は 2 つ: (1) group の stroke か tones の stroke を変えて明度差を L* 10 以上にする（c1 と c3 など）、(2) 題名で段を書き、accept: {'gray-tone-collision': '理由'} で許容する（確認は preview --gray）`}] : [];
}
