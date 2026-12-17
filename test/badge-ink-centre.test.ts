// ADR 0105: an outlined badge label is centred on its shape by its ink (0px), not by the font's box and a rounded baseline (up to ~2px off).
import test from 'node:test';
import assert from 'node:assert/strict';
import {badgeSvg} from '../lib/badge.ts';
import {outlineText, pathInk} from '../lib/svg-outline.ts';
import {outlineFontFromFiles, textBox} from '../lib/font-metrics.ts';
import type {FontFamily} from '../lib/types/core.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const font = outlineFontFromFiles(JA_FONTS);
const measure = (t: string, f: FontFamily, s: number, w: number) => textBox(t, f, s, w, JA_FONTS);
const snap4 = (v: number) => Math.round(v / 4) * 4;
const esc = (s: string) => s;

/** The ink box of the outlined label: each <use> of a glyph, placed by its own transform and the badge's shift. */
function inkOf(svg: string): {cx: number; cy: number} {
  const defs = new Map([...svg.matchAll(/<path id="([^"]+)" d="([^"]+)"\/>/g)].map(m => [m[1] as string, m[2] as string]));
  const shift = /<g transform="translate\((-?[\d.]+) (-?[\d.]+)\)">/.exec(svg);
  const [sx, sy] = shift ? [Number(shift[1]), Number(shift[2])] : [0, 0];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of svg.matchAll(/<use href="#([^"]+)" transform="translate\((-?[\d.]+) (-?[\d.]+)\) scale\(([\d.]+) -[\d.]+\)"\/>/g)) {
    const b = pathInk(defs.get(m[1] as string) as string)!, gx = Number(m[2]) + sx, gy = Number(m[3]) + sy, k = Number(m[4]);
    x0 = Math.min(x0, gx + b.x0 * k); x1 = Math.max(x1, gx + b.x1 * k); y0 = Math.min(y0, gy - b.y1 * k); y1 = Math.max(y1, gy - b.y0 * k);
  }
  return {cx: (x0 + x1) / 2, cy: (y0 + y1) / 2};
}
const wrap = (g: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">${g}</svg>`;

test('pathInk: the box of the ink, following curves rather than their control points', () => {
  assert.deepEqual(pathInk('M0,0 L10,0 L10,20 Z'), {x0: 0, y0: 0, x1: 10, y1: 20});
  const b = pathInk('M0,0 Q50,100 100,0 Z')!;
  assert.ok(Math.abs(b.y1 - 50) < 0.5, `a quadratic's top is half its control point's (${b.y1})`);
});

test('an outlined badge label has the middle of its ink on the centre of its circle, pill and triangle', () => {
  const cases = [
    {label: '1', shape: 'circle' as const, w: 22, centre: () => [snap4(101.3), snap4(57.9)]},
    {label: '7', shape: 'circle' as const, w: 22, centre: () => [snap4(101.3), snap4(57.9)]},
    {label: '12', shape: 'square' as const, w: 30, centre: () => [(snap4(101.3 - 15) + snap4(101.3 + 15)) / 2, (snap4(57.9 - 11) + snap4(57.9 + 11)) / 2]},
  ];
  for (const c of cases) {
    const g = badgeSvg({cx: 101.3, cy: 57.9, shape: c.shape, r: 11, w: c.w, label: c.label, aria: c.label, size: 14, fill: '#1F5FA8', snap: snap4, esc});
    const o = outlineText(wrap(g), font, measure);
    const ink = inkOf(o.svg), [cx, cy] = c.centre() as [number, number];
    assert.ok(Math.abs(ink.cx - cx) < 0.02 && Math.abs(ink.cy - cy) < 0.02, `${c.label} ${c.shape}: ink at ${ink.cx},${ink.cy}, centre ${cx},${cy}`);
  }
  const tri = badgeSvg({cx: 100, cy: 60, shape: 'triangle', r: 11, w: 28, label: '!', aria: '!', size: 14, fill: '#B42318', snap: snap4, esc});
  const v = [...tri.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]) as [number, number][];
  const side = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const [A, B, C] = v as [[number, number], [number, number], [number, number]], a = side(B, C), b = side(A, C), c = side(A, B);
  const ink = inkOf(outlineText(wrap(tri), font, measure).svg);
  assert.ok(Math.abs(ink.cx - (a * A[0] + b * B[0] + c * C[0]) / (a + b + c)) < 0.02 && Math.abs(ink.cy - (a * A[1] + b * B[1] + c * C[1]) / (a + b + c)) < 0.02);
});

test('text outside a badge is outlined where it was (no shift)', () => {
  const o = outlineText(wrap('<text x="10" y="30" font-size="14">1</text>'), font, measure);
  assert.doesNotMatch(o.svg, /<g transform="translate/);
});

test('a badge given its own baseline (box({step})): its circle follows the number, so the outline centres it both ways (ADR 0118 D6)', () => {
  const g = badgeSvg({cx: 101.3, cy: 45, shape: 'circle', r: 11, w: 22, label: '3', aria: '手順 3', size: 14, fill: '#1F5FA8', baseline: 51, snap: snap4, esc});
  const cy = Number(/<circle [^>]*cy="([\d.]+)"/.exec(g)?.[1]);
  assert.equal(cy, 51 - 14 * 0.375);
  const o = outlineText(wrap(g), font, measure).svg, ink = inkOf(o);
  assert.ok(Math.abs(ink.cx - snap4(101.3)) < 0.02 && Math.abs(ink.cy - cy) < 0.02, `ink at ${ink.cx},${ink.cy}`);
  const shift = /<g transform="translate\((-?[\d.]+) (-?[\d.]+)\)">/.exec(o);
  assert.ok(Math.abs(Number(shift?.[2] ?? 0)) <= 0.2, 'the number moves off the title\'s baseline by its own ink only');
});

test('a label whose y is not the badge\'s own (more than the quarter-pixel rounding off) keeps its baseline', () => {
  const g = badgeSvg({cx: 101.3, cy: 45, shape: 'circle', r: 11, w: 22, label: '3', aria: '3', size: 14, fill: '#1F5FA8', snap: snap4, esc}).replace(/(<text [^>]*y=")[\d.]+"/, '$1' + '52"');
  const shift = /<g transform="translate\((-?[\d.]+) (-?[\d.]+)\)">/.exec(outlineText(wrap(g), font, measure).svg);
  assert.ok(shift, 'the across is still centred');
  assert.equal(Number(shift[2]), 0, 'no shift down or up');
});
