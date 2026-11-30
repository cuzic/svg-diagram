import type { ConnectBand } from '../types/containers.ts';
import type { SwimlaneBand, SwimlaneLane, SwimlaneOpts } from '../types/sequence-table-swimlane.ts';
import type { AnchorsOf, Declares, FlowCheck, FlowIn, LaneCheck, StepCheck, StepIds, SwimlaneStepIn } from '../strict.ts';
export declare function swimlane<const L extends SwimlaneLane[], const S extends SwimlaneStepIn[], const F extends FlowIn[] = [], const Id extends string = never, const O extends object = object>(lanes: L & LaneCheck<L, O>, steps: S & StepCheck<L, S>, opts?: O & Omit<SwimlaneOpts, 'flows' | 'id'> & {
    id?: Id;
    flows?: F & FlowCheck<StepIds<S>, F>;
}): ((SwimlaneBand & Declares<StepIds<S> | Id>) | ConnectBand)[] & AnchorsOf<StepIds<S> | Id>;
