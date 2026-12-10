import type { Declares, HandleOf, IdsOf, Refers, RefsOf } from '../strict.ts';
import type { GroupBand, GroupOpts, GroupStroke } from '../types/containers.ts';
import type { BandInput } from '../types/core.ts';
import type { Band } from '../types/index.ts';
export declare function checkStroke(stroke: GroupStroke, where?: string): {
    stroke: string;
    strokeDark?: string;
};
export declare function group<C extends Band | Band[], const Id extends string = never>(children: C, opts?: GroupOpts & {
    id?: Id;
}): GroupBand & Declares<IdsOf<C> | Id> & Refers<RefsOf<C>> & HandleOf<Id>;
/**
 * @internal group() without icon resolution, for the builders that never pass one (affinity, versus, facet, container-children):
 * only group() touches the icon registry, so a bundle that builds groups but never draws a group icon leaves the registry out.
 */
export declare function groupBand(children: BandInput, opts?: GroupOpts & {
    id?: string;
}): GroupBand;
