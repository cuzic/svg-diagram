import { resolveIcon } from '../icon-registry.js';
import { richField } from '../rich.js';
import { LIGHT_COLORS } from '../tokens.js';
import { assertBoxTone, revealOf, withHandle } from './shared.js';
const HEX6 = /^#[0-9a-fA-F]{6}$/;
// the light #rrggbb and its dark side, normalised. A tone name is not one (the frame of a borderless tone has no colour to take).
// A named frameStyle's stroke goes through the same check at resolve time (lib/frame-styles.ts), naming its own place.
export function checkStroke(stroke, where = 'group({stroke})') {
    const bad = () => { throw new Error(`${where} must be '#rrggbb' or {light, dark} (a tone name is a tone: write tone) (got ${JSON.stringify(stroke)})`); };
    if (typeof stroke === 'string') {
        if (!HEX6.test(stroke))
            bad();
        return { stroke: stroke.toLowerCase() };
    }
    if (typeof stroke !== 'object' || stroke === null || Array.isArray(stroke))
        bad();
    const { light, dark, ...rest } = stroke;
    if (Object.keys(rest).length || typeof light !== 'string' || !HEX6.test(light) || typeof dark !== 'string' || !HEX6.test(dark))
        bad();
    const lightHex = light.toLowerCase();
    // a dark colour is a light→dark pair for the whole SVG: on a token colour it would recolour everything else in that colour too
    if (LIGHT_COLORS.has(lightHex))
        throw new Error(`${where}: ${lightHex} is a built-in colour (its dark colour is fixed); write it as '${lightHex}' without dark`);
    return { stroke: lightHex, strokeDark: dark.toLowerCase() };
}
export function group(children, opts = {}) {
    // the glyph is resolved here (the shell) and carried on the band, so emit stays free of I/O
    return withHandle(buildGroup(children, opts, (band, name) => { band.icon = name; band.iconGlyph = resolveIcon(name, 'group({icon})'); }), opts.id);
}
/**
 * @internal group() without icon resolution, for the builders that never pass one (affinity, versus, facet, container-children):
 * only group() touches the icon registry, so a bundle that builds groups but never draws a group icon leaves the registry out.
 */
export function groupBand(children, opts = {}) {
    return withHandle(buildGroup(children, opts), opts.id);
}
function buildGroup(children, opts, onIcon) {
    assertBoxTone(opts.tone, 'group()');
    if ('gap' in opts && opts.gap !== undefined)
        throw new Error('group(): there is no gap option — the space between boxes is the gap of the row() they sit in (row([...], {gap})), or diagram({gap}) between bands');
    if (opts.valign !== undefined && !['top', 'center', 'stretch'].includes(opts.valign))
        throw new Error(`group(): valign must be 'top', 'center' or 'stretch', got ${JSON.stringify(opts.valign)}`);
    const styled = opts.frameStyle !== undefined;
    if (styled && (typeof opts.frameStyle !== 'string' || !opts.frameStyle))
        throw new Error(`group({frameStyle}) must be a style name (got ${JSON.stringify(opts.frameStyle)})`);
    const title = richField(opts.title, { field: 'group() title', bold: true, tone: opts.titleTone ?? (opts.tone === 'accent' ? 'accent' : 'text') });
    if (opts.frame === false && (title.text || opts.dashed || opts.tone || opts.icon !== undefined || opts.stroke !== undefined))
        throw new Error('group({frame: false}) draws no frame, so it takes no title, tone, dashed, icon or stroke');
    if (opts.frame === false && styled)
        throw new Error('group({frame: false}) draws no frame, so it takes no frameStyle');
    if (opts.icon !== undefined && !title.text)
        throw new Error(`group({icon}) needs a title — the icon sits left of the title's first line`);
    const stroke = opts.stroke === undefined ? {} : checkStroke(opts.stroke);
    const band = { type: 'group', children: [children].flat(), title: title.text, ...(title.spans ? { spans: { title: title.spans } } : {}), titleTone: opts.titleTone, titleAlign: opts.titleAlign, tone: opts.tone ?? 'muted', dashed: opts.dashed ?? (opts.tone === 'plain' ? true : undefined), pad: opts.pad ?? (opts.frame === false ? 0 : undefined), frame: opts.frame, stamp: opts.stamp, ...(opts.valign ? { valign: opts.valign } : {}), id: opts.id, flex: opts.flex, width: opts.width, span: opts.span, col: opts.col, ...revealOf(opts) };
    // with a frameStyle the tone/dashed defaults stay unfilled: the style fills them before layout (without one this is byte-for-byte what it was)
    if (styled) {
        band.frameStyle = opts.frameStyle;
        if (opts.tone === undefined)
            delete band.tone;
        if (opts.dashed === undefined)
            band.dashed = undefined;
    }
    if (opts.icon !== undefined) {
        if (!onIcon)
            throw new Error(`groupBand(): icon "${opts.icon}" needs group() — only group() resolves the glyph`);
        onIcon(band, opts.icon);
    }
    if (stroke.stroke !== undefined) {
        band.stroke = stroke.stroke;
        if (stroke.strokeDark !== undefined)
            band.strokeDark = stroke.strokeDark;
    }
    return band;
}
