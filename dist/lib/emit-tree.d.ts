import type { ToneEnv } from './tokens.ts';
import type { Theme } from './types/core.ts';
import type { LaidOutTree } from './types/diagrams.ts';
export { treeTagColors } from './emit-tags.ts';
export declare function renderTree(b: LaidOutTree, day: Theme, tones: ToneEnv, stage?: number): string;
