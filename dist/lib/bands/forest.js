import { chartSpotlight, emitSpotlightChart } from '../emit-spotlight-chart.js';
import { band } from '../band-def.js';
import { forestTexts, layoutForest } from '../charts-forest.js';
import { forest as build } from '../dsl/forest.js';
import { at } from '../finding-rules.js';
import { describeChart, chartIds, layoutSelectiveChart, measureChart, verifyChart } from '../selective-chart.js';
/** forest-clipped / forest-weight-partial: what the layout noticed (info: the figure is drawn as specified). */
const forestFindings = d => {
    const out = [];
    const visit = (bands) => {
        for (const b of bands) {
            if (b.type === 'row' || b.type === 'grid')
                visit(b.children);
            else if (b.type === 'chart' && b.kind === 'forest')
                for (const n of b.notes ?? [])
                    out.push({ ...at(b), rule: n.rule, severity: 'info', message: n.message });
        }
    };
    visit(d.laidOut);
    return out;
};
const definition = {
    type: 'chart',
    selfDimming: true,
    spotlight: chartSpotlight,
    describe: describeChart,
    textSizes: band => [band.size],
    ids: chartIds,
    measure: (data, env) => measureChart(data, env, forestTexts(data.spec)),
    layout: (data, env) => layoutSelectiveChart(data, env, geom => layoutForest(data.spec, geom)),
    emit: emitSpotlightChart,
    verify: { ...verifyChart, diagramFindings: forestFindings },
};
export function forest(rows, opts) {
    const data = build(rows, opts);
    return band(definition, data);
}
/** @internal Definition used by the full renderer. */
export const forestDefinition = definition;
