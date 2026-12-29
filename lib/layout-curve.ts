import type {LayoutCtx} from './layout-ctx.ts';
import {snapGrid} from './layout-util.ts';
import type {CurveBand} from './types/figures.ts';

export function layoutCurve(band: CurveBand, ctx: LayoutCtx, padX: number, cw: number): void {
  const {d} = ctx;
  const w = band.width ?? cw;
  const x = padX + (cw - w) / 2;
  const y = snapGrid(ctx.y);
  // on a canvas or with a text scale (ADR 0144 D1) the axis labels are drawn at the note role (as they are measured) and the room around them grows with it; else they stay 14px (fill included)
  const labelSize = ctx.d.canvas || ctx.d.textScale !== undefined ? ctx.roles.note : 14, k = labelSize / 14;
  const AXIS_LABEL_W = Math.round(44 * k), AXIS_BOTTOM_GAP = Math.round(28 * k), TOP_PAD = Math.round(14 * k), RIGHT_PAD = 8;
  // the band grows by what the scaled margins add, so the plot keeps its unscaled height (height - 14 - 28); off a canvas h stays band.height.
  // A band too short (height <= 42) or too narrow for its axes still holds them and draws a flat plot (curve-plot-size), never a reversed one.
  const h = Math.max(band.height, 42) + TOP_PAD + AXIS_BOTTOM_GAP - 42;
  const axisX = x + AXIS_LABEL_W;
  const axisRight = Math.max(axisX, x + w - RIGHT_PAD);
  const axisTop = y + TOP_PAD;
  const axisBottom = y + h - AXIS_BOTTOM_GAP;
  const n = band.points.length;
  const points = band.points.map((p, i) => ({
    x: n === 1 ? axisX : axisX + i * (axisRight - axisX) / (n - 1),
    y: axisBottom - Math.max(0, Math.min(1, p.y)) * (axisBottom - axisTop),
    emphasis: p.emphasis,
    dropLine: !!p.dropLine,
  }));
  ctx.laidOut.push({
    type: 'curve', x, y, w, h, axisX, axisRight, axisTop, axisBottom, points,
    yTopLabel: band.yTopLabel, yBottomLabel: band.yBottomLabel, xLabel: band.xLabel, labelSize, labelGap: Math.round(8 * k),
  });
  ctx.y += h + d.gap;
}
