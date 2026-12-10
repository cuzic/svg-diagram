import type { LaidOutStates } from './types/diagrams.ts';
import type { Finding } from './types/verdicts.ts';
export declare function flowchartFindings(b: LaidOutStates): Finding[];
export declare const flowchartRules: Readonly<{
    readonly 'ladder-height-bound': {
        readonly doc: 'decisionLadder() が 16:9 のスライドより縦長（高さが幅の 0.47 倍超）。示した幅にするか、段・sub を減らす';
        readonly scope: 'band';
    };
    readonly 'flowchart-decision-edges': {
        readonly doc: '判断（flowchart のひし形）から出る矢印が 2 本未満、または 3 本以上、またはラベル（Yes / No など）がない';
        readonly scope: 'band';
    };
}>;
