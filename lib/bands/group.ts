import {layoutBoxLike} from '../layout-box-like.ts';
import {groupItems} from '../inventory-boxes.ts';
import {frameLayoutFindings} from '../layout-metrics.ts';
import {stampProblems} from '../verify-box-like.ts';
import {band, DEF, walkDefinedBands} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {group as buildGroup} from '../dsl/group.ts';
import {resolveGroupFrameStyle} from '../frame-styles.ts';
import type {FrameStyles} from '../types/containers.ts';
import {toneEnvWithGroups} from '../group-strokes.ts';
import {renderGroup} from '../emit-group.ts';
import {layoutGroup} from '../layout-group.ts';
import {groupTitleBand} from '../layout-util.ts';
import type {GroupBand, GroupOpts, LaidOutGroup} from '../types/containers.ts';
import type {Band} from '../types/index.ts';
import {captionDefinition} from './caption.ts';

type SelectedBand = Band & {readonly [DEF]: object};

export const groupDefinition: BandDef<GroupBand, LaidOutGroup> = {
  type: 'group',
  selfDimming: true,
  strokeEnv: (tones, bands) => toneEnvWithGroups(tones, bands),
  resolveFrameStyles: (bands, styles, selective) => {
    const s = styles as FrameStyles | undefined;
    if (s !== undefined && (typeof s !== 'object' || s === null || Array.isArray(s))) throw new Error(`${selective ? 'renderBands({frameStyles})' : 'diagram({frameStyles})'} must be an object like {'s': {stroke: '#00a4a6'}}`);
    for (const b of walkDefinedBands(bands)) if (b.type === 'group' && (b as GroupBand).frameStyle !== undefined) resolveGroupFrameStyle(b as GroupBand, s, selective);
  },
  connectFrame: laid => laid.frame !== false ? {x: laid.x, y: laid.y, w: laid.w, h: laid.h} : null,
  mapLoopBackChildren(data, expand) { data.children = expand(data.children); },
  inventory: groupItems,
  title: data => data.title ? [1, data.title] : undefined,
  internal: true,
  layoutBoxLike,
  layout: layoutGroup,
  children: data => data.children,
  stackWidth: (data, width) => width - 2 * (data.pad ?? 16),
  generated: data => data.title ? [band(captionDefinition, groupTitleBand(data))] : [],
  measure(data, {atoms, roles}) {
    if (data.stamp) { atoms(data.stamp, roles.note, 400); atoms([...data.stamp].join(' '), roles.note, 400); } // and each character: a word wider than the chip is broken per character
  },
  verify: {rects: () => [], targets: laid => laid.stampOver ? [laid] : [], // a group's contents are its targets; its own frame only when its stamp needs checking (stamp-too-wide)
    frameStroke: data => data.stroke === undefined ? undefined : {light: data.stroke, ...(data.strokeDark === undefined ? {} : {dark: data.strokeDark})},
    diagramFindings: frameLayoutFindings, check: laid => stampProblems(laid).map(message => ({rule: 'stamp-too-wide', severity: 'problem' as const, message}))},
  emit: (laid, env) => renderGroup(laid, env.theme, env.tones, env.roles),
  locations: {drawsFrame: laid => laid.frame !== false},
};

export function group<C extends SelectedBand | SelectedBand[], const Id extends string = never>(
  children: C, opts?: GroupOpts & {id?: Id},
): WithBandDef<ReturnType<typeof buildGroup<C, Id>>, LaidOutGroup> {
  const data = buildGroup<C, Id>(children, opts);
  return band<typeof data, LaidOutGroup>(groupDefinition, data);
}
