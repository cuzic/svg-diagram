import {at} from './finding-rules.ts';
import type {LaidOutStates} from './types/diagrams.ts';
import type {Finding} from './types/verdicts.ts';

// ADR 0123 D5: a tangled state diagram that a trial with route: 'outer' on some transitions untangled (states.ts `withOuterHint`): name them and the result
export function statesOuterFindings(b: LaidOutStates): Finding[] {
  const h = b.outerHint;
  if (!h) return [];
  const names = h.edges.map(e => `${e.from} → ${e.to}`).join('・');
  const message = `stateDiagram: 矢印の交差 ${h.crossings} 箇所、同じ線上の重なり ${h.runs} 組。${names} に route: 'outer' を書くと、交差 ${h.after.crossings} 箇所・重なり ${h.after.runs} 組になる(試した結果)。外側を回る矢印は、前向きが上(dir: 'down' で左)、戻りが下(右)`;
  return [{...at(b), rule: 'states-outer-hint', severity: 'warn', message, data: {...(b.id === undefined ? {} : {band: b.id}), measured: h.crossings + h.runs, threshold: 0, after: h.after.crossings + h.after.runs, edges: h.edges, fix: "route: 'outer'"}}];
}

export const statesOuterRules = /* @__PURE__ */ Object.freeze({
  'states-outer-hint': {doc: "状態遷移図の矢印が交差するか同じ線上に重なり、名前を挙げた遷移に route: 'outer' を書くと減る(試した結果。前向きは上、戻りは下を回る)", scope: 'band'},
} as const);
