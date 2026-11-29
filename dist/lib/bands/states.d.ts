import type { BandDef, WithBandDef } from '../band-def.ts';
import { decisionLadder as buildLadder, flowchart as buildFlowchart, stateDiagram as buildStateDiagram } from '../dsl/states.ts';
import type { FlowEdge, FlowNode, FlowchartOpts, LadderEnd, LadderOpts, LadderStep, LaidOutStates, StateItem, StatesBand, StatesOpts, Transition } from '../types/diagrams.ts';
export declare const statesDefinition: BandDef<StatesBand, LaidOutStates>;
export declare function stateDiagram<const S extends readonly StateItem[], const Id extends string = never>(states: S, transitions: readonly Transition[], opts?: StatesOpts & {
    id?: Id;
}): WithBandDef<ReturnType<typeof buildStateDiagram<S, Id>>, LaidOutStates>;
export declare function flowchart<const N extends readonly FlowNode[], const Id extends string = never>(nodes: N, edges: readonly FlowEdge[], opts?: FlowchartOpts & {
    id?: Id;
}): WithBandDef<ReturnType<typeof buildFlowchart<N, Id>>, LaidOutStates>;
export declare function decisionLadder<const Id extends string = never>(steps: readonly LadderStep[], otherwise: LadderEnd, opts?: LadderOpts & {
    id?: Id;
}): WithBandDef<ReturnType<typeof buildLadder<Id>>, LaidOutStates>;
