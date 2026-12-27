import {layoutFitRules, layoutFitVerification, layoutFitFindings} from '../verify-layout-fit.ts';
import {must} from '../must.ts';
import {edgeBendFindings} from '../verify-edge-bends.ts';
import {densityRestorationFindings} from '../verify-density.ts';
import {flowchartFindings} from '../verify-flowchart.ts';
import {statesOuterFindings} from '../verify-states-outer.ts';
import {textsAndLabels} from '../band-text-sizes.ts';
import {band} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {decisionLadder as buildLadder, flowchart as buildFlowchart, stateDiagram as buildStateDiagram} from '../dsl/states.ts';
import {renderStates} from '../emit-states.ts';
import {snapGrid} from '../layout-util.ts';
import {scopeOf} from '../scope-name.ts';
import {layoutStatesBand, statesTexts} from '../states.ts';
import type {FlowEdge, FlowNode, FlowchartOpts, LadderEnd, LadderOpts, LadderStep, LaidOutStates, StateItem, StatesBand, StatesOpts, Transition} from '../types/diagrams.ts';
import {statesProblems} from '../verify-base.ts';
import {anchorRects} from '../verify-rects.ts';

export const statesDefinition: BandDef<StatesBand, LaidOutStates> = {
  type: 'states',
  nodeBoxes: true,
  selfDimming: true,
  textSizes: textsAndLabels,
  ids: data => data.states.map(item => item.id),
  measure(data, {atoms, roles}) {
    for (const [text, size, weight, font] of statesTexts(data, roles)) atoms(text, size, weight, font);
  },
  layout(data, {x, y, w, widthOf, roles, wrap, keepWords = false, space, budget, canvas, geometryScale, padX, padY}) {
    const scope = scopeOf(data);
    const placed = layoutStatesBand(data, x, snapGrid(y), w, widthOf, roles, {wrap, keepWords, space, budget, geometryScale, ...(padX === undefined || padY === undefined ? {} : {margins: {x: 2 * padX, y: 2 * padY}})}, canvas?.height);
    const laid = scope ? {...placed, scope} : placed;
    return {laid, h: laid.h, anchors: laid.anchors};
  },
  emit: (laid, {theme, tones}) => renderStates(laid, theme, tones),
  locations: {drawsFrame: (laid, item) => item !== undefined && !must(laid.nodes[item]).circle},
  rules: layoutFitRules,
  verify: {
    ...layoutFitVerification,
    diagramFindings: [densityRestorationFindings, edgeBendFindings],
    rects: laid => anchorRects(laid),
    layoutFindings: laid => [...layoutFitFindings(laid), ...flowchartFindings(laid), ...statesOuterFindings(laid)],
    check: (laid, ctx) => statesProblems(laid, ctx.canvas).map(message => ({rule: 'states', severity: 'problem', message})),
  },
};

export function stateDiagram<const S extends readonly StateItem[], const Id extends string = never>(
  states: S, transitions: readonly Transition[], opts?: StatesOpts & {id?: Id},
): WithBandDef<ReturnType<typeof buildStateDiagram<S, Id>>, LaidOutStates> {
  const data = buildStateDiagram<S, Id>(states, transitions, opts);
  return band<typeof data, LaidOutStates>(statesDefinition, data);
}

export function flowchart<const N extends readonly FlowNode[], const Id extends string = never>(
  nodes: N, edges: readonly FlowEdge[], opts?: FlowchartOpts & {id?: Id},
): WithBandDef<ReturnType<typeof buildFlowchart<N, Id>>, LaidOutStates> {
  const data = buildFlowchart<N, Id>(nodes, edges, opts);
  return band<typeof data, LaidOutStates>(statesDefinition, data);
}

export function decisionLadder<const Id extends string = never>(
  steps: readonly LadderStep[], otherwise: LadderEnd, opts?: LadderOpts & {id?: Id},
): WithBandDef<ReturnType<typeof buildLadder<Id>>, LaidOutStates> {
  const data = buildLadder<Id>(steps, otherwise, opts);
  return band<typeof data, LaidOutStates>(statesDefinition, data);
}
