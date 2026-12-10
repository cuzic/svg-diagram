import type { LayoutCtx } from './layout-ctx.ts';
import type { DiagramData } from './types/core.ts';
/**
 * ADR 0070 D7 (U5): on a canvas, the cause bands' lines scale with the text and make the figure taller. When that is what pushes the whole figure (the bands above and below
 * the cause band, the legend, the source line and the padding included) over the canvas height, and the old lines would fit, the figure is laid out again with the old lines.
 * The cause bands are dropped one more at a time in layout order until the figure fits the canvas. If no retry fits, keep the layout without taller
 * orders unless it exceeds the caller's hard height limit (U7). In that case take the first retry within the limit, if any.
 * A dropped band is `lineScaleDropped` (the `cause-line-scale-dropped` finding).
 */
export declare function fitLineScale<T extends {
    contentHeight?: number;
}>(data: DiagramData, layout: (lines: LayoutCtx['lines']) => T, maxHeight?: number): T;
