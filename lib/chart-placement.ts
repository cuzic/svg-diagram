import {sizeOf} from './charts-base.ts';
import type {ChartGeom, LaidOutChartPart} from './charts-base.ts';
import type {ChartBand, LaidOutChart} from './charts.ts';
import type {Roles, WidthOf, WrapMode} from './types/core.ts';

export function placeChart(
  band: ChartBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, wrap: WrapMode, geom: number,
  layout: (g: ChartGeom) => LaidOutChartPart, shadeColors?: ChartGeom['shadeColors'],
): LaidOutChart {
  const size = sizeOf(band.labelRole, roles), width = Math.min(w, band.width ?? w), left = x + (w - width) / 2;
  const part = layout({x: left, y, w: width, height: band.height, size, geom, widthOf, wrap, shadeColors});
  return {type: 'chart', kind: band.kind, id: band.id, alt: band.alt, size, x: left, y, w: width, ...part, ...(band.reveal === undefined ? {} : {reveal: band.reveal}), ...(band.until === undefined ? {} : {until: band.until})};
}
