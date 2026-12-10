import { guardedEngine, MAX_EDGE_HEIGHT, planFindings, TextEngineError } from './spec-edge-core.js';
import { noPptx, outlinePptxPictures, zipPackage } from './pptx-edge-core.js';
import { growParts } from './flow-grow.js';
import { prepareSpecLayout, SpecError } from './spec-selective.js';
import { layoutIssue } from './spec-result.js';
import { packageEntries } from './pptx/package.js';
import { planPreparedPptx } from './pptx/selective.js';
export { TextEngineError } from './spec-edge-core.js';
/** `width`: the deck's layout width past the spec's 940 (a wide slide room, B6); not an option, so a caller's or a figure's own width is never overridden. */
export async function planSelectedFigureEdge(spec, engine, opts, wide, textSize) {
    const maxHeight = opts.maxHeight ?? MAX_EDGE_HEIGHT;
    let prepared;
    try {
        prepared = await prepareSpecLayout(spec, textSize === undefined ? opts : { ...opts, parts: growParts(opts.parts, textSize) }, wide)(engine.measure, maxHeight);
    }
    catch (error) {
        if (error instanceof SpecError)
            return { issues: [...error.issues] };
        if (error instanceof TextEngineError)
            throw error;
        return { issues: [layoutIssue(spec, error)] };
    }
    if (prepared.placed.canvasHeight > maxHeight) {
        return { issues: [{ path: '', message: `the figure is ${prepared.placed.canvasHeight}px tall; the limit is ${maxHeight}px` }] };
    }
    const { plan, native } = planPreparedPptx(prepared, { ...opts, title: opts.title ?? prepared.placed.title });
    const issues = outlinePptxPictures(spec, plan, engine);
    if (issues.length)
        return { issues };
    const { width, canvasHeight, heightFit } = prepared.placed;
    return { plan, native, width: Math.max(96, width), height: Math.max(96, canvasHeight), findings: planFindings(prepared.verdict, heightFit), problems: prepared.verdict.problems };
}
/** Draw a spec using only the selected parts and PPTX adapters in a portable runtime. */
export async function renderPptxEdge(spec, givenEngine, opts) {
    const engine = guardedEngine(givenEngine);
    const pngScale = opts.pngScale ?? 2;
    if (!(Number.isFinite(pngScale) && pngScale > 0))
        throw new Error(`pngScale must be a positive number (got ${String(pngScale)})`);
    const figure = await planSelectedFigureEdge(spec, engine, opts);
    if ('issues' in figure)
        return noPptx(figure.issues);
    const { plan, native } = figure;
    const pngs = [];
    for (const picture of plan.pictures)
        pngs.push(await opts.rasterize(picture.pngSvg, pngScale));
    return { pptx: await zipPackage(packageEntries(plan, pngs)), issues: [], native, pictures: plan.pictures.length };
}
