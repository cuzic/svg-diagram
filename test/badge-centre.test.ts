// badge: the label sits at the centre of its shape. The shape was snapped to the 4px grid and the text only rounded to the pixel,
// so the two disagreed by up to 2px (cx 14: circle at 16, text at 14).
import test from 'node:test';
import assert from 'node:assert/strict';
import {badgeSvg, inkBaseline, INK_MID} from '../lib/badge.ts';

const snap4 = (n: number): number => Math.round(n / 4) * 4;
const esc = (s: string): string => s;
const num = (s: string, re: RegExp): number => Number(must(re.exec(s))[1]);
const must = <T>(x: T | null | undefined): T => { assert.ok(x != null); return x; };

/** Centre of the drawn shape, read from the SVG. */
function shapeCentre(svg: string): {x: number; y: number} {
  const c = /<circle cx="([\d.-]+)" cy="([\d.-]+)"/.exec(svg);
  if (c) return {x: Number(c[1]), y: Number(c[2])};
  const r = /<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/.exec(svg);
  if (r) return {x: Number(r[1]) + Number(r[3]) / 2, y: Number(r[2]) + Number(r[4]) / 2};
  throw new Error('no shape');
}

for (const shape of ['circle', 'square'] as const) {
  for (const cx of [13, 14, 15, 17, 18, 19, 21, 22]) {
    test(`${shape} badge at cx ${cx}: the text is on the shape's centre line`, () => {
      const svg = badgeSvg({cx, cy: 40, shape, r: 11, w: 22, label: '1', aria: '1', size: 14, fill: '#3366cc', snap: snap4, esc});
      const tx = num(svg, /<text x="([\d.-]+)"/);
      assert.equal(tx, shapeCentre(svg).x, `text x ${tx} vs shape centre ${shapeCentre(svg).x}`);
    });
  }
}

// Vertical: the label's ink centre (INK_MID above the baseline, measured on the sans fonts) is on the shape's centre, within the
// quarter-pixel grid's rounding (ADR 0118 D2).
for (const shape of ['circle', 'square', 'triangle'] as const) {
  for (const [cy, size, label] of [[40, 14, '1'], [41, 14, 'A'], [42, 14, 'あ'], [43, 16, '7'], [44, 12, '12']] as const) {
    test(`${shape} badge at cy ${cy}, size ${size}: the label's ink centre is within an eighth of a pixel of the shape's centre`, () => {
      const svg = badgeSvg({cx: 40, cy, shape, r: 11, w: label.length > 1 ? 30 : 24, label, aria: label, size, fill: '#3366cc', snap: snap4, esc});
      const base = num(svg, /<text x="[\d.-]+" y="([\d.-]+)"/);
      let centre: number;
      if (shape === 'triangle') { // the centre of the inscribed circle
        const [a, b, c] = [...must(/d="M([\d.,-]+) L([\d.,-]+) L([\d.,-]+) Z"/.exec(svg)).slice(1, 4)].map(p => p.split(',').map(Number) as [number, number]);
        const A = must(a), B = must(b), C = must(c);
        const la = Math.hypot(B[0] - C[0], B[1] - C[1]), lb = Math.hypot(A[0] - C[0], A[1] - C[1]), lc = Math.hypot(A[0] - B[0], A[1] - B[1]);
        centre = (la * A[1] + lb * B[1] + lc * C[1]) / (la + lb + lc);
      } else centre = shapeCentre(svg).y;
      const ink = base - INK_MID * size;
      assert.ok(Math.abs(ink - centre) <= 0.125 + 1e-9, `ink centre ${ink} vs shape centre ${centre}`);
    });
  }
}

// ADR 0118: the baseline on the quarter-pixel grid, and a badge given its baseline (box({step})) centred on its number instead.
test('inkBaseline puts the ink middle (INK_MID above the baseline) on cy, on the quarter-pixel grid', () => {
  assert.equal(INK_MID, 0.375);
  assert.equal(inkBaseline(80, 16), 86);
  assert.equal(inkBaseline(12, 14), 17.25);
  assert.equal(inkBaseline(11, 15), 16.75); // 16.625 to the nearest quarter
  for (let cy = 0; cy < 3; cy += 0.07) for (const size of [12, 13, 14, 15, 16, 20, 34]) assert.ok(Math.abs(inkBaseline(cy, size) - size * INK_MID - cy) <= 0.125 + 1e-9);
});

test('a badge given its baseline keeps the number on it (quarter-pixel) and centres the circle on its ink, off the grid', () => {
  const svg = badgeSvg({cx: 40, cy: 80, shape: 'circle', r: 15, w: 30, label: '3', aria: '手順 3', size: 16, fill: '#3366cc', baseline: 87.1, snap: snap4, esc});
  assert.match(svg, /<circle cx="40" cy="81" r="15"/); // 87 - 16 * 0.375
  assert.match(svg, /<text x="40" y="87" /);
  // a wide number (a pill): the same, up and down
  const wide = badgeSvg({cx: 40, cy: 80, shape: 'circle', r: 15, w: 44, label: '123', aria: '手順 123', size: 16, fill: '#3366cc', baseline: 87.3, snap: snap4, esc});
  assert.match(wide, /<rect x="20" y="66.25" width="44" height="30" /); // 87.25 - 6 - 15
  // canvas sizes: the circle's centre printed to a hundredth
  const c = badgeSvg({cx: 40, cy: 80, shape: 'circle', r: 18, w: 36, label: '2', aria: '2', size: 19.5, fill: '#3366cc', baseline: 101.4, snap: snap4, esc});
  assert.match(c, /cy="94.19"/); // 101.5 - 7.3125
});
