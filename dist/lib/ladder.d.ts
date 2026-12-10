import { type NoFit } from './fit-width.ts';
import type { Roles, WidthOf, WrapEnv } from './types/core.ts';
import type { LaidOutStates, StatesBand } from './types/diagrams.ts';
export declare function layoutLadder(band: StatesBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv, probe?: boolean): LaidOutStates | NoFit;
