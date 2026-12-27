// Splitting text into break atoms and summing their widths: pure, no I/O. The measuring itself (fonts, Chromium) is measure.ts.
import type {FontFamily, WidthOf} from './types/core.ts';

import {must} from './must.ts';
function isCJK(ch: string): boolean {
  const c = must(ch.codePointAt(0));
  return (c >= 0x3000 && c <= 0x30ff)   // CJK punctuation, hiragana, katakana
    || (c >= 0x3400 && c <= 0x9fff)      // CJK unified ideographs (+ ext A)
    || (c >= 0xf900 && c <= 0xfaff)      // CJK compatibility ideographs
    || (c >= 0xff00 && c <= 0xffef);     // fullwidth forms
}

// Splits text into atoms: each CJK character alone, each run of whitespace
// alone, and each run of anything else (Latin words, digits, punctuation,
// emoji) kept together.
export function splitAtoms(text: string): string[] {
  const atoms: string[] = [];
  let buf = '';
  const flush = () => { if (buf) { atoms.push(buf); buf = ''; } };
  for (const ch of text) {
    if (isCJK(ch)) { flush(); atoms.push(ch); }
    else if (/\s/.test(ch)) { flush(); atoms.push(ch); }
    else { buf += ch; }
  }
  flush();
  return atoms;
}

/** The height of an arrow's word chip for `size` px text, its baseline `size` + 2 below its top: `size` + 8 (22 at 14px), taller for a large text so a descender (g y p, 0.25em) stays 2px inside. The height is even: an odd size rounds up (13px: 22, not 21). */
export const chipH = (size: number): number => Math.max(size + 8, 2 * Math.ceil(0.625 * size + 2));

/** Width of single-line text: the sum of its atoms' measured widths. The one place this sum is written. */
export function textWidth(widthOf: WidthOf, text: string, size: number, weight: number, font: FontFamily = 'sans'): number {
  let w = 0;
  for (const atom of splitAtoms(text)) w += widthOf(atom, size, weight, font);
  return w;
}

/** The characters a person sees (an emoji with its modifiers, or a joined family, is one). */
// made on first use, so importing this module has no side effect (test/side-effects.test.ts); one Segmenter, as making one per call was slow
let segmenter: Intl.Segmenter | undefined;
export const graphemes = (text: string): string[] => Array.from((segmenter ??= new Intl.Segmenter('ja', {granularity: 'grapheme'})).segment(text), x => x.segment);
