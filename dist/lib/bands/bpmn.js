import { band } from '../band-def.js';
import { bpmn as build } from '../dsl/bpmn.js';
import { swimlaneDefinition } from './swimlane.js';
/**
 * A business process in lanes, BPMN-style (see `bpmn()` in lib/dsl/bpmn.ts): a thin alias that builds a
 * `cols: 'auto'` swimlane figure, laid out by the swimlane definition.
 * @deprecated Write `swimlane()` with `kind` and `cols: 'auto'` instead (ADR 0086).
 */
export function bpmn(lanes, nodes, flows, opts) {
    const data = build(lanes, nodes, flows, opts);
    // the definition lays out both swimlane shapes; an alias band (`arrange: 'auto'`) is always placed as a LaidOutBpmn
    return band(swimlaneDefinition, data);
}
