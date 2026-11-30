import type { PartDef, Json } from '../spec-kit.ts';
/** A business process as a spec: steps with `kind`, in-band flows, and `cols: 'auto'` for columns that follow the flow. */
export declare const swimlaneAutoExample: Json;
export declare function defineSwimlanePart<Result extends readonly {
    type: string;
    cols?: number;
}[]>(builder: (lanes: never, steps: never, opts: never) => Result): PartDef<Result>;
