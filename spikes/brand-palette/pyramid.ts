// Spike: pyramid labels under `auto`. One token (bg or text) must read on both sides; how often does one exist, per layer opacity?
// The layer is blended as a browser does (sRGB channels), the ratio is WCAG's. Not `luminance()`, which is BT.601 on encoded values.
import {SHADES, wcagRatio} from '../../lib/tokens.ts';
import {generate} from './generate.ts';

const hex = [0, 51, 102, 153, 204, 255].map(v => v.toString(16).padStart(2, '0'));
const ch = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const blend = (under: string, over: string, a: number) => `#${ch(under).map((u, i) => Math.round(u * (1 - a) + (ch(over)[i] ?? 0) * a).toString(16).padStart(2, '0')).join('')}`;
for (const opacity of SHADES) {
  let total = 0, pair45 = 0, pair3 = 0, side45 = 0, side3 = 0, worst = 99, worstSide = 99, bad = '';
  for (const r of hex) for (const g of hex) for (const b of hex) for (const base of ['#ffffff', '#faf6ee', '#d1d5db']) {
    const p = generate(`#${r}${g}${b}`, base);
    const on = (s: 'light' | 'dark', t: 'bg' | 'text') => wcagRatio(p[s][t], blend(p[s].bg, p[s].accent, opacity));
    const both = Math.max(...(['bg', 'text'] as const).map(t => Math.min(on('light', t), on('dark', t))));
    const side = Math.min(Math.max(on('light', 'bg'), on('light', 'text')), Math.max(on('dark', 'bg'), on('dark', 'text')));
    total++; if (both >= 4.5) pair45++; if (both >= 3) pair3++; if (side >= 4.5) side45++; if (side >= 3) side3++;
    if (both < worst) { worst = both; bad = `#${r}${g}${b} on ${base}`; }
    worstSide = Math.min(worstSide, side);
  }
  console.log(`opacity ${opacity}: one token >=4.5 ${pair45}/${total}, >=3 ${pair3}, worst ${worst.toFixed(2)} (${bad}); a token per side >=4.5 ${side45}, >=3 ${side3}, worst ${worstSide.toFixed(2)}`);
}
