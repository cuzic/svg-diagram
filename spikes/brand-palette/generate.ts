// Spike (ADR draft: brand palette): the 8 tokens of a figure, light and dark, from one main colour and an optional page colour.
import {wcagRatio} from '../../lib/tokens.ts';

export interface Tokens {bg: string; text: string; muted: string; border: string; code: string; danger: string; accent: string; soft: string}
type Lch = [l: number, c: number, h: number];

const lin = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gam = (v: number) => v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
function toLab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export const oklch = (hex: string): Lch => { const [l, a, b] = toLab(hex); return [l, Math.hypot(a, b), Math.atan2(b, a)]; };
export const distance = (a: string, b: string): number => { const x = toLab(a), y = toLab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
/** An OKLCH colour as hex: the chroma is lowered until it is in sRGB, so the hue and the lightness stay. */
export function hexOf([l, c, h]: Lch): string {
  for (let k = c; ; k = Math.max(0, k - 0.002)) {
    const a = k * Math.cos(h), b = k * Math.sin(h);
    const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
    if (k === 0 || rgb.every(v => v >= -0.0005 && v <= 1.0005)) return `#${rgb.map(v => Math.round(gam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`;
  }
}
/** `hex` itself when it has `ratio` against every colour of `on`; else the nearest lightness (darker when `down`) that has. */
function readable(hex: string, on: readonly string[], ratio: number, down: boolean): string {
  const ok = (c: string) => on.every(o => wcagRatio(c, o) >= ratio);
  if (ok(hex)) return hex;
  const [l, c, h] = oklch(hex);
  for (let i = 1; i <= 200; i++) {
    const at = l + (down ? -i : i) * 0.005;
    if (at < 0 || at > 1) break;
    const x = hexOf([at, c, h]);
    if (ok(x)) return x;
  }
  throw new Error(`no readable lightness for ${hex} on ${on.join(' ')}`);
}
export function generate(main: string, base = '#ffffff'): {light: Tokens; dark: Tokens} {
  const [bl, bc, bh] = oklch(base), [, mc, mh] = oklch(main);
  const tint = Math.min(bc, 0.012);
  const side = (down: boolean): Tokens => {
    const bg = down ? base : hexOf([0.215, tint, bh]);
    const code = down ? hexOf([bl - 0.022, tint, bh]) : hexOf([0.25, tint, bh]);
    const soft = down ? hexOf([bl - 0.07, Math.min(mc * 0.3, 0.035), mh]) : hexOf([0.32, Math.min(mc * 0.4, 0.05), mh]);
    const on = [bg, code, soft];
    return {
      bg, code, soft,
      text: readable(hexOf([down ? 0.25 : 0.92, tint, bh]), on, 7, down),
      muted: readable(hexOf([down ? 0.52 : 0.7, tint, bh]), on, 4.5, down),
      border: hexOf([down ? bl - 0.12 : 0.39, tint, bh]),
      danger: readable(down ? '#b91c1c' : '#f05252', on, 4.5, down),
      accent: readable(main, on, 4.5, down),
    };
  };
  return {light: side(true), dark: side(false)};
}
