import { chartSpotlight, emitSpotlightChart } from '../emit-spotlight-chart.js';
import { band, walkDefinedBands } from '../band-def.js';
import { definedDiagramTitle } from '../diagram-title.js';
import { hiddenBarsTitleFindings } from '../verify-bars.js';
import { layoutSankey, sankeyTexts } from '../charts-sankey.js';
import { sankey as build } from '../dsl/sankey.js';
import { describeChart, chartIds, layoutSelectiveChart, measureChart, verifyChart } from '../selective-chart.js';
/** A sankey drawn with `values: false` keeps its values only in the alt text, so it needs a title like bars with hidden values. */
const sankeyValuesHidden = (b) => b.type === 'chart' && b.kind === 'sankey' && b.spec.values === false;
const hiddenValuesFindings = (diagram, stage) => hiddenBarsTitleFindings(diagram, () => definedDiagramTitle(diagram, stage), walkDefinedBands, stage, sankeyValuesHidden);
const definition = {
    type: 'chart',
    selfDimming: true,
    spotlight: chartSpotlight,
    describe: describeChart,
    textSizes: band => [band.size],
    ids: chartIds,
    measure: (data, env) => measureChart(data, env, sankeyTexts(data.spec)),
    layout: (data, env) => layoutSelectiveChart(data, env, geom => layoutSankey(data.spec, geom)),
    emit: emitSpotlightChart,
    verify: { ...verifyChart, diagramFindings: hiddenValuesFindings },
};
export function sankey(nodes, links, opts) {
    const data = build(nodes, links, opts);
    return band(definition, data);
}
/** @internal Definition used by the full renderer. */
export const sankeyDefinition = definition;
