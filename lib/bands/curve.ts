import {band} from '../band-def.ts';
import type {BandDef, WithBandDef} from '../band-def.ts';
import {curve as build} from '../dsl/curve.ts';
import {renderCurve} from '../emit-curve.ts';
import {layoutCurve} from '../layout-curve.ts';
import {at} from '../finding-rules.ts';
import type {CurvePoints} from '../strict.ts';
import type {CurveBand, CurveOpts, LaidOutCurve} from '../types/figures.ts';

const definition = {
  type: 'curve',
  internal: true,
  layout: layoutCurve,
  textSizes: laid => laid.yTopLabel || laid.yBottomLabel || laid.xLabel ? [laid.labelSize] : [],
  measure(data, {atoms, roles}) {
    for (const label of [data.yTopLabel, data.yBottomLabel, data.xLabel]) if (label) atoms(label, roles.note, 400);
  },
  verify: {
    layoutFindings: laid => laid.axisBottom > laid.axisTop ? [] : [{...at(laid), rule: 'curve-plot-height', severity: 'warn', message: 'curve: height が軸の上下の余白(42px)以下で、軸の間に線を描く高さが残らない。height を 42px より大きくする(既定 220)'}],
  },
  emit: (laid, env) => renderCurve(laid, env.theme, env.tones),
} satisfies BandDef<CurveBand, LaidOutCurve>;

export function curve(points: CurvePoints, opts?: CurveOpts): WithBandDef<CurveBand, LaidOutCurve> {
  return band<CurveBand, LaidOutCurve>(definition, build(points, opts));
}

/** @internal Definition used by the full renderer. */
export const curveDefinition: BandDef<CurveBand, LaidOutCurve> = definition;
