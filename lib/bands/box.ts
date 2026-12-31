import {node as buildNode} from '../dsl/node.ts';
import {nameBoxNode} from '../emit-node-ids.ts';
import type {NodeOpts} from '../dsl/node.ts';
import {stat as buildStat} from '../dsl/stat.ts';
import type {RichText, StatOpts} from '../types/text-bands.ts';
import {ownRunSizes} from '../band-text-sizes.ts';
import {boxItems} from '../inventory-boxes.ts';
import {oneLine} from '../diagram-description.ts';
import {frameLayoutFindings} from '../layout-metrics.ts';
import {band, walkDefinedBands} from '../band-def.ts';
import type {BandDef, DiagramFindings, WithBandDef} from '../band-def.ts';
import {box as buildBox} from '../dsl/box.ts';
import {textSvgDefs} from '../emit-box-defs.ts';
import {boxSpotlight, renderBox} from '../emit-box.ts';
import {layoutBoxLike, layoutBoxLikeBand} from '../layout-box-like.ts';
import {quoteTooWideMessage} from '../layout-util.ts';
import {styledAtoms, textRuns} from '../layout-text.ts';
import type {BoxInput} from '../strict.ts';
import {TAG_SIZE} from '../tokens.ts';
import type {BoxBand, LaidOutBox} from '../types/text-bands.ts';
import {boxLikeContrastProblems, boxSizeFindings, nowrapProblems, stampProblems, statFitFindings} from '../verify-box-like.ts';
import {ownRect} from '../verify-rects.ts';

const selectedBoxSizeFindings: DiagramFindings = ({bands}) => boxSizeFindings(walkDefinedBands(bands));
/** Shared by every band that is drawn as a box, so a check runs once per diagram. */
export const boxDiagramFindings: readonly DiagramFindings[] = [frameLayoutFindings, selectedBoxSizeFindings, statFitFindings];

export const boxDefinition: BandDef<BoxBand, LaidOutBox> = {
  type: 'box',
  selfDimming: true,
  spotlight: boxSpotlight,
  textSizes: laid => [...ownRunSizes(laid), ...(laid.quoteSize === undefined ? [] : [laid.quoteSize])],
  inventory: boxItems,
  svgDefs: textSvgDefs,
  describe: data => data.title ? ['box', oneLine(data.title)] : undefined,
  measure(data, {atoms, roles}) {
    if (data.tag) atoms(data.tag, roles.tag ?? TAG_SIZE, 700);
    if (data.stamp) { atoms(data.stamp, roles.note, 400); atoms([...data.stamp].join(' '), roles.note, 400); } // and each character: a word wider than the chip is broken per character
    for (const q of data.quotes ?? []) { atoms(q, roles.note, 400); atoms([...q].join(' '), roles.note, 400); } // as the stamp: a balloon may break a word per character
    for (const run of textRuns(data, roles)) {
      const font = run.mono ? 'mono' : 'sans';
      for (let size = run.fit && run.nowrap ? run.fit.min : run.size; size <= run.size; size++) {
        for (const {text, weight} of styledAtoms(run)) atoms(text, size, weight, font);
      }
    }
  },
  internal: true,
  layoutBoxLike,
  layout: layoutBoxLikeBand,
  nameNodes: nameBoxNode,
  locations: {drawsFrame: laid => laid.frame !== false},
  emit(laid, {theme, tones, roles}) {
    return renderBox(laid, theme, tones, roles);
  },
  verify: {
    // a frameless box (node()'s default) draws neither fill nor outline: no grey to compare
    tones: data => data.frame === false ? [] : [data.tone ?? 'plain'],
    toneMarks: data => ({dashed: data.dashed, outlined: data.frame !== false}),
    legendNotation: data => data,
    diagramFindings: boxDiagramFindings,
    rects: ownRect,
    check: laid => [...nowrapProblems(laid).map(message => ({rule: 'nowrap', severity: 'problem' as const, message})), ...stampProblems(laid).map(message => ({rule: 'stamp-too-wide', severity: 'problem' as const, message})),
      ...(laid.quoteOver ?? []).map(o => ({rule: 'quote-too-wide', severity: 'problem' as const, message: quoteTooWideMessage(o)}))],
    contrast: (laid, {theme, tones, appearance}) => boxLikeContrastProblems(laid, laid.tone ?? 'plain', theme, tones, appearance),
  },
};

export function box<const Id extends string = never>(opts: BoxInput<Id>): WithBandDef<ReturnType<typeof buildBox<Id>>, LaidOutBox> {
  const data = buildBox<Id>(opts);
  return band<typeof data, LaidOutBox>(boxDefinition, data);
}

export function node<const Id extends string = never>(opts: NodeOpts & {id?: Id}): WithBandDef<ReturnType<typeof buildNode<Id>>, LaidOutBox> {
  const data = buildNode(opts);
  return band<typeof data, LaidOutBox>(boxDefinition, data);
}

export function stat<const Id extends string = never>(
  value: string | number, label: RichText, opts?: StatOpts & {id?: Id},
): WithBandDef<ReturnType<typeof buildStat<Id>>, LaidOutBox> {
  const data = buildStat(value, label, opts);
  return band<typeof data, LaidOutBox>(boxDefinition, data);
}

export type {NodeOpts} from '../dsl/node.ts';
export type {StatOpts} from '../types/text-bands.ts';

export {icon} from '../icon-registry.ts';
export {em} from '../rich.ts';
