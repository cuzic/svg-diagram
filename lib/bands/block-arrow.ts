import {band, defOf} from '../band-def.ts';
import type {BandDef, DiagramFindings, WithBandDef} from '../band-def.ts';
import {resolveBoxStyle} from '../box-style.ts';
import {blockArrow as build} from '../dsl/block-arrow.ts';
import {blockArrowRules} from '../block-arrow-rules.ts';
import {at} from '../finding-rules.ts';
import {snapGrid} from '../layout-util.ts';
import {PALETTE} from '../tokens.ts';
import type {BlockArrowBand, BlockArrowOpts, LaidOutBlockArrow} from '../types/containers.ts';
import type {Band} from '../types/index.ts';
import type {Finding} from '../types/verdicts.ts';

const floor4 = (n: number): number => Math.floor(n / 4 + 1e-9) * 4;

// A band that takes no height is not a tier: skip it when looking for the one before or after an arrow (ADR 0150 D4). Nor is what
// diagram() adds (the status strip, the title and source lines): only what the author wrote counts (the owner's decision).
const flat = (b: Band): boolean => b.type === 'connect' || b.type === 'status' || ((b.type === 'spacer' || b.type === 'raw') && b.h === 0)
  || (b.type === 'caption' && (b.titleLine === true || b.sourceLine === true));
// The written stacks: the diagram's bands and every group's children, found through the children hook (in a row, a grid or an areas too).
function stacks(bands: readonly Band[], out: (readonly Band[])[] = []): (readonly Band[])[] {
  out.push(bands);
  const inner = (b: Band): void => {
    for (const child of defOf(b)?.children?.(b) ?? []) {
      if (child.type === 'group') stacks(child.children, out);
      else inner(child);
    }
  };
  for (const b of bands) if (b.type === 'group') stacks(b.children, out); else inner(b);
  return out;
}
const aloneFindings: DiagramFindings = d => {
  const out: Finding[] = [];
  for (const list of stacks(d.bands)) {
    const tiers = list.filter(b => !flat(b));
    tiers.forEach((b, i) => {
      if (b.type !== 'blockArrow') return;
      const before = tiers[i - 1], after = tiers[i + 1];
      if (before && before.type !== 'blockArrow' && after && after.type !== 'blockArrow') return;
      out.push({...at(b), rule: 'block-arrow-alone', severity: 'warn', message: `blockArrow(): ${before && before.type !== 'blockArrow' ? '後ろ' : '前'}に段が無い。矢羽根は段と段の間に 1 つ書く(並びや group の端、続けて 2 つは書かない)`});
    });
  }
  return out;
};

const definition = {
  type: 'blockArrow',
  selfDimming: true,
  layout(data, env) {
    // ADR 0150 D2: 32 tall, a 16px notch and tip (centred at x + w/2: 2px off the grid when w is no multiple of 8, the owner's decision); on a canvas scaled with the text, then put back on the 4px grid
    const s = env.canvas ? env.geometryScale ?? 1 : 1;
    const h = snapGrid(32 * s), notch = snapGrid(16 * s), tip = snapGrid(16 * s);
    // the default never overflows a narrow column (the owner's decision); only a written width that is too wide throws
    const w = data.width ?? Math.min(floor4(env.w), floor4(240 * s), Math.max(floor4(96 * s), floor4(env.w / 4)));
    if (data.width === undefined && w < 48) throw new Error(`blockArrow(): 並びの中身の幅 ${env.w} が矢羽根の最小の幅 48 より狭い。矢羽根を group の外に出すか、列を広げる`);
    if (w > env.w) throw new Error(`blockArrow(): width ${w} が並びの中身の幅 ${env.w} を越える。width を中身の幅以下にする`);
    const x = snapGrid(env.x + (env.w - w) / 2), y = snapGrid(env.y);
    const points = [[x, y], [x + w / 2, y + notch], [x + w, y], [x + w, y + h - tip], [x + w / 2, y + h], [x, y + h - tip]] as const;
    const laid: LaidOutBlockArrow = {type: 'blockArrow', tone: data.tone ?? 'muted', x, y, w, h, points,
      ...data.id === undefined ? {} : {id: data.id}, ...data.reveal === undefined ? {} : {reveal: data.reveal}, ...data.until === undefined ? {} : {until: data.until}};
    return {h, laid};
  },
  // the border colour when dimmed: the spotlight's muted ink would be darker than a lit c1 arrow (ADR 0150 D2)
  emit: (laid, {theme, tones}) => `<polygon points="${laid.points.map(p => p.join(',')).join(' ')}" fill="${laid.dim ? PALETTE.border : resolveBoxStyle(tones, laid.tone, theme).stroke}" aria-hidden="true"/>`,
  rules: blockArrowRules,
  verify: {diagramFindings: aloneFindings},
  docs: {
    summary: '縦に積んだ段の間に置く、段の色の太い矢羽根',
    usage: "[box({title: '段 1', tone: 'c1'}), blockArrow({tone: 'c1'}), box({title: '段 2', tone: 'c2'})]",
    example: {tone: 'c1'},
  },
} satisfies BandDef<BlockArrowBand, LaidOutBlockArrow>;

/** Builds a block arrow band for renderBands(): written between two tiers of a stack. */
export function blockArrow<const Id extends string = never>(opts?: BlockArrowOpts & {id?: Id}): WithBandDef<ReturnType<typeof build<Id>>, LaidOutBlockArrow> {
  const data = build<Id>(opts);
  return band<typeof data, LaidOutBlockArrow>(definition, data);
}

/** @internal Definition used by the full renderer. */
export const blockArrowDefinition: BandDef<BlockArrowBand, LaidOutBlockArrow> = definition;
