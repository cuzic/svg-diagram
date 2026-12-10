import type { LaidOutBand } from '../types/index.ts';
import { type Ctx } from './adapter.ts';
/** What is drawn over (or under) a band's table: shapes from its svg, else a picture. Undefined when the slide cannot draw a band alone. */
export declare function overXml(band: LaidOutBand, ctx: Ctx, index: number, which: string): string | undefined;
/** A connector glues to a shape, not to a table: an invisible rectangle over a band with an id stands in for it, as for a picture. */
export declare function bandAnchor(band: LaidOutBand & {
    id?: string;
    h: number;
}, ctx: Ctx): string;
