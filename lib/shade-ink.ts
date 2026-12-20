import {must} from './must.ts';
import {blendLuminance, luminance, wcagRatio} from './tokens.ts';

export type ShadeColors = {bg: string; accent: string; text: string};
export type ShadeInk = 'bg' | 'text';

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

export function mixHex(base: string, overlay: string, opacity: number): string {
  const over = rgb(overlay);
  return '#' + rgb(base).map((value, i) => Math.round(value * (1 - opacity) + must(over[i]) * opacity).toString(16).padStart(2, '0')).join('');
}

export function pickShadeInk({bg, accent, text}: ShadeColors, opacity: number): ShadeInk {
  const mixed = mixHex(bg, accent, opacity);
  const rounded = luminance(mixed), unrounded = blendLuminance(bg, accent, opacity);
  const gap = (ink: string) => {
    const lum = luminance(ink);
    return Math.min(Math.abs(lum - rounded), Math.abs(lum - unrounded));
  };
  // Chart verification measures the rounded fill. SVG geometry uses the unrounded blend.
  const bgGap = gap(bg), textGap = gap(text);
  const bgPass = bgGap >= 70, textPass = textGap >= 70;
  if (bgPass && textPass) return wcagRatio(bg, mixed) >= wcagRatio(text, mixed) ? 'bg' : 'text';
  return bgGap >= textGap ? 'bg' : 'text';
}
