import { renderBrowserDiagramWithCore } from './legacy-core.js';
import { checkToday } from './today-auto.js';
import { normalizeIdPrefix, prepareForEmbedding } from './svg-ids.js';
export * from './dsl-pure.js';
export { canvasMeasurer, svgMeasurer } from './web-measure.js';
const unsupported = (what, why) => (..._args) => { throw new Error(`${what} is not available in the browser entry (${why})`); };
/** math() needs MathJax through node:module; the browser entry has no formulas. */
export const math = unsupported('math()', 'TeX formulas are drawn by the Node entry only');
/** image() reads picture files; the browser entry has no file to read. */
export const image = unsupported('image()', 'pictures are read from files by the Node entry only');
/**
 * Lay out, verify and draw a diagram with the text measured by `measure` (use svgMeasurer()). Like renderDiagram() it does not throw for a
 * failed verification or a malformed SVG: both are in the result. A layout or build error still throws.
 * `today` ('YYYY-MM-DD'): the day a gantt({today: 'auto'}) draws; the library never reads the clock, so the page says which day it is.
 */
export async function renderInBrowser(input, opts) {
    if (opts.idPrefix !== undefined)
        normalizeIdPrefix(opts.idPrefix);
    const d = opts.today === undefined ? input : { ...input, today: checkToday(opts.today, 'renderInBrowser({today})') };
    const { svg, verdict, xml, width, height, fit, fontScale, laidOut } = await renderBrowserDiagramWithCore(d, { measure: opts.measure, nodeIds: opts.nodeIds, maxHeight: opts.maxHeight });
    return { svg: prepareForEmbedding(svg, opts), verdict, xml, width, height, fit, fontScale, laidOut };
}
export { renderComic } from './comic/render.js';
export { renderChat } from './chat/render.js';
