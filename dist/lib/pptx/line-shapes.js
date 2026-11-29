import { cxnXfrm, glueXml } from './connector-geometry-xml.js';
import { emu, endSize, solidFill, arrowEnds, cxnSp } from './xml.js';
import { unglued } from './free-line.js';
/** A connector of a band's own lines (a tree's), in a colour and width of its own, with no arrowhead; glued where the ends are shapes. */
export function connectorShapeXml(id, name, x, color, widthPx, start, end, opts = {}) {
    const av = x.adj.map((v, i) => `<a:gd name="adj${i + 1}" fmla="val ${v}"/>`).join('');
    const dash = dashOf(opts);
    return cxnSp(id, name, glueXml(start, end), `${cxnXfrm(x, true)}<a:prstGeom prst="${x.prst}"><a:avLst>${av}</a:avLst></a:prstGeom><a:ln w="${emu(widthPx)}">${solidFill(color)}${dash}${headsOf(opts, widthPx)}</a:ln>`);
}
// a diamond mark (UML composition) is drawn large, as the svg's is; a triangle or V is sized for the line (xml.ts endSize)
const endXml = (tag, t, widthPx, headPx) => { if (!t)
    return ''; const s = t === 'diamond' ? 'lg' : endSize(widthPx, headPx); return `<a:${tag} type="${t}" w="${s}" len="${s}"/>`; };
const headsOf = (o, widthPx) => o.ends ? endXml('headEnd', o.ends.start, widthPx, o.headPx?.start) + endXml('tailEnd', o.ends.end, widthPx, o.headPx?.end) : o.heads ? arrowEnds(o.heads, widthPx) : o.arrow ? arrowEnds('end', widthPx) : '';
const dashOf = (o) => o.dotted ? '<a:prstDash val="sysDot"/>' : o.dashed ? '<a:prstDash val="dash"/>' : '';
/**
 * An open line, not glued: a brace, a bracket, a curve, or a line no glued connector was made for (free-line.ts unglued decides its shape:
 * a straight segment or an orthogonal 3-segment elbow is a PowerPoint connector, anything else a freeform p:sp with a text body; ADR 0027).
 */
export function freeformPathXml(id, name, steps, color, widthPx, opts = {}) {
    return unglued(id, name, steps, `<a:ln w="${emu(widthPx)}">${solidFill(color)}${dashOf(opts)}${headsOf(opts, widthPx)}</a:ln>`);
}
