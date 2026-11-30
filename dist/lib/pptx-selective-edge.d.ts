import { type TextEngine } from './spec-edge-core.ts';
import { type PptxEdgeOptions, type PptxEdgeResult, type FigurePlan } from './pptx-edge-core.ts';
import { prepareSpecLayout } from './spec-selective.ts';
import type { SpecIssue } from './spec-kit.ts';
import { type SelectiveSlideOptions } from './pptx/selective.ts';
export { TextEngineError, type TextEngine } from './spec-edge-core.ts';
export type SelectedFigureOptions = Parameters<typeof prepareSpecLayout>[1] & SelectiveSlideOptions & Pick<PptxEdgeOptions, 'maxHeight'>;
type Options = SelectedFigureOptions & PptxEdgeOptions;
/** `width`: the deck's layout width past the spec's 940 (a wide slide room, B6); not an option, so a caller's or a figure's own width is never overridden. */
export declare function planSelectedFigureEdge(spec: unknown, engine: TextEngine, opts: SelectedFigureOptions, wide?: number, textSize?: number): Promise<FigurePlan | {
    issues: SpecIssue[];
}>;
/** Draw a spec using only the selected parts and PPTX adapters in a portable runtime. */
export declare function renderPptxEdge(spec: unknown, givenEngine: TextEngine, opts: Options): Promise<PptxEdgeResult>;
