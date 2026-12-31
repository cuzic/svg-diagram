import {escapeHtmlText as esc, px, type FontBox} from './html-adapter.ts';
import {must} from './must.ts';
import {MARK, PALETTE, isColourTone, runColorOf} from './tokens.ts';
import {CODE_PAD} from './layout-table.ts';
import type {ToneEnv} from './tokens.ts';
import type {Theme, Align, EmphasisTone} from './types/core.ts';
import type {WrappedRun, Span} from './types/text-bands.ts';

function spans(sp: Span[], run: WrappedRun, color: string, day: Theme, tones: ToneEnv, dim?: boolean): string {
  return sp.map(s => {
    const fill = dim ? color : s.mark ? PALETTE.text : s.tone ? runColorOf(tones, s.tone, undefined, day) : color;
    // a ground (ADR 0151 D3) as a table cell's code: the background, 2px past the glyphs without moving them
    const ground = s.mark && !dim ? `background:${MARK.light};box-shadow:0 0 0 ${CODE_PAD}px ${MARK.light};border-radius:3px` : '';
    const style = `${s.bold && run.weight !== 700 ? 'font-weight:700;' : ''}${fill !== color ? `color:${fill};` : ''}${ground}`;
    return style ? `<span style="${style}">${esc(s.text)}</span>` : esc(s.text);
  }).join('');
}

export function textRuns(runs: WrappedRun[], o: {originX: number; originY: number; w: number; align: Align; day: Theme; tones: ToneEnv; fb: FontBox; dim?: boolean; boxTone?: EmphasisTone; /** a banded group title's colour, for every run and span (ADR 0143) */ ink?: string}): string {
  const out: string[] = [];
  for (const run of runs) {
    const color = o.dim ? PALETTE.muted : o.ink ?? runColorOf(o.tones, run.tone, o.boxTone, o.day);
    const indent = run.indent ?? 0;
    const {ascent, descent} = o.fb(run.size, run.weight, run.mono);
    run.lines.forEach((line, i) => {
      const top = o.originY + must(run.lineYs[i]) - ascent; // one y per line
      const lineSpans = run.lineSpans?.[i];
      const content = lineSpans ? spans(lineSpans, run, color, o.day, o.tones, o.dim || isColourTone(o.boxTone) || o.ink !== undefined) : esc(line).trim();
      out.push(`<div class="sd-t${run.mono ? ' sd-m' : ''}" style="left:${px(o.originX + indent)};top:${px(top)};width:${px(o.w - indent)};text-align:${o.align};font-size:${run.size}px;font-weight:${run.weight};line-height:${ascent + descent}px;color:${color}">${content}</div>`);
    });
  }
  return out.join('');
}
