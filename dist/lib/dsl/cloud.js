import { checkTags } from './tags.js';
import { revealOf, scopeOpt, withAnchors, withHandle } from './shared.js';
export function cloud(boxes, opts = {}) {
    for (const k of ['a', 'b', 'c', 'd', 'd2'])
        if (boxes?.[k] == null)
            throw new Error(`cloud({a, b, c, d, d2}): box ${k} is missing`);
    if (opts.maxNodeW !== undefined && !(opts.maxNodeW >= 120 && Number.isFinite(opts.maxNodeW)))
        throw new Error(`cloud(): maxNodeW must be a number >= 120 (got ${opts.maxNodeW})`);
    const LETTER = { a: 'A', b: 'B', c: 'C', d: 'D', d2: "D'" };
    for (const k of ['a', 'b', 'c', 'd', 'd2']) {
        const v = boxes[k];
        if (typeof v !== 'string') { // ADR 0087
            if (v.dashed !== undefined && typeof v.dashed !== 'boolean')
                throw new Error(`cloud(): 箱 ${LETTER[k]} の dashed は true か false だけ（${String(v.dashed)}）`);
            if (v.tags !== undefined)
                checkTags(v.tags, 2, 4, `cloud(): 箱 ${LETTER[k]} の`);
        }
        const t = typeof boxes[k] === 'string' ? undefined : boxes[k].tone;
        if (t !== undefined && !['plain', 'accent', 'new', 'changed', 'removed', 'muted', 'danger'].includes(t))
            throw new Error(`cloud(): box ${k} has tone ${String(t)}`);
    }
    for (const [i, a] of (opts.assumptions ?? []).entries()) { // ADR 0087
        if (a.tone !== undefined && a.tone !== 'plain' && a.tone !== 'muted')
            throw new Error(`cloud(): 前提 ${i + 1} の tone は plain か muted`);
        if (a.tags !== undefined)
            checkTags(a.tags, 2, 4, `cloud(): 前提 ${i + 1} の`);
    }
    const band = { type: 'cloud', a: boxes.a, b: boxes.b, c: boxes.c, d: boxes.d, d2: boxes.d2, ...(opts.assumptions === undefined ? {} : { assumptions: opts.assumptions.map(a => ({ ...a })) }), ...(opts.separator === undefined ? {} : { separator: opts.separator }), ...(opts.conflictLabel === undefined ? {} : { conflictLabel: opts.conflictLabel }), ...(opts.maxNodeW === undefined ? {} : { maxNodeW: opts.maxNodeW }), ...(opts.id === undefined ? {} : { id: opts.id }), ...scopeOpt(opts, 'cloud()'), ...revealOf(opts) };
    return withAnchors(withHandle(band, opts.id), ['a', 'b', 'c', 'd', 'd2'].map(k => { const v = boxes[k]; return typeof v === 'string' ? undefined : v.id; }));
}
