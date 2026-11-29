// Read deck files and resolve figure paths before choosing a spec validator.
import fs from 'node:fs';
import path from 'node:path';
import { withCalloutObjects } from './deck-spec-core.js';
import { withoutSchemaField } from './spec-kit.js';
/** The key of a figure in `sources`: slide i's own figure, or the figure of its column j (ADR 0058). */
export const figureKey = (i, j) => j === undefined ? String(i) : `${i}:${j}`;
/** Whether slide i has any .ts figure (its own or a column's). */
export const hasSource = (sources, i) => sources.has(figureKey(i)) || [...sources.keys()].some(k => k.startsWith(`${i}:`));
const message = (e) => e instanceof Error ? e.message : String(e);
/** Resolve figure paths and retain the input used for validation. */
export function readDeckFile(deckFile) {
    const abs = path.resolve(deckFile), dir = path.dirname(abs), rel = path.relative(process.cwd(), abs), shown = rel && !rel.startsWith('..') ? rel : abs;
    const files = [abs];
    let raw;
    try {
        raw = withoutSchemaField(JSON.parse(fs.readFileSync(abs, 'utf8')));
    }
    catch (e) {
        return { ok: false, errors: [`${shown}: ${message(e)}`] };
    }
    const slides = raw?.slides;
    // a figure given as a path: a .json spec is read in place; a .ts source is drawn as it is (and left out of the deck). Returns what the
    // figure becomes: the spec, or undefined for a .ts (or a path that failed); `keep` is false when the field is to be dropped
    const sources = new Map(), errors = [];
    const resolve = (f, where, key) => {
        if (typeof f !== 'string')
            return { keep: true, value: f };
        const at = path.resolve(dir, f);
        if (f.endsWith('.ts')) {
            if (fs.existsSync(at))
                sources.set(key, at);
            else
                errors.push(`${where}: ${f} does not exist`);
            return { keep: false };
        }
        if (f.endsWith('.json')) {
            files.push(at);
            try {
                return { keep: true, value: withoutSchemaField(JSON.parse(fs.readFileSync(at, 'utf8'))) };
            }
            catch (e) {
                errors.push(`${where}: ${f}: ${message(e)}`);
                return { keep: false };
            }
        }
        errors.push(`${where}: a path must name a diagram source (.ts) or a spec file (.json); otherwise write the spec itself`);
        return { keep: false };
    };
    const resolved0 = Array.isArray(slides) ? { ...raw, slides: slides.map((s, i) => {
            if (typeof s !== 'object' || s === null)
                return s;
            const { figure, columns, ...rest } = s;
            const out = { ...rest };
            // a cover draws no figure (ADR 0066 D2): its figure is left as written, for validateDeck to say so (not read, so a bad path is not said first)
            if (figure !== undefined && rest.layout === 'cover')
                out.figure = figure;
            else if (figure !== undefined) {
                const r = resolve(figure, `slides[${i}].figure`, figureKey(i));
                if (r.keep)
                    out.figure = r.value;
            }
            if (columns !== undefined)
                out.columns = Array.isArray(columns) ? columns.map((c, j) => {
                    if (typeof c !== 'object' || c === null || c.figure === undefined)
                        return c;
                    const { figure: cf, ...crest } = c, r = resolve(cf, `slides[${i}].columns[${j}].figure`, figureKey(i, j));
                    return r.keep ? { ...crest, figure: r.value } : crest;
                }) : columns;
            return out;
        }) } : raw;
    const resolved = withCalloutObjects(resolved0);
    if (errors.length)
        return { ok: false, errors };
    // checked with a stand-in where a .ts figure was left out: a heading for a slide (a figure is enough), a text for a column
    // as the author wrote it (a string callout is converted by the check itself, so its issues are placed on the string)
    const checked = Array.isArray(resolved0?.slides)
        ? { ...resolved0, slides: resolved0.slides.map((s, i) => s === null || typeof s !== 'object' ? s : ({
                ...(sources.has(figureKey(i)) && s.title === undefined ? { ...s, title: '-' } : s),
                ...(Array.isArray(s.columns) ? { columns: s.columns.map((c, j) => sources.has(figureKey(i, j)) ? { ...c, text: '-' } : c) } : {}),
            })) } : resolved0;
    return { ok: true, loaded: { deck: resolved, sources, files }, checked };
}
export function finishDeckFile(loaded, issues) {
    return issues.length ? { ok: false, errors: issues.map(x => `${x.path || '(deck)'}: ${x.message}`) } : { ok: true, loaded };
}
