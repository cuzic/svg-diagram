// The text engine a Worker builds from HarfBuzz and the font files it bundles (ADR 0139 D4), measuring as the Node path does
// (lib/font-metrics.ts): monospaced text in the monospaced font, a character it lacks borrowed from the sans font. Pure: the caller hands in
// its harfbuzzjs module and the files' bytes.
import type {TextEngine} from './spec-edge-core.ts';
import type {ShapedGlyph} from './svg-outline.ts';
import type {FontFamily} from './types/core.ts';
import {must} from './must.ts';

/** The features a monospaced run is shaped with (ADR 0137 D2): no ligatures, so `--` and `->` are the characters typed. */
export const NO_LIGATURES = ['-liga', '-calt', '-dlig'] as const;
/** The characters a font that lacks them is measured as 1em wide (0.5em otherwise) on the Node path. */
export const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;

/** A glyph's outline from a font of `k` times fewer units per em than the one it is drawn with, in that one's units (2 decimals). */
export const scalePath = (d: string, k: number): string => d.replace(/-?\d*\.?\d+(?:e-?\d+)?/gi, v => String(Math.round(Number(v) * k * 100) / 100));

/** What the engine uses of a harfbuzzjs module (written here so that the caller's own declarations of it fit). */
export interface HarfBuzzLike<F = unknown> {
  Blob: new (data: ArrayBuffer) => unknown;
  Face: new (blob: never, index: number) => {upem: number; collectUnicodes(): Iterable<number>};
  Font: new (face: never) => HbFontLike;
  Buffer: new () => HbBufferLike;
  Feature: {fromString(s: string): F | undefined};
  shape(font: never, buffer: never, features?: F[]): void;
}
interface HbFontLike {hExtents(): {ascender: number; descender: number}; glyphToPath(id: number): string}
interface HbBufferLike {
  reset(): void; addText(text: string): void; guessSegmentProperties(): void;
  getGlyphInfos(): {codepoint: number}[];
  getGlyphPositions(): {xAdvance: number; xOffset: number; yOffset: number}[];
}
/** A font file's bytes, and which face of a collection (.ttc) to open. */
export interface FontData {data: ArrayBuffer; index?: number}
/** The files the engine draws with: sans (Japanese), and monospaced (else monospaced text is measured in sans). Static fonts, one file per
 *  weight: no `wght` is applied (the Node path applies it to a variable font). */
export interface EngineFonts {sans: {regular: FontData; bold: FontData}; mono?: {regular: FontData; bold: FontData}}

/**
 * A TextEngine for renderSpecEdge() and the other edge entries over the caller's harfbuzzjs (`import * as hb from 'harfbuzzjs'`).
 * Monospaced text is shaped in `mono` without ligatures; a character it lacks is measured one by one in sans at the same weight (no kerning
 * between them, as the Node path), and drawn from sans scaled to the monospaced font's units. A character no font has is measured as the
 * first font's empty-box glyph (and reported by renderSpecEdge as one that cannot be drawn).
 */
export function harfbuzzTextEngine<F>(hb: HarfBuzzLike<F>, fonts: EngineFonts): TextEngine {
  const open = ({data, index}: FontData) => {
    const face = new hb.Face(new hb.Blob(data) as never, index ?? 0), font = new hb.Font(face as never), ext = font.hExtents();
    return {font, upem: face.upem, ascender: ext.ascender, descender: ext.descender, covered: new Set<number>(face.collectUnicodes())};
  };
  type Opened = ReturnType<typeof open>;
  const pair = (p: {regular: FontData; bold: FontData}) => ({regular: open(p.regular), bold: open(p.bold)});
  const sans = pair(fonts.sans), mono = fonts.mono && pair(fonts.mono);
  const noLigatures = NO_LIGATURES.map(s => must(hb.Feature.fromString(s)));
  const sansOf = (weight: number) => weight >= 600 ? sans.bold : sans.regular;
  const monoOf = (weight: number) => mono && (weight >= 600 ? mono.bold : mono.regular);
  // the font a family is measured in first, and the one a character it lacks is borrowed from (sans has none)
  const primaryOf = (family: FontFamily, weight: number): Opened => (family === 'mono' && monoOf(weight)) || sansOf(weight);
  const borrows = (family: FontFamily, weight: number) => family === 'mono' && !!monoOf(weight);
  // whether `cp` is borrowed: the first font lacks it and sans has it; one no font has stays with the first (its empty box)
  const borrowed = (f: Opened, weight: number, cp: number) => !f.covered.has(cp) && sansOf(weight).covered.has(cp);
  // one buffer per engine: shaping is synchronous, and harfbuzzjs frees a buffer only when the garbage collector gets to it, which may be never
  const buf = new hb.Buffer();
  const shapeIn = (f: Opened, text: string, mono: boolean) => {
    buf.reset(); buf.addText(text); buf.guessSegmentProperties();
    hb.shape(f.font as never, buf as never, mono ? noLigatures : undefined);
    const pos = buf.getGlyphPositions();
    return buf.getGlyphInfos().map((g, i) => ({id: g.codepoint, xAdvance: pos[i]?.xAdvance ?? 0, xOffset: pos[i]?.xOffset ?? 0, yOffset: pos[i]?.yOffset ?? 0}));
  };
  const advance = (f: Opened, text: string, size: number, mono: boolean) => shapeIn(f, text, mono).reduce((n, g) => n + g.xAdvance, 0) / f.upem * size;
  const width = (text: string, family: FontFamily, size: number, weight: number): number => {
    const f = primaryOf(family, weight);
    if (!borrows(family, weight)) return advance(f, text, size, false);
    let w = 0, run = '';
    const flush = () => { if (run) { w += advance(f, run, size, true); run = ''; } };
    for (const ch of text) {
      if (!borrowed(f, weight, must(ch.codePointAt(0)))) { run += ch; continue; }
      flush();
      w += advance(sansOf(weight), ch, size, false); // one by one, as the Node path measures a borrowed character
    }
    flush();
    return w;
  };
  // monospaced: ascent and descent each rounded, as the Node path (ADR 0139 D3); sans keeps this engine's own rounding of their sum
  const box = (family: FontFamily, size: number, weight: number) => {
    const f = primaryOf(family, weight), ascent = f.ascender / f.upem * size, descent = -f.descender / f.upem * size;
    return borrows(family, weight) ? {ascent: Math.round(ascent), descent: Math.round(descent)} : {ascent, descent};
  };
  return {
    measure: ({text, size, weight, font}) => {
      const f = primaryOf(font, weight);
      const h = borrows(font, weight) ? Math.round(f.ascender / f.upem * size) + Math.round(-f.descender / f.upem * size) : Math.round((f.ascender - f.descender) / f.upem * size);
      return {w: width(text, font, size, weight), h};
    },
    textBox: (text, family, size, weight) => ({w: width(text, family, size, weight), ...box(family, size, weight)}),
    font: {
      shape(text, family, weight) {
        const f = primaryOf(family, weight), mixed = borrows(family, weight), glyphs: ShapedGlyph[] = [];
        // runs of characters one font draws, as outlineFontFromFiles splits them; a borrowed glyph's id carries slot 1 (0x10000 +)
        let run = '', inSans = false;
        const flush = () => {
          if (!run) return;
          const from = inSans ? sansOf(weight) : f, k = f.upem / from.upem, slot = inSans ? 0x10000 : 0;
          for (const g of shapeIn(from, run, mixed && !inSans)) glyphs.push({id: slot + g.id, xAdvance: g.xAdvance * k, xOffset: g.xOffset * k, yOffset: g.yOffset * k});
          run = '';
        };
        for (const ch of text) {
          const b = mixed && borrowed(f, weight, must(ch.codePointAt(0)));
          if (b !== inSans) { flush(); inSans = b; }
          run += ch;
        }
        flush();
        return {upem: f.upem, glyphs};
      },
      path(id, family, weight) {
        const f = primaryOf(family, weight);
        if (id < 0x10000) return f.font.glyphToPath(id);
        const s = sansOf(weight), d = s.font.glyphToPath(id % 0x10000);
        return s.upem === f.upem ? d : scalePath(d, f.upem / s.upem);
      },
      covers: (cp, family, weight) => sansOf(weight).covered.has(cp) || (borrows(family, weight) && primaryOf(family, weight).covered.has(cp)),
    },
  };
}
