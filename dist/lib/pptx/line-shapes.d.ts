import type { Glue } from './connector-geometry-xml.ts';
import type { ConnXfrm } from './geom.ts';
import { type PathStep } from './free-line.ts';
/** A connector of a band's own lines (a tree's), in a colour and width of its own, with no arrowhead; glued where the ends are shapes. */
export declare function connectorShapeXml(id: number, name: string, x: Omit<ConnXfrm, 'prst'> & {
    prst: string;
}, color: string, widthPx: number, start?: Glue, end?: Glue, opts?: LineOpts): string;
/** How a band's own line is drawn: dashed or dotted, and with an arrowhead at its end. */
/** The shape of a line end: a filled triangle, an open V (`arrow`), or a filled diamond. */
export type EndType = 'triangle' | 'arrow' | 'diamond';
/** `arrow`: a triangle at the end; `heads` names the ends explicitly; `ends` names each end's shape (and wins over both). */
export interface LineOpts {
    dashed?: boolean;
    dotted?: boolean;
    arrow?: boolean;
    heads?: 'start' | 'end' | 'both' | 'none';
    ends?: {
        start?: EndType;
        end?: EndType;
    }; /** The length (px) of the svg's mark at each end, when known (else the svg's usual head for the width). */
    headPx?: {
        start?: number;
        end?: number;
    };
}
/**
 * An open line, not glued: a brace, a bracket, a curve, or a line no glued connector was made for (free-line.ts unglued decides its shape:
 * a straight segment or an orthogonal 3-segment elbow is a PowerPoint connector, anything else a freeform p:sp with a text body; ADR 0027).
 */
export declare function freeformPathXml(id: number, name: string, steps: readonly PathStep[], color: string, widthPx: number, opts?: LineOpts): string;
