import type { Config } from './types/project.ts';
import type { RenderResult } from './types/verdicts.ts';
/** `width`: a layout width past the spec's own 940 (a deck's wide room, B6). `textSize`: larger labels asked of the parts that can use them (ADR 0085 D2). */
export declare function renderDeckSpec(spec: unknown, cfg: Config, width?: number, textSize?: number): Promise<RenderResult | undefined>;
