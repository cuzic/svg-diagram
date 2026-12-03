import {DARK_PALETTE, PALETTE, relativeLuminance} from './tokens.ts';
import type {Appearance, PlainColorKey, Theme} from './types/core.ts';

type PaletteTokens = Record<PlainColorKey | 'accent' | 'soft', string>;
export type BrandPaletteInput = {main: string; base?: string};
export type ResolvedPalette = {light: PaletteTokens; dark: PaletteTokens};
type Lab = [lightness: number, a: number, b: number];
type Lch = [lightness: number, chroma: number, hue: number];

const LIGHTNESS_STEP = 0.005;
const CHROMA_STEP = 0.002;
const lin = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gam = (v: number) => v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

function toLab(hex: string): Lab {
  const r = lin(parseInt(hex.slice(1, 3), 16) / 255);
  const g = lin(parseInt(hex.slice(3, 5), 16) / 255);
  const b = lin(parseInt(hex.slice(5, 7), 16) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function toLch(hex: string): Lch {
  const [l, a, b] = toLab(hex);
  return [l, Math.hypot(a, b), Math.atan2(b, a)];
}

/** Euclidean distance between two #rrggbb colours in OKLab. */
export function colorDistance(a: string, b: string): number {
  const [al, aa, ab] = toLab(a);
  const [bl, ba, bb] = toLab(b);
  return Math.hypot(al - bl, aa - ba, ab - bb);
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

// Lower the chroma to fit sRGB while keeping the lightness and hue.
function hexOf([lightness, chroma, hue]: Lch): string {
  const l = clamp(lightness);
  const cos = Math.cos(hue), sin = Math.sin(hue);
  for (let c = chroma; ; c = Math.max(0, c - CHROMA_STEP)) {
    const a = c * cos, b = c * sin;
    const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
      -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
      -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
    ];
    if (c === 0 || rgb.every(v => v >= -0.0005 && v <= 1.0005)) {
      return `#${rgb.map(v => Math.round(gam(clamp(v)) * 255).toString(16).padStart(2, '0')).join('')}`;
    }
  }
}

function shiftLightness(hex: string, step: number, accepts: (colour: string) => boolean): string | undefined {
  const [l, c, h] = toLch(hex);
  for (let i = 1; ; i++) {
    const at = clamp(l + i * step);
    const colour = hexOf([at, c, h]);
    if (accepts(colour)) return colour;
    if (at === 0 || at === 1) return undefined;
  }
}

function normalizeHex(key: 'main' | 'base', value: string): string {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`palette.${key} の ${String(value)} を #rrggbb 形式で指定してください。`);
  }
  return value.toLowerCase();
}

export function generatePalette(input: BrandPaletteInput): ResolvedPalette {
  for (const key of Object.keys(input)) {
    if (key !== 'main' && key !== 'base') throw new Error(`palette のキー ${JSON.stringify(key)} は無効です。main と base を使ってください。`);
  }
  let {main, base = '#ffffff'} = input;
  main = normalizeHex('main', main);
  base = normalizeHex('base', base);
  const [bl, bc, bh] = toLch(base);
  const [, mc, mh] = toLch(main);
  const tint = Math.min(bc, 0.012);

  const side = (light: boolean): PaletteTokens => {
    const bg = light ? base : hexOf([0.215, tint, bh]);
    const used = new Set([bg]);
    const foregroundStep = light ? -LIGHTNESS_STEP : LIGHTNESS_STEP;
    const take = (hex: string, step: number, contrasts: (colour: string) => boolean = () => true): string => {
      const accepts = (colour: string) => !used.has(colour) && contrasts(colour);
      let colour = accepts(hex) ? hex : shiftLightness(hex, step, accepts);
      // A collision at the end of the scale may have room on the other side.
      if (colour === undefined && used.has(hex) && contrasts(hex)) colour = shiftLightness(hex, -step, accepts);
      if (colour === undefined) {
        throw new Error(`palette.base ${base} では配色を作れません。base を外し appearance: 'dark' を指定してください。背景に重ねるなら transparent: true。base を残したままでは直りません。`);
      }
      used.add(colour);
      return colour;
    };

    const code = take(hexOf([light ? bl - 0.022 : 0.25, tint, bh]), -foregroundStep);
    const soft = take(hexOf([
      light ? bl - 0.07 : 0.32,
      light ? Math.min(mc * 0.3, 0.035) : Math.min(mc * 0.4, 0.05),
      mh,
    ]), -foregroundStep);
    const backgrounds = [bg, code, soft].map(relativeLuminance);
    const readable = (hex: string, ratio: number): string => take(hex, foregroundStep, colour => {
      const l = relativeLuminance(colour);
      return backgrounds.every(b => (Math.max(l, b) + 0.05) / (Math.min(l, b) + 0.05) >= ratio);
    });
    // Reserve the fixed danger colour before picking the other foregrounds.
    const danger = readable(light ? PALETTE.danger : DARK_PALETTE.danger, 4.5);
    const text = readable(hexOf([light ? 0.25 : 0.92, tint, bh]), 7);
    const muted = readable(hexOf([light ? 0.52 : 0.7, tint, bh]), 4.5);
    const border = take(hexOf([light ? bl - 0.12 : 0.39, tint, bh]), foregroundStep);
    const accent = readable(main, 4.5);
    return {bg, text, muted, border, code, danger, accent, soft};
  };

  return {light: side(true), dark: side(false)};
}

/** Resolve a palette at an authored entry point, before the figure's theme defaults are applied. */
export function resolvePalette(input: BrandPaletteInput | false | undefined, appearance: Appearance | undefined, theme: Theme | undefined): ResolvedPalette | undefined {
  if (input === undefined || input === false) return undefined;
  if (theme !== undefined) throw new Error('palette 指定時は theme と day を外してください。');
  if (appearance === 'auto') throw new Error("palette では auto は未対応です。'light' か 'dark' を指定してください。");
  if (typeof appearance === 'object') throw new Error("palette では appearance: {dark} の代わりに 'dark' を指定してください。");
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error("palette に {main: '#rrggbb'} を指定してください。");
  return generatePalette(input);
}
