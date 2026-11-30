import { withAnchors, withHandle } from './shared.js';
import { chartBandOptions } from '../chart-band-options.js';
import { forestAlt, resolveForest } from '../charts-forest.js';
export function forestBand(rows, opts = {}) {
    const spec = resolveForest(rows, opts);
    return { type: 'chart', kind: 'forest', spec, alt: opts.alt ?? forestAlt(spec), ids: spec.rows.flatMap(r => 'id' in r && r.id ? [r.id] : []), ...chartBandOptions('forest', opts) };
}
export function forest(rows, opts = {}) {
    const band = forestBand(rows, opts);
    return withHandle(withAnchors(band, band.ids), opts?.id);
}
