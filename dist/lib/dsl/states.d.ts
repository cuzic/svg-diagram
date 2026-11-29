import type { AnchorsOf, Declares, HandleOf } from '../strict.ts';
import type { FlowEdge, FlowNode, FlowchartOpts, LadderEnd, LadderOpts, LadderStep, StateItem, StatesBand, StatesOpts, Transition } from '../types/diagrams.ts';
type StateIds<S extends readonly StateItem[]> = Extract<S[number]['id'], string>;
/**
 * A state diagram: states (boxes) and transitions (arrows) that place themselves in layers, flowing left to right
 * (dir: 'down' for top to bottom). A transition that goes back, skips a state or loops on itself is routed around the others.
 *   stateDiagram([{id: 'idle', label: '待機'}, {id: 'run', label: '実行中'}, {id: 'done', label: '完了', final: true}],
 *                [{from: 'idle', to: 'run', label: '開始'}, {from: 'run', to: 'idle', label: '中止'}, {from: 'run', to: 'done'}], {initial: 'idle'})
 */
export declare function stateDiagram<const S extends readonly StateItem[], const Id extends string = never>(states: S, transitions: readonly Transition[], opts?: StatesOpts & {
    id?: Id;
}): StatesBand & Declares<Id | StateIds<S>> & HandleOf<Id> & AnchorsOf<StateIds<S>>;
type FlowIds<N extends readonly FlowNode[]> = Extract<N[number]['id'], string>;
/**
 * A flowchart: steps, decisions (a diamond that holds the question) and start / end pills, joined by arrows; Yes / No go on the arrows that
 * leave a decision. It places itself like stateDiagram() and runs down unless `dir` says otherwise; a return to an earlier node goes round
 * the outside (`returns: 'outer'`). The question is wrapped inside the diamond, which grows with it.
 *   flowchart([{id: 's', kind: 'terminator', label: '相談'}, {id: 'q', kind: 'decision', label: '自分で答えられる？'}, {id: 'a', label: '回答する'}],
 *             [{from: 's', to: 'q'}, {from: 'q', to: 'a', label: 'Yes'}])
 */
export declare function flowchart<const N extends readonly FlowNode[], const Id extends string = never>(nodes: N, edges: readonly FlowEdge[], opts?: FlowchartOpts & {
    id?: Id;
}): StatesBand & Declares<Id | FlowIds<N>> & HandleOf<Id> & AnchorsOf<FlowIds<N>>;
type LadderIds<N extends number> = `q${N}` | `a${N}` | 'otherwise';
/**
 * A decision ladder (ADR 0083): yes/no questions stacked down the left; each "yes" goes right to its answer, each "no" goes straight down to the next question,
 * and the last "no" ends in the final box. It is placed as two fixed columns (no layers, no staircase), so five questions fit a 16:9 slide in readable text.
 * The ids are q1..qN (questions), a1..aN (answers) and `otherwise` (the final box). `yes` / `no` change the words on the arrows (a step's own `yesLabel` / `noLabel` win).
 *   decisionLadder([{q: '貸出票は書いてある？', yes: '窓口で受け付ける'}, {q: '館内で読むだけ？', yes: '閲覧席へ案内する', sub: '2 時間まで'}], '後日の来館をお願いする')
 */
export declare function decisionLadder<const Id extends string = never>(steps: readonly LadderStep[], otherwise: LadderEnd, opts?: LadderOpts & {
    id?: Id;
}): StatesBand & Declares<Id | LadderIds<number>> & HandleOf<Id> & AnchorsOf<LadderIds<number>>;
export {};
