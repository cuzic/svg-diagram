import type { Roles, WidthOf, WrapEnv } from './types/core.ts';
import type { LaidOutBpmn } from './types/diagrams.ts';
import type { SwimlaneAutoBand } from './types/sequence-table-swimlane.ts';
export declare function layoutSwimlaneAutoVertical(band: SwimlaneAutoBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv): LaidOutBpmn;
