import type { BandDef, WithBandDef } from '../band-def.ts';
import type { ForestOpts, ForestRow } from '../charts-forest.ts';
import type { ChartBand, LaidOutChart } from '../charts.ts';
import { forest as build } from '../dsl/forest.ts';
import type { ForestIds } from '../dsl/forest.ts';
export declare function forest<const R extends readonly ForestRow[], const Id extends string = never>(rows: R, opts?: ForestOpts & {
    id?: Id;
}): WithBandDef<ReturnType<typeof build<R, Id>>, LaidOutChart>;
/** @internal Definition used by the full renderer. */
export declare const forestDefinition: BandDef<ChartBand, LaidOutChart>;
export type { ForestIds };
