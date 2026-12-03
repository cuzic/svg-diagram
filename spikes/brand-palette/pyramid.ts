// Spike: pyramid labels with a generated palette, per side and layer opacity. Three ways to pick the label token (bg or text):
// - now: bestTextColor(), the larger BT.601 luminance difference, chosen per side (what `light` and `dark` do today)
// - one: one token for both sides of `auto`, the better worst case in WCAG ratio
// - new: per side, the better WCAG ratio among the tokens whose luminance difference is at least 70 (the render check's measure)
// The drawn colour is blended as a browser does (sRGB channels).
import {SHADES, blendLuminance, luminance, wcagRatio} from '../../lib/tokens.ts';
import {generate} from './generate.ts';

const MIN_DELTA = 70;
const hex = [0, 51, 102, 153, 204, 255].map(v => v.toString(16).padStart(2, '0'));
const ch = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const blend = (under: string, over: string, a: number) => `#${ch(under).map((u, i) => Math.round(u * (1 - a) + (ch(over)[i] ?? 0) * a).toString(16).padStart(2, '0')).join('')}`;
const TOKENS = ['bg', 'text'] as const, SIDES = ['light', 'dark'] as const;
const worst = {now: 99, one: 99, new: 99}, at = {now: '', one: '', new: ''};
const low = {now: new Set<string>(), one: new Set<string>(), new: new Set<string>()};
let none = 0, cases = 0;
for (const r of hex) for (const g of hex) for (const b of hex) for (const base of ['#ffffff', '#faf6ee', '#d1d5db']) {
  const main = `#${r}${g}${b}`, p = generate(main, base);
  for (const opacity of SHADES) {
    const ratio = (s: 'light' | 'dark', t: 'bg' | 'text') => wcagRatio(p[s][t], blend(p[s].bg, p[s].accent, opacity));
    const delta = (s: 'light' | 'dark', t: 'bg' | 'text') => Math.abs(luminance(p[s][t]) - blendLuminance(p[s].bg, p[s].accent, opacity));
    const note = (k: keyof typeof worst, v: number) => { if (v < worst[k]) { worst[k] = v; at[k] = `${main} on ${base}, opacity ${opacity}`; } if (v < 3) low[k].add(`${main} ${base}`); };
    for (const s of SIDES) {
      cases++;
      note('now', ratio(s, delta(s, 'bg') >= delta(s, 'text') ? 'bg' : 'text'));
      const fit = TOKENS.filter(t => delta(s, t) >= MIN_DELTA);
      if (!fit.length) none++;
      note('new', Math.max(0, ...fit.map(t => ratio(s, t))));
    }
    note('one', Math.max(...TOKENS.map(t => Math.min(ratio('light', t), ratio('dark', t)))));
  }
}
for (const k of ['now', 'one', 'new'] as const) console.log(`${k}: worst ${worst[k].toFixed(2)} (${at[k]}); main and base pairs with a layer under 3:1: ${low[k].size}/648`);
console.log(`new: no token with a difference of ${MIN_DELTA}: ${none}/${cases}`);
