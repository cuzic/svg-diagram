import { textColorOf } from '../tokens.js';
import { namedAs } from './prims.js';
import { cxnXfrm, glueXml } from './connector-geometry-xml.js';
import { emu, solidFill, arrowEnds, cxnSp } from './xml.js';
import { unglued } from './free-line.js';
const widthPx = (c) => c.weight === 'strong' ? 5 : 2;
const lineWidth = (c) => emu(widthPx(c));
/** A `bentConnector` fitted to the routed points, glued at either end where the shape is a native one. */
export function connectorXml(id, c, x, day, tones, start, end) {
    const dash = c.line === 'dashed' ? '<a:prstDash val="dash"/>' : c.line === 'dotted' ? '<a:prstDash val="sysDot"/>' : '';
    const cmpd = c.line === 'double' ? ' cmpd="dbl"' : '';
    const av = x.adj.map((v, i) => `<a:gd name="adj${i + 1}" fmla="val ${v}"/>`).join('');
    return cxnSp(id, namedAs('arrow', c.label ?? '', `${c.fromId} → ${c.toId}`), glueXml(start, end), `${cxnXfrm(x, true)}<a:prstGeom prst="${x.prst}"><a:avLst>${av}</a:avLst></a:prstGeom><a:ln w="${lineWidth(c)}"${cmpd}>${solidFill(textColorOf(tones, c.tone, day))}${dash}${arrowEnds(c.arrow, widthPx(c))}</a:ln>`);
}
/** The fallback for a route no connector preset fits (and for annotations): a line, not glued (free-line.ts unglued decides its shape). */
export function freeformXml(id, c, day, tones) {
    const steps = c.points.map((p, i) => ({ op: i ? 'L' : 'M', pts: [p] }));
    return unglued(id, `freeform-${c.fromId}-${c.toId}`, steps, `<a:ln w="${lineWidth(c)}">${solidFill(textColorOf(tones, c.tone, day))}${arrowEnds(c.arrow, widthPx(c))}</a:ln>`);
}
