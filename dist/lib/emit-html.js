import { toneEnvWithGroups } from './group-strokes.js';
import { emitSvg } from './emit.js';
import { renderHtmlOverlay } from './html-overlay.js';
import { visibleAt } from './reveal-visibility.js';
import { bannerHtml, boxHtml, captionHtml, gridHtml, groupHtml, htmlAdapterFor, rowHtml, tableHtml } from './html-native.js';
import { htmlDocument, stripSvg } from './html-document.js';
import { must } from './must.js';
const adapters = {
    banner: bannerHtml, box: boxHtml, caption: captionHtml, grid: gridHtml,
    group: groupHtml, row: rowHtml, table: tableHtml,
};
/** A self-contained HTML fragment (a <div> and a <style>) for the diagram. `id` scopes the CSS (default: a hash of the content, so the same figure always gets the same id and two figures do not share one). */
export function emitHtml(d, opts) {
    return emitHtmlWith(d, toneEnvWithGroups(d.tones, d.bands), opts);
}
// the inner emitSvg calls share d.tones and d.bands, so they resolve the same colours again
function emitHtmlWith(d, tones, opts) {
    const { day } = d, fb = opts.fontBox;
    const emit = opts.emit ?? ((figure, noRecolor) => emitSvg(figure, { reveal: opts.reveal, noRecolor, definitions: opts.definitions }));
    const visible = d.laidOut.filter(b => visibleAt(b, opts.reveal));
    // The SVG draws the bands in order and the connectors on top; so does this: consecutive bands of one kind (drawn as HTML, as the SVG
    // of the emitter, or as the author's own raw SVG) are one piece, and the pieces go out in the order of the layout.
    // the shapes of a part stay SVG (as CSS where it can), its words are HTML; raw() is the author's SVG and stays whole
    const overlay = (bands, connects) => renderHtmlOverlay(emit({ ...d, laidOut: bands, connects }, true), fb);
    // raw() is the author's SVG and wordart() is SVG-only art (outlines, turns, gradients, vertical glyphs: none of it is a CSS box): both stay whole
    const kindOf = (b) => htmlAdapterFor(adapters, b)?.accepts(b) ? 'html' : b.type === 'raw' || b.type === 'wordart' ? 'raw' : 'svg';
    let body = '';
    for (let i = 0; i < visible.length;) {
        const kind = kindOf(must(visible[i]));
        let j = i;
        while (j < visible.length && kindOf(must(visible[j])) === kind)
            j++;
        const run = visible.slice(i, j);
        if (kind === 'html')
            body += run.map(b => must(htmlAdapterFor(adapters, b)).render(b, day, tones, fb, d.roles, opts.reveal)).join('');
        else if (kind === 'raw')
            body += stripSvg(emit({ ...d, laidOut: run, connects: [] }, true), 'sd-ov sd-raw');
        else
            body += overlay(run, []);
        i = j;
    }
    if (d.connects.some(c => visibleAt(c, opts.reveal)))
        body += overlay([], d.connects);
    return htmlDocument(d, tones, body, opts.id);
}
