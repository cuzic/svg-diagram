import type { SelectedPart } from './spec-selective.ts';
import type { LaidOutFlowShape } from './flow-types.ts';
export type FitFn<B> = (b: B, out: LaidOutFlowShape) => boolean;
/** The sizes tried, largest first, all above `base`. */
export declare const growSizes: (want: number | undefined, base: number) => number[];
/** concentric (labels inside, no sectors): each ring's label sits in its own band, the centre's inside the innermost ring. */
export declare const concentricFits: FitFn<import('./flow-types.ts').ConcentricBand>;
/** venn: a set's words in the part only it covers, an overlap's label in the part exactly its sets share, the centre's in all of them. */
export declare const vennFits: FitFn<import('./flow-types.ts').VennBand>;
/** cycle (no links): each step's words inside its circle. */
export declare const cycleFits: FitFn<import('./flow-types.ts').CycleBand>;
/** A band of a part that can use larger labels, asked for labels up to `size` px (the deck's second drawing, ADR 0085 D2); other bands as they are. */
export declare function growBand<B extends {
    type: string;
}>(band: B, size: number, builtIn?: (band: B) => object | undefined): B;
/** The bands of a diagram asked for larger labels (`builtIn`: the definition of a band built from plain data, which carries none); nothing without a size. */
export declare function askTextSize<B extends {
    type: string;
}>(bands: readonly B[], size: number | undefined, builtIn?: (band: B) => object | undefined): void;
/** The selected parts, those that can use larger labels building bands that ask for them (the deck's second drawing). */
export declare const growParts: (parts: readonly SelectedPart[], size: number) => SelectedPart[];
