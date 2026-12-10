import type { VerifyCtx } from './band-def.ts';
import type { LaidOutLegend } from './types/containers.ts';
import type { Finding } from './types/verdicts.ts';
export declare function legendSwatchLayoutFindings(laid: LaidOutLegend, ctx: Pick<VerifyCtx, 'theme' | 'tones' | 'appearance'>): Finding[];
