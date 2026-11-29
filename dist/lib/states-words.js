const STATE = { who: 'stateDiagram()', diagram: 'a state diagram', node: 'state', edge: 'transition', prefix: 'states' };
const FLOW = { who: 'flowchart()', diagram: 'a flowchart', node: 'node', edge: 'arrow', prefix: 'flowchart' };
// a decisionLadder() (ADR 0083) is a flowchart-flavoured band that names itself: only `who` changes
const LADDER = { ...FLOW, who: 'decisionLadder()', diagram: 'a decision ladder', prefix: 'decisionLadder' };
export const statesWords = (flavor, arrange) => arrange === 'ladder' ? LADDER : flavor === 'flowchart' ? FLOW : STATE;
