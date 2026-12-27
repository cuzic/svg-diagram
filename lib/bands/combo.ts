import {chartSpotlight, emitSpotlightChart} from '../emit-spotlight-chart.ts';
import {band} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {layoutCombo, comboTexts} from '../charts-combo.ts';
import type {ComboOpts, ComboSeries, ComboSpec} from '../charts-combo.ts';
import type {ChartBand, LaidOutChart} from '../charts.ts';
import {combo as build} from '../dsl/combo.ts';
import {overlappingFigureRects} from '../verify-rects.ts';
import {describeChart, chartIds, layoutSelectiveChart, measureChart, verifyChart} from '../selective-chart.ts';

const definition = {
  type: 'chart',
  selfDimming: true,
  spotlight: chartSpotlight,
  describe: describeChart,
  textSizes: band => [band.size],
  ids: chartIds,
  measure: (data, env) => measureChart(data, env, comboTexts(data.spec as ComboSpec)),
  layout(data, env) {
    const spec = data.spec as ComboSpec;
    const items = spec.categories.length * spec.series.length;
    // The bars, lines and their labels share the same space.
    env.budget?.add(50 * items ** 2);
    return layoutSelectiveChart(data, env, geom => layoutCombo(spec, geom));
  },
  emit: emitSpotlightChart,
  // the bounds of a combo's series (an area under a line, bars on two axes) cross: they still stand in the way of an outside connector
  verify: {...verifyChart, rects: overlappingFigureRects},
} satisfies BandDef<ChartBand, LaidOutChart>;

export function combo<const S extends readonly ComboSeries[], const Id extends string = never>(
  categories: readonly string[], series: S, opts?: ComboOpts & {id?: Id},
): WithBandDef<ReturnType<typeof build<S, Id>>, LaidOutChart> {
  const data = build<S, Id>(categories, series, opts);
  return band<typeof data, LaidOutChart>(definition, data);
}

/** @internal Definition used by the full renderer. */
export const comboDefinition: BandDef<ChartBand, LaidOutChart> = definition;
