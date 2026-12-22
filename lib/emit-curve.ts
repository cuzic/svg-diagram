
import {PALETTE, colorOf, toneStyle} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Theme} from './types/core.ts';
import type {LaidOutCurve} from './types/figures.ts';
import {snap4, escapeXml} from './emit-common.ts';

export function renderCurve(band: LaidOutCurve, day: Theme, tones: ToneEnv): string {
  const parts: string[] = [];
  parts.push(`<path d="M${Math.round(band.axisX)},${Math.round(band.axisTop)} L${Math.round(band.axisX)},${Math.round(band.axisBottom)} L${Math.round(band.axisRight)},${Math.round(band.axisBottom)}" fill="none" stroke="${PALETTE.text}" stroke-width="2"/>`);
  parts.push(`<path d="${band.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${Math.round(p.x)},${Math.round(p.y)}`).join(' ')}" fill="none" stroke="${PALETTE.text}" stroke-width="3"/>`);

  const emphColor = (emphasis: string) => colorOf(toneStyle(tones, emphasis === 'accent' || emphasis === 'danger' ? emphasis : 'muted').ink, day);
  band.points.forEach((p, i) => {
    const color = p.emphasis ? emphColor(p.emphasis) : (i === 0 ? PALETTE[day].accent : PALETTE.muted);
    const r = p.emphasis === 'danger' ? 8 : i === 0 ? 6 : 5;
    if (p.dropLine) {
      parts.push(`<path d="M${Math.round(p.x)},${Math.round(p.y)} L${Math.round(p.x)},${Math.round(band.axisBottom)}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="6,4"/>`);
    }
    parts.push(`<circle cx="${snap4(p.x)}" cy="${snap4(p.y)}" r="${r}" fill="${color}"/>`);
  });

  const fs = band.labelSize, gap = band.labelGap, at = (x: number, y: number, anchor: string, text: string) => `<text x="${Math.round(x)}" y="${Math.round(y)}"${anchor} font-size="${fs}" fill="${PALETTE.muted}">${escapeXml(text)}</text>`;
  if (band.yTopLabel) parts.push(at(band.axisX - gap, band.axisTop + gap / 2, ' text-anchor="end"', band.yTopLabel));
  if (band.yBottomLabel) parts.push(at(band.axisX - gap, band.axisBottom, ' text-anchor="end"', band.yBottomLabel));
  if (band.xLabel) parts.push(at(band.axisX, band.axisBottom + 10 + fs, '', band.xLabel));

  return parts.join('\n  ');
}
