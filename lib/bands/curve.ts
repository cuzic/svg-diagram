import {band} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {curve as build} from '../dsl/curve.ts';
import {renderCurve} from '../emit-curve.ts';
import {layoutCurve} from '../layout-curve.ts';
import type {CurvePoints} from '../strict.ts';
import type {CurveBand, CurveOpts, LaidOutCurve} from '../types/figures.ts';

const definition = {
  type: 'curve',
  internal: true,
  layout: layoutCurve,
  // emit-curve.ts draws the axis labels at a fixed 14px
  textSizes: laid => laid.yTopLabel || laid.yBottomLabel || laid.xLabel ? [14] : [],
  measure(data, {atoms, roles}) {
    for (const label of [data.yTopLabel, data.yBottomLabel, data.xLabel]) if (label) atoms(label, roles.note, 400);
  },
  emit: (laid, env) => renderCurve(laid, env.theme, env.tones),
} satisfies BandDef<CurveBand, LaidOutCurve>;

export function curve(points: CurvePoints, opts?: CurveOpts): WithBandDef<CurveBand, LaidOutCurve> {
  return band<CurveBand, LaidOutCurve>(definition, build(points, opts));
}

/** @internal Definition used by the full renderer. */
export const curveDefinition: BandDef<CurveBand, LaidOutCurve> = definition;
