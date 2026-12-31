import {escapeXml} from '../xml-escape.ts';
import {must} from '../must.ts';
import {MARK, PALETTE, isColourTone, runColorOf, textColorOf} from '../tokens.ts';
import type {ToneEnv} from '../tokens.ts';
import {LINE_HEIGHT_EM} from '../layout-util.ts';
import type {LaidOutDiagram} from '../types/index.ts';
import type {LaidOutBox} from '../types/text-bands.ts';
import {emu, hex, attr, solidFill, type Fonts} from './xml.ts';

type Run = LaidOutBox['wrappedRuns'][number];

/** Line pitch of a run: measured when it wraps, the nominal line height otherwise. */
export const pitchOf = (r: Run): number => r.lines.length > 1 ? must(r.lineYs[1]) - must(r.lineYs[0]) : Math.round(r.size * LINE_HEIGHT_EM);

/** The lines as PowerPoint gets them: a line that the wrap broke at a space (lib/wrap.ts drops it) keeps one space at its end, so text
 *  joined again in PowerPoint (a line break deleted, the box widened) reads "git revert", not "gitrevert". The space is the one the text
 *  had (an ideographic space stays one). A line broken inside a word gets none; lines that are not `text` in order (an ellipsis) are
 *  left as they are. Only for left-aligned text: a space at a line's end may move a centred or right-aligned line in PowerPoint. */
export function breakSpaces(text: string, lines: readonly string[]): string[] {
  const out = [...lines];
  let at = 0;
  for (const [i, line] of lines.entries()) {
    const found = text.indexOf(line, at);
    if (found < 0 || /\S/.test(text.slice(at, found))) return [...lines];
    at = found + line.length;
    const space = /^[^\S\n]/.exec(text.slice(at))?.[0];
    if (i < lines.length - 1 && space && line !== '') out[i] = line + space;
  }
  return out;
}

/** `mark`: a highlight behind the run, and an underline in its colour when given (a terminal's slot, ADR 0137 D5; em.mark() has none, ADR 0151), in DrawingML's order. */
export function runXml(text: string, size: number, bold: boolean, mono: boolean, color: string, fonts: Fonts, mark?: {underline?: string; highlight: string}): string {
  const face = mono ? fonts.mono : fonts.sans, u = mark?.underline;
  const deco = mark ? `<a:highlight><a:srgbClr val="${hex(mark.highlight)}"/></a:highlight>${u ? `<a:uFill>${solidFill(u)}</a:uFill>` : ''}` : '';
  const rpr = `<a:rPr lang="ja-JP" sz="${Math.round(size * 75)}" b="${bold ? 1 : 0}"${u ? ' u="sng"' : ''} kern="0" dirty="0">${solidFill(color)}${deco}<a:latin typeface="${attr(face)}"/><a:ea typeface="${attr(face)}"/></a:rPr>`;
  return `<a:r>${rpr}<a:t>${escapeXml(text)}</a:t></a:r>`;
}

/** `ink`: a banded group title's colour, for every run and span (ADR 0143). `dim`: a dimmed box draws no ground (ADR 0151 D2). */
export function paragraphsOf(runs: Run[], boxTone: string | undefined, day: LaidOutDiagram['day'], tones: ToneEnv, align: string, fonts: Fonts, ink?: string, dim?: boolean): string {
  return runs.map((r, i) => {
    const pitch = pitchOf(r);
    const prev = i > 0 ? runs[i - 1] : undefined;
    const before = prev ? Math.max(0, (r.lineYs[0] ?? 0) - (prev.lineYs[prev.lineYs.length - 1] ?? 0) - pitch) : 0;
    const base = hex(ink ?? runColorOf(tones, r.tone, boxTone, day));
    const spaced = align === 'l' ? breakSpaces(r.text, r.lines) : r.lines;
    const lines = spaced.map((ln, k) => {
      const spans = r.lineSpans?.[k], tail = ln.slice((r.lines[k] ?? '').length);
      // a ground (ADR 0151 D3): the words in the body colour on a highlight; the space put back at the line's end is a run of its own, off the ground
      const body = spans ? spans.map((sp, j) => {
        const end = j === spans.length - 1 ? tail : '', bold = sp.bold === true || r.weight === 700;
        if (sp.mark && !dim) return runXml(sp.text, r.size, bold, r.mono, hex(PALETTE.text), fonts, {highlight: MARK.light}) + (end ? runXml(end, r.size, bold, r.mono, base, fonts) : '');
        return runXml(sp.text + end, r.size, bold, r.mono, sp.tone && !isColourTone(boxTone) && ink === undefined ? hex(textColorOf(tones, sp.tone, day)) : base, fonts);
      }).join('') : runXml(ln, r.size, r.weight === 700, r.mono, base, fonts);
      return (k ? `<a:br><a:rPr lang="ja-JP" sz="${Math.round(r.size * 75)}"/></a:br>` : '') + body;
    }).join('');
    // `indent` (room for a step badge / icon) narrows and shifts the whole run: every line of it (lib/emit-common.ts renderTextRuns)
    const ind = r.indent ? ` marL="${emu(r.indent)}"` : '';
    return `<a:p><a:pPr algn="${align}"${ind}><a:lnSpc><a:spcPts val="${Math.round(pitch * 75)}"/></a:lnSpc><a:spcBef><a:spcPts val="${Math.round(before * 75)}"/></a:spcBef></a:pPr>${lines}</a:p>`;
  }).join('');
}
