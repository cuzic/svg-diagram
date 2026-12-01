import {band} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {legend as build} from '../dsl/legend.ts';
import {legendSvgDefs, renderLegend} from '../emit-legend.ts';
import {missingLegendItems} from '../legend-notation.ts';
import type {Band} from '../types/index.ts';
import {layoutLegend} from '../layout-legend.ts';
import {legendSwatchLayoutFindings} from '../verify-legend-swatch.ts';
import type {LaidOutLegend, LegendBand, LegendItem, LegendOpts} from '../types/containers.ts';

const definition = {
  type: 'legend',
  verify: {figureExtent: () => null, legendNotation: data => data, layoutFindings: legendSwatchLayoutFindings},
  measure(data, {atoms, roles}) {
    for (const item of data.items) atoms(item.label, roles.note, 400);
  },
  layout(data, {x, y, w, widthOf, roles}) {
    const laid = layoutLegend(data, x, y, w, widthOf, roles);
    return {laid, h: laid.h};
  },
  emit: (laid, {theme, tones, roles}) => renderLegend(laid, theme, tones, roles),
  svgDefs: legendSvgDefs,
} satisfies BandDef<LegendBand, LaidOutLegend>;

export function legend(items: LegendItem[], opts?: LegendOpts): WithBandDef<LegendBand, LaidOutLegend> {
  return band<LegendBand, LaidOutLegend>(definition, build(items, opts));
}

/** Build the legend for the notation in a selected diagram, if it needs any entries. */
export function autoLegend(bands: readonly {type: string}[], labels?: Partial<Record<string, string>>, dimmed?: Set<Band>) {
  const items = missingLegendItems(bands as Band[], labels, dimmed);
  return items.length ? legend(items) : undefined;
}

/** @internal Definition used by the full renderer. */
export const legendDefinition: BandDef<LegendBand, LaidOutLegend> = definition;
