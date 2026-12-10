import type { NodeLines } from './tree.ts';
import type { FontFamily, Roles, WidthOf, WrapEnv } from './types/core.ts';
import type { LaidOutBpmn } from './types/diagrams.ts';
import type { SwimlaneAutoBand, SwimlaneStepKind } from './types/sequence-table-swimlane.ts';
/** The size of an event's circle and of a gateway's diamond (also used by an event / gateway step on explicit columns, ADR 0089). */
export declare const EVENT = 36, GATE = 44;
export declare const lineH: (s: number) => number;
export declare const isEvent: (k: SwimlaneStepKind) => boolean;
export declare const isGate: (k: SwimlaneStepKind) => boolean;
export declare const SWIMLANE_STEP_KINDS: readonly ['task', 'start', 'end', 'xor', 'and', 'or'];
/** ADR 0054: a node's part, named by what it is (a task, an event, a gateway). */
export declare const nodePart: (id: string, kind: SwimlaneStepKind, label: string) => string;
export declare function swimlaneAutoTexts(band: SwimlaneAutoBand, roles: Roles): [string, number, number, FontFamily][];
export declare function checkSwimlaneAutoInput(band: SwimlaneAutoBand): {
    laneIdx: Map<string, number>;
    kindOf: Map<string, SwimlaneStepKind>;
};
/** The size of each node (the shape; an event / gateway label hangs below it, or beside it in a vertical flow: `extent` is for the horizontal layout). */
export interface SwimlaneAutoMeasure {
    w: number;
    h: number;
    lines?: NodeLines;
    label: string[];
    extent: number;
}
export declare function measureSwimlaneAutoNodes(band: SwimlaneAutoBand, kindOf: ReadonlyMap<string, SwimlaneStepKind>, taskMax: number, widthOf: WidthOf, roles: Roles, env: WrapEnv): Map<string, SwimlaneAutoMeasure>;
export declare function layoutSwimlaneAuto(band: SwimlaneAutoBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv): LaidOutBpmn;
