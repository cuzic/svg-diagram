// A JSON spec as a one-slide PowerPoint file, where there is no file system and no native code, such as a Cloudflare Worker
// ("svg-diagram/pptx/edge"). The same writer as `svg-diagram pptx` (ADR 0027): boxes, tables and connectors become native shapes, the
// other bands pictures (SVG with a PNG fallback). What the Node shell does with resvg and node:zlib is the caller's here: it hands in the
// text engine (as for renderSpecEdge) and a function that turns an SVG into a PNG. The pictures' text is turned into outlines first, so
// neither the PNG nor the SVG depends on fonts.
import { renderBrowserDiagramWithCore } from './legacy-core.js';
import { SpecError, layoutIssue, specToDiagram } from './spec.js';
import { MAX_EDGE_HEIGHT, TextEngineError, guardedEngine, planFindings } from './spec-edge-core.js';
import { planSlide, fontsOf } from './pptx/slide.js';
import { packageEntries } from './pptx/package.js';
import { noPptx, outlinePptxPictures, zipPackage } from './pptx-edge-core.js';
import { widenDiagram } from './deck-layout.js';
import { askTextSize } from './flow-grow.js';
import { definitionFor } from './full-definitions.js';
export { zipPackage } from './pptx-edge-core.js';
export { TextEngineError } from './spec-edge-core.js';
/** The spec as a slide plan, or the issues that stop it (with their places in the spec). Throws TextEngineError as renderPptxEdge does. */
export async function planFigureEdge(spec, engine, opts = {}, width, textSize) {
    let d;
    try {
        d = widenDiagram(specToDiagram(spec), width);
        askTextSize(d.bands, textSize, definitionFor);
    }
    catch (e) {
        if (e instanceof SpecError)
            return { issues: [...e.issues] };
        throw e;
    }
    const maxHeight = opts.maxHeight ?? MAX_EDGE_HEIGHT;
    let r;
    try {
        r = await renderBrowserDiagramWithCore(d, { measure: engine.measure, maxHeight });
    }
    catch (e) {
        if (e instanceof TextEngineError)
            throw e;
        return { issues: [layoutIssue(spec, e)] };
    }
    if (r.height > maxHeight)
        return { issues: [{ path: '', message: `the figure is ${r.height}px tall; the limit is ${maxHeight}px` }] };
    const plan = planSlide(r.laidOut, fontsOf(opts.font));
    const missing = outlinePptxPictures(spec, plan, engine);
    if (missing.length)
        return { issues: missing };
    const { laidOut, verdict } = r;
    return { plan, width: Math.max(96, r.width), height: Math.max(96, r.height), native: laidOut.laidOut.length - plan.pictures.length, findings: planFindings(verdict, laidOut.heightFit), problems: verdict.problems };
}
/**
 * The spec as a .pptx. A bad spec or a figure that cannot be laid out comes back as issues; a failure of the engine that was handed in
 * throws TextEngineError, and one of `rasterize` throws as it is. The drawing's own checks are renderSpecEdge's: run that first.
 */
export async function renderPptxEdge(spec, givenEngine, opts) {
    const engine = guardedEngine(givenEngine);
    const pngScale = opts.pngScale ?? 2;
    if (!(Number.isFinite(pngScale) && pngScale > 0))
        throw new Error(`pngScale must be a positive number (got ${String(pngScale)})`);
    const f = await planFigureEdge(spec, engine, opts);
    if ('issues' in f)
        return noPptx(f.issues);
    const pngs = [];
    for (const p of f.plan.pictures)
        pngs.push(await opts.rasterize(p.pngSvg, pngScale));
    return { pptx: await zipPackage(packageEntries(f.plan, pngs)), issues: [], native: f.native, pictures: f.plan.pictures.length };
}
